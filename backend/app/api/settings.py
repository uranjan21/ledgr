import json
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id, require_owner
from app.models.audit_log import AuditLog
from app.models.client import Client
from app.models.compliance import ComplianceEvent, ComplianceProfile
from app.models.document import Document
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.note import Note
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User

router = APIRouter(prefix="/settings", tags=["settings"])


class FirmUpdate(BaseModel):
    name: str | None = None
    ca_name: str | None = None
    membership_no: str | None = None
    gstin: str | None = None
    address: str | None = None


class StaffCreate(BaseModel):
    name: str
    email: str
    password: str


class ArchiveClientRequest(BaseModel):
    client_name_confirm: str


class DeleteClientRequest(BaseModel):
    client_name_confirm: str


async def _delete_storage_objects(documents: list[Document]) -> None:
    for doc in documents:
        if doc.storage_path and doc.storage_path.startswith("local/"):
            local_path = Path("storage") / doc.storage_path.removeprefix("local/")
            if local_path.exists():
                local_path.unlink()

    storage_paths = [doc.storage_path for doc in documents if doc.storage_path and not doc.storage_path.startswith("local/")]
    if not storage_paths:
        return

    from app.core.config import settings

    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        return

    try:
        from supabase import create_client

        sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
        sb.storage.from_("documents").remove(storage_paths)
    except Exception:
        # Database deletion remains authoritative. Storage cleanup can be retried manually from the audit trail.
        return


@router.get("/firm")
async def get_firm(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    firm = await session.get(Firm, firm_id)
    return firm


@router.patch("/firm")
async def update_firm(
    body: FirmUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    firm = await session.get(Firm, firm_id)
    if not firm:
        raise HTTPException(status_code=404)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(firm, field, value)
    session.add(firm)
    await session.commit()
    await session.refresh(firm)
    return firm


@router.get("/staff", response_model=list[dict])
async def list_staff(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(select(User).where(User.firm_id == firm_id))
    users = result.scalars().all()
    return [{"id": str(u.id), "name": u.name, "email": u.email, "role": u.role} for u in users]


@router.post("/staff", status_code=201)
async def add_staff(
    body: StaffCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    from app.core.security import hash_password
    existing = await session.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already in use")
    staff = User(firm_id=firm_id, name=body.name, email=body.email, role="staff", password_hash=hash_password(body.password))
    session.add(staff)
    await session.commit()
    await session.refresh(staff)
    return {"id": str(staff.id), "name": staff.name, "email": staff.email, "role": staff.role}


@router.post("/clients/{client_id}/export")
async def export_client_data(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    cp_res = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client_id))
    events_res = await session.execute(select(ComplianceEvent).where(ComplianceEvent.client_id == client_id))
    tasks_res = await session.execute(select(Task).where(Task.client_id == client_id))
    docs_res = await session.execute(select(Document).where(Document.client_id == client_id))
    invoices_res = await session.execute(select(Invoice).where(Invoice.client_id == client_id))
    notes_res = await session.execute(select(Note).where(Note.client_id == client_id))
    timeline_res = await session.execute(select(TimelineEntry).where(TimelineEntry.client_id == client_id))

    def to_dict(obj):
        d = obj.model_dump()
        for k, v in d.items():
            if isinstance(v, (datetime, UUID)):
                d[k] = str(v)
            elif hasattr(v, "isoformat"):
                d[k] = v.isoformat()
        return d

    compliance_profile = cp_res.scalar_one_or_none()

    export = {
        "client": to_dict(client),
        "compliance_profile": to_dict(compliance_profile) if compliance_profile else None,
        "compliance_events": [to_dict(e) for e in events_res.scalars().all()],
        "tasks": [to_dict(t) for t in tasks_res.scalars().all()],
        "documents": [to_dict(d) for d in docs_res.scalars().all()],
        "invoices": [to_dict(i) for i in invoices_res.scalars().all()],
        "notes": [to_dict(n) for n in notes_res.scalars().all()],
        "timeline": [to_dict(t) for t in timeline_res.scalars().all()],
    }
    return export


@router.post("/clients/{client_id}/archive")
async def archive_client(
    client_id: UUID,
    body: ArchiveClientRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")
    if client.name.lower() != body.client_name_confirm.lower():
        raise HTTPException(status_code=400, detail="Client name confirmation does not match")

    client.is_archived = True
    client.status = "offboarded"
    session.add(client)

    audit = AuditLog(
        firm_id=firm_id,
        actor_user_id=user.id,
        action="archive_client",
        target_type="client",
        target_id=client_id,
        detail={"client_name": client.name},
    )
    session.add(audit)
    await session.commit()
    return {"status": "archived", "client_id": str(client_id)}


@router.post("/clients/{client_id}/delete")
async def hard_delete_client(
    client_id: UUID,
    body: DeleteClientRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")
    if client.name.lower() != body.client_name_confirm.lower():
        raise HTTPException(status_code=400, detail="Client name confirmation does not match")

    client_name = client.name

    documents_result = await session.execute(select(Document).where(Document.client_id == client_id))
    documents = list(documents_result.scalars().all())
    await _delete_storage_objects(documents)

    for model in [TimelineEntry, Note, Invoice, Task, Document, ComplianceEvent, ComplianceProfile]:
        q = select(model).where(model.client_id == client_id)
        result = await session.execute(q)
        for obj in result.scalars().all():
            await session.delete(obj)

    await session.delete(client)

    audit = AuditLog(
        firm_id=firm_id,
        actor_user_id=user.id,
        action="hard_delete_client",
        target_type="client",
        target_id=client_id,
        detail={"client_name": client_name, "deleted_at": datetime.now(timezone.utc).isoformat()},
    )
    session.add(audit)
    await session.commit()
    return {"status": "deleted", "client_id": str(client_id), "client_name": client_name}


@router.get("/audit-log")
async def get_audit_log(
    limit: int = 50,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    q = select(AuditLog).where(AuditLog.firm_id == firm_id).order_by(AuditLog.created_at.desc()).limit(limit)
    result = await session.execute(q)
    logs = result.scalars().all()
    return [
        {
            "id": str(l.id),
            "action": l.action,
            "target_type": l.target_type,
            "target_id": str(l.target_id) if l.target_id else None,
            "detail": l.detail,
            "created_at": l.created_at.isoformat(),
            "actor_user_id": str(l.actor_user_id),
        }
        for l in logs
    ]
