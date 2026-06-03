"""Deterministic chatbot router — answers FAQs and data questions WITHOUT AI.

The `/ai/chat` endpoint calls `route_message` first. If it returns a hit, the
answer is served from a static FAQ knowledge base or a direct DB query at zero
token cost. Only genuinely open-ended / novel questions fall through to the AI
copilot. This is the main lever for cutting AI spend on repetitive queries.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.invoice import Invoice
from app.models.task import Task


@dataclass
class RouterHit:
    response: str          # markdown answer
    source: str            # "faq" | "data"


# ─────────────────────────────────────────────────────────────────────────────
# FAQ knowledge base — static, citeable, zero cost.
# Each entry: any-of `keywords` AND optional `all_of` must appear in the message.
# ─────────────────────────────────────────────────────────────────────────────

FAQ_ENTRIES: list[dict] = [
    {
        "id": "gst_late_fee",
        "keywords": ["late fee", "late fees", "penalty"],
        "all_of": ["gst"],
        "answer": (
            "**GST late fee (GSTR-3B / GSTR-1)**\n\n"
            "- ₹50 per day (₹25 CGST + ₹25 SGST) for returns with tax liability.\n"
            "- ₹20 per day (₹10 + ₹10) for **nil** returns.\n"
            "- Maximum capped by turnover slab (commonly ₹5,000 per return; lower caps for small taxpayers).\n"
            "- Interest u/s 50: **18% p.a.** on the net tax paid late.\n\n"
            "> Verify the current cap against the latest CBIC notification before advising."
        ),
    },
    {
        "id": "gstr9_late_fee",
        "keywords": ["late fee", "gstr-9", "gstr9", "annual return"],
        "all_of": ["gstr9"],
        "answer": (
            "**GSTR-9 (annual return) late fee**\n\n"
            "- ₹200 per day (₹100 CGST + ₹100 SGST), capped at a % of turnover (slab-based, "
            "reduced for turnover up to ₹5 Cr / ₹20 Cr).\n\n"
            "> Confirm the exact slab cap on the GST portal."
        ),
    },
    {
        "id": "tds_late_filing",
        "keywords": ["234e", "tds return", "tds late", "tds filing", "26q", "24q"],
        "all_of": [],
        "answer": (
            "**TDS late filing (Section 234E)**\n\n"
            "- Late filing fee: **₹200 per day** until the return is filed (cannot exceed the TDS amount).\n"
            "- Penalty u/s 271H: ₹10,000–₹1,00,000 for non-filing / incorrect filing.\n"
            "- Interest u/s 201(1A): **1% p.m.** (deduction default) / **1.5% p.m.** (deposit default)."
        ),
    },
    {
        "id": "tds_non_deposit",
        "keywords": ["271c", "tds not deposited", "tds penalty", "failure to deduct"],
        "all_of": [],
        "answer": (
            "**TDS penalty for non-deduction / non-payment**\n\n"
            "- Section 271C: penalty equal to the tax not deducted/paid.\n"
            "- Interest u/s 201(1A): 1% p.m. (not deducted) / 1.5% p.m. (deducted but not deposited).\n"
            "- Disallowance u/s 40(a)(ia): 30% of the expense if TDS not deducted/deposited."
        ),
    },
    {
        "id": "advance_tax",
        "keywords": ["advance tax", "instalment", "installment", "234c", "234b"],
        "all_of": [],
        "answer": (
            "**Advance tax instalments (non-corporate & corporate)**\n\n"
            "| Due date | Cumulative % payable |\n"
            "|---|---|\n"
            "| 15 Jun | 15% |\n"
            "| 15 Sep | 45% |\n"
            "| 15 Dec | 75% |\n"
            "| 15 Mar | 100% |\n\n"
            "Presumptive taxpayers (44AD/44ADA) pay 100% by **15 March**. "
            "Shortfall attracts interest u/s 234B/234C."
        ),
    },
    {
        "id": "audit_threshold",
        "keywords": ["audit", "44ab", "tax audit", "turnover limit", "audit limit", "audit threshold"],
        "all_of": [],
        "answer": (
            "**Tax audit threshold (Section 44AB)**\n\n"
            "- Business: turnover > **₹1 crore** (raised to **₹10 crore** if cash receipts & payments ≤ 5%).\n"
            "- Profession: gross receipts > **₹75 lakh** (FY24-25 onward; earlier ₹50 lakh).\n"
            "- Presumptive (44AD) opted out within 5 years → audit if income exceeds basic exemption.\n\n"
            "> Cash-transaction proportion drives the ₹1 Cr vs ₹10 Cr test."
        ),
    },
    {
        "id": "gst_due_dates",
        "keywords": ["due date", "when is", "deadline"],
        "all_of": ["gstr"],
        "answer": (
            "**Common GST due dates**\n\n"
            "- **GSTR-1**: 11th of next month (monthly); 13th of month after quarter (QRMP).\n"
            "- **GSTR-3B**: 20th of next month (monthly); 22nd/24th (QRMP, state-wise).\n"
            "- **GSTR-9 / 9C**: 31 December of the next financial year.\n"
            "- **CMP-08** (composition): 18th of month after quarter.\n\n"
            "> Ledgr tracks each client's actual dates on the Deadlines page."
        ),
    },
    {
        "id": "itr_due_dates",
        "keywords": ["itr", "income tax return", "income tax due"],
        "all_of": ["due"],
        "answer": (
            "**ITR due dates (AY)**\n\n"
            "- Individuals / non-audit: **31 July**.\n"
            "- Audit cases: **31 October** (audit report by 30 September).\n"
            "- Transfer pricing (Form 3CEB): **30 November**.\n"
            "- Belated / revised return: **31 December** of the AY."
        ),
    },
    {
        "id": "roc_due_dates",
        "keywords": ["roc", "mca", "aoc-4", "mgt-7", "annual filing", "annual return"],
        "all_of": ["roc"],
        "answer": (
            "**ROC annual filing (companies)**\n\n"
            "- **AOC-4** (financials): within 30 days of AGM (typically ~29 Oct).\n"
            "- **MGT-7 / 7A** (annual return): within 60 days of AGM (typically ~28 Nov).\n"
            "- **DIR-3 KYC**: 30 September.\n"
            "- LLP **Form 11**: 30 May; **Form 8**: 30 October."
        ),
    },
]


def _norm(msg: str) -> str:
    return " " + re.sub(r"[^a-z0-9\s\-]", " ", msg.lower()) + " "


def _match_faq(msg: str) -> str | None:
    n = _norm(msg)
    for entry in FAQ_ENTRIES:
        kw_hit = any(k in n for k in entry["keywords"])
        all_hit = all(a in n for a in entry.get("all_of", []))
        if kw_hit and all_hit:
            return entry["answer"]
    return None


# ─────────────────────────────────────────────────────────────────────────────
# Data intents — deterministic SQL over the firm's live data.
# ─────────────────────────────────────────────────────────────────────────────

async def _gst_due_soon(firm_id: UUID, session: AsyncSession, days: int = 7) -> str:
    today = date.today()
    end = today + timedelta(days=days)
    rows = (await session.execute(
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(
            ComplianceEvent.firm_id == firm_id,
            ComplianceEvent.kind.in_(["gstr1", "gstr3b", "gstr9"]),
            ComplianceEvent.due_date >= today,
            ComplianceEvent.due_date <= end,
            ComplianceEvent.status.not_in(["filed", "na"]),
        ).order_by(ComplianceEvent.due_date)
    )).all()
    if not rows:
        return f"✅ No GST returns are due in the next {days} days."
    lines = [f"| {cn} | {e.title} | {e.due_date:%d %b} | {e.status} |" for e, cn in rows]
    return (
        f"**GST returns due in the next {days} days** ({len(rows)})\n\n"
        "| Client | Return | Due | Status |\n|---|---|---|---|\n" + "\n".join(lines) +
        "\n\n> Verify due dates on the GST portal before filing."
    )


async def _overdue_summary(firm_id: UUID, session: AsyncSession) -> str:
    today = date.today()
    filings = (await session.execute(
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(
            ComplianceEvent.firm_id == firm_id,
            ComplianceEvent.due_date < today,
            ComplianceEvent.status.not_in(["filed", "na"]),
        ).order_by(ComplianceEvent.due_date)
    )).all()
    tasks_n = (await session.execute(
        select(func.count()).select_from(Task).where(
            Task.firm_id == firm_id, Task.due_date < today, Task.status != "done"
        )
    )).scalar() or 0
    if not filings and not tasks_n:
        return "✅ Nothing is overdue. You're all caught up."
    head = f"**Backlog: {len(filings)} overdue filing(s), {tasks_n} overdue task(s)**\n\n"
    if filings:
        top = filings[:10]
        lines = [f"| {cn} | {e.title} | {e.due_date:%d %b} | {(today - e.due_date).days}d |" for e, cn in top]
        head += "| Client | Filing | Due | Overdue |\n|---|---|---|---|\n" + "\n".join(lines)
        if len(filings) > 10:
            head += f"\n\n_…and {len(filings) - 10} more — see the Deadlines page._"
    return head


async def _docs_pending(firm_id: UUID, session: AsyncSession) -> str:
    n = (await session.execute(
        select(func.count()).select_from(Document).where(
            Document.firm_id == firm_id, Document.review_status == "pending"
        )
    )).scalar() or 0
    if not n:
        return "✅ No documents are waiting for review."
    return (
        f"**{n} document(s) pending review.**\n\n"
        "Open the **WhatsApp** review queue to accept or reject them."
    )


async def _revenue_this_month(firm_id: UUID, session: AsyncSession) -> str:
    today = date.today()
    month_start = today.replace(day=1)
    collected = float((await session.execute(
        select(func.coalesce(func.sum(Invoice.total), 0)).where(
            Invoice.firm_id == firm_id, Invoice.status == "paid", Invoice.paid_on >= month_start
        )
    )).scalar() or 0)
    unpaid = float((await session.execute(
        select(func.coalesce(func.sum(Invoice.total), 0)).where(
            Invoice.firm_id == firm_id, Invoice.status.in_(["draft", "sent"])
        )
    )).scalar() or 0)
    return (
        f"**This month**\n\n"
        f"- Collected: **₹{collected:,.0f}**\n"
        f"- Outstanding (unpaid): **₹{unpaid:,.0f}**\n\n"
        "See the **Billing** page for the invoice-level breakdown."
    )


async def _unpaid_invoices(firm_id: UUID, session: AsyncSession) -> str:
    rows = (await session.execute(
        select(Invoice, Client.name)
        .join(Client, Invoice.client_id == Client.id)
        .where(Invoice.firm_id == firm_id, Invoice.status.in_(["draft", "sent"]))
        .order_by(Invoice.due_on)
    )).all()
    if not rows:
        return "✅ No outstanding invoices — everything is paid."
    total = sum(float(inv.total) for inv, _ in rows)
    lines = [f"| {cn} | {inv.number} | ₹{float(inv.total):,.0f} | {inv.due_on or '—'} |" for inv, cn in rows[:12]]
    return (
        f"**{len(rows)} unpaid invoice(s) · ₹{total:,.0f} outstanding**\n\n"
        "| Client | Invoice | Amount | Due |\n|---|---|---|---|\n" + "\n".join(lines)
    )


async def _client_count(firm_id: UUID, session: AsyncSession) -> str:
    active = (await session.execute(
        select(func.count()).select_from(Client).where(
            Client.firm_id == firm_id, Client.status == "active",
            Client.is_archived == False, Client.deleted_at == None,  # noqa: E711,E712
        )
    )).scalar() or 0
    return f"You have **{active} active client(s)**. See the **Clients** page for the full list."


async def _client_status(firm_id: UUID, session: AsyncSession, name_fragment: str) -> str | None:
    client = (await session.execute(
        select(Client).where(
            Client.firm_id == firm_id, Client.name.ilike(f"%{name_fragment}%"),
            Client.is_archived == False,  # noqa: E712
        ).limit(1)
    )).scalar_one_or_none()
    if not client:
        return None
    today = date.today()
    pending = (await session.execute(
        select(ComplianceEvent).where(
            ComplianceEvent.client_id == client.id,
            ComplianceEvent.status.not_in(["filed", "na"]),
        ).order_by(ComplianceEvent.due_date)
    )).scalars().all()
    if not pending:
        return f"**{client.name}** has no pending filings. 🎉"
    lines = [
        f"- {e.title} — due {e.due_date:%d %b} "
        f"({'overdue ' + str((today - e.due_date).days) + 'd' if e.due_date < today else 'upcoming'})"
        for e in pending[:10]
    ]
    return f"**{client.name} — pending work** ({len(pending)})\n\n" + "\n".join(lines)


async def _match_data(firm_id: UUID, msg: str, session: AsyncSession) -> str | None:
    n = _norm(msg)

    # GST due soon
    if "gst" in n and any(w in n for w in ["due", "week", "7 day", "seven day", "upcoming", "this week"]):
        return await _gst_due_soon(firm_id, session)
    # Backlog / overdue
    if any(w in n for w in ["backlog", "overdue", "pending filing", "what is due", "what's due", "behind"]):
        return await _overdue_summary(firm_id, session)
    # Documents pending
    if ("document" in n or "doc " in n or "docs" in n) and any(w in n for w in ["pending", "review", "sent", "not sent", "waiting"]):
        return await _docs_pending(firm_id, session)
    # Revenue / collection
    if any(w in n for w in ["revenue", "collected", "collection", "earning", "income this month"]):
        return await _revenue_this_month(firm_id, session)
    # Unpaid invoices
    if any(w in n for w in ["unpaid", "outstanding", "receivable", "pending payment", "pending invoice", "who owes"]):
        return await _unpaid_invoices(firm_id, session)
    # Client count
    if any(w in n for w in ["how many client", "total client", "number of client", "active client", "client count"]):
        return await _client_count(firm_id, session)

    # Per-client status: "pending/status for <name>" — match against known clients.
    if any(w in n for w in ["pending", "status", "due", "work for"]):
        clients = (await session.execute(
            select(Client.name).where(
                Client.firm_id == firm_id, Client.is_archived == False,  # noqa: E712
            )
        )).scalars().all()
        for cname in clients:
            first = cname.split()[0].lower()
            if len(first) >= 3 and (f" {first}" in n or f" {cname.lower()} " in n):
                res = await _client_status(firm_id, session, cname)
                if res:
                    return res
    return None


async def route_message(firm_id: UUID, message: str, session: AsyncSession) -> RouterHit | None:
    """Try to answer deterministically. Returns None to signal AI escalation."""
    # FAQ first (cheap string match), then live data.
    faq = _match_faq(message)
    if faq:
        return RouterHit(response=faq, source="faq")
    data = await _match_data(firm_id, message, session)
    if data:
        return RouterHit(response=data, source="data")
    return None
