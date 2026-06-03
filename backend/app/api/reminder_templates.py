"""Reminder/communication template management + deterministic rendering (no AI)."""
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id, require_owner
from app.models.client import Client
from app.models.firm import Firm
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice
from app.models.reminder_template import ReminderTemplate
from app.services.templates import (
    build_context,
    ensure_default_templates,
    render_template,
)

router = APIRouter(prefix="/reminder-templates", tags=["reminder-templates"])


class TemplateCreate(BaseModel):
    name: str
    channel: str  # whatsapp|email|sms
    body_template: str
    category: str = "general"


class TemplateRead(BaseModel):
    id: UUID
    name: str
    channel: str
    category: str
    body_template: str
    is_active: bool
    is_default: bool
    created_at: datetime


class RenderRequest(BaseModel):
    client_id: UUID | None = None
    cycle_id: UUID | None = None
    invoice_id: UUID | None = None


class RenderResponse(BaseModel):
    text: str
    channel: str
    context: dict


@router.get("", response_model=list[TemplateRead])
async def list_templates(
    category: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """List active templates for the firm. Seeds the default library on first call."""
    await ensure_default_templates(firm_id, session)

    q = select(ReminderTemplate).where(
        ReminderTemplate.firm_id == firm_id,
        ReminderTemplate.is_active == True,  # noqa: E712
    )
    if category:
        q = q.where(ReminderTemplate.category == category)
    result = await session.execute(q.order_by(ReminderTemplate.category, ReminderTemplate.name))
    return result.scalars().all()


@router.post("", response_model=TemplateRead)
async def create_template(
    body: TemplateCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _owner: str = Depends(require_owner),
):
    """Create a new custom template."""
    template = ReminderTemplate(
        firm_id=firm_id,
        name=body.name,
        channel=body.channel,
        category=body.category,
        body_template=body.body_template,
        is_default=False,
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
    """Update a template (defaults can be edited too — firm-local copy)."""
    template = await session.get(ReminderTemplate, template_id)
    if not template or template.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Template not found")

    template.name = body.name
    template.channel = body.channel
    template.category = body.category
    template.body_template = body.body_template
    template.updated_at = datetime.now(timezone.utc)
    session.add(template)
    await session.commit()
    await session.refresh(template)
    return template


@router.delete("/{template_id}", status_code=204)
async def delete_template(
    template_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _owner: str = Depends(require_owner),
):
    """Soft-delete (deactivate). Defaults stay deactivated and won't reseed."""
    template = await session.get(ReminderTemplate, template_id)
    if not template or template.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Template not found")
    template.is_active = False
    template.updated_at = datetime.now(timezone.utc)
    session.add(template)
    await session.commit()


@router.post("/{template_id}/render", response_model=RenderResponse)
async def render(
    template_id: UUID,
    body: RenderRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Fill a template's placeholders from real client/cycle/invoice data.
    Deterministic — costs zero AI tokens."""
    template = await session.get(ReminderTemplate, template_id)
    if not template or template.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Template not found")

    # All referenced records must belong to the caller's firm.
    client = cycle = invoice = None
    if body.client_id:
        client = await session.get(Client, body.client_id)
        if not client or client.firm_id != firm_id:
            raise HTTPException(status_code=404, detail="Client not found")
    if body.cycle_id:
        cycle = await session.get(GSTFilingCycle, body.cycle_id)
        if not cycle or cycle.firm_id != firm_id:
            raise HTTPException(status_code=404, detail="Cycle not found")
        if client is None and cycle.client_id:
            client = await session.get(Client, cycle.client_id)
    if body.invoice_id:
        invoice = await session.get(Invoice, body.invoice_id)
        if not invoice or invoice.firm_id != firm_id:
            raise HTTPException(status_code=404, detail="Invoice not found")
        if client is None and invoice.client_id:
            client = await session.get(Client, invoice.client_id)

    firm = await session.get(Firm, firm_id)
    ctx = build_context(client=client, cycle=cycle, invoice=invoice, firm=firm)
    text = render_template(template.body_template, ctx)
    return RenderResponse(text=text, channel=template.channel, context=ctx)
