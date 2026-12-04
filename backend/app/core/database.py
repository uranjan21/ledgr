"""Async SQLAlchemy engine and session factory.

Engine options are chosen for managed PostgreSQL (Supabase, Render, Neon), where
idle connections are closed by the provider's pooler without the client being
told. Without `pool_pre_ping` the first request after an idle period gets a dead
socket and returns a 500; with it, SQLAlchemy checks the connection and
transparently replaces it.
"""
import logging

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel import SQLModel

from app.core.config import settings

logger = logging.getLogger(__name__)

_IS_SQLITE = settings.DATABASE_URL.startswith("sqlite")

# SQLite (dev/tests) uses a file-backed or in-memory connection and rejects the
# pooling options below, so they are applied to PostgreSQL only.
_engine_kwargs: dict = {
    # Statement logging is noisy and prints query parameters — never in production.
    "echo": settings.ENVIRONMENT == "development" and settings.SQL_ECHO,
    "future": True,
}

if not _IS_SQLITE:
    _engine_kwargs.update(
        # Validate a pooled connection before handing it out. Managed Postgres
        # closes idle connections server-side; without this the first request
        # after a quiet period fails with "connection was closed".
        pool_pre_ping=True,
        # Recycle before common 5-minute idle timeouts (Supabase's pooler,
        # most cloud load balancers) can act on the connection.
        pool_recycle=280,
        # Free-tier Postgres allows few connections and this app may run more
        # than one worker. Keep the per-process footprint small and predictable.
        pool_size=settings.DB_POOL_SIZE,
        max_overflow=settings.DB_MAX_OVERFLOW,
        # Fail fast instead of hanging a request forever waiting for a slot.
        pool_timeout=30,
    )

engine = create_async_engine(settings.DATABASE_URL, **_engine_kwargs)

async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> None:
    # Import all models so SQLModel.metadata is fully populated before create_all
    from app.models import (  # noqa: F401
        firm, user, client, client_group, client_credential, compliance, task, project,
        document, invoice, timeline, note, audit_log, ai_interaction, salary, client_message,
        gst_filing, recurring_billing, communication_log, reminder_template, cycle_document_link,
        office, task_template, automation_rule, reminder_config, whatsapp, notice,
    )
    if not _IS_SQLITE:
        _use_timestamptz()
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        if not _IS_SQLITE:
            await _convert_naive_timestamps(conn)


def _use_timestamptz() -> None:
    """Make every DateTime column TIMESTAMPTZ on PostgreSQL.

    The models default timestamps to `datetime.now(timezone.utc)` (timezone-aware),
    but SQLModel maps `datetime` to TIMESTAMP WITHOUT TIME ZONE. SQLite accepts
    the mismatch; asyncpg rejects it ("can't subtract offset-naive and
    offset-aware datetimes"), which fails almost every insert on PostgreSQL.
    """
    from sqlalchemy import DateTime

    for table in SQLModel.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, DateTime):
                column.type = DateTime(timezone=True)


async def _convert_naive_timestamps(conn) -> None:
    """One-time, idempotent upgrade of tables created before TIMESTAMPTZ was used.

    `create_all` never alters existing tables, so a database first created with
    naive columns keeps them. Existing values were written as UTC.
    """
    from sqlalchemy import text

    names = list(SQLModel.metadata.tables.keys())
    rows = await conn.execute(
        text(
            "SELECT table_name, column_name FROM information_schema.columns "
            "WHERE table_schema = current_schema() "
            "AND data_type = 'timestamp without time zone' "
            "AND table_name = ANY(:names)"
        ),
        {"names": names},
    )
    for table_name, column_name in rows.fetchall():
        # Identifiers come from the catalog filtered to our own table names.
        await conn.execute(
            text(
                f'ALTER TABLE "{table_name}" ALTER COLUMN "{column_name}" '
                f"TYPE TIMESTAMP WITH TIME ZONE USING \"{column_name}\" AT TIME ZONE 'UTC'"
            )
        )
        logger.info("Converted %s.%s to TIMESTAMPTZ", table_name, column_name)


async def check_db(session: AsyncSession) -> bool:
    """Cheap readiness probe used by /api/health. Never raises.

    Takes a session rather than reaching for the module-level engine so the
    probe runs against whatever connection the caller is actually using.
    """
    from sqlalchemy import text

    try:
        await session.execute(text("SELECT 1"))
        return True
    except Exception:
        logger.warning("Database health check failed", exc_info=True)
        return False


async def get_session() -> AsyncSession:  # type: ignore[misc]
    async with async_session() as session:
        yield session
