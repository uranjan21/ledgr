"""
GST Filing Hub API
Manages GSTFilingCycle records — the central workflow tracker for GST filing.
"""
from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.client_message import ClientMessage
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice
from app.models.user import User
from app.models.communication_log import CommunicationLog
from app.models.timeline import TimelineEntry
from app.services.gsp.base import GSPSyncResult, to_govt_status
from app.models.cycle_document_link import CycleDocumentLink

router = APIRouter(prefix="/gst-filing", tags=["gst-filing"])


# ── Doc-status ↔ filing-status dependency ────────────────────────────────────
#
# A filing can only advance as far as the documents allow.
# doc_status rank: not_received(0) < partially_received(1) < received(2)
# Each filing status requires a minimum doc_status rank before it can be set.

_DOC_RANK: dict[str, int] = {
    "not_received":       0,
    "partially_received": 1,
    "received":           2,
}

# Minimum doc_status rank required to enter each filing status
_STATUS_MIN_DOC: dict[str, int] = {
    "pending_data":       0,   # doc may not exist yet — always OK
    "data_requested":     0,   # CA sent a reminder — still OK without docs
    "data_received":      1,   # client sent *something* → partially_received+
    "data_verified":      2,   # CA verified data → docs must be fully received
    "filing_in_progress": 2,   # filing on portal → docs must be fully received
    "filed":              2,   # filed → docs must be fully received
}

_DOC_LABEL: dict[int, str] = {
    1: "at least partially received",
    2: "fully received",
}


def _require_doc_for_status(filing_status: str, doc_status: str) -> None:
    """Raise HTTP 422 if doc_status doesn't meet the minimum for filing_status."""
    min_rank  = _STATUS_MIN_DOC.get(filing_status, 0)
    have_rank = _DOC_RANK.get(doc_status, 0)
    if have_rank < min_rank:
        needed = _DOC_LABEL.get(min_rank, "received")
        raise HTTPException(
            status_code=422,
            detail=(
                f"Cannot set filing status to '{filing_status}': "
                f"documents must be {needed} first "
                f"(current doc status: '{doc_status}')."
            ),
        )


# Phase-aware allowed filing statuses per doc status — the *upper* bound that
# hides document-collection statuses once the documents are fully received.
_ALLOWED_FILING_BY_DOC: dict[str, list[str]] = {
    "not_received":       ["pending_data", "data_requested"],
    "partially_received": ["pending_data", "data_requested", "data_received"],
    "received":           ["data_verified", "filing_in_progress", "filed"],
}


def _reconcile_filing_status(new_doc: str, current_status: str) -> str:
    """Snap filing status to a value consistent with the new doc status.
    'filed' is terminal and never auto-changed."""
    if current_status == "filed":
        return "filed"
    allowed = _ALLOWED_FILING_BY_DOC.get(new_doc, [])
    if current_status in allowed:
        return current_status
    if new_doc == "received":
        return "data_verified"
    if new_doc == "partially_received":
        return "data_received"
    return "data_requested"


# ── Source-of-Truth sync: Filing Hub owns GST filing status ───────────────────
#
# The Deadlines/Compliance calendar (ComplianceEvent) is a *read-only mirror* of
# GST return status. Filing Hub (GSTFilingCycle) is the single source of truth.
# When a cycle is filed, flip the matching calendar event(s) to 'filed' so the two
# never contradict. Matching key = client_id + GST kind + a period label derived
# from cycle.period (calendar events store human labels like "Jan 2026"/"FY 2025-26",
# while cycles store machine periods like "2026-01"/"2026-Q1"/"2025-26").

_GST_EVENT_KINDS = ("gstr1", "gstr3b", "gstr9")

_FY_QUARTER_MONTHS: dict[str, list[int]] = {
    "Q1": [4, 5, 6], "Q2": [7, 8, 9], "Q3": [10, 11, 12], "Q4": [1, 2, 3],
}


