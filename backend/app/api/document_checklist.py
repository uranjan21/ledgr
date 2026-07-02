"""Document Collection Tracker — track required docs per client, bulk reminders."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.document import Document
from app.models.document_checklist import DocumentChecklist
from app.models.user import User

router = APIRouter(prefix="/document-checklist", tags=["document-checklist"])

# ── Default document types for Indian CA firms ──
DEFAULT_DOC_TYPES = [
    {"doc_type": "form_16", "label": "Form 16"},
    {"doc_type": "form_16a", "label": "Form 16A (TDS Certificate)"},
    {"doc_type": "bank_statement", "label": "Bank Statement"},
    {"doc_type": "pan_card", "label": "PAN Card Copy"},
    {"doc_type": "aadhaar_card", "label": "Aadhaar Card Copy"},
    {"doc_type": "gst_returns", "label": "GST Returns"},
    {"doc_type": "balance_sheet", "label": "Balance Sheet"},
    {"doc_type": "profit_loss", "label": "Profit & Loss Statement"},
    {"doc_type": "investment_proof", "label": "Investment Proofs (80C/80D)"},
    {"doc_type": "rent_receipt", "label": "Rent Receipts"},
    {"doc_type": "loan_statement", "label": "Loan Interest Certificate"},
    {"doc_type": "sale_deed", "label": "Sale/Purchase Deed"},
]


class ChecklistItemCreate(BaseModel):
    client_id: uuid.UUID
    doc_type: str
    label: str
    period: str | None = None
    notes: str | None = None


class ChecklistItemUpdate(BaseModel):
    status: str | None = None
    notes: str | None = None
    document_id: uuid.UUID | None = None
    received_date: str | None = None


class BulkGenerateRequest(BaseModel):
    period: str  # e.g. "FY 2025-26"
    doc_types: list[str] | None = None  # if None, use all defaults
    client_ids: list[uuid.UUID] | None = None  # if None, all active clients


class BulkReminderRequest(BaseModel):
    checklist_ids: list[uuid.UUID] | None = None  # if None, remind all pending
    message_template: str | None = None


class ChecklistItemRead(BaseModel):
    id: uuid.UUID
    firm_id: uuid.UUID
    client_id: uuid.UUID
    doc_type: str
    label: str
    service_type: str | None = None
    frequency: str | None = None
    required: bool = True
    is_custom: bool = False
    status: str
    period: str | None
    notes: str | None
    received_date: datetime | None
    document_id: uuid.UUID | None
    last_reminded_at: datetime | None
    created_at: datetime
    updated_at: datetime
    client_name: str | None = None
    client_email: str | None = None


@router.get("/templates")
async def get_service_templates():
    """Return all service document templates grouped by service → frequency."""
    from app.core.service_doc_templates import SERVICE_DOC_TEMPLATES
    return SERVICE_DOC_TEMPLATES


@router.get("/doc-types")
async def get_doc_types():
    """Return available document types."""
    return DEFAULT_DOC_TYPES


@router.get("", response_model=list[ChecklistItemRead])
async def list_checklist(
    period: str | None = None,
    status: str | None = None,
    client_id: uuid.UUID | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
):
    q = (
        select(DocumentChecklist, Client.name, Client.email)
        .join(Client, DocumentChecklist.client_id == Client.id)
        .where(DocumentChecklist.firm_id == firm_id)
    )
    if period:
        q = q.where(DocumentChecklist.period == period)
    if status and status != "all":
        q = q.where(DocumentChecklist.status == status)
    if client_id:
        q = q.where(DocumentChecklist.client_id == client_id)
    q = q.order_by(Client.name, DocumentChecklist.doc_type)
    result = await session.execute(q)
    items = []
    for row in result.all():
        item = row[0]
        d = item.model_dump()
        d["client_name"] = row[1]
        d["client_email"] = row[2]
        items.append(ChecklistItemRead(**d))
    return items


@router.post("/generate", response_model=list[ChecklistItemRead])
async def generate_checklist(
    body: BulkGenerateRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Generate checklist items for all/selected clients and doc types."""
    # Get clients
    cq = select(Client).where(Client.firm_id == firm_id, Client.status == "active")
    if body.client_ids:
        cq = cq.where(Client.id.in_(body.client_ids))
    result = await session.execute(cq)
    clients = result.scalars().all()

    # Doc types to generate
    doc_types = body.doc_types or [d["doc_type"] for d in DEFAULT_DOC_TYPES]
    type_labels = {d["doc_type"]: d["label"] for d in DEFAULT_DOC_TYPES}

    created = []
    for client in clients:
        # Check existing for this period
        existing_q = select(DocumentChecklist).where(
            DocumentChecklist.firm_id == firm_id,
            DocumentChecklist.client_id == client.id,
            DocumentChecklist.period == body.period,
        )
        existing_result = await session.execute(existing_q)
        existing_types = {e.doc_type for e in existing_result.scalars().all()}

        for dt in doc_types:
            if dt in existing_types:
                continue
            item = DocumentChecklist(
                firm_id=firm_id,
                client_id=client.id,
                doc_type=dt,
                label=type_labels.get(dt, dt.replace("_", " ").title()),
                period=body.period,
                status="pending",
            )
            session.add(item)
            created.append(item)

    await session.commit()
    # Re-fetch with client names
    if created:
        return await list_checklist(period=body.period, session=session, firm_id=firm_id)
    return []


