from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlmodel import select

from app.core.database import async_session
from app.models.firm import Firm
from app.services.deadline_engine import refresh_all_statuses, generate_deadlines_for_client
from app.models.client import Client

scheduler = AsyncIOScheduler()


async def nightly_refresh():
    async with async_session() as session:
        result = await session.execute(select(Firm))
        firms = result.scalars().all()
        for firm in firms:
            await refresh_all_statuses(firm.id, session)
            clients_result = await session.execute(
                select(Client).where(Client.firm_id == firm.id, Client.is_archived == False, Client.deleted_at == None)
            )
            for client in clients_result.scalars().all():
                await generate_deadlines_for_client(client.id, firm.id, session)


async def daily_whatsapp_reminders():
    """Nudge clients whose documents are still pending, on their filing cadence."""
    import logging
    from app.services.whatsapp_reminders import run_document_reminders
    async with async_session() as session:
        try:
            result = await run_document_reminders(session)
            logging.getLogger(__name__).info("WhatsApp reminders: %s", result)
        except Exception:
            logging.getLogger(__name__).warning("WhatsApp reminder job failed", exc_info=True)


def start_scheduler():
    scheduler.add_job(nightly_refresh, "cron", hour=0, minute=30, id="nightly_refresh", replace_existing=True)
    # Daily document-request reminders during business hours.
    scheduler.add_job(daily_whatsapp_reminders, "cron", hour=10, minute=0, id="whatsapp_reminders", replace_existing=True)
    scheduler.start()


def stop_scheduler():
    scheduler.shutdown(wait=False)