def _period_to_labels(period: str) -> list[str]:
    """Map a cycle.period to the ComplianceEvent.period_label(s) it corresponds to.

    monthly   "2026-01"  -> ["Jan 2026"]
    quarterly "2026-Q1"  -> the quarter's month labels (best-effort, QRMP filers)
    annually  "2025-26"  -> ["FY 2025-26"]
    """
    p = period.strip()
    # Quarterly: "2026-Q1"
    if "Q" in p.upper():
        try:
            year_s, q = p.upper().split("-Q")
            year = int(year_s)
            labels: list[str] = []
            for m in _FY_QUARTER_MONTHS.get(f"Q{q}", []):
                # Q4 (Jan-Mar) falls in the next calendar year of an FY-labelled quarter.
                cal_year = year + 1 if q == "4" else year
                labels.append(date(cal_year, m, 1).strftime("%b %Y"))
            return labels
        except (ValueError, KeyError):
            return []
    if "-" not in p:
        return []
    left, right = p.split("-", 1)
    if not (left.isdigit() and right.isdigit()):
        return []
    # Monthly "2026-01" (right is a real month 1-12) vs annual FY "2025-26" (right isn't).
    month = int(right)
    if len(left) == 4 and 1 <= month <= 12 and len(right) == 2 and right != "00":
        return [date(int(left), month, 1).strftime("%b %Y")]
    if len(left) == 4 and len(right) == 2:
        return [f"FY {left}-{right}"]
    return []


async def _sync_compliance_event(cycle: GSTFilingCycle, session: AsyncSession) -> None:
    """Mark matching GST calendar event(s) as filed. Idempotent; no-op if none match."""
    labels = _period_to_labels(cycle.period)
    if not labels:
        return
    filed_on = (cycle.filed_at or datetime.now(timezone.utc)).date()
    q = select(ComplianceEvent).where(
        ComplianceEvent.firm_id == cycle.firm_id,
        ComplianceEvent.client_id == cycle.client_id,
        ComplianceEvent.kind.in_(_GST_EVENT_KINDS),
        ComplianceEvent.period_label.in_(labels),
    )
    for event in (await session.execute(q)).scalars().all():
        if event.status != "filed":
            event.status = "filed"
            event.filed_on = filed_on
            session.add(event)


async def _mirror_sync_status_to_compliance_event(
    cycle: GSTFilingCycle, result: GSPSyncResult, session: AsyncSession
) -> None:
    """Mirror the GSP adapter's sync result onto the matching calendar event(s),
    on every sync attempt (not just the filed transition — see _sync_compliance_event
    above), so /compliance shows live, accurate govt-sync info for GST rows too.
    The workflow status itself (filed/doc_status/etc.) is still owned by
    GSTFilingCycle; this only mirrors sync freshness onto the read-only calendar.
    """
    labels = _period_to_labels(cycle.period)
    if not labels:
        return
    q = select(ComplianceEvent).where(
        ComplianceEvent.firm_id == cycle.firm_id,
        ComplianceEvent.client_id == cycle.client_id,
        ComplianceEvent.kind.in_(_GST_EVENT_KINDS),
        ComplianceEvent.period_label.in_(labels),
    )
    for event in (await session.execute(q)).scalars().all():
        event.govt_sync_status = to_govt_status(result)
        event.govt_sync_message = result.error
        event.last_synced_at = cycle.last_synced_at
        session.add(event)


