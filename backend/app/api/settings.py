import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id, require_maintainer_plus, require_owner
from app.models.audit_log import AuditLog
from app.models.automation_rule import AutomationRule
from app.models.client import Client
from app.models.compliance import ComplianceEvent, ComplianceProfile
from app.models.document import Document
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.note import Note
from app.models.office import Office
from app.models.reminder_config import ReminderConfig
from app.models.task import Task
from app.models.task_template import TaskTemplate
from app.models.timeline import TimelineEntry
from app.models.user import User

router = APIRouter(prefix="/settings", tags=["settings"])


class FirmUpdate(BaseModel):
    name: str | None = None
    ca_name: str | None = None
    membership_no: str | None = None
    gstin: str | None = None
    address: str | None = None
    upi_id: str | None = None
    phone: str | None = None
    ai_escalation_mode: str | None = None  # "auto" | "ask"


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


def _firm_response(firm: Firm) -> dict:
    """Whitelist the fields exposed by firm endpoints — never return a raw ORM object."""
    return {
        "id": str(firm.id),
        "name": firm.name,
        "ca_name": firm.ca_name,
        "membership_no": firm.membership_no,
        "gstin": firm.gstin,
        "address": firm.address,
        "upi_id": firm.upi_id,
        "phone": firm.phone,
        "ai_escalation_mode": firm.ai_escalation_mode or "auto",
        "created_at": firm.created_at.isoformat() if firm.created_at else None,
    }


