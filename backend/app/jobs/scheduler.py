from datetime import datetime, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlmodel import select

from app.core.database import async_session
from app.models.firm import Firm
from app.services.deadline_engine import refresh_all_statuses, generate_deadlines_for_client
from app.models.client import Client

scheduler = AsyncIOScheduler()


async def nightly_refresh():
    """Recompute deadline statuses + regenerate deadlines for every client.

    Per-firm and per-client failures are isolated: one bad tenant must not abort
    the sweep for everyone else.
    """
    import logging
    logger = logging.getLogger(__name__)

    async with async_session() as session:
        result = await session.execute(select(Firm))
        firms = result.scalars().all()
        for firm in firms:
            try:
                await refresh_all_statuses(firm.id, session)
            except Exception:
                await session.rollback()
                logger.warning("nightly_refresh: status refresh failed for firm %s", firm.id, exc_info=True)
                continue

            clients_result = await session.execute(
                select(Client).where(Client.firm_id == firm.id, Client.is_archived == False, Client.deleted_at == None)
            )
            for client in clients_result.scalars().all():
                try:
                    await generate_deadlines_for_client(client.id, firm.id, session)
                except Exception:
                    await session.rollback()
                    logger.warning(
                        "nightly_refresh: deadline generation failed for client %s (firm %s)",
                        client.id, firm.id, exc_info=True,
                    )
        await session.commit()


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


async def daily_govt_sync():
    """
    Single daily sweep across every compliance kind via the configured adapter
    (see app/services/gsp — currently a manual/no-op adapter until a real GSP
    is wired up):
      1. GST filing cycles (GSTFilingCycle) — the SSOT workflow for GST returns.
         Records last_sync_status/last_sync_error per cycle, and mirrors sync
         freshness onto the matching read-only Compliance-calendar event.
      2. Every other compliance kind (TDS/ITR/ROC/notices) — ComplianceEvent is
         the sole record for these (no cycle table of their own), so sync
         status is written directly onto it.
    Kept as one job/one time slot deliberately — two separate jobs previously
    raced against the same GST returns from different code paths.
    """
    import logging
    from datetime import timedelta
    from app.api.gst_filing import _GST_EVENT_KINDS
    from app.models.compliance import ComplianceEvent
    from app.models.gst_filing import GSTFilingCycle
    from app.services.gsp import get_adapter, to_govt_status
    from app.services.gst_sync import sync_cycle

    logger = logging.getLogger(__name__)
    now = datetime.now(timezone.utc)

    async with async_session() as session:
        # 1) GST filing cycles.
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

        # 2) Everything else — due within 7 days or overdue, not yet FILED,
        #    throttled to once per 6h per event so a slow/real adapter isn't hammered.
        target_date = (now.date() + timedelta(days=7))
        q = select(ComplianceEvent).where(
            ComplianceEvent.kind.not_in(_GST_EVENT_KINDS),
            ComplianceEvent.due_date <= target_date,
            (ComplianceEvent.govt_sync_status != "FILED") | (ComplianceEvent.govt_sync_status.is_(None)),
        )
        events = (await session.execute(q)).scalars().all()
        adapter = get_adapter()
        event_synced, event_failed = 0, 0
        for event in events:
            # SQLite hands back naive datetimes; `now` is aware. Subtracting the
            # two raises TypeError, which the loop's except would swallow — the
            # 6h throttle would then never apply and every event would "fail".
            if event.last_synced_at:
                last = event.last_synced_at
                if last.tzinfo is None:
                    last = last.replace(tzinfo=timezone.utc)
                if (now - last).total_seconds() < 21600:
                    continue
            client = await session.get(Client, event.client_id)
            if not client:
                continue
            try:
                sync_result = await adapter.check_status(client, kind=event.kind, period_label=event.period_label or "")
                event.govt_sync_status = to_govt_status(sync_result)
                event.govt_sync_message = sync_result.error
                event.last_synced_at = now
                session.add(event)
                await session.commit()
                event_synced += 1
            except Exception:
                event_failed += 1
                logger.warning("Govt sync failed for compliance event %s", event.id, exc_info=True)
        logger.info("Daily compliance-event sync: %d checked, %d errored", event_synced, event_failed)


def start_scheduler():
    scheduler.add_job(nightly_refresh, "cron", hour=0, minute=30, id="nightly_refresh", replace_existing=True)
    # Daily document-request reminders during business hours.
    scheduler.add_job(daily_whatsapp_reminders, "cron", hour=10, minute=0, id="whatsapp_reminders", replace_existing=True)
    # Nightly govt-portal sync (GST cycles + every other compliance kind) — so
    # staff see up-to-date filed/pending counts each morning.
    scheduler.add_job(daily_govt_sync, "cron", hour=1, minute=0, id="daily_govt_sync", replace_existing=True)
    scheduler.start()


def stop_scheduler():
    scheduler.shutdown(wait=False)
