import logging
import mimetypes
import os
import re
import uuid as uuid_lib
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.config import settings
from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id, require_maintainer_plus
from app.models.client import Client
from app.models.document import Document
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.document import DocumentRead

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/documents", tags=["documents"])

LOCAL_STORAGE_DIR = Path("storage")
LOCAL_STORAGE_DIR.mkdir(exist_ok=True)

# Strict MIME allowlist (full string, not prefix) — only types CAs legitimately upload.
ALLOWED_MIME_TYPES = frozenset({
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
    "application/json",
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/heic",
    "image/heif",
})

# Filenames: keep only alnum, dot, dash, underscore, space. Reject path separators.
_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._\- ]+")


def sanitize_filename(raw: str | None) -> str:
    """Strip path components and unsafe characters; cap length."""
    if not raw:
        return "unnamed"
    # Reject any directory traversal regardless of OS
    name = PurePosixPath(raw).name
    name = _SAFE_FILENAME_RE.sub("_", name).strip(". ")
    if not name:
        name = "unnamed"
    if len(name) > 200:
        # Preserve extension
        root, ext = os.path.splitext(name)
        name = root[: 200 - len(ext)] + ext
    return name


def validate_upload(content: bytes, mime_type: str, filename: str) -> None:
    """Enforce size and MIME allowlist. Raises HTTPException on rejection."""
    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file.")
    if len(content) > settings.UPLOAD_MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File too large. Max {settings.UPLOAD_MAX_BYTES // (1024 * 1024)} MB.",
        )
    if mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type: {mime_type}",
        )


class FieldsUpdate(BaseModel):
    extracted_fields: dict[str, Any]


@router.get("", response_model=list[DocumentRead])
async def list_documents(
    client_id: UUID | None = None,
    doc_class: str | None = None,
    search: str | None = None,
    review_status: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Document).where(Document.firm_id == firm_id)
    if review_status:
        q = q.where(Document.review_status == review_status)
    else:
        # Default = the verified document library. WhatsApp docs appear here only
        # once accepted; pending/rejected ones live in the WhatsApp review queue.
        q = q.where(Document.review_status == "accepted")
    if client_id:
        q = q.where(Document.client_id == client_id)
    if doc_class:
        q = q.where(Document.doc_class == doc_class)
    if search:
        q = q.where(Document.filename.ilike(f"%{search}%"))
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
    filename = sanitize_filename(file.filename)

    # Detect MIME type
    mime_type = file.content_type
    if not mime_type or mime_type == "application/octet-stream":
        guessed, _ = mimetypes.guess_type(filename)
        mime_type = guessed or "application/octet-stream"

    # Validate (size, MIME). Throws 4xx on rejection.
    validate_upload(content, mime_type, filename)

    # Prefix with a UUID so two clients uploading "scan.pdf" don't collide,
    # and so a maliciously crafted filename cannot overwrite an existing one.
    stored_filename = f"{uuid_lib.uuid4().hex}_{filename}"
    rel_path = f"{firm_id}/{client_id}/{stored_filename}"
    local_path = LOCAL_STORAGE_DIR / rel_path
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(content)

    storage_path = str(rel_path)

    # Try Supabase Storage if configured
    try:
        from app.core.config import settings
        if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
            from supabase import create_client
            sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
            sb.storage.from_("documents").upload(rel_path, content, {"content-type": mime_type, "upsert": "true"})
    except Exception:
        # Cloud copy is best-effort (local disk write already succeeded), but a
        # silent failure means downloads later fall back to disk only — log it.
        logger.warning("Supabase upload failed for %s — relying on local copy", rel_path, exc_info=True)

    doc = Document(
        firm_id=firm_id, client_id=client_id, filename=filename,
        storage_path=storage_path, mime_type=mime_type, size=len(content),
        uploaded_by=user.id,
    )
    session.add(doc)
    await session.flush()

    timeline = TimelineEntry(
        firm_id=firm_id, client_id=client_id,
        entry_type="document", ref_id=doc.id,
        summary=f"Document uploaded: {filename}",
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


@router.get("/{document_id}/file")
async def serve_document(
    document_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Stream the raw file bytes back — used for document preview."""
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    # Try local storage first
    local_path = LOCAL_STORAGE_DIR / doc.storage_path
    if local_path.exists():
        content = local_path.read_bytes()
        return Response(
            content=content,
            media_type=doc.mime_type or "application/octet-stream",
            headers={"Content-Disposition": f'inline; filename="{doc.filename}"'},
        )

    # Try Supabase
    try:
        from app.core.config import settings
        if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
            from supabase import create_client
            sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
            content = sb.storage.from_("documents").download(doc.storage_path)
            return Response(
                content=content,
                media_type=doc.mime_type or "application/octet-stream",
                headers={"Content-Disposition": f'inline; filename="{doc.filename}"'},
            )
    except Exception:
        # Fall through to the metadata-placeholder response below.
        logger.warning("Supabase download failed for %s — serving placeholder", doc.storage_path, exc_info=True)

    # File not on disk and not in Supabase — return a metadata placeholder so
    # demo / seeded documents are still downloadable as a text summary.
    import json as _json
    lines = [
        f"Document: {doc.filename}",
        f"Type: {doc.doc_class or 'unknown'}",
        f"Uploaded: {doc.created_at}",
    ]
    if doc.ai_summary:
        lines += ["", "AI Summary:", doc.ai_summary]
    if doc.extracted_fields:
        lines += ["", "Extracted fields:", _json.dumps(doc.extracted_fields, indent=2)]
    lines += ["", "Note: original file not available (demo/seeded document)."]
    placeholder = "\n".join(lines).encode()
    safe_name = doc.filename.rsplit(".", 1)[0] + "_summary.txt"
    return Response(
        content=placeholder,
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@router.patch("/{document_id}/fields", response_model=DocumentRead)
async def update_fields(
    document_id: UUID,
    body: FieldsUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """All roles can update AI-extracted fields (staff can correct mistakes)."""
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    doc.extracted_fields = body.extracted_fields
    doc.last_edited_by = user.id
    doc.last_edited_at = datetime.now(timezone.utc)
    session.add(doc)
    await session.commit()
    await session.refresh(doc)
    return DocumentRead(**doc.model_dump())


@router.delete("/{document_id}", status_code=204)
async def delete_document(
    document_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_maintainer_plus),
):
    """Only owner or maintainer can delete documents."""
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    # Remove from local storage
    local_path = LOCAL_STORAGE_DIR / doc.storage_path
    if local_path.exists():
        local_path.unlink()

    # Remove from Supabase
    try:
        from app.core.config import settings
        if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
            from supabase import create_client
            sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
            sb.storage.from_("documents").remove([doc.storage_path])
    except Exception:
        # Orphaned cloud object — DB row still gets deleted; log for cleanup.
        logger.warning("Supabase remove failed for %s — possible orphaned object", doc.storage_path, exc_info=True)

    await session.delete(doc)
    await session.commit()
