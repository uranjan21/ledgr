"""Risk Watchdog agent — flags compliance & data-integrity risks across a firm.

Fully deterministic: it runs a fixed set of SQL/rule checks over the firm's live
data (compliance profiles, GST cycles, compliance events, invoices) and emits
prioritised risk flags. Zero AI tokens. The CA reviews the flags and acts.

Eight rules are implemented (see build_risk_flags). Data is fetched in bulk and
joined in Python to avoid N+1 query loops.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.compliance import ComplianceEvent, ComplianceProfile
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice

_SEVERITY_RANK = {"high": 0, "medium": 1, "low": 2}

# Compliance event kinds that gate GST document-overdue detection (rule 6).
_GST_EVENT_KINDS = ("gstr1", "gstr3b", "gstr9")
_DONE_EVENT_STATUSES = ("filed", "na")
_UNPAID_INVOICE_STATUSES = ("sent", "overdue")


def _missing(value: str | None) -> bool:
    """A field is 'missing' when None or empty/whitespace-only."""
    return value is None or not value.strip()


async def build_risk_flags(firm_id: UUID, session: AsyncSession, limit: int = 100) -> list[dict]:
    today = date.today()

    # --- Bulk fetch everything firm-scoped (Client involved → not archived). ---
    clients = (await session.execute(
        select(Client).where(
            Client.firm_id == firm_id,
            Client.is_archived == False,  # noqa: E712
        )
    )).scalars().all()
    client_by_id = {c.id: c for c in clients}
    client_ids = list(client_by_id.keys())

    profiles: list[ComplianceProfile] = []
    cycles: list[GSTFilingCycle] = []
    events: list[ComplianceEvent] = []
    invoices: list[Invoice] = []
    if client_ids:
        profiles = (await session.execute(
            select(ComplianceProfile).where(ComplianceProfile.client_id.in_(client_ids))
        )).scalars().all()
        cycles = (await session.execute(
            select(GSTFilingCycle).where(
                GSTFilingCycle.firm_id == firm_id,
                GSTFilingCycle.client_id.in_(client_ids),
            )
        )).scalars().all()
        events = (await session.execute(
            select(ComplianceEvent).where(
                ComplianceEvent.firm_id == firm_id,
                ComplianceEvent.client_id.in_(client_ids),
            )
        )).scalars().all()
        invoices = (await session.execute(
            select(Invoice).where(
                Invoice.firm_id == firm_id,
                Invoice.client_id.in_(client_ids),
            )
        )).scalars().all()

    profile_by_client: dict[UUID, ComplianceProfile] = {p.client_id: p for p in profiles}
    cycles_by_client: dict[UUID, list[GSTFilingCycle]] = defaultdict(list)
    for cyc in cycles:
        cycles_by_client[cyc.client_id].append(cyc)
    events_by_client: dict[UUID, list[ComplianceEvent]] = defaultdict(list)
    for ev in events:
        events_by_client[ev.client_id].append(ev)
    invoices_by_client: dict[UUID, list[Invoice]] = defaultdict(list)
    for inv in invoices:
        invoices_by_client[inv.client_id].append(inv)

    flags: list[dict] = []

    def _flag(severity: str, category: str, client: Client | None, title: str, detail: str) -> dict:
        return {
            "severity": severity,
            "category": category,
            "client_id": str(client.id) if client else None,
            "client_name": client.name if client else None,
            "title": title,
            "detail": detail,
        }

    # --- Per-client rules (1–6). ---
    for client in clients:
        profile = profile_by_client.get(client.id)
        client_cycles = cycles_by_client.get(client.id, [])

        gst_applicable = bool(profile and profile.gst_applicable)
        gstin_present = not _missing(client.gstin)

        # 1) [high] GST applicable but zero filing cycles ever.
        if gst_applicable and not client_cycles:
            flags.append(_flag(
                "high", "gst_no_filing", client,
                "GST applicable but no filing cycles",
                f"{client.name} is marked GST-applicable but has no GST filing cycle on record.",
            ))

        # 2) [medium] GSTIN present but no profile / GST not applicable.
        if gstin_present and (profile is None or not profile.gst_applicable):
            flags.append(_flag(
                "medium", "gstin_misconfig", client,
                "GSTIN present but GST not applicable",
                f"{client.name} has a GSTIN ({client.gstin}) but is not configured as GST-applicable.",
            ))

        # 3) [high] GST applicable but GSTIN missing.
        if gst_applicable and not gstin_present:
            flags.append(_flag(
                "high", "missing_gstin", client,
                "GST applicable but GSTIN missing",
                f"{client.name} is marked GST-applicable but has no GSTIN on file.",
            ))

        # 4) [medium] Active client with PAN missing.
        if client.status == "active" and _missing(client.pan):
            flags.append(_flag(
                "medium", "missing_pan", client,
                "Active client missing PAN",
                f"{client.name} is active but has no PAN on file.",
            ))

        # 5) [low] Audit applicable but ITR type missing.
        if profile and profile.audit_applicable and _missing(profile.itr_type):
            flags.append(_flag(
                "low", "audit_no_itr", client,
                "Audit applicable but ITR type not set",
                f"{client.name} requires audit but has no ITR type configured.",
            ))

        # 6) [high] GST cycle stuck waiting on docs with a matching overdue event.
        client_events = events_by_client.get(client.id, [])
        has_overdue_gst_event = any(
            ev.kind in _GST_EVENT_KINDS
            and ev.status not in _DONE_EVENT_STATUSES
            and ev.due_date < today
            for ev in client_events
        )
        if has_overdue_gst_event:
            for cyc in client_cycles:
                if cyc.status != "filed" and cyc.doc_status == "not_received":
                    flags.append(_flag(
                        "high", "overdue_docs", client,
                        "Overdue GST filing with documents not received",
                        f"{client.name}: cycle {cyc.return_type or 'GST'} {cyc.period} is "
                        f"{cyc.status} with documents not received, and a GST return is overdue.",
                    ))

    # --- 7) [medium] Duplicate invoice numbers within the firm. ---
    number_counts = Counter(inv.number for inv in invoices)
    invoices_by_number: dict[str, list[Invoice]] = defaultdict(list)
    for inv in invoices:
        invoices_by_number[inv.number].append(inv)
    for number, count in number_counts.items():
        if count > 1:
            names = sorted({
                client_by_id[inv.client_id].name
                for inv in invoices_by_number[number]
                if inv.client_id in client_by_id
            })
            names_str = ", ".join(names) if names else "unknown"
            flags.append(_flag(
                "medium", "duplicate_invoice", None,
                f"Duplicate invoice number {number}",
                f"Invoice number {number} appears {count} times across clients: {names_str}.",
            ))

    # --- 8) [medium] Chronic non-payers: ≥2 unpaid, past-due invoices. ---
    for client in clients:
        overdue_unpaid = [
            inv for inv in invoices_by_client.get(client.id, [])
            if inv.status in _UNPAID_INVOICE_STATUSES
            and inv.due_on is not None
            and inv.due_on < today
        ]
        if len(overdue_unpaid) >= 2:
            flags.append(_flag(
                "medium", "chronic_nonpayer", client,
                "Chronic non-payment",
                f"{client.name} has {len(overdue_unpaid)} unpaid invoices past their due date.",
            ))

    # Stable sort by severity rank (high < medium < low), then truncate.
    flags.sort(key=lambda f: _SEVERITY_RANK.get(f["severity"], 3))
    return flags[:limit]
