from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.core.features import require_ai
from app.models.client import Client
from app.models.client_message import ClientMessage
from app.models.timeline import TimelineEntry
from app.models.user import User

router = APIRouter(prefix="/messages", tags=["messages"])


class MessageCreate(BaseModel):
    client_id: UUID
    channel: str = "email"
    trigger: str = "custom"
    subject: str | None = None
    body: str
    ai_generated: bool = False
    context_note: str | None = None


class MessageUpdate(BaseModel):
    subject: str | None = None
    body: str | None = None
    status: str | None = None


class MessageRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    channel: str
    trigger: str
    subject: str | None
    body: str
    status: str
    sent_at: datetime | None
    sent_by: UUID | None
    ai_generated: bool
    context_note: str | None
    created_at: datetime
    client_name: str | None = None


class DraftRequest(BaseModel):
    client_id: UUID
    trigger: str          # work_done | payment_reminder | doc_request | custom
    channel: str = "email"
    context: str = ""     # CA's note, e.g. "GSTR-3B filed for April, total tax ₹12,400"


@router.get("", response_model=list[MessageRead])
async def list_messages(
    client_id: UUID | None = None,
    status_filter: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(ClientMessage, Client.name).join(Client, ClientMessage.client_id == Client.id).where(
        ClientMessage.firm_id == firm_id
    )
    if client_id:
        q = q.where(ClientMessage.client_id == client_id)
    if status_filter:
        q = q.where(ClientMessage.status == status_filter)
    q = q.order_by(ClientMessage.created_at.desc())
    result = await session.execute(q)
    return [MessageRead(**m.model_dump(), client_name=cn) for m, cn in result.all()]


@router.post("", response_model=MessageRead, status_code=201)
async def create_message(
    body: MessageCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    msg = ClientMessage(firm_id=firm_id, **body.model_dump())
    session.add(msg)
    await session.commit()
    await session.refresh(msg)
    return MessageRead(**msg.model_dump(), client_name=client.name)


@router.patch("/{msg_id}", response_model=MessageRead)
async def update_message(
    msg_id: UUID,
    body: MessageUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    msg = await session.get(ClientMessage, msg_id)
    if not msg or msg.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Message not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(msg, field, value)

    if body.status == "sent":
        msg.sent_at = datetime.now(timezone.utc)
        msg.sent_by = user.id
        msg.updated_at = datetime.now(timezone.utc)

        client = await session.get(Client, msg.client_id)
        timeline = TimelineEntry(
            firm_id=firm_id, client_id=msg.client_id,
            entry_type="system",
            summary=f"📧 {msg.channel.title()} sent to client: {msg.subject or msg.trigger.replace('_', ' ').title()}",
        )
        session.add(timeline)

    session.add(msg)
    await session.commit()
    await session.refresh(msg)

    client = await session.get(Client, msg.client_id)
    return MessageRead(**msg.model_dump(), client_name=client.name if client else None)


@router.post("/draft", response_model=MessageRead, status_code=201)
async def ai_draft_message(
    body: DraftRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Ask AI to draft a message; saves as draft for CA review."""
    require_ai()
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    from app.ai.message_drafter import draft_client_message
    try:
        draft = await draft_client_message(
            client_name=client.name,
            client_email=client.email,
            trigger=body.trigger,
            channel=body.channel,
            context=body.context,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}")

    msg = ClientMessage(
        firm_id=firm_id,
        client_id=body.client_id,
        channel=body.channel,
        trigger=body.trigger,
        subject=draft["subject"],
        body=draft["body"],
        status="draft",
        ai_generated=True,
        context_note=body.context,
    )
    session.add(msg)
    await session.commit()
    await session.refresh(msg)
    return MessageRead(**msg.model_dump(), client_name=client.name)
