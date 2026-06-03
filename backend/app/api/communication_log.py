"""Communication logging for GST filing cycles."""
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.communication_log import CommunicationLog
from app.models.gst_filing import GSTFilingCycle

router = APIRouter(prefix="/communication-logs", tags=["communication-logs"])


class LogCreate(BaseModel):
    cycle_id: UUID
    client_id: UUID
    channel: str  # whatsapp|email|sms|phone
    message_body: str


class LogRead(BaseModel):
    id: UUID
    cycle_id: UUID
    client_id: UUID
    channel: str
    message_body: str
    sent_at: datetime
    response_received: bool
    response_date: datetime | None
    is_escalated: bool


class LogResponseUpdate(BaseModel):
    response_received: bool
    response_date: datetime | None = None
    response_content: str | None = None


@router.post("", response_model=LogRead)
async def create_communication_log(
    body: LogCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Log a message sent for a filing cycle."""
    # Verify cycle belongs to firm
    cycle = await session.get(GSTFilingCycle, body.cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    log = CommunicationLog(
        firm_id=firm_id,
        cycle_id=body.cycle_id,
        # Derive client from the verified cycle — never trust a caller-supplied
        # client_id (could point at another firm's client).
        client_id=cycle.client_id,
        channel=body.channel,
        message_body=body.message_body,
    )
    session.add(log)
    await session.commit()
    await session.refresh(log)
    return log


@router.get("/{cycle_id}", response_model=list[LogRead])
async def list_cycle_communications(
    cycle_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Get all messages sent for a cycle."""
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    q = select(CommunicationLog).where(CommunicationLog.cycle_id == cycle_id)
    result = await session.execute(q)
    return result.scalars().all()


@router.patch("/{log_id}", response_model=LogRead)
async def mark_response_received(
    log_id: UUID,
    body: LogResponseUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Mark that a response was received from client."""
    log = await session.get(CommunicationLog, log_id)
    if not log or log.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Log not found")

    log.response_received = body.response_received
    if body.response_date:
        log.response_date = body.response_date
    if body.response_content:
        log.response_content = body.response_content

    log.updated_at = datetime.now(timezone.utc)
    session.add(log)
    await session.commit()
    await session.refresh(log)
    return log
