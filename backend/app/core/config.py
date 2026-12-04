"""
Application settings.

Production safety:
- Refuses to boot in `production` with a default or weak JWT_SECRET.
- Validates and strips CORS origins; refuses "*" in production.
"""
import logging
import os
import secrets
import sys
from typing import Any, Tuple, Type

from pydantic import field_validator
from pydantic_settings import BaseSettings, EnvSettingsSource, PydanticBaseSettingsSource


class _SkipEmptyEnvSource(EnvSettingsSource):
    """Env source that ignores empty-string environment variables.

    Pydantic-settings v2 gives env vars higher priority than .env files.
    When a shell or container has ``ANTHROPIC_API_KEY=""`` set (e.g. the
    Claude Code sandbox), the empty value would silently override the real
    key in .env.  This subclass drops empty strings so the .env file value
    wins as intended.
    """

    def __call__(self) -> dict[str, Any]:
        return {k: v for k, v in super().__call__().items() if v}

logger = logging.getLogger(__name__)

_INSECURE_JWT_SECRETS = {"change-me", "secret", "changeme", "your-secret-key", ""}


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/ledgr"
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""

    JWT_SECRET: str = "change-me"
    JWT_ALGORITHM: str = "HS256"
    # 8h, not 24h. The token lives in localStorage (XSS-readable — an accepted
    # tradeoff documented in SECURITY.md), so a shorter window limits how long a
    # stolen token is useful. Active sessions don't get logged out at 8h: the frontend
    # calls POST /auth/refresh periodically to slide the window.
    JWT_EXPIRE_MINUTES: int = 480

    # ── AI features (app/ai) ──────────────────────────────────────────────────
    # Off for this release. The code is complete and tested for its failure
    # paths, but it has never run against a real key, so the output quality is
    # unknown and there is prompt-injection work outstanding on the document
    # routes. Keeping it behind a flag rather than deleting it means turning it
    # on later is a config change. See DEVELOPMENT_LOG.md → AI features.
    #
    # Turning this on needs BOTH this flag and ANTHROPIC_API_KEY: with the flag
    # on and no key the AI routes answer 503 "not configured", which is an
    # operator error, not a product state.
    AI_ENABLED: bool = False
    ANTHROPIC_API_KEY: str = ""
    # Review these before enabling AI — they are a generation behind and the
    # small one carries a date suffix. See DEVELOPMENT_LOG.md.
    ANTHROPIC_SMALL_MODEL: str = "claude-haiku-4-5-20251001"       # fast, cheap — classification/QA
    ANTHROPIC_REASONING_MODEL: str = "claude-sonnet-4-6"           # capable — extraction/analysis

    BACKEND_CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:3000"
    ENVIRONMENT: str = "development"

    # ── Database connection pool ───────────────────────────────────────────────
    # Applied to PostgreSQL only (SQLite rejects them). Free-tier Postgres caps
    # total connections low, so keep the per-process footprint small: the
    # effective ceiling is (pool_size + max_overflow) x web workers.
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    # Echo every statement (with parameters) to the log. Development only, and
    # off by default — it is far too noisy to leave on and logs query values.
    SQL_ECHO: bool = False

    # ── Auth rate limiting ─────────────────────────────────────────────────────
    AUTH_RATE_LIMIT_PER_MIN: int = 10

    # In-process APScheduler. Must run in EXACTLY ONE process — set this to
    # false on extra web workers/replicas and run a single dedicated scheduler.
    RUN_SCHEDULER: bool = True

    # ── WhatsApp integration ───────────────────────────────────────────────────
    # provider: "mock" (no external calls, fully testable) or "meta" (Cloud API).
    WHATSAPP_PROVIDER: str = "mock"
    WHATSAPP_ACCESS_TOKEN: str = ""        # Meta permanent token (global fallback)
    WHATSAPP_PHONE_NUMBER_ID: str = ""     # Meta sending phone number id (global fallback)
    WHATSAPP_VERIFY_TOKEN: str = ""        # webhook verification challenge token (global fallback)
    WHATSAPP_APP_SECRET: str = ""          # for X-Hub-Signature validation (global fallback)
    WHATSAPP_API_VERSION: str = "v21.0"
    # Encryption key for per-firm secrets at rest (falls back to a JWT_SECRET-derived key).
    WHATSAPP_ENC_KEY: str = ""

    # ── Meta Embedded Signup (optional — lets firms self-connect their number) ──
    # Set these to your Meta app's values to enable the in-app "Connect with
    # WhatsApp" button. Without them, firms connect via the manual credentials form.
    META_APP_ID: str = ""
    META_APP_SECRET: str = ""
    META_EMBEDDED_CONFIG_ID: str = ""      # Embedded Signup "configuration" id

    # ── Government-portal sync (app/services/gsp) ─────────────────────────────
    # Off for this release: live status checks against the GST and income-tax
    # portals need a contract with a licensed GSP, which we do not have. Filing
    # Hub's manual flow ("Open GST Portal" + "Mark as Filed") is the shipped
    # path. See DEVELOPMENT_LOG.md → Government portal sync.
    #
    # With this off, get_adapter() always returns ManualGSPAdapter, even if the
    # sandbox credentials below happen to be set — so a stray key in an
    # environment file cannot silently start calling a real portal.
    GOVT_SYNC_ENABLED: bool = False
    # Only consulted when GOVT_SYNC_ENABLED is true: both set selects
    # SandboxAdapter (sandbox.co.in), otherwise ManualGSPAdapter.
    SANDBOX_API_KEY: str = ""
    SANDBOX_API_SECRET: str = ""

    @field_validator("DATABASE_URL")
    @classmethod
    def _normalize_db_url(cls, v: str) -> str:
        """Supabase/Heroku give `postgres://` or `postgresql://`, but async
        SQLAlchemy needs the asyncpg driver. Rewrite the scheme so a pasted
        connection string works without manual editing."""
        scheme = v.split("://", 1)[0] if "://" in v else ""
        if "+" in scheme:  # already has a driver (postgresql+asyncpg, sqlite+aiosqlite)
            return v
        if v.startswith("postgresql://"):
            return "postgresql+asyncpg://" + v[len("postgresql://"):]
        if v.startswith("postgres://"):
            return "postgresql+asyncpg://" + v[len("postgres://"):]
        return v

    # ── AI usage limits ────────────────────────────────────────────────────────
    # Per-user per-day call limits (0 = disabled).
    # These are per-user-per-day call counts, not the cost ceiling — the real
    # backstop is AI_FIRM_TOKEN_BUDGET_DAILY below, which caps spend across the
    # whole firm whatever these allow. Keeping the call counts this low bought
    # nothing and broke ordinary use: the daily brief loads with the dashboard,
    # so at 3/day a user hit the cap by mid-morning and the page showed an error.
    AI_LIMIT_CHAT_DAILY: int = 30
    AI_LIMIT_CHAT_HOURLY: int = 10
    AI_LIMIT_BRIEF_DAILY: int = 25
    AI_LIMIT_BACKLOG_DAILY: int = 10
    AI_LIMIT_REMINDER_DAILY: int = 20
    AI_LIMIT_EXTRACTION_DAILY: int = 25
    AI_LIMIT_QA_DAILY: int = 30
    AI_LIMIT_MULTIDOC_DAILY: int = 10

    # Per-firm per-day token budget (sum of all users).  50k ≈ $0.25 haiku / $2.50 sonnet.
    AI_FIRM_TOKEN_BUDGET_DAILY: int = 50_000

    # Input size guards
    AI_MAX_CHAT_MESSAGE_CHARS: int = 2_000
    AI_MAX_CHAT_HISTORY_TURNS: int = 10
    AI_MAX_QA_QUESTION_CHARS: int = 500
    AI_MAX_REMINDER_CONTEXT_CHARS: int = 1_000
    AI_MAX_MULTIDOC_PURPOSE_CHARS: int = 300

    # Storage / upload safety
    UPLOAD_MAX_BYTES: int = 25 * 1024 * 1024  # 25 MB

    # Operational secrets
    # Required to call POST /api/seed in any environment.
    SEED_TOKEN: str = ""

    # LEDGR_IGNORE_DOTENV=1 skips backend/.env entirely. The test suite sets it
    # (see tests/conftest.py) so a developer's real Meta/Anthropic credentials
    # can't leak into tests — the empty-string trick doesn't work here because
    # _SkipEmptyEnvSource below deliberately ignores blank env vars.
    model_config = {
        "env_file": None if os.getenv("LEDGR_IGNORE_DOTENV") == "1" else ".env",
        "extra": "ignore",
    }

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: Type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> Tuple[PydanticBaseSettingsSource, ...]:
        # Replace the default env source with one that ignores empty strings,
        # so ``ANTHROPIC_API_KEY=""`` in the shell doesn't shadow the .env value.
        skip_empty_env = _SkipEmptyEnvSource(settings_cls)
        return (init_settings, skip_empty_env, dotenv_settings, file_secret_settings)

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() in {"production", "prod"}

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.BACKEND_CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()


