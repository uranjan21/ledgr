from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.client import Client
from app.models.client_group import ClientGroup
from app.schemas.client import ClientGroupCreate, ClientGroupRead

router = APIRouter(prefix="/client-groups", tags=["client-groups"])


@router.get("", response_model=list[ClientGroupRead])
async def list_client_groups(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = (
        select(ClientGroup, func.count(Client.id))
        .outerjoin(
            Client,
            (Client.group_id == ClientGroup.id) & (Client.deleted_at == None),  # noqa: E711
        )
        .where(ClientGroup.firm_id == firm_id)
        .group_by(ClientGroup.id)
        .order_by(ClientGroup.name)
    )
    result = await session.execute(q)
    return [
        ClientGroupRead(**group.model_dump(), client_count=count)
        for group, count in result.all()
    ]


@router.post("", response_model=ClientGroupRead, status_code=status.HTTP_201_CREATED)
async def create_client_group(
    body: ClientGroupCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    group = ClientGroup(firm_id=firm_id, name=body.name)
    session.add(group)
    await session.commit()
    await session.refresh(group)
    return ClientGroupRead(**group.model_dump(), client_count=0)


@router.patch("/{group_id}", response_model=ClientGroupRead)
async def rename_client_group(
    group_id: UUID,
    body: ClientGroupCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    group = await session.get(ClientGroup, group_id)
    if not group or group.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Group not found")
    group.name = body.name
    session.add(group)
    await session.commit()
    await session.refresh(group)

    count_result = await session.execute(
        select(func.count(Client.id)).where(Client.group_id == group_id, Client.deleted_at == None)  # noqa: E711
    )
    return ClientGroupRead(**group.model_dump(), client_count=count_result.scalar_one())


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_client_group(
    group_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Deletes the group; clients keep their data but are un-grouped."""
    group = await session.get(ClientGroup, group_id)
    if not group or group.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Group not found")

    result = await session.execute(select(Client).where(Client.group_id == group_id))
    for client in result.scalars().all():
        client.group_id = None
        session.add(client)

    await session.delete(group)
    await session.commit()
