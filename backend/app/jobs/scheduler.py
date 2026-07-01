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


async def daily_gst_sync():
    """
    Checks GST filing status for every not-yet-filed cycle via the configured
    GSP adapter (see app/services/gsp — currently a manual/no-op adapter until
    a real GSP is wired up). Records last_sync_status/last_sync_error per
    cycle so the Filing Hub can show why a sync failed, per client.
    """
    import logging
    from app.models.gst_filing import GSTFilingCycle
    from app.services.gst_sync import sync_cycle

    logger = logging.getLogger(__name__)
    async with async_session() as session:
        result = await session.execute(
            select(GSTFilingCycle).where(GSTFilingCycle.status != "filed")
        )
        cycles = result.scalars().all()
        synced, failed = 0, 0
        for cycle in cycles:
            client = await session.get(Client, cycle.client_id)
            if not client:
                continue
            try:
                await sync_cycle(cycle, client, cycle.firm_id, session)
                synced += 1
            except Exception:
                failed += 1
                logger.warning("GST sync failed for cycle %s", cycle.id, exc_info=True)
        await session.commit()
        logger.info("Daily GST sync: %d cycles checked, %d errored", synced, failed)


def start_scheduler():
    scheduler.add_job(nightly_refresh, "cron", hour=0, minute=30, id="nightly_refresh", replace_existing=True)
    # Daily document-request reminders during business hours.
    scheduler.add_job(daily_whatsapp_reminders, "cron", hour=10, minute=0, id="whatsapp_reminders", replace_existing=True)
    # Nightly GST filing-status sync — so staff see up-to-date filed/pending counts each morning.
    scheduler.add_job(daily_gst_sync, "cron", hour=1, minute=0, id="daily_gst_sync", replace_existing=True)
    scheduler.start()


def stop_scheduler():
    scheduler.shutdown(wait=False)
