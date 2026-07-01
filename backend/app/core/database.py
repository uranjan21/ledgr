from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlmodel import SQLModel

from app.core.config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=settings.ENVIRONMENT == "development", future=True)

async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> None:
    # Import all models so SQLModel.metadata is fully populated before create_all
    from app.models import (  # noqa: F401
        firm, user, client, client_group, client_credential, compliance, task, project,
        document, invoice, timeline, note, audit_log, ai_interaction, salary, client_message,
        gst_filing, recurring_billing, communication_log, reminder_template, cycle_document_link,
        office, task_template, automation_rule, reminder_config, whatsapp, notice,
    )
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)


async def get_session() -> AsyncSession:  # type: ignore[misc]
    async with async_session() as session:
        yield session
