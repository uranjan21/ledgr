from uuid import UUID
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.document import Document
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.document import DocumentRead

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("", response_model=list[DocumentRead])
async def list_documents(
    client_id: UUID | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Document).where(Document.firm_id == firm_id)
    if client_id:
        q = q.where(Document.client_id == client_id)
    q = q.order_by(Document.created_at.desc())
    result = await session.execute(q)
    return [DocumentRead(**d.model_dump()) for d in result.scalars().all()]


@router.post("", response_model=DocumentRead, status_code=201)
async def upload_document(
    client_id: UUID = Form(...),
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    content = await file.read()
    storage_path = f"{firm_id}/{client_id}/{file.filename}"

    from app.core.config import settings
    try:
        from supabase import create_client
        sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
        sb.storage.from_("documents").upload(storage_path, content, {"content-type": file.content_type or "application/octet-stream"})
    except Exception:
        storage_path = f"local/{storage_path}"
        local_path = Path("storage") / storage_path.removeprefix("local/")
        local_path.parent.mkdir(parents=True, exist_ok=True)
        local_path.write_bytes(content)

    doc = Document(
        firm_id=firm_id,
        client_id=client_id,
        filename=file.filename or "unnamed",
        storage_path=storage_path,
        mime_type=file.content_type,
        size=len(content),
        uploaded_by=user.id,
    )
    session.add(doc)

    timeline = TimelineEntry(
        firm_id=firm_id,
        client_id=client_id,
        entry_type="document",
        ref_id=doc.id,
        summary=f"Document uploaded: {doc.filename}",
    )
    session.add(timeline)
    await session.commit()
    await session.refresh(doc)

    return DocumentRead(**doc.model_dump())


@router.get("/{document_id}", response_model=DocumentRead)
async def get_document(
    document_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")
    return DocumentRead(**doc.model_dump())
