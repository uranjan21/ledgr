"""Reminder agent — proactively detects who needs chasing and drafts the message.

Fully deterministic: it scans the firm's live data, decides the right escalation
stage, picks the matching template, and renders a ready-to-send message. Zero AI
tokens. The CA reviews and one-click approves (opens WhatsApp). Nothing is sent
automatically.
"""
from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.firm import Firm
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice
from app.models.reminder_template import ReminderTemplate
from app.services.templates import (
    DEFAULT_TEMPLATES,
    build_context,
    ensure_default_templates,
    render_template,
)

_URGENCY_RANK = {"high": 0, "medium": 1, "low": 2}


def _stage_for_doc(reminder_count: int) -> tuple[str, str, str]:
    """(template_category, urgency, human reason) from how many reminders already sent."""
    if reminder_count >= 2:
        return "doc_final", "high", f"Reminded {reminder_count}× — documents still not received"
    if reminder_count == 1:
        return "doc_followup", "medium", "One reminder sent — awaiting documents"
    return "doc_request", "low", "Documents not yet requested"


async def _template_body(firm_id: UUID, category: str, session: AsyncSession) -> str:
    """First active template for a category, else the seeded default body."""
    tpl = (await session.execute(
        select(ReminderTemplate).where(
            ReminderTemplate.firm_id == firm_id,
            ReminderTemplate.category == category,
            ReminderTemplate.is_active == True,  # noqa: E712
        ).limit(1)
    )).scalar_one_or_none()
    if tpl:
        return tpl.body_template
    for d in DEFAULT_TEMPLATES:
        if d["category"] == category:
            return d["body_template"]
    return "Hi {client_name}, a quick reminder regarding {return_type} for {period}. — {firm_name}"


async def build_reminder_suggestions(firm_id: UUID, session: AsyncSession, limit: int = 60) -> list[dict]:
    today = date.today()
    await ensure_default_templates(firm_id, session)
    firm = await session.get(Firm, firm_id)
    suggestions: list[dict] = []

    # 1) GST cycles still waiting on documents (not yet filed).
    cycle_rows = (await session.execute(
        select(GSTFilingCycle, Client)
        .join(Client, GSTFilingCycle.client_id == Client.id)
        .where(
            GSTFilingCycle.firm_id == firm_id,
            GSTFilingCycle.status != "filed",
            GSTFilingCycle.doc_status != "received",
            Client.is_archived == False,  # noqa: E712
        )
    )).all()
    for cycle, client in cycle_rows:
        category, urgency, reason = _stage_for_doc(cycle.reminder_count)
        body = await _template_body(firm_id, category, session)
        ctx = build_context(client=client, cycle=cycle, firm=firm)
        suggestions.append({
            "type": "document",
            "ref_id": str(cycle.id),
            "client_id": str(client.id),
            "client_name": client.name,
            "client_mobile": client.mobile or client.phone,
            "channel": "whatsapp",
            "stage": category,
            "urgency": urgency,
            "reason": reason,
            "context": f"{cycle.return_type or 'GST return'} · {cycle.period}",
            "message": render_template(body, ctx),
        })

    # 2) Unpaid invoices (overdue first).
    inv_rows = (await session.execute(
        select(Invoice, Client)
        .join(Client, Invoice.client_id == Client.id)
        .where(
            Invoice.firm_id == firm_id,
            Invoice.status.in_(["draft", "sent"]),
            Client.is_archived == False,  # noqa: E712
        )
    )).all()
    for inv, client in inv_rows:
        overdue = inv.due_on is not None and inv.due_on < today
        category = "payment_overdue" if overdue else "payment_due"
        urgency = "high" if overdue else "medium"
        days = (today - inv.due_on).days if (inv.due_on and overdue) else 0
        reason = f"Invoice {inv.number} {'overdue by ' + str(days) + 'd' if overdue else 'due'} · ₹{float(inv.total):,.0f}"
        body = await _template_body(firm_id, category, session)
        ctx = build_context(client=client, invoice=inv, firm=firm)
        suggestions.append({
            "type": "payment",
            "ref_id": str(inv.id),
            "client_id": str(client.id),
            "client_name": client.name,
            "client_mobile": client.mobile or client.phone,
            "channel": "whatsapp",
            "stage": category,
            "urgency": urgency,
            "reason": reason,
            "context": f"Invoice {inv.number}",
            "message": render_template(body, ctx),
        })

    suggestions.sort(key=lambda s: _URGENCY_RANK.get(s["urgency"], 3))
    return suggestions[:limit]
