"""
Application settings.

Production safety:
- Refuses to boot in `production` with a default or weak JWT_SECRET.
- Validates and strips CORS origins; refuses "*" in production.
"""
import logging
import secrets
import sys
from pydantic_settings import BaseSettings

logger = logging.getLogger(__name__)

_INSECURE_JWT_SECRETS = {"change-me", "secret", "changeme", "your-secret-key", ""}


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/cadesk"
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""

    JWT_SECRET: str = "change-me"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 1440

    ANTHROPIC_API_KEY: str = ""
    ANTHROPIC_SMALL_MODEL: str = "claude-haiku-4-5-20251001"
    ANTHROPIC_REASONING_MODEL: str = "claude-sonnet-4-6"

    BACKEND_CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:3000"
    ENVIRONMENT: str = "development"

    # Rate limiting (auth endpoints). Override per-deployment.
    AUTH_RATE_LIMIT_PER_MIN: int = 10

    # Storage / upload safety
    UPLOAD_MAX_BYTES: int = 25 * 1024 * 1024  # 25 MB

    # Operational secrets
    # Required to call POST /api/seed in any environment.
    SEED_TOKEN: str = ""

    model_config = {"env_file": ".env", "extra": "ignore"}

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


def generate_jwt_secret() -> str:
    """Helper: print to stdout, never log."""
    return secrets.token_urlsafe(48)
