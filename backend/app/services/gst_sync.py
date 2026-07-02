"""
Runs the configured GSP adapter for a single filing cycle and records the
outcome. Shared by the manual "Sync now" endpoint and the nightly scheduler
job so both paths behave identically.
"""
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle
from app.models.timeline import TimelineEntry
from app.services.gsp import get_adapter


async def sync_cycle(cycle: GSTFilingCycle, client: Client, firm_id: UUID, session: AsyncSession) -> None:
    # avoid circular import
    from app.api.gst_filing import (
        _auto_invoice_and_message,
        _sync_compliance_event,
        _mirror_sync_status_to_compliance_event,
    )

    adapter = get_adapter()
    kind = (cycle.return_type or "").lower().replace("-", "")
    result = await adapter.check_status(client, kind=kind, period_label=cycle.period, cycle=cycle)

    cycle.last_synced_at = datetime.now(timezone.utc)
    cycle.last_sync_status = result.status
    cycle.last_sync_error = result.error

    # Keep the Compliance-calendar mirror's sync info fresh on every attempt,
    # not just on the filed transition (see _sync_compliance_event below).
    await _mirror_sync_status_to_compliance_event(cycle, result, session)

    if result.status == "ok" and result.filed and cycle.status != "filed":
        cycle.status = "filed"
        cycle.filed_at = datetime.now(timezone.utc)
        if result.acknowledgement_number:
            cycle.acknowledgement_number = result.acknowledgement_number
        await _auto_invoice_and_message(cycle, client, firm_id, session)
        await _sync_compliance_event(cycle, session)
        session.add(TimelineEntry(
            firm_id=firm_id, client_id=cycle.client_id, entry_type="system",
            summary=f"GST {cycle.period} auto-detected as filed via GSP sync",
        ))

    cycle.updated_at = datetime.now(timezone.utc)
    session.add(cycle)
