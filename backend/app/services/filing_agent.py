"""Filing-readiness agent — surfaces cycles whose documents are all in and are
ready to file, so nothing sits silently waiting. Deterministic, zero AI cost.

The doc→status reconciliation already auto-advances a cycle to `data_verified`
when the last accepted document lands (see gst_filing.recompute_doc_status).
This service collects those ready cycles into an actionable worklist.
"""
from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle
from app.models.user import User

# Docs fully in, moving toward filing, not yet filed.
_READY_STATUSES = ("data_verified", "filing_in_progress")


async def build_filing_ready(firm_id: UUID, session: AsyncSession, limit: int = 100) -> list[dict]:
    rows = (await session.execute(
        select(GSTFilingCycle, Client, User.name)
        .join(Client, GSTFilingCycle.client_id == Client.id)
        .join(User, GSTFilingCycle.assigned_to == User.id, isouter=True)
        .where(
            GSTFilingCycle.firm_id == firm_id,
            GSTFilingCycle.status.in_(_READY_STATUSES),
            GSTFilingCycle.doc_status == "received",
            Client.is_archived == False,  # noqa: E712
        )
        .order_by(GSTFilingCycle.updated_at.desc())
        .limit(limit)
    )).all()

    out: list[dict] = []
    for cycle, client, assignee_name in rows:
        out.append({
            "cycle_id": str(cycle.id),
            "client_id": str(client.id),
            "client_name": client.name,
            "return_type": cycle.return_type or "GST return",
            "period": cycle.period,
            "status": cycle.status,
            "in_progress": cycle.status == "filing_in_progress",
            "assignee": assignee_name,
        })
    return out
