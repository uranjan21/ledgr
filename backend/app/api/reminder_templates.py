"""Reminder template management."""
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id, require_owner
from app.models.reminder_template import ReminderTemplate

router = APIRouter(prefix="/reminder-templates", tags=["reminder-templates"])


class TemplateCreate(BaseModel):
    name: str
    channel: str  # whatsapp|email|sms
    body_template: str


class TemplateRead(BaseModel):
    id: UUID
    name: str
    channel: str
    body_template: str
    is_active: bool
    created_at: datetime


@router.get("", response_model=list[TemplateRead])
async def list_templates(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """List all reminder templates for firm."""
    q = select(ReminderTemplate).where(
        ReminderTemplate.firm_id == firm_id,
        ReminderTemplate.is_active == True
    )
    result = await session.execute(q)
    return result.scalars().all()


@router.post("", response_model=TemplateRead)
async def create_template(
    body: TemplateCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _owner: str = Depends(require_owner),
):
    """Create new reminder template."""
    template = ReminderTemplate(
        firm_id=firm_id,
        name=body.name,
        channel=body.channel,
        body_template=body.body_template,
    )
    session.add(template)
    await session.commit()
    await session.refresh(template)
    return template


@router.patch("/{template_id}", response_model=TemplateRead)
async def update_template(
    template_id: UUID,
    body: TemplateCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _owner: str = Depends(require_owner),
):
    """Update reminder template."""
    template = await session.get(ReminderTemplate, template_id)
    if not template or template.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Template not found")

    template.name = body.name
    template.channel = body.channel
    template.body_template = body.body_template
    template.updated_at = datetime.now(timezone.utc)
    session.add(template)
    await session.commit()
    await session.refresh(template)
    return template
