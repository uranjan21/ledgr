"""Agentic features — proactive, deterministic assistants. No AI tokens spent."""
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.gst_filing import GSTFilingCycle
from app.services.deadline_triage import build_deadline_triage
from app.services.filing_agent import build_filing_ready
from app.services.payment_recovery import build_payment_recovery
from app.services.reconciliation import build_reconciliation
from app.services.reminder_agent import build_reminder_suggestions
from app.services.risk_watchdog import build_risk_flags

router = APIRouter(prefix="/agents", tags=["agents"])


class MarkSentRequest(BaseModel):
    type: str       # "document" | "payment"
    ref_id: UUID    # cycle id (document) or invoice id (payment)


@router.get("/reminder-suggestions")
async def reminder_suggestions(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Who needs chasing right now, with a ready-to-send message for each."""
    suggestions = await build_reminder_suggestions(firm_id, session)
    counts = {
        "total": len(suggestions),
        "high": sum(1 for s in suggestions if s["urgency"] == "high"),
        "document": sum(1 for s in suggestions if s["type"] == "document"),
        "payment": sum(1 for s in suggestions if s["type"] == "payment"),
    }
    return {"suggestions": suggestions, "counts": counts}


@router.get("/filing-ready")
async def filing_ready(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Cycles whose documents are all in and are ready to file."""
    items = await build_filing_ready(firm_id, session)
    return {"items": items, "count": len(items)}


@router.get("/risk-flags")
async def risk_flags(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Deterministic risk/compliance flags across the firm (zero AI)."""
    flags = await build_risk_flags(firm_id, session)
    counts = {
        "total": len(flags),
        "high": sum(1 for f in flags if f["severity"] == "high"),
        "medium": sum(1 for f in flags if f["severity"] == "medium"),
        "low": sum(1 for f in flags if f["severity"] == "low"),
    }
    return {"flags": flags, "counts": counts}


@router.get("/deadline-triage")
async def deadline_triage(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Risk-ranked upcoming/overdue deadlines with load-balanced staff suggestions (zero AI)."""
    return await build_deadline_triage(firm_id, session)


@router.get("/payment-recovery")
async def payment_recovery(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Aged outstanding receivables per client with a ready-to-send recovery message (zero AI)."""
    return await build_payment_recovery(firm_id, session)


@router.get("/reconciliation")
async def reconciliation(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Per-client GST sales↔purchase reconciliation with integrity flags (zero AI)."""
    return await build_reconciliation(firm_id, session)


@router.post("/reminder-suggestions/mark-sent")
async def mark_reminder_sent(
    body: MarkSentRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Record that the CA approved & sent a suggested reminder (advances the
    escalation stage for document chases). Payments are tracked via Billing."""
    if body.type == "document":
        cycle = await session.get(GSTFilingCycle, body.ref_id)
        if not cycle or cycle.firm_id != firm_id:
            raise HTTPException(status_code=404, detail="Cycle not found")
        cycle.reminder_count = (cycle.reminder_count or 0) + 1
        cycle.last_reminder_at = datetime.now(timezone.utc)
        if cycle.status == "pending_data":
            cycle.status = "data_requested"
        session.add(cycle)
        await session.commit()
    return {"status": "recorded"}
