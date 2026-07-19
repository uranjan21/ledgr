"""Automated WhatsApp document reminders.

Reminders fire off the per-client GST filing cycles — a monthly client has 12
cycles/year, a quarterly client 4 — so cadence follows each client's registered
service frequency automatically. We nudge any cycle whose documents haven't been
received yet, throttled so a client isn't messaged more than once every N days.
"""
import logging
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle
from app.models.whatsapp import WhatsAppConfig, WhatsAppMessage
from app.services.whatsapp import get_provider

logger = logging.getLogger(__name__)

# Cycle states that still need documents from the client.
_AWAITING_STATES = ("pending_data", "data_requested")


async def run_document_reminders(
    session: AsyncSession,
    firm_id: UUID | None = None,
    throttle_days: int = 2,
) -> dict:
    """Send WhatsApp reminders for cycles missing documents. Returns counts.
    Pass firm_id to limit to one firm (manual trigger); omit for the cron (all firms)."""
    now = datetime.now(timezone.utc)

    cfg_q = select(WhatsAppConfig).where(
        WhatsAppConfig.enabled == True,            # noqa: E712
        WhatsAppConfig.auto_send_reminders == True,  # noqa: E712
    )
    if firm_id is not None:
        cfg_q = cfg_q.where(WhatsAppConfig.firm_id == firm_id)
    configs = (await session.execute(cfg_q)).scalars().all()

    sent = 0
    skipped = 0
    for cfg in configs:
        provider = get_provider(cfg)
        cycles = (await session.execute(
            select(GSTFilingCycle).where(
                GSTFilingCycle.firm_id == cfg.firm_id,
                GSTFilingCycle.doc_status == "not_received",
                GSTFilingCycle.status.in_(_AWAITING_STATES),
            )
        )).scalars().all()

        client_ids = {c.client_id for c in cycles}
        clients: dict[UUID, Client] = {}
        if client_ids:
            clients = {
                cl.id: cl
                for cl in (await session.execute(select(Client).where(Client.id.in_(client_ids)))).scalars().all()
            }

        for cyc in cycles:
            last = cyc.last_reminder_at
            if last is not None:
                # SQLite returns naive datetimes; treat stored values as UTC.
                if last.tzinfo is None:
                    last = last.replace(tzinfo=timezone.utc)
                if (now - last).days < throttle_days:
                    skipped += 1
                    continue
            client = clients.get(cyc.client_id)
            raw = (client.mobile or client.phone) if client else None
            digits = "".join(c for c in (raw or "") if c.isdigit())
            to = ("91" + digits[-10:]) if len(digits) == 10 else (digits if digits else None)
            if not to:
                skipped += 1
                continue

            msg = (
                f"📄 Gentle reminder: we're still awaiting your documents for "
                f"GST filing — period {cyc.period}. Please share them here on WhatsApp "
                f"so we can file on time. — your CA"
            )
            result = await provider.send_text(to, msg)
            session.add(WhatsAppMessage(
                firm_id=cfg.firm_id, client_id=cyc.client_id, direction="outbound",
                wa_message_id=result.message_id, to_number=to, msg_type="text",
                body=msg, status=result.status, error=result.error,
            ))
            cyc.reminder_count += 1
            cyc.last_reminder_at = now
            if cyc.status == "pending_data":
                cyc.status = "data_requested"
            session.add(cyc)
            sent += 1

    await session.commit()
    return {"reminders_sent": sent, "skipped": skipped}