async def recompute_doc_status(cycle: GSTFilingCycle, session: AsyncSession) -> None:
    """Derive cycle.doc_status from the client's GST document checklist.

    Document status is OWNED by the Documents page (DocumentChecklist); the
    Filing Hub only reads it, so the chip shown on the Filing page and the
    checklist shown on the Documents page can never drift. Derivation rule
    lives in services.checklist_sync.checklist_doc_state:

      all applicable gst items received -> received
      some received                     -> partially_received
      none received                     -> not_received
      no gst checklist configured       -> received (docs never block filing)
    """
    if cycle.status == "filed":
        return
    # Local import: checklist_sync imports this module (function-level) too.
    from app.models.document_checklist import DocumentChecklist
    from app.services.checklist_sync import checklist_doc_state

    items = (await session.execute(
        select(DocumentChecklist).where(
            DocumentChecklist.firm_id == cycle.firm_id,
            DocumentChecklist.client_id == cycle.client_id,
            DocumentChecklist.service_type == "gst",
        )
    )).scalars().all()
    new_status = checklist_doc_state(items)

    if new_status != cycle.doc_status:
        prev_status = cycle.status
        cycle.doc_status = new_status
        cycle.status = _reconcile_filing_status(new_status, cycle.status)
        cycle.updated_at = datetime.now(timezone.utc)
        session.add(cycle)

        # Filing-readiness agent: when the last document lands and the cycle
        # crosses into "ready to file" (data_verified), drop a timeline note so
        # the assignee knows it can be filed — without anyone manually checking.
        became_ready = (
            new_status == "received"
            and len(items) > 0  # a real checklist completed (not "none configured")
            and prev_status not in ("data_verified", "filing_in_progress", "filed")
            and cycle.status == "data_verified"
        )
        if became_ready:
            session.add(TimelineEntry(
                firm_id=cycle.firm_id,
                client_id=cycle.client_id,
                entry_type="filing_ready",
                ref_id=cycle.id,
                summary=f"All documents received — {cycle.return_type or 'GST return'} for {cycle.period} is ready to file.",
            ))


async def recompute_cycles_for_document(document_id: UUID, session: AsyncSession) -> None:
    """Re-derive doc_status for every filing cycle this document is linked to.

    Called when a document's review status changes (accept/reject) so Filing Hub
    period-readiness stays in sync with the Documents page. Caller commits.
    """
    cycle_ids = (
        await session.execute(
            select(CycleDocumentLink.cycle_id).where(
                CycleDocumentLink.document_id == document_id
            )
        )
    ).scalars().all()
    for cid in cycle_ids:
        cycle = await session.get(GSTFilingCycle, cid)
        if cycle:
            await recompute_doc_status(cycle, session)


# ── Schemas ───────────────────────────────────────────────────────────────────

class CycleRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    client_name: str | None
    client_mobile: str | None
    client_priority: str
    period: str
    frequency: str
    return_type: str | None
    status: str
    doc_status: str
    docs_received_count: int = 0
    docs_required_count: int = 0
    doc_notes: str | None
    reminder_count: int
    last_reminder_at: datetime | None
    assigned_to: UUID | None
    portal_opened_at: datetime | None
    filed_at: datetime | None
    acknowledgement_number: str | None
    last_synced_at: datetime | None
    last_sync_status: str | None
    last_sync_error: str | None
    created_at: datetime
    updated_at: datetime
    # Populated when filing auto-creates an invoice
    auto_invoice_id: UUID | None = None
    auto_invoice_number: str | None = None
    auto_invoice_total: float | None = None


class CycleUpdate(BaseModel):
    status: str | None = None
    doc_status: str | None = None
    doc_notes: str | None = None
    return_type: str | None = None
    assigned_to: UUID | None = None
    acknowledgement_number: str | None = None


class GenerateCyclesRequest(BaseModel):
    period: str          # "2026-01" / "2026-Q1" / "2025-26"
    frequency: str       # monthly / quarterly / annually
    return_type: str | None = None


class BulkReminderRequest(BaseModel):
    cycle_ids: list[UUID]
    channel: str = "whatsapp"   # whatsapp / email
    message_template: str


class BulkReminderResponse(BaseModel):
    updated: int
    contacts: list[dict]   # [{client_name, mobile, message}]


class ConfirmationEmailUpdate(BaseModel):
    confirmation_email_received_at: datetime | None = None
    acknowledgement_number: str | None = None


class ConsolidatedSummary(BaseModel):
    period: str
    frequency: str
    total: int
    pending_data: int
    data_requested: int
    data_received: int
    data_verified: int
    filing_in_progress: int
    filed: int


class CycleAssignment(BaseModel):
    assigned_to: UUID | None = None


