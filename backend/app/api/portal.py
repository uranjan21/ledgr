"""
Client Portal API — public routes (no auth required).
Clients access these via their unique portal link: /portal/:id
The :id is the client's UUID from our database.
"""
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.rate_limit import RateLimiter, rate_limit_dep
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.user import User

# Portal is unauthenticated — apply a strict IP-based rate limit to every route
# to prevent enumeration and upload abuse.
_portal_limiter = RateLimiter(max_calls=30, period_seconds=60)
_portal_upload_limiter = RateLimiter(max_calls=5, period_seconds=60)
_portal_rate_limit = Depends(rate_limit_dep(_portal_limiter))
_portal_upload_rate_limit = Depends(rate_limit_dep(_portal_upload_limiter))

router = APIRouter(prefix="/portal", tags=["portal"], dependencies=[_portal_rate_limit])


def _serialize_date(d) -> str | None:
    if d is None:
        return None
    if hasattr(d, "isoformat"):
        return d.isoformat()
    return str(d)


@router.get("/{client_id}/info")
async def portal_info(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
):
    """Return basic portal info for a client (firm name, client name)."""
    client = await session.get(Client, client_id)
    if not client or client.is_archived:
        raise HTTPException(status_code=404, detail="Portal not found")

    firm = await session.get(Firm, client.firm_id)

    return {
        "client_id": str(client.id),
        "client_name": client.name,
        "firm_name": firm.name if firm else "CA Firm",
        "ca_name": firm.ca_name if firm else None,
        "client_type": client.client_type,
        "pan": client.pan,
    }


@router.get("/{client_id}/documents")
async def portal_documents(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
):
    """List documents visible to this client."""
    client = await session.get(Client, client_id)
    if not client or client.is_archived:
        raise HTTPException(status_code=404, detail="Portal not found")

    result = await session.execute(
        select(Document)
        .where(Document.client_id == client_id)
        .order_by(Document.created_at.desc())
        .limit(50)
    )
    docs = result.scalars().all()

    return [
        {
            "id": str(d.id),
            "filename": d.filename,
            "doc_class": d.doc_class,
            "mime_type": d.mime_type,
            "size": d.size,
            "status": "approved" if d.ai_analyzed_at else "pending",
            "uploaded_at": _serialize_date(d.created_at),
            "ai_summary": d.ai_summary,
        }
        for d in docs
    ]


@router.post("/{client_id}/documents", dependencies=[_portal_upload_rate_limit])
async def portal_upload_document(
    client_id: UUID,
    file: UploadFile = File(...),
    doc_class: str = Form(default="other"),
    session: AsyncSession = Depends(get_session),
):
    """Client uploads a document via portal."""
    client = await session.get(Client, client_id)
    if not client or client.is_archived:
        raise HTTPException(status_code=404, detail="Portal not found")

    content = await file.read()
    size = len(content)

    # ── Security: sanitize + validate (filename, size, MIME) ────────────────
    # Even though the portal is currently identified by client UUID alone,
    # we still defend the firm's storage from path traversal and unsafe MIME
    # types. The `validate_upload` + `sanitize_filename` helpers live in
    # `api/documents.py` and are shared here.
    from app.api.documents import sanitize_filename, validate_upload
    import uuid as _uuid_lib
    from pathlib import Path

    safe_name = sanitize_filename(file.filename)
    mime_type = file.content_type or "application/octet-stream"
    validate_upload(content, mime_type, safe_name)

    stored_name = f"{_uuid_lib.uuid4().hex}_{safe_name}"
    upload_dir = Path("storage") / str(client.firm_id) / str(client_id)
    upload_dir.mkdir(parents=True, exist_ok=True)
    file_path = upload_dir / stored_name
    file_path.write_bytes(content)

    doc = Document(
        firm_id=client.firm_id,
        client_id=client_id,
        filename=safe_name,
        storage_path=f"local/{client.firm_id}/{client_id}/{stored_name}",
        mime_type=mime_type,
        size=size,
        doc_class=doc_class,
        uploaded_by=None,  # uploaded by client, not staff
    )
    session.add(doc)
    await session.commit()
    await session.refresh(doc)

    return {
        "id": str(doc.id),
        "filename": doc.filename,
        "status": "pending",
        "uploaded_at": _serialize_date(doc.created_at),
    }


@router.get("/{client_id}/invoices")
async def portal_invoices(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
):
    """List invoices for this client (excluding drafts)."""
    client = await session.get(Client, client_id)
    if not client or client.is_archived:
        raise HTTPException(status_code=404, detail="Portal not found")

    result = await session.execute(
        select(Invoice)
        .where(Invoice.client_id == client_id, Invoice.status != "draft")
        .order_by(Invoice.issued_on.desc())
        .limit(20)
    )
    invoices = result.scalars().all()

    return [
        {
            "id": str(inv.id),
            "number": inv.number,
            "total": inv.total,
            "status": inv.status,
            "issued_on": _serialize_date(inv.issued_on),
            "due_on": _serialize_date(inv.due_on),
            "paid_on": _serialize_date(inv.paid_on),
            "line_items": inv.line_items,
        }
        for inv in invoices
    ]


@router.get("/{client_id}/deadlines")
async def portal_deadlines(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
):
    """List upcoming compliance deadlines for this client."""
    client = await session.get(Client, client_id)
    if not client or client.is_archived:
        raise HTTPException(status_code=404, detail="Portal not found")

    today = date.today()
    result = await session.execute(
        select(ComplianceEvent)
        .where(
            ComplianceEvent.client_id == client_id,
        )
        .order_by(ComplianceEvent.due_date)
        .limit(20)
    )
    events = result.scalars().all()

    return [
        {
            "id": str(e.id),
            "event_type": e.kind,
            "title": e.title,
            "period": e.period_label,
            "due_date": _serialize_date(e.due_date),
            "status": e.status,
            "is_overdue": e.due_date < today if e.due_date else False,
        }
        for e in events
    ]