@router.patch("/{item_id}", response_model=ChecklistItemRead)
async def update_checklist_item(
    item_id: uuid.UUID,
    body: ChecklistItemUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    item = await session.get(DocumentChecklist, item_id)
    if not item or item.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Checklist item not found")

    if body.status is not None:
        item.status = body.status
        if body.status == "received":
            item.received_date = datetime.now(timezone.utc)
    if body.notes is not None:
        item.notes = body.notes
    if body.document_id is not None:
        # Verify the document is in the caller's firm before attaching it.
        doc = await session.get(Document, body.document_id)
        if not doc or doc.firm_id != firm_id:
            raise HTTPException(status_code=404, detail="Document not found")
        item.document_id = body.document_id
    if body.received_date is not None:
        from dateutil.parser import parse
        item.received_date = parse(body.received_date)

    item.updated_at = datetime.now(timezone.utc)
    session.add(item)

    # The checklist owns document status — mirror readiness onto the client's
    # open GST filing cycles so the Filing Hub can never drift from this page.
    if body.status is not None:
        from app.services.checklist_sync import sync_gst_cycles_for_client
        await session.flush()
        await sync_gst_cycles_for_client(session, firm_id, item.client_id)

    await session.commit()
    await session.refresh(item)

    # Get client info
    client = await session.get(Client, item.client_id)
    d = item.model_dump()
    d["client_name"] = client.name if client else None
    d["client_email"] = client.email if client else None
    return ChecklistItemRead(**d)


@router.post("/bulk-remind")
async def bulk_remind(
    body: BulkReminderRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Mark pending items as 'reminded' and return summary of reminders sent."""
    q = (
        select(DocumentChecklist, Client.name, Client.email)
        .join(Client, DocumentChecklist.client_id == Client.id)
        .where(DocumentChecklist.firm_id == firm_id)
    )
    if body.checklist_ids:
        q = q.where(DocumentChecklist.id.in_(body.checklist_ids))
    else:
        q = q.where(DocumentChecklist.status.in_(["pending", "reminded"]))

    result = await session.execute(q)
    rows = result.all()

    # Group by client
    client_reminders: dict[str, dict] = {}
    updated_count = 0
    for row in rows:
        item = row[0]
        client_name = row[1]
        client_email = row[2]

        item.status = "reminded"
        item.last_reminded_at = datetime.now(timezone.utc)
        item.updated_at = datetime.now(timezone.utc)
        session.add(item)
        updated_count += 1

        cid = str(item.client_id)
        if cid not in client_reminders:
            client_reminders[cid] = {
                "client_name": client_name,
                "client_email": client_email,
                "documents": [],
            }
        client_reminders[cid]["documents"].append(item.label)

    await session.commit()
    return {
        "reminded_count": updated_count,
        "clients_notified": len(client_reminders),
        "details": list(client_reminders.values()),
    }


# ── Predefined document purpose map ──────────────────────────────────────────
DOC_PURPOSE: dict[str, str] = {
    "sales_register": "Required to compute outward GST liability in your return",
    "purchase_register": "Required to claim Input Tax Credit (ITC) in your return",
    "bank_statement": "Required for reconciliation and verifying transactions",
    "gst_portal_data": "Required for ITC reconciliation with portal data",
    "gstr2a": "Required for ITC reconciliation — auto-populated purchase data",
    "gstr2b": "Required for ITC reconciliation — auto-generated ITC statement",
    "e_way_bills": "Required for transport compliance verification",
    "credit_debit_notes": "Required for adjustments to taxable value",
    "debit_credit_notes": "Required for adjustments to taxable value",
    "hsn_summary": "Required for HSN-wise summary in GSTR-1",
    "tds_certificates": "Required for TDS credit claim",
    "form_16": "Required for salary income declaration in ITR",
    "form_16a": "Required for TDS certificate on non-salary income",
    "form_26as": "Required for tax credit reconciliation",
    "ais": "Required for annual information statement verification",
    "investment_proof": "Required for claiming deductions under Section 80C/80D",
    "rent_receipt": "Required for claiming HRA exemption",
    "loan_statement": "Required for interest deduction claims",
    "balance_sheet": "Required for financial statement preparation",
    "profit_loss": "Required for computing business income",
    "trial_balance": "Required for financial statement preparation",
}


def _doc_purpose(doc_type: str) -> str:
    """Return the purpose/reason for a document type."""
    key = doc_type.lower().replace(" ", "_").replace("-", "_")
    return DOC_PURPOSE.get(key, "Required for compliance filing")


class SendReminderRequest(BaseModel):
    client_id: uuid.UUID
    checklist_ids: list[uuid.UUID] | None = None  # None = all pending
    custom_message: str | None = None


class ConfirmReminderRequest(BaseModel):
    client_id: uuid.UUID
    message: str
    channel: str = "whatsapp"
    checklist_ids: list[uuid.UUID] | None = None


@router.post("/send-reminder")
async def send_reminder_preview(
    body: SendReminderRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Generate a detailed reminder message with pending documents and WHY each is needed.
    Returns the message for the CA to review/edit before sending."""
    from app.models.firm import Firm

    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")
    firm = await session.get(Firm, firm_id)
    firm_name = firm.name if firm else "Your CA Firm"

    # Get pending checklist items
    q = select(DocumentChecklist).where(
        DocumentChecklist.firm_id == firm_id,
        DocumentChecklist.client_id == body.client_id,
        DocumentChecklist.status.in_(["pending", "reminded"]),
    )
    if body.checklist_ids:
        q = q.where(DocumentChecklist.id.in_(body.checklist_ids))
    q = q.order_by(DocumentChecklist.service_type, DocumentChecklist.label)
    result = await session.execute(q)
    items = result.scalars().all()

    if not items:
        raise HTTPException(status_code=422, detail="No pending documents to remind about.")

    if body.custom_message:
        message = body.custom_message
    else:
        # Group items by service_type for structured message
        groups: dict[str, list] = {}
        for item in items:
            svc = (item.service_type or "general").upper()
            groups.setdefault(svc, []).append(item)

        doc_lines = []
        for svc, svc_items in groups.items():
            doc_lines.append(f"\n📋 *{svc} Documents:*")
            for item in svc_items:
                purpose = _doc_purpose(item.doc_type)
                doc_lines.append(f"  • {item.label} — {purpose}")

        doc_list = "\n".join(doc_lines)
        message = (
            f"Dear {client.name},\n\n"
            f"We hope this message finds you well. We require the following documents "
            f"for your compliance filing:\n"
            f"{doc_list}\n\n"
            f"⏰ Kindly share these documents at the earliest to ensure timely filing "
            f"and avoid any penalties or late fees.\n\n"
            f"You can share documents via WhatsApp reply or email. "
            f"If you have questions about any document, please don't hesitate to reach out.\n\n"
            f"Thank you for your cooperation.\n"
            f"Warm regards,\n{firm_name}"
        )

    return {
        "message": message,
        "pending_items": [
            {"id": str(i.id), "doc_type": i.doc_type, "label": i.label,
             "service_type": i.service_type, "purpose": _doc_purpose(i.doc_type)}
            for i in items
        ],
        "client_name": client.name,
        "client_mobile": client.mobile or client.phone or "",
    }


@router.post("/confirm-reminder")
async def confirm_reminder(
    body: ConfirmReminderRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Confirm and record a document reminder after CA review. Updates tracking on
    both checklist items (Documents page) and filing cycles (Filing page)."""
    from app.models.communication_log import CommunicationLog
    from app.models.gst_filing import GSTFilingCycle

    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.now(timezone.utc)

    # Create communication log entry
    log = CommunicationLog(
        firm_id=firm_id,
        client_id=body.client_id,
        channel=body.channel,
        message_body=body.message,
        sent_at=now,
        sent_by=user.id,
    )
    session.add(log)

    # Update checklist items — track when each was last reminded
    q = select(DocumentChecklist).where(
        DocumentChecklist.firm_id == firm_id,
        DocumentChecklist.client_id == body.client_id,
        DocumentChecklist.status.in_(["pending", "reminded"]),
    )
    if body.checklist_ids:
        q = q.where(DocumentChecklist.id.in_(body.checklist_ids))
    items = (await session.execute(q)).scalars().all()
    for item in items:
        item.last_reminded_at = now
        item.status = "reminded"
        item.updated_at = now
        session.add(item)

    # Update filing cycles — sync reminder_count and last_reminder_at
    cycles = (await session.execute(
        select(GSTFilingCycle).where(
            GSTFilingCycle.firm_id == firm_id,
            GSTFilingCycle.client_id == body.client_id,
            GSTFilingCycle.status != "filed",
        )
    )).scalars().all()
    for cycle in cycles:
        cycle.reminder_count += 1
        cycle.last_reminder_at = now
        cycle.updated_at = now
        session.add(cycle)

    await session.commit()
    await session.refresh(log)

    return {
        "id": str(log.id),
        "channel": log.channel,
        "sent_at": log.sent_at.isoformat(),
        "items_reminded": len(items),
        "cycles_updated": len(cycles),
    }


@router.get("/reminder-history/{client_id}")
async def reminder_history(
    client_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
):
    """Return reminder history for a client — shows how many reminders, when sent."""
    from app.models.communication_log import CommunicationLog

    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    logs = (await session.execute(
        select(CommunicationLog).where(
            CommunicationLog.firm_id == firm_id,
            CommunicationLog.client_id == client_id,
        ).order_by(CommunicationLog.sent_at.desc())
    )).scalars().all()

    return [
        {
            "id": str(log.id),
            "channel": log.channel,
            "message_body": log.message_body,
            "sent_at": log.sent_at.isoformat() if log.sent_at else None,
            "response_received": log.response_received,
            "response_date": log.response_date.isoformat() if log.response_date else None,
        }
        for log in logs
    ]


@router.delete("/{item_id}", status_code=204)
async def delete_checklist_item(
    item_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    item = await session.get(DocumentChecklist, item_id)
    if not item or item.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    client_id = item.client_id
    await session.delete(item)
    # Removing an item changes checklist completeness → re-derive cycle readiness.
    from app.services.checklist_sync import sync_gst_cycles_for_client
    await session.flush()
    await sync_gst_cycles_for_client(session, firm_id, client_id)
    await session.commit()


@router.get("/summary")
async def checklist_summary(
    period: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid.UUID = Depends(get_firm_id),
):
    """Get summary counts per status."""
    q = select(DocumentChecklist).where(DocumentChecklist.firm_id == firm_id)
    if period:
        q = q.where(DocumentChecklist.period == period)
    result = await session.execute(q)
    items = result.scalars().all()

    summary = {"total": 0, "pending": 0, "received": 0, "reminded": 0, "not_applicable": 0}
    for item in items:
        summary["total"] += 1
        if item.status in summary:
            summary[item.status] += 1
    return summary