@router.get("/firm")
async def get_firm(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    firm = await session.get(Firm, firm_id)
    if not firm:
        raise HTTPException(status_code=404, detail="Firm not found")
    return _firm_response(firm)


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
    data = body.model_dump(exclude_unset=True)
    if "ai_escalation_mode" in data and data["ai_escalation_mode"] not in ("auto", "ask"):
        raise HTTPException(status_code=400, detail="ai_escalation_mode must be 'auto' or 'ask'")
    for field, value in data.items():
        setattr(firm, field, value)
    session.add(firm)
    await session.commit()
    await session.refresh(firm)
    return _firm_response(firm)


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
    _user: User = Depends(require_maintainer_plus),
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
    user: User = Depends(require_maintainer_plus),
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


# ── Offices ──────────────────────────────────────────────────────────────────

class OfficeCreate(BaseModel):
    name: str
    address: str | None = None
    city: str | None = None
    phone: str | None = None
    gstin: str | None = None
    is_primary: bool = False


class OfficeUpdate(BaseModel):
    name: str | None = None
    address: str | None = None
    city: str | None = None
    phone: str | None = None
    gstin: str | None = None
    is_primary: bool | None = None


@router.get("/offices")
async def list_offices(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(select(Office).where(Office.firm_id == firm_id).order_by(Office.is_primary.desc(), Office.created_at))
    offices = result.scalars().all()
    return [
        {
            "id": str(o.id),
            "name": o.name,
            "address": o.address,
            "city": o.city,
            "phone": o.phone,
            "gstin": o.gstin,
            "is_primary": o.is_primary,
        }
        for o in offices
    ]


@router.post("/offices", status_code=201)
async def create_office(
    body: OfficeCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    if body.is_primary:
        # Unset previous primary
        result = await session.execute(select(Office).where(Office.firm_id == firm_id, Office.is_primary == True))
        for o in result.scalars().all():
            o.is_primary = False
            session.add(o)
    office = Office(firm_id=firm_id, **body.model_dump())
    session.add(office)
    await session.commit()
    await session.refresh(office)
    return {"id": str(office.id), "name": office.name, "city": office.city, "is_primary": office.is_primary}


@router.patch("/offices/{office_id}")
async def update_office(
    office_id: UUID,
    body: OfficeUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    office = await session.get(Office, office_id)
    if not office or office.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Office not found")
    if body.is_primary:
        result = await session.execute(select(Office).where(Office.firm_id == firm_id, Office.is_primary == True))
        for o in result.scalars().all():
            if o.id != office_id:
                o.is_primary = False
                session.add(o)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(office, field, value)
    session.add(office)
    await session.commit()
    await session.refresh(office)
    return {"id": str(office.id), "name": office.name, "city": office.city, "is_primary": office.is_primary}


@router.delete("/offices/{office_id}", status_code=204)
async def delete_office(
    office_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    office = await session.get(Office, office_id)
    if not office or office.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Office not found")
    if office.is_primary:
        raise HTTPException(status_code=400, detail="Cannot delete the primary office. Set another office as primary first.")
    await session.delete(office)
    await session.commit()


# ── Task Templates ────────────────────────────────────────────────────────────

class TaskTemplateCreate(BaseModel):
    name: str
    description: str | None = None
    compliance_type: str | None = None
    default_priority: str = "med"
    default_tags: list[str] = []
    checklist: list[dict[str, Any]] = []
    is_recurring: bool = False
    recurrence_period: str | None = None


class TaskTemplateUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    compliance_type: str | None = None
    default_priority: str | None = None
    default_tags: list[str] | None = None
    checklist: list[dict[str, Any]] | None = None
    is_recurring: bool | None = None
    recurrence_period: str | None = None


@router.get("/task-templates")
async def list_task_templates(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(select(TaskTemplate).where(TaskTemplate.firm_id == firm_id).order_by(TaskTemplate.created_at))
    templates = result.scalars().all()
    return [
        {
            "id": str(t.id),
            "name": t.name,
            "description": t.description,
            "compliance_type": t.compliance_type,
            "default_priority": t.default_priority,
            "default_tags": t.default_tags,
            "checklist": t.checklist,
            "is_recurring": t.is_recurring,
            "recurrence_period": t.recurrence_period,
        }
        for t in templates
    ]


@router.post("/task-templates", status_code=201)
async def create_task_template(
    body: TaskTemplateCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    tmpl = TaskTemplate(firm_id=firm_id, created_by=user.id, **body.model_dump())
    session.add(tmpl)
    await session.commit()
    await session.refresh(tmpl)
    return {"id": str(tmpl.id), "name": tmpl.name}


@router.patch("/task-templates/{template_id}")
async def update_task_template(
    template_id: UUID,
    body: TaskTemplateUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    tmpl = await session.get(TaskTemplate, template_id)
    if not tmpl or tmpl.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Template not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(tmpl, field, value)
    session.add(tmpl)
    await session.commit()
    await session.refresh(tmpl)
    return {"id": str(tmpl.id), "name": tmpl.name}


@router.delete("/task-templates/{template_id}", status_code=204)
async def delete_task_template(
    template_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    tmpl = await session.get(TaskTemplate, template_id)
    if not tmpl or tmpl.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Template not found")
    await session.delete(tmpl)
    await session.commit()


# ── Automation Rules ──────────────────────────────────────────────────────────

class AutomationRuleCreate(BaseModel):
    name: str
    trigger: str
    condition: dict[str, Any] | None = None
    action: str
    action_config: dict[str, Any] | None = None
    is_enabled: bool = True


class AutomationRuleUpdate(BaseModel):
    name: str | None = None
    trigger: str | None = None
    condition: dict[str, Any] | None = None
    action: str | None = None
    action_config: dict[str, Any] | None = None
    is_enabled: bool | None = None


@router.get("/automation-rules")
async def list_automation_rules(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    result = await session.execute(select(AutomationRule).where(AutomationRule.firm_id == firm_id).order_by(AutomationRule.created_at))
    rules = result.scalars().all()
    return [
        {
            "id": str(r.id),
            "name": r.name,
            "trigger": r.trigger,
            "condition": r.condition,
            "action": r.action,
            "action_config": r.action_config,
            "is_enabled": r.is_enabled,
            "run_count": r.run_count,
            "last_run_at": r.last_run_at.isoformat() if r.last_run_at else None,
        }
        for r in rules
    ]


@router.post("/automation-rules", status_code=201)
async def create_automation_rule(
    body: AutomationRuleCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    rule = AutomationRule(firm_id=firm_id, created_by=user.id, **body.model_dump())
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return {"id": str(rule.id), "name": rule.name}


@router.patch("/automation-rules/{rule_id}")
async def update_automation_rule(
    rule_id: UUID,
    body: AutomationRuleUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    rule = await session.get(AutomationRule, rule_id)
    if not rule or rule.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Rule not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return {"id": str(rule.id), "name": rule.name, "is_enabled": rule.is_enabled}


@router.delete("/automation-rules/{rule_id}", status_code=204)
async def delete_automation_rule(
    rule_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    rule = await session.get(AutomationRule, rule_id)
    if not rule or rule.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Rule not found")
    await session.delete(rule)
    await session.commit()


# ── Reminder Config ──────────────────────────────────────────────────────────

class ReminderConfigUpdate(BaseModel):
    reminder_days_before: list[int] | None = None
    default_channel: str | None = None
    escalation_after_days: int | None = None
    auto_send_enabled: bool | None = None
    working_hours_start: str | None = None
    working_hours_end: str | None = None


@router.get("/reminders")
async def get_reminder_config(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(select(ReminderConfig).where(ReminderConfig.firm_id == firm_id))
    cfg = result.scalar_one_or_none()
    if not cfg:
        # Return defaults without persisting
        return {
            "reminder_days_before": [7, 3, 1],
            "default_channel": "whatsapp",
            "escalation_after_days": 3,
            "auto_send_enabled": False,
            "working_hours_start": "09:00",
            "working_hours_end": "18:00",
        }
    return {
        "reminder_days_before": cfg.reminder_days_before,
        "default_channel": cfg.default_channel,
        "escalation_after_days": cfg.escalation_after_days,
        "auto_send_enabled": cfg.auto_send_enabled,
        "working_hours_start": cfg.working_hours_start,
        "working_hours_end": cfg.working_hours_end,
    }


@router.patch("/reminders")
async def update_reminder_config(
    body: ReminderConfigUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_owner),
):
    result = await session.execute(select(ReminderConfig).where(ReminderConfig.firm_id == firm_id))
    cfg = result.scalar_one_or_none()
    if not cfg:
        cfg = ReminderConfig(firm_id=firm_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(cfg, field, value)
    cfg.updated_at = datetime.now(timezone.utc)
    session.add(cfg)
    await session.commit()
    await session.refresh(cfg)
    return {
        "reminder_days_before": cfg.reminder_days_before,
        "default_channel": cfg.default_channel,
        "escalation_after_days": cfg.escalation_after_days,
        "auto_send_enabled": cfg.auto_send_enabled,
        "working_hours_start": cfg.working_hours_start,
        "working_hours_end": cfg.working_hours_end,
    }
