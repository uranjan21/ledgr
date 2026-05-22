from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.client import Client
from app.services.deadline_engine import generate_deadlines_for_client, refresh_all_statuses

router = APIRouter(prefix="/compliance", tags=["compliance"])


@router.post("/generate/{client_id}")
async def generate_client_deadlines(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    count = await generate_deadlines_for_client(client_id, firm_id, session)
    return {"generated": count}


@router.post("/generate-all")
async def generate_all_deadlines(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(
        select(Client).where(Client.firm_id == firm_id, Client.is_archived == False, Client.deleted_at == None)
    )
    total = 0
    for client in result.scalars().all():
        total += await generate_deadlines_for_client(client.id, firm_id, session)
    return {"generated": total}


@router.post("/refresh-statuses")
async def refresh_statuses(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    await refresh_all_statuses(firm_id, session)
    return {"status": "refreshed"}
