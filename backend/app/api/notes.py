from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.note import Note
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.note import NoteCreate, NoteRead

router = APIRouter(prefix="/notes", tags=["notes"])


@router.get("", response_model=list[NoteRead])
async def list_notes(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Note).where(Note.firm_id == firm_id, Note.client_id == client_id).order_by(Note.created_at.desc())
    result = await session.execute(q)
    return [NoteRead(**n.model_dump()) for n in result.scalars().all()]


@router.post("", response_model=NoteRead, status_code=201)
async def create_note(
    body: NoteCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    note = Note(firm_id=firm_id, client_id=body.client_id, body=body.body, created_by=user.id)
    session.add(note)
    await session.flush()

    timeline = TimelineEntry(
        firm_id=firm_id,
        client_id=body.client_id,
        entry_type="note",
        ref_id=note.id,
        summary=f"Note added: {body.body[:80]}{'...' if len(body.body) > 80 else ''}",
    )
    session.add(timeline)
    await session.commit()
    await session.refresh(note)
    return NoteRead(**note.model_dump())
