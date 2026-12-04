import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Header, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import check_db, get_session, init_db

logger = logging.getLogger(__name__)


async def _run_migrations() -> None:
    """Add columns introduced after initial table creation (non-destructive)."""
    from app.core.database import async_session
    from sqlalchemy import text

    migrations: dict[str, list[tuple[str, str]]] = {
        "document_checklists": [
            ("service_type", "VARCHAR(50)"),
            ("frequency",    "VARCHAR(20)"),
            ("required",     "INTEGER NOT NULL DEFAULT 1"),
            ("is_custom",    "INTEGER NOT NULL DEFAULT 0"),
        ],
        "firms": [
            ("upi_id", "VARCHAR(100)"),
            ("phone",  "VARCHAR(20)"),
            ("ai_escalation_mode", "VARCHAR(10) NOT NULL DEFAULT 'auto'"),
        ],
        "reminder_templates": [
            ("category",   "VARCHAR(30) NOT NULL DEFAULT 'general'"),
            ("is_default", "INTEGER NOT NULL DEFAULT 0"),
        ],
        "gst_filing_cycles": [
            ("acknowledgement_number", "VARCHAR(100)"),
            ("last_synced_at",  "TIMESTAMP"),
            ("last_sync_status", "VARCHAR(20)"),
            ("last_sync_error", "TEXT"),
        ],
        "compliance_events": [
            ("govt_sync_status",  "VARCHAR(50)"),
            ("govt_sync_message", "TEXT"),
            ("last_synced_at",    "TIMESTAMP"),
        ],
        "clients": [
            ("group_id", "UUID"),
            ("onboarding_status", "VARCHAR(20) NOT NULL DEFAULT 'approved'"),
        ],
        "invoices": [
            ("payment_method",    "VARCHAR(30)"),
            ("payment_reference", "VARCHAR(200)"),
            ("adjustment_amount", "FLOAT NOT NULL DEFAULT 0"),
            ("adjustment_type",   "VARCHAR(30)"),
            ("adjustment_reason", "TEXT"),
            ("adjustment_by",     "UUID"),
            ("adjustment_at",     "TIMESTAMP"),
        ],
        "documents": [
            ("source",        "VARCHAR(20) NOT NULL DEFAULT 'manual'"),
            ("review_status", "VARCHAR(20) NOT NULL DEFAULT 'accepted'"),
            ("review_reason", "TEXT"),
            ("reviewed_by",   "UUID"),
            ("reviewed_at",   "TIMESTAMP"),
            ("wa_message_id", "VARCHAR(128)"),
        ],
        "whatsapp_configs": [
            ("access_token_enc", "TEXT"),
            ("app_secret_enc",   "TEXT"),
            ("verify_token",     "VARCHAR(255)"),
            ("connected_at",     "TIMESTAMP"),
        ],
    }

    async with async_session() as session:
        for table, cols in migrations.items():
            for col, col_def in cols:
                try:
                    await session.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {col} {col_def}")
                    )
                    await session.commit()
                except Exception:
                    await session.rollback()  # column already exists — safe to ignore

        # Indexes/constraints added after initial table creation. Unlike the
        # ADD COLUMN loop these are NOT safe to swallow silently — a unique
        # index that fails to create (e.g. pre-existing duplicate rows) leaves
        # the constraint absent, so log loudly instead of ignoring.
        indexes: list[tuple[str, str]] = [
            (
                "uq_invoices_firm_number",
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_firm_number "
                "ON invoices (firm_id, number)",
            ),
        ]
        for index_name, ddl in indexes:
            try:
                await session.execute(text(ddl))
                await session.commit()
            except Exception:
                await session.rollback()
                logger.warning(
                    "Could not create index %s — likely duplicate rows; "
                    "de-duplicate then restart to enforce it.",
                    index_name,
                    exc_info=True,
                )

        # One-time data fix: itr_type moved from free-text ITR-1..7 to 3 buckets
        # (audited | non_audited | salaried). Map old values by the row's own
        # audit_applicable flag so filing-status pages don't 500 on stale data.
        try:
            await session.execute(text(
                "UPDATE compliance_profiles SET itr_type = 'audited' "
                "WHERE itr_type LIKE 'ITR-%' AND audit_applicable = 1"
            ))
            await session.execute(text(
                "UPDATE compliance_profiles SET itr_type = 'salaried' "
                "WHERE itr_type IN ('ITR-1', 'ITR-4') AND audit_applicable = 0"
            ))
            await session.execute(text(
                "UPDATE compliance_profiles SET itr_type = 'non_audited' "
                "WHERE itr_type LIKE 'ITR-%' AND audit_applicable = 0"
            ))
            await session.commit()
        except Exception:
            await session.rollback()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Database initialization - comment out for now if DB is not available
    try:
        await init_db()
    except Exception:
        logger.warning("Could not initialize database", exc_info=True)

    try:
        await _run_migrations()
    except Exception:
        logger.warning("Could not run migrations", exc_info=True)

    # Only start the in-process scheduler when enabled — prevents duplicate
    # jobs (double reminders/billing) when running multiple workers/replicas.
    if settings.RUN_SCHEDULER:
        from app.jobs.scheduler import start_scheduler
        try:
            start_scheduler()
        except Exception:
            logger.warning("Could not start scheduler", exc_info=True)
    else:
        logger.info("Scheduler disabled (RUN_SCHEDULER=false)")

    yield

    if settings.RUN_SCHEDULER:
        from app.jobs.scheduler import stop_scheduler
        try:
            stop_scheduler()
        except Exception:
            logger.warning("Could not stop scheduler", exc_info=True)