def _validate_production_secrets() -> None:
    """Refuse to boot a production deployment with insecure defaults."""
    if not settings.is_production:
        return

    problems: list[str] = []
    if settings.JWT_SECRET.strip().lower() in _INSECURE_JWT_SECRETS:
        problems.append("JWT_SECRET is set to an insecure default; set a 32+ byte random value.")
    if len(settings.JWT_SECRET) < 32:
        problems.append("JWT_SECRET is too short (<32 chars). Generate one with `secrets.token_urlsafe(48)`.")
    if "*" in settings.cors_origins:
        problems.append('BACKEND_CORS_ORIGINS cannot contain "*" in production with credentials.')
    if not settings.cors_origins:
        problems.append("BACKEND_CORS_ORIGINS is empty.")

    if problems:
        msg = "Refusing to start: insecure configuration.\n  - " + "\n  - ".join(problems)
        logger.critical(msg)
        # Hard-fail so the container exits and the orchestrator surfaces the misconfig.
        print(msg, file=sys.stderr)
        sys.exit(1)


_validate_production_secrets()


def _log_ai_state() -> None:
    """Say at startup why AI is off, so the logs don't mislead an operator.

    Two different reasons look identical from the outside, and only one is a
    misconfiguration: the feature being switched off for this release (expected,
    logged at info) versus the switch being on with no key behind it (a deploy
    someone has half-finished, logged as a warning).
    """
    if not settings.AI_ENABLED:
        logger.info(
            "AI features are switched off (AI_ENABLED=false) — the shipped state "
            "for this release. The API reports them as coming soon and the "
            "interface hides them. See DEVELOPMENT_LOG.md."
        )
    elif not settings.ANTHROPIC_API_KEY:
        logger.warning(
            "AI_ENABLED=true but ANTHROPIC_API_KEY is not set: every AI route will "
            "answer 503 'not configured'. Set the key, or set AI_ENABLED=false to "
            "present AI as coming soon instead of broken."
        )


_log_ai_state()


def generate_jwt_secret() -> str:
    """Helper: print to stdout, never log."""
    return secrets.token_urlsafe(48)