class LinkDocumentRequest(BaseModel):
    document_id: UUID
    is_relevant: bool = True
    notes: str | None = None


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _enrich(cycle: GSTFilingCycle, session: AsyncSession) -> CycleRead:
    from app.models.document_checklist import DocumentChecklist
    client = await session.get(Client, cycle.client_id)
    # Compute doc progress for this cycle's client
    cl_items = (await session.execute(
        select(DocumentChecklist).where(
            DocumentChecklist.firm_id == cycle.firm_id,
            DocumentChecklist.client_id == cycle.client_id,
            DocumentChecklist.service_type == "gst",
            DocumentChecklist.status != "not_applicable",
        )
    )).scalars().all()
    received = sum(1 for i in cl_items if i.status == "received")
    return CycleRead(
        **cycle.model_dump(),
        client_name=client.name if client else None,
        client_mobile=client.mobile if client else None,
        client_priority=client.priority if client else "medium",
        docs_received_count=received,
        docs_required_count=len(cl_items),
    )


async def _auto_invoice_and_message(
    cycle: GSTFilingCycle,
    client: Client,
    firm_id: UUID,
    session: AsyncSession,
) -> Invoice | None:
    """
    Called when filing status → 'filed'.
    Auto-creates a draft invoice and a draft success message for the client.
    Returns the created invoice (or None if billing_amount not set).
    Idempotent: skips if an invoice for this cycle period already exists.
    """
    if not client.billing_amount or client.billing_amount <= 0:
        return None

    # Idempotency: check for existing invoice with same description this period
    period_desc = f"GST Filing – {cycle.period}"
    existing_q = select(Invoice).where(
        Invoice.firm_id == firm_id,
        Invoice.client_id == client.id,
    )
    existing_invoices = (await session.execute(existing_q)).scalars().all()
    for inv in existing_invoices:
        for item in inv.line_items:
            if item.get("description") == period_desc:
                return inv  # already created

    # Generate invoice number: INV-YYMM-NNN
    today = date.today()
    prefix = f"INV-{today.strftime('%y%m')}"
    count_q = select(func.count()).select_from(Invoice).where(
        Invoice.firm_id == firm_id,
        Invoice.number.startswith(prefix),
    )
    count = (await session.execute(count_q)).scalar() or 0
    inv_number = f"{prefix}-{count + 1:03d}"

    amount = float(client.billing_amount)
    gst_pct = 0.18
    gst_amt = round(amount * gst_pct, 2)
    total = round(amount + gst_amt, 2)
    due_on = today + timedelta(days=15)

    invoice = Invoice(
        firm_id=firm_id,
        client_id=client.id,
        number=inv_number,
        line_items=[{
            "description": period_desc,
            "quantity": 1,
            "rate": amount,
            "amount": amount,
        }],
        subtotal=amount,
        gst_amount=gst_amt,
        total=total,
        status="draft",
        issued_on=today,
        due_on=due_on,
    )
    session.add(invoice)
    await session.flush()  # get invoice.id

    # Draft success message for CA to review + send
    msg_body = (
        f"Dear {client.name},\n\n"
        f"Your GST return ({cycle.return_type or 'GSTR'}) for the period "
        f"{cycle.period} has been filed successfully.\n\n"
        f"Invoice: {inv_number}\n"
        f"Professional Fees: ₹{amount:,.2f}\n"
        f"GST (18%): ₹{gst_amt:,.2f}\n"
        f"Total: ₹{total:,.2f}\n"
        f"Due by: {due_on.strftime('%d %b %Y')}\n\n"
        f"Please arrange payment at your earliest convenience.\n\n"
        f"Thank you for your continued trust."
    )
    msg = ClientMessage(
        firm_id=firm_id,
        client_id=client.id,
        channel=client.preferred_communication_channel or "whatsapp",
        trigger="work_done",
        subject=f"GST Filing Complete – {cycle.period}",
        body=msg_body,
        status="draft",
        ai_generated=False,
        context_note=f"Auto-generated on filing completion. Invoice: {inv_number}",
    )
    session.add(msg)

    return invoice


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("", response_model=list[CycleRead])
async def list_cycles(
    period: str | None = None,
    frequency: str | None = None,
    status: str | None = None,
    priority: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    # JOIN Client in one query — avoids the N+1 that existed when _enrich()
    # was called inside a for-loop (one SELECT per cycle).
    q = (
        select(GSTFilingCycle, Client.name, Client.mobile, Client.priority)
        .join(Client, GSTFilingCycle.client_id == Client.id)
        .where(GSTFilingCycle.firm_id == firm_id)
    )
    if period:
        q = q.where(GSTFilingCycle.period == period)
    if frequency:
        q = q.where(GSTFilingCycle.frequency == frequency)
    if status:
        q = q.where(GSTFilingCycle.status == status)
    if priority:
        q = q.where(Client.priority == priority)

    result = await session.execute(q)
    rows = result.all()

    # Batch-fetch GST checklist counts per client to show "X/Y received"
    from app.models.document_checklist import DocumentChecklist
    client_ids = {cycle.client_id for cycle, *_ in rows}
    cl_q = select(DocumentChecklist).where(
        DocumentChecklist.firm_id == firm_id,
        DocumentChecklist.client_id.in_(client_ids),
        DocumentChecklist.service_type == "gst",
        DocumentChecklist.status != "not_applicable",
    )
    cl_items = (await session.execute(cl_q)).scalars().all()
    # Group by client_id: {client_id: (received, total)}
    cl_counts: dict[str, tuple[int, int]] = {}
    for item in cl_items:
        key = str(item.client_id)
        prev = cl_counts.get(key, (0, 0))
        rcv = prev[0] + (1 if item.status == "received" else 0)
        cl_counts[key] = (rcv, prev[1] + 1)

    enriched = [
        CycleRead(
            **cycle.model_dump(),
            client_name=client_name,
            client_mobile=client_mobile,
            client_priority=client_priority or "medium",
            docs_received_count=cl_counts.get(str(cycle.client_id), (0, 0))[0],
            docs_required_count=cl_counts.get(str(cycle.client_id), (0, 0))[1],
        )
        for cycle, client_name, client_mobile, client_priority in rows
    ]

    priority_order = {"high": 0, "medium": 1, "low": 2}
    enriched.sort(key=lambda x: (priority_order.get(x.client_priority, 1), x.client_name or ""))
    return enriched


@router.post("/generate", response_model=list[CycleRead])
async def generate_cycles(
    body: GenerateCyclesRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """
    Auto-generate GSTFilingCycle rows for all clients matching the given
    frequency (only those with gst_applicable + matching gst_frequency).
    Idempotent — skips if cycle already exists for that client+period.
    """
    from app.models.document_checklist import DocumentChecklist
    from app.services.checklist_sync import checklist_doc_state

    # 1. Find all eligible clients
    client_q = select(Client).where(
        Client.firm_id == firm_id,
        Client.is_archived == False,
        Client.deleted_at == None,
        Client.gst_frequency == body.frequency,
    )
    result = await session.execute(client_q)
    clients = result.scalars().all()

    if not clients:
        return []

    client_ids = [c.id for c in clients]

    # 2. Batch fetch existing cycles for the period
    existing_q = select(GSTFilingCycle).where(
        GSTFilingCycle.client_id.in_(client_ids),
        GSTFilingCycle.period == body.period,
    )
    existing_cycles = (await session.execute(existing_q)).scalars().all()
    existing_by_client = {c.client_id: c for c in existing_cycles}

    # 3. Batch fetch DocumentChecklists
    cl_items_all = (await session.execute(
        select(DocumentChecklist).where(
            DocumentChecklist.firm_id == firm_id,
            DocumentChecklist.client_id.in_(client_ids),
            DocumentChecklist.service_type == "gst",
        )
    )).scalars().all()
    
    items_by_client = {}
    for item in cl_items_all:
        items_by_client.setdefault(item.client_id, []).append(item)

    created = []
    to_flush = []

    for client in clients:
        items_all = items_by_client.get(client.id, [])
        items_applicable = [i for i in items_all if i.status != "not_applicable"]
        received = sum(1 for i in items_applicable if i.status == "received")

        # Check if cycle already exists
        existing = existing_by_client.get(client.id)
        if existing:
            created.append(CycleRead(
                **existing.model_dump(),
                client_name=client.name,
                client_mobile=client.mobile,
                client_priority=client.priority,
                docs_received_count=received,
                docs_required_count=len(items_applicable),
            ))
            continue

        cycle = GSTFilingCycle(
            firm_id=firm_id,
            client_id=client.id,
            period=body.period,
            frequency=body.frequency,
            return_type=body.return_type,
            status="pending_data",
            doc_status="not_received",
        )
        
        # Inline recompute_doc_status
        new_status = checklist_doc_state(items_all)
        if new_status != cycle.doc_status:
            cycle.doc_status = new_status
            cycle.status = _reconcile_filing_status(new_status, cycle.status)
            
            became_ready = (
                new_status == "received"
                and len(items_all) > 0
                and cycle.status == "data_verified"
            )
            if became_ready:
                session.add(TimelineEntry(
                    firm_id=firm_id,
                    client_id=client.id,
                    entry_type="filing_ready",
                    ref_id=cycle.id, # Note: cycle.id is None before flush, will be updated automatically
                    summary=f"All documents received — {cycle.return_type or 'GST return'} for {cycle.period} is ready to file.",
                ))
        
        session.add(cycle)
        to_flush.append((client, cycle, received, len(items_applicable)))

    await session.flush()
    
    for client, cycle, received, required in to_flush:
        created.append(CycleRead(
            **cycle.model_dump(),
            client_name=client.name,
            client_mobile=client.mobile,
            client_priority=client.priority,
            docs_received_count=received,
            docs_required_count=required,
        ))

    await session.commit()
    return created


@router.patch("/{cycle_id}", response_model=CycleRead)
async def update_cycle(
    cycle_id: UUID,
    body: CycleUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    # Gate: filing status can only advance as far as doc_status allows.
    # Use the *incoming* doc_status if also being updated in this request.
    if body.status is not None:
        effective_doc = body.doc_status if body.doc_status is not None else cycle.doc_status
        _require_doc_for_status(body.status, effective_doc)

    if body.assigned_to:
        assignee = await session.get(User, body.assigned_to)
        if not assignee or assignee.firm_id != firm_id:
            raise HTTPException(status_code=400, detail="Assignee is not a member of this firm")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(cycle, field, value)

    # If doc status changed without an explicit filing status, reconcile the
    # filing status so the two columns never contradict each other (e.g. docs
    # received → jump to 'Ready to File', not stuck on 'Pending Data').
    if body.doc_status is not None and body.status is None:
        cycle.status = _reconcile_filing_status(cycle.doc_status, cycle.status)

    # Auto-set timestamps when status changes
    if body.status == "filing_in_progress" and not cycle.portal_opened_at:
        cycle.portal_opened_at = datetime.now(timezone.utc)

    auto_invoice: Invoice | None = None
    if body.status == "filed" and not cycle.filed_at:
        cycle.filed_at = datetime.now(timezone.utc)
        client = await session.get(Client, cycle.client_id)
        if client:
            auto_invoice = await _auto_invoice_and_message(cycle, client, firm_id, session)
        # SSOT: Filing Hub owns filing status — mirror it onto the deadline calendar.
        await _sync_compliance_event(cycle, session)

    cycle.updated_at = datetime.now(timezone.utc)
    session.add(cycle)
    await session.commit()
    await session.refresh(cycle)
    enriched = await _enrich(cycle, session)
    if auto_invoice:
        enriched.auto_invoice_id = auto_invoice.id
        enriched.auto_invoice_number = auto_invoice.number
        enriched.auto_invoice_total = auto_invoice.total
    return enriched


@router.post("/{cycle_id}/open-portal", response_model=CycleRead)
async def open_gst_portal(
    cycle_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """
    Called when CA clicks 'Open GST Portal'. Marks status as filing_in_progress
    and records the timestamp. Returns the updated cycle.
    """
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    _require_doc_for_status("filing_in_progress", cycle.doc_status)

    cycle.status = "filing_in_progress"
    cycle.portal_opened_at = datetime.now(timezone.utc)
    cycle.updated_at = datetime.now(timezone.utc)
    session.add(cycle)
    await session.commit()
    await session.refresh(cycle)
    return await _enrich(cycle, session)


@router.post("/{cycle_id}/sync", response_model=CycleRead)
async def sync_cycle_status(
    cycle_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Manually trigger a GSP status check for one cycle (same logic the nightly job runs)."""
    from app.services.gst_sync import sync_cycle

    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")
    client = await session.get(Client, cycle.client_id)
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    await sync_cycle(cycle, client, firm_id, session)
    await session.commit()
    await session.refresh(cycle)
    return await _enrich(cycle, session)


@router.post("/bulk-reminder", response_model=BulkReminderResponse)
async def bulk_reminder(
    body: BulkReminderRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """
    Marks selected cycles as 'data_requested' and returns the personalized
    messages for each client so the CA can send them via WhatsApp.
    """
    contacts = []
    updated = 0

    # Batch-fetch cycles + clients (2 queries) instead of 2 per id (N+1).
    cyc_res = await session.execute(
        select(GSTFilingCycle).where(
            GSTFilingCycle.id.in_(body.cycle_ids),
            GSTFilingCycle.firm_id == firm_id,
        )
    )
    cycles_by_id = {c.id: c for c in cyc_res.scalars().all()}
    client_ids = {c.client_id for c in cycles_by_id.values()}
    clients_by_id: dict = {}
    if client_ids:
        cli_res = await session.execute(select(Client).where(Client.id.in_(client_ids)))
        clients_by_id = {cl.id: cl for cl in cli_res.scalars().all()}

    for cycle_id in body.cycle_ids:
        cycle = cycles_by_id.get(cycle_id)
        if not cycle:
            continue

        client = clients_by_id.get(cycle.client_id)
        if not client:
            continue

        # Personalise the message
        msg = (
            body.message_template
            .replace("{client_name}", client.name)
            .replace("{period}", cycle.period)
            .replace("{return_type}", cycle.return_type or "GST return")
            .replace("{frequency}", cycle.frequency)
        )

        contacts.append({
            "client_name": client.name,
            "mobile": client.mobile or client.phone or "",
            "message": msg,
            "cycle_id": str(cycle.id),
        })

        # Advance status if still at pending_data
        if cycle.status == "pending_data":
            cycle.status = "data_requested"
        cycle.reminder_count += 1
        cycle.last_reminder_at = datetime.now(timezone.utc)
        cycle.updated_at = datetime.now(timezone.utc)
        session.add(cycle)
        updated += 1

    await session.commit()
    return BulkReminderResponse(updated=updated, contacts=contacts)


@router.get("/summary", response_model=dict)
async def filing_summary(
    period: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Consolidated stats for the filing hub header."""
    q = select(GSTFilingCycle).where(GSTFilingCycle.firm_id == firm_id)
    if period:
        q = q.where(GSTFilingCycle.period == period)

    result = await session.execute(q)
    cycles = result.scalars().all()

    total = len(cycles)
    by_status: dict[str, int] = {}
    for c in cycles:
        by_status[c.status] = by_status.get(c.status, 0) + 1

    return {
        "total": total,
        "pending_data": by_status.get("pending_data", 0),
        "data_requested": by_status.get("data_requested", 0),
        "data_received": by_status.get("data_received", 0),
        "data_verified": by_status.get("data_verified", 0),
        "filing_in_progress": by_status.get("filing_in_progress", 0),
        "filed": by_status.get("filed", 0),
    }


@router.post("/{cycle_id}/confirm-email", response_model=CycleRead)
async def confirm_email_received(
    cycle_id: UUID,
    body: ConfirmationEmailUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Mark confirmation email received and auto-complete filing."""
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    # Confirming email implicitly sets status → filed; enforce doc gate
    if body.confirmation_email_received_at:
        _require_doc_for_status("filed", cycle.doc_status)

    cycle.confirmation_email_received_at = body.confirmation_email_received_at
    if body.acknowledgement_number:
        cycle.acknowledgement_number = body.acknowledgement_number
    auto_invoice: Invoice | None = None
    if body.confirmation_email_received_at:
        was_already_filed = cycle.status == "filed"
        cycle.status = "filed"
        if not cycle.filed_at:
            cycle.filed_at = datetime.now(timezone.utc)
        if not was_already_filed:
            client = await session.get(Client, cycle.client_id)
            if client:
                auto_invoice = await _auto_invoice_and_message(cycle, client, firm_id, session)
            await _sync_compliance_event(cycle, session)

    cycle.updated_at = datetime.now(timezone.utc)
    session.add(cycle)
    await session.commit()
    await session.refresh(cycle)
    enriched = await _enrich(cycle, session)
    if auto_invoice:
        enriched.auto_invoice_id = auto_invoice.id
        enriched.auto_invoice_number = auto_invoice.number
        enriched.auto_invoice_total = auto_invoice.total
    return enriched


@router.get("/summary/consolidated", response_model=list[ConsolidatedSummary])
async def consolidated_summary(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Get consolidated summary grouped by period and frequency."""
    q = select(GSTFilingCycle).where(GSTFilingCycle.firm_id == firm_id)
    result = await session.execute(q)
    cycles = result.scalars().all()

    # Group by period+frequency
    groups: dict[tuple[str, str], list[GSTFilingCycle]] = {}
    for cycle in cycles:
        key = (cycle.period, cycle.frequency)
        if key not in groups:
            groups[key] = []
        groups[key].append(cycle)

    summaries = []
    for (period, freq), group in groups.items():
        by_status = {}
        for c in group:
            by_status[c.status] = by_status.get(c.status, 0) + 1

        summaries.append(ConsolidatedSummary(
            period=period,
            frequency=freq,
            total=len(group),
            pending_data=by_status.get("pending_data", 0),
            data_requested=by_status.get("data_requested", 0),
            data_received=by_status.get("data_received", 0),
            data_verified=by_status.get("data_verified", 0),
            filing_in_progress=by_status.get("filing_in_progress", 0),
            filed=by_status.get("filed", 0),
        ))

    return summaries


@router.patch("/{cycle_id}/assign", response_model=CycleRead)
async def assign_filing(
    cycle_id: UUID,
    body: CycleAssignment,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Assign filing task to staff member."""
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    if body.assigned_to:
        assignee = await session.get(User, body.assigned_to)
        if not assignee or assignee.firm_id != firm_id:
            raise HTTPException(status_code=400, detail="Assignee is not a member of this firm")

    cycle.assigned_to = body.assigned_to
    cycle.updated_at = datetime.now(timezone.utc)
    session.add(cycle)
    await session.commit()
    await session.refresh(cycle)
    return await _enrich(cycle, session)


@router.post("/{cycle_id}/link-document", response_model=dict)
async def link_document(
    cycle_id: UUID,
    body: LinkDocumentRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """Link a document to filing cycle."""
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    # Verify the document belongs to the caller's firm before linking — prevents
    # referencing another firm's document into this cycle (cross-tenant ref).
    doc = await session.get(Document, body.document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    link = CycleDocumentLink(
        firm_id=firm_id,
        cycle_id=cycle_id,
        document_id=body.document_id,
        is_relevant=body.is_relevant,
        notes=body.notes,
    )
    session.add(link)
    await session.flush()

    # Auto-derive period readiness from the linked documents (SSOT = Documents review).
    await recompute_doc_status(cycle, session)
    await session.commit()
    return {"status": "linked"}


@router.get("/escalation-pending", response_model=list[CycleRead])
async def get_escalation_pending(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Get cycles with 2+ reminders but no response."""
    q = select(GSTFilingCycle).where(
        GSTFilingCycle.firm_id == firm_id,
        GSTFilingCycle.reminder_count >= 2,
        GSTFilingCycle.status != "filed"
    )
    result = await session.execute(q)
    cycles = result.scalars().all()

    # Filter: check if any message has response_received=True
    escalation_pending = []
    for cycle in cycles:
        logs_q = select(CommunicationLog).where(
            CommunicationLog.cycle_id == cycle.id,
            CommunicationLog.response_received == True
        )
        logs = (await session.execute(logs_q)).scalars().all()
        if not logs:  # No responses received
            escalation_pending.append(await _enrich(cycle, session))

    return escalation_pending
