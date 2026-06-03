"""Payment Recovery agent — finds who owes money, ages the debt, and drafts the
right escalation message per client.

Fully deterministic: it bulk-fetches the firm's unpaid invoices + clients,
groups by client in Python (no N+1), ages each outstanding balance into standard
buckets, picks the matching escalation stage/template, and renders a ready-to-send
WhatsApp message. Zero AI tokens. The CA reviews and one-click sends; nothing goes
out automatically.
"""
from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.reminder_template import ReminderTemplate
from app.services.templates import (
    DEFAULT_TEMPLATES,
    build_context,
    render_template,
)

# Unpaid = everything except a settled ("paid") invoice.
_UNPAID_STATUSES = ("draft", "sent", "overdue")


def _bucket(oldest_due_days: int) -> str:
    if oldest_due_days <= 0:
        return "current"
    if oldest_due_days <= 30:
        return "0-30"
    if oldest_due_days <= 60:
        return "31-60"
    if oldest_due_days <= 90:
        return "61-90"
    return "90+"


def _stage(oldest_due_days: int) -> str:
    if oldest_due_days <= 0:
        return "due"
    if oldest_due_days <= 30:
        return "friendly"
    if oldest_due_days <= 60:
        return "firm"
    return "final"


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
    return "Hi {client_name}, a reminder about your outstanding amount of {amount}. — {firm_name}"


async def build_payment_recovery(firm_id: UUID, session: AsyncSession) -> dict:
    today = date.today()
    firm = await session.get(Firm, firm_id)

    # --- 1) Non-archived clients (firm-scoped) → dict by id. ---
    clients = (await session.execute(
        select(Client).where(
            Client.firm_id == firm_id,
            Client.is_archived == False,  # noqa: E712
        )
    )).scalars().all()
    client_by_id = {c.id: c for c in clients}

    # --- 2) All unpaid firm invoices (exclude "paid"). ---
    invoices = (await session.execute(
        select(Invoice).where(
            Invoice.firm_id == firm_id,
            Invoice.status.in_(_UNPAID_STATUSES),
        )
    )).scalars().all()

    # --- 3) Group by client (skip invoices whose client isn't active). ---
    by_client: dict[UUID, list[Invoice]] = {}
    for inv in invoices:
        if inv.client_id not in client_by_id:
            continue
        by_client.setdefault(inv.client_id, []).append(inv)

    # Template bodies are firm-constant — resolve both stages ONCE up front
    # (not per-client) to avoid an N+1 template lookup inside the loop.
    body_overdue = await _template_body(firm_id, "payment_overdue", session)
    body_due = await _template_body(firm_id, "payment_due", session)

    # --- 4) Build one item per client. ---
    items: list[dict] = []
    for client_id, invs in by_client.items():
        client = client_by_id[client_id]

        def _days_overdue(inv: Invoice) -> int:
            if inv.due_on and inv.due_on < today:
                return (today - inv.due_on).days
            return 0

        outstanding = sum(float(inv.total) for inv in invs)
        per_invoice = [(inv, _days_overdue(inv)) for inv in invs]
        oldest_due_days = max((d for _, d in per_invoice), default=0)
        overdue_count = sum(1 for _, d in per_invoice if d > 0)
        bucket = _bucket(oldest_due_days)
        stage = _stage(oldest_due_days)
        is_chronic = overdue_count >= 2

        # Most-overdue invoice drives {amount}/{due_date} in the message.
        most_overdue_inv = max(per_invoice, key=lambda p: p[1])[0]
        body = body_overdue if oldest_due_days > 0 else body_due
        ctx = build_context(client=client, invoice=most_overdue_inv, firm=firm)
        message = render_template(body, ctx)

        inv_dicts = sorted(
            (
                {
                    "number": inv.number,
                    "total": round(float(inv.total), 2),
                    "due_on": inv.due_on.isoformat() if inv.due_on else None,
                    "days_overdue": d,
                }
                for inv, d in per_invoice
            ),
            key=lambda x: x["days_overdue"],
            reverse=True,
        )

        items.append({
            "client_id": str(client.id),
            "client_name": client.name,
            "client_mobile": client.mobile or client.phone,
            "outstanding": round(float(outstanding), 2),
            "invoice_count": len(invs),
            "overdue_count": overdue_count,
            "oldest_due_days": oldest_due_days,
            "bucket": bucket,
            "stage": stage,
            "is_chronic": is_chronic,
            "invoices": inv_dicts,
            "message": message,
        })

    # --- 5) Sort by oldest_due_days DESC, then outstanding DESC. ---
    items.sort(key=lambda i: (-i["oldest_due_days"], -i["outstanding"]))

    # --- 6) Summary. ---
    buckets = {"current": 0.0, "0-30": 0.0, "31-60": 0.0, "61-90": 0.0, "90+": 0.0}
    for i in items:
        buckets[i["bucket"]] += i["outstanding"]
    buckets = {k: round(v, 2) for k, v in buckets.items()}

    summary = {
        "total_outstanding": round(sum(i["outstanding"] for i in items), 2),
        "overdue_outstanding": round(
            sum(i["outstanding"] for i in items if i["oldest_due_days"] > 0), 2
        ),
        "client_count": len(items),
        "chronic_count": sum(1 for i in items if i["is_chronic"]),
        "buckets": buckets,
    }

    return {"items": items, "summary": summary}
