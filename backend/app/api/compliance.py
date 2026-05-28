from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.timeline import TimelineEntry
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