app = FastAPI(title="Ledgr API", version="1.0.0", lifespan=lifespan)


@app.exception_handler(Exception)
async def _unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all: log the real error server-side, return a clean 500 to the client.

    Without this, FastAPI's default handler returns the full stack trace in the
    response body — leaking internal file paths, query details, and library versions.
    """
    logger.exception(
        "Unhandled exception on %s %s", request.method, request.url.path, exc_info=exc
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected error occurred. Please try again later."},
    )


app.add_middleware(
    CORSMiddleware,
    # Stripped + validated in config; never includes "*" in production.
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    # Restrict to actually-used verbs; safer than "*" for preflight diagnostics.
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)

from app.api import auth, clients, client_groups, client_credentials, compliance, compliance_gen, tasks, documents, invoices, notes, timeline, dashboard, settings as settings_api, ai, admin, salary, messages
from app.api.ai_documents import router as ai_docs_router
from app.api.gst_filing import router as gst_filing_router
from app.api.recurring_billing import router as recurring_billing_router
from app.api import communication_log, reminder_templates, cycle_documents
from app.api import document_checklist
from app.api.portal import router as portal_router
from app.api.whatsapp import router as whatsapp_router
from app.api.agents import router as agents_router

app.include_router(auth.router, prefix="/api")
app.include_router(clients.router, prefix="/api")
app.include_router(client_groups.router, prefix="/api")
app.include_router(client_credentials.router, prefix="/api")
app.include_router(compliance.router, prefix="/api")
app.include_router(compliance_gen.router, prefix="/api")
app.include_router(tasks.router, prefix="/api")
app.include_router(documents.router, prefix="/api")
app.include_router(invoices.router, prefix="/api")
app.include_router(notes.router, prefix="/api")
app.include_router(timeline.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(settings_api.router, prefix="/api")
app.include_router(ai.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(salary.router, prefix="/api")
app.include_router(messages.router, prefix="/api")
app.include_router(ai_docs_router, prefix="/api")
app.include_router(gst_filing_router, prefix="/api")
app.include_router(recurring_billing_router, prefix="/api")
app.include_router(communication_log.router, prefix="/api")
app.include_router(reminder_templates.router, prefix="/api")
app.include_router(cycle_documents.router, prefix="/api")
app.include_router(document_checklist.router, prefix="/api")
app.include_router(portal_router, prefix="/api")
app.include_router(whatsapp_router, prefix="/api")
app.include_router(agents_router, prefix="/api")


@app.get("/api/health")
async def health(session: AsyncSession = Depends(get_session)):
    """Liveness + database readiness.

    Render and most load balancers poll this to decide whether an instance
    should receive traffic. Reporting "ok" while the database is unreachable
    would keep a broken instance in rotation, so the DB check is part of the
    verdict — a 503 lets the platform hold traffic or restart the instance.

    The probe runs on the same session dependency the API uses, so it exercises
    the connection real requests would get rather than a separate one.
    """
    db_ok = await check_db(session)
    body = {
        "status": "ok" if db_ok else "degraded",
        "service": "ledgr",
        "version": app.version,
        "database": "ok" if db_ok else "unreachable",
    }
    return JSONResponse(
        status_code=status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        content=body,
    )


@app.get("/api/features")
async def features():
    """Which optional features are live in this deployment.

    The interface reads this to decide what to render, so a feature can never be
    switched off in the API while a button for it is still on screen — the whole
    point of having one switch rather than two. Unauthenticated, like the health
    check: it exposes no tenant data, only what this build of Ledgr can do.
    """
    from app.core.features import feature_flags
    return feature_flags()


@app.post("/api/seed")
async def seed(
    reset: bool = False,
    x_seed_token: str | None = Header(default=None, alias="X-Seed-Token"),
):
    """
    Populate demo data, or reset it with `?reset=true`.

    Without `reset`, seeding an already-seeded database is a no-op that reports
    `already_seeded` — it will NOT refresh stale demo data. That matters before
    a demo, where the WhatsApp review queue and filing statuses need to be back
    at their starting state, so `reset=true` deletes the demo firm's rows and
    rebuilds them.

    Security:
    - Disabled entirely in production unless SEED_TOKEN is configured.
    - In any environment, requires the X-Seed-Token header to match SEED_TOKEN.
    - `reset` only ever deletes the seeded demo firm, never another tenant.
    """
    if settings.is_production and not settings.SEED_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seed endpoint disabled. Set SEED_TOKEN to enable in production.",
        )
    if not settings.SEED_TOKEN or not x_seed_token or x_seed_token != settings.SEED_TOKEN:
        # Same error whether the token is missing or wrong — no enumeration.
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    from app.core.database import async_session
    from app.seed.demo_data import reset_demo_data, seed_demo_data
    async with async_session() as session:
        removed = await reset_demo_data(session) if reset else None
        result = await seed_demo_data(session)
    if removed is not None:
        result = {**result, "reset": removed}
    logger.info("seed completed", extra={"result": result})
    return result
