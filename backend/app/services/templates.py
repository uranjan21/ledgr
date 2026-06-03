"""Reminder/communication template engine — deterministic, no AI cost.

A firm gets a seeded library of professional templates. Each template has
`{placeholder}` tokens that are filled from real client/cycle/invoice data at
send time. AI is only ever an optional "polish" step the CA opts into — routine
comms cost zero tokens.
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

# Categories the UI groups by / filters on per send context.
CATEGORIES = [
    "doc_request", "doc_followup", "doc_final",
    "filing_done", "payment_due", "payment_overdue",
    "onboarding", "greeting", "general",
]

# Seeded firm-default library. {placeholders} resolve via build_context().
DEFAULT_TEMPLATES: list[dict] = [
    {
        "name": "Document request — first",
        "category": "doc_request",
        "channel": "whatsapp",
        "body_template": (
            "Hi {client_name},\n\nHope you're well. This is a gentle reminder to share your "
            "{return_type} documents for {period}. Kindly send them at your convenience so we can "
            "file on time.\n\nThank you,\n{ca_name}\n{firm_name}"
        ),
    },
    {
        "name": "Document follow-up — second",
        "category": "doc_followup",
        "channel": "whatsapp",
        "body_template": (
            "Hi {client_name},\n\nA quick follow-up on your {return_type} documents for {period}. "
            "The due date is {due_date} and we'd like to avoid any last-minute rush. Please share them "
            "soon.\n\nRegards,\n{firm_name}"
        ),
    },
    {
        "name": "Document request — final notice",
        "category": "doc_final",
        "channel": "whatsapp",
        "body_template": (
            "Dear {client_name},\n\nDespite earlier reminders, we are yet to receive your {return_type} "
            "documents for {period}. The deadline is {due_date}. Late filing attracts penalties and "
            "interest. Please share the documents urgently or call us.\n\n{firm_name}"
        ),
    },
    {
        "name": "Detailed document checklist request",
        "category": "doc_request",
        "channel": "email",
        "body_template": (
            "Dear {client_name},\n\nWe are preparing your {frequency} {return_type} filing for {period}. "
            "Please share the required documents at your earliest so we can review and file before "
            "{due_date}.\n\nIf anything is unclear, feel free to reach out.\n\nWarm regards,\n{ca_name}\n{firm_name}"
        ),
    },
    {
        "name": "Filing completed confirmation",
        "category": "filing_done",
        "channel": "whatsapp",
        "body_template": (
            "Hi {client_name},\n\nGood news — your {return_type} for {period} has been filed successfully. "
            "The acknowledgement is on record with us. No action needed from your side.\n\nThank you for "
            "your cooperation.\n{firm_name}"
        ),
    },
    {
        "name": "Payment due reminder",
        "category": "payment_due",
        "channel": "whatsapp",
        "body_template": (
            "Hi {client_name},\n\nThis is a reminder for the pending professional fees of {amount} "
            "(due {due_date}). You can pay conveniently via UPI to {firm_name}. Kindly arrange at your "
            "earliest.\n\nThank you!"
        ),
    },
    {
        "name": "Payment overdue — firm follow-up",
        "category": "payment_overdue",
        "channel": "whatsapp",
        "body_template": (
            "Dear {client_name},\n\nOur records show an outstanding amount of {amount} which is now past "
            "its due date of {due_date}. We request you to clear it at the earliest. Please ignore this "
            "message if payment has already been made.\n\n{firm_name}"
        ),
    },
    {
        "name": "New client onboarding welcome",
        "category": "onboarding",
        "channel": "whatsapp",
        "body_template": (
            "Welcome aboard, {client_name}! 🎉\n\nWe're glad to be handling your compliance. We'll keep you "
            "posted on upcoming {return_type} deadlines and the documents we'll need from time to time. "
            "Feel free to reach out anytime.\n\nWarm regards,\n{ca_name}\n{firm_name}"
        ),
    },
    {
        "name": "Festival / season greeting",
        "category": "greeting",
        "channel": "whatsapp",
        "body_template": (
            "Dear {client_name},\n\nWishing you and your family joy and prosperity from all of us at "
            "{firm_name}. Thank you for your continued trust.\n\nWarm regards,\n{ca_name}"
        ),
    },
    {
        "name": "Generic professional reminder",
        "category": "general",
        "channel": "whatsapp",
        "body_template": (
            "Hi {client_name},\n\nA quick note regarding your {return_type} for {period}. Please get in "
            "touch if you have any questions.\n\nRegards,\n{firm_name}"
        ),
    },
]


def _fmt_inr(amount: float | None) -> str:
    if not amount:
        return "the pending amount"
    return f"₹{amount:,.0f}"


def _fmt_date(d) -> str:
    if not d:
        return "soon"
    if isinstance(d, str):
        return d
    return d.strftime("%d %b %Y")


def build_context(
    client: Client | None = None,
    cycle: GSTFilingCycle | None = None,
    invoice: Invoice | None = None,
    firm: Firm | None = None,
) -> dict[str, str]:
    """Assemble placeholder values from real records. Missing values get sane,
    non-empty fallbacks so a rendered message never shows a raw {token}."""
    ctx: dict[str, str] = {
        "client_name": client.name if client else "Client",
        "period": "the current period",
        "frequency": "",
        "return_type": "GST return",
        "amount": _fmt_inr(None),
        "due_date": "the due date",
        "firm_name": (firm.name if firm else "your CA firm"),
        "ca_name": (firm.ca_name if firm and firm.ca_name else (firm.name if firm else "Your CA")),
    }
    if cycle:
        ctx["period"] = cycle.period or ctx["period"]
        ctx["frequency"] = cycle.frequency or ""
        ctx["return_type"] = cycle.return_type or "GST return"
        if getattr(cycle, "due_date", None):
            ctx["due_date"] = _fmt_date(cycle.due_date)
    if invoice:
        ctx["amount"] = _fmt_inr(getattr(invoice, "total", None))
        if getattr(invoice, "due_on", None):
            ctx["due_date"] = _fmt_date(invoice.due_on)
        if getattr(invoice, "period_label", None):
            ctx["period"] = invoice.period_label
    return ctx


def render_template(body_template: str, context: dict[str, str]) -> str:
    """Fill {placeholders}. Unknown tokens are left blank rather than crashing."""
    out = body_template
    for key, val in context.items():
        out = out.replace("{" + key + "}", str(val))
    # Strip any stray unresolved tokens, then collapse the double spaces an empty
    # placeholder (e.g. blank {frequency}) leaves behind — without touching newlines.
    import re
    out = re.sub(r"\{[a-z_]+\}", "", out)
    out = re.sub(r"[ \t]{2,}", " ", out)
    out = re.sub(r" +([,.])", r"\1", out)  # no space before punctuation
    return out.strip()


async def ensure_default_templates(firm_id: UUID, session: AsyncSession) -> int:
    """Idempotently seed the firm's default template library. Returns how many
    were created. Safe to call repeatedly (e.g. lazily on first list)."""
    existing = await session.execute(
        select(ReminderTemplate.name).where(
            ReminderTemplate.firm_id == firm_id,
            ReminderTemplate.is_default == True,  # noqa: E712
        )
    )
    have = {n for n in existing.scalars().all()}
    created = 0
    for tpl in DEFAULT_TEMPLATES:
        if tpl["name"] in have:
            continue
        session.add(ReminderTemplate(
            firm_id=firm_id,
            name=tpl["name"],
            channel=tpl["channel"],
            category=tpl["category"],
            body_template=tpl["body_template"],
            is_default=True,
        ))
        created += 1
    if created:
        await session.commit()
    return created
