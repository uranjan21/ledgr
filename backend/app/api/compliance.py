from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.ai_limiter import ai_limit
from app.core.features import require_ai
from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.ai_interaction import AIInteraction
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.notice import Notice
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.compliance import ComplianceEventCreate, ComplianceEventRead, ComplianceEventUpdate

router = APIRouter(prefix="/compliance", tags=["compliance"])


@router.get("/events", response_model=list[ComplianceEventRead])
async def list_events(
    client_id: UUID | None = None,
    status_filter: str | None = None,
    kinds: str | None = None,          # comma-separated: tds_payment,tds_return
    start_date: date | None = None,
    end_date: date | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(ComplianceEvent, Client.name).join(Client, ComplianceEvent.client_id == Client.id).where(
        ComplianceEvent.firm_id == firm_id
    )
    if client_id:
        q = q.where(ComplianceEvent.client_id == client_id)
    if status_filter:
        q = q.where(ComplianceEvent.status == status_filter)
    if kinds:
        kind_list = [k.strip() for k in kinds.split(",") if k.strip()]
        if kind_list:
            q = q.where(ComplianceEvent.kind.in_(kind_list))
    if start_date:
        q = q.where(ComplianceEvent.due_date >= start_date)
    if end_date:
        q = q.where(ComplianceEvent.due_date <= end_date)
    q = q.order_by(ComplianceEvent.due_date)

    result = await session.execute(q)
    rows = result.all()
    return [
        ComplianceEventRead(**evt.model_dump(), client_name=client_name)
        for evt, client_name in rows
    ]


@router.post("/events", response_model=ComplianceEventRead, status_code=201)
async def create_event(
    body: ComplianceEventCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    event = ComplianceEvent(firm_id=firm_id, **body.model_dump())
    session.add(event)
    await session.commit()
    await session.refresh(event)
    return ComplianceEventRead(**event.model_dump(), client_name=client.name)


@router.patch("/events/{event_id}", response_model=ComplianceEventRead)
async def update_event(
    event_id: UUID,
    body: ComplianceEventUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    event = await session.get(ComplianceEvent, event_id)
    if not event or event.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Event not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(event, field, value)

    if body.status == "filed" and body.filed_on:
        client = await session.get(Client, event.client_id)
        timeline = TimelineEntry(
            firm_id=firm_id,
            client_id=event.client_id,
            entry_type="filing",
            ref_id=event.id,
            summary=f"{event.title} marked as filed on {body.filed_on}",
        )
        session.add(timeline)

    session.add(event)
    await session.commit()
    await session.refresh(event)

    client = await session.get(Client, event.client_id)
    return ComplianceEventRead(**event.model_dump(), client_name=client.name if client else None)


@router.post("/events/{event_id}/sync", response_model=ComplianceEventRead)
async def sync_event_status(
    event_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    event = await session.get(ComplianceEvent, event_id)
    if not event or event.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Event not found")
        
    client = await session.get(Client, event.client_id)
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    from app.services.gsp import get_adapter, to_govt_status

    result = await get_adapter().check_status(client, kind=event.kind, period_label=event.period_label or "")

    event.govt_sync_status = to_govt_status(result)
    event.govt_sync_message = result.error
    event.last_synced_at = datetime.now(timezone.utc)
    
    session.add(event)
    await session.commit()
    await session.refresh(event)
    
    return ComplianceEventRead(**event.model_dump(), client_name=client.name)


# ── Government / statutory notices ────────────────────────────────────────────
#
# The Notice Inbox: log a notice → it auto-creates a deterministic deadline
# (ComplianceEvent) + a follow-up Task when a response_due is set. An optional
# AI parse step (the ONLY AI touch-point) prefills the form from pasted text.

_NOTICE_STATUSES = {"open", "in_progress", "responded", "closed"}


class NoticeCreate(BaseModel):
    client_id: UUID
    notice_type: str
    authority: str = ""
    notice_date: date
    response_due: date | None = None
    reference_no: str | None = None
    subject: str = ""
    notes: str | None = None


class NoticeRead(BaseModel):
    id: UUID
    client_id: UUID
    client_name: str | None
    notice_type: str
    authority: str
    notice_date: date
    response_due: date | None
    status: str
    reference_no: str | None
    subject: str
    notes: str | None
    created_at: datetime


class NoticeStatusUpdate(BaseModel):
    status: str


class NoticeParseRequest(BaseModel):
    raw_text: str
    client_id: UUID | None = None


def _notice_read(notice: Notice, client_name: str | None) -> NoticeRead:
    return NoticeRead(**notice.model_dump(), client_name=client_name)


@router.get("/notices", response_model=list[NoticeRead])
async def list_notices(
    status: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = (
        select(Notice, Client.name)
        .join(Client, Notice.client_id == Client.id)
        .where(Notice.firm_id == firm_id)
    )
    if status and status != "all":
        q = q.where(Notice.status == status)
    q = q.order_by(Notice.created_at.desc())
    rows = (await session.execute(q)).all()
    return [_notice_read(n, cn) for n, cn in rows]


@router.post("/notices", response_model=NoticeRead, status_code=201)
async def create_notice(
    body: NoticeCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    notice = Notice(
        firm_id=firm_id,
        client_id=body.client_id,
        notice_type=body.notice_type,
        authority=body.authority or "",
        notice_date=body.notice_date,
        response_due=body.response_due,
        reference_no=body.reference_no,
        subject=body.subject or "",
        notes=body.notes,
        status="open",
    )

    # Deterministic side-effects: a notice with a deadline becomes a tracked
    # calendar event + a high-priority task so it can never be silently missed.
    if body.response_due:
        title = body.subject or f"{body.notice_type} Notice"
        event = ComplianceEvent(
            firm_id=firm_id,
            client_id=body.client_id,
            kind="notice",
            title=title,
            due_date=body.response_due,
            status="upcoming",
        )
        session.add(event)
        await session.flush()
        task = Task(
            firm_id=firm_id,
            client_id=body.client_id,
            title=f"Respond to notice: {title}",
            due_date=body.response_due,
            priority="high",
            status="todo",
        )
        session.add(task)
        await session.flush()
        notice.created_event_id = event.id
        notice.created_task_id = task.id

    session.add(notice)
    await session.commit()
    await session.refresh(notice)
    return _notice_read(notice, client.name)


@router.patch("/notices/{notice_id}", response_model=NoticeRead)
async def update_notice_status(
    notice_id: UUID,
    body: NoticeStatusUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    notice = await session.get(Notice, notice_id)
    if not notice or notice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Notice not found")
    if body.status not in _NOTICE_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status")
    notice.status = body.status
    session.add(notice)
    await session.commit()
    await session.refresh(notice)
    client = await session.get(Client, notice.client_id)
    return _notice_read(notice, client.name if client else None)


@router.post("/notices/parse")
async def parse_notice_text(
    body: NoticeParseRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """AI-parse a pasted notice into prefill fields. The only AI step in the
    Notice Inbox — the CA reviews everything before saving."""
    if not body.raw_text or not body.raw_text.strip():
        raise HTTPException(status_code=400, detail="No notice text provided")

    require_ai()
    await ai_limit.check("chat", user.id, firm_id, session)

    from app.ai.notice_parser import parse_notice
    try:
        parsed, tokens = await parse_notice(body.raw_text)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}")

    session.add(AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="chat",
        prompt="notice_parse", response=str(parsed)[:500], tokens=tokens,
    ))
    await session.commit()
    return parsed
