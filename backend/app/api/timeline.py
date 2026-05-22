from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.timeline import TimelineEntry
from app.schemas.timeline import TimelineEntryRead

router = APIRouter(prefix="/timeline", tags=["timeline"])


@router.get("", response_model=list[TimelineEntryRead])
async def get_timeline(
    client_id: UUID,
    limit: int = 50,
    offset: int = 0,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = (
        select(TimelineEntry)
        .where(TimelineEntry.firm_id == firm_id, TimelineEntry.client_id == client_id)
        .order_by(TimelineEntry.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    result = await session.execute(q)
    return [TimelineEntryRead(**t.model_dump()) for t in result.scalars().all()]
