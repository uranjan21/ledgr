from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.compliance import ComplianceProfile
from app.models.document_checklist import DocumentChecklist
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.client import ClientCreate, ClientRead, ClientUpdate, ComplianceProfileCreate, ComplianceProfileRead

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("", response_model=list[ClientRead])
async def list_clients(
    status_filter: str | None = None,
    search: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Client).where(Client.firm_id == firm_id, Client.is_archived == False, Client.deleted_at == None)
    if status_filter:
        q = q.where(Client.status == status_filter)
    if search:
        q = q.where(Client.name.ilike(f"%{search}%"))
    q = q.order_by(Client.name)
    result = await session.execute(q)
    clients = result.scalars().all()

    if not clients:
        return []

    # Fetch all compliance profiles in ONE query instead of one per client (N+1).
    client_ids = [c.id for c in clients]
    cp_result = await session.execute(
        select(ComplianceProfile).where(ComplianceProfile.client_id.in_(client_ids))
    )
    cp_by_client = {cp.client_id: cp for cp in cp_result.scalars().all()}

    return [
        ClientRead(
            **c.model_dump(),
            compliance_profile=(
                ComplianceProfileRead(**cp_by_client[c.id].model_dump())
                if c.id in cp_by_client else None
            ),
        )
        for c in clients
    ]


@router.post("", response_model=ClientRead, status_code=status.HTTP_201_CREATED)
async def create_client(
    body: ClientCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = Client(firm_id=firm_id, **body.model_dump(exclude={"compliance_profile"}))
    session.add(client)
    await session.flush()

    cp = None
    if body.compliance_profile:
        cp = ComplianceProfile(client_id=client.id, **body.compliance_profile.model_dump())
        session.add(cp)

    timeline = TimelineEntry(
        firm_id=firm_id,
        client_id=client.id,
        entry_type="system",
        summary=f"Client '{client.name}' onboarded",
    )
    session.add(timeline)

    # Seed document checklist items selected during onboarding
    if body.doc_checklist:
        from datetime import date
        today = date.today()
        # Compute a human-readable period string for the current month
        period = today.strftime("%B %Y")           # e.g. "May 2026"

        for item in body.doc_checklist:
            checklist_item = DocumentChecklist(
                firm_id=firm_id,
                client_id=client.id,
                doc_type=item.doc_type,
                label=item.label,
                service_type=item.service_type,
                frequency=item.frequency,
                required=item.required,
                is_custom=item.is_custom,
                status="pending",
                period=period,
            )
            session.add(checklist_item)

    await session.commit()
    await session.refresh(client)

    return ClientRead(
        **client.model_dump(),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.get("/{client_id}", response_model=ClientRead)
async def get_client(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id or client.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Client not found")

    cp_result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client.id))
    cp = cp_result.scalar_one_or_none()

    return ClientRead(
        **client.model_dump(),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.patch("/{client_id}", response_model=ClientRead)
async def update_client(
    client_id: UUID,
    body: ClientUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id or client.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Client not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(client, field, value)
    session.add(client)
    await session.commit()
    await session.refresh(client)

    cp_result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client.id))
    cp = cp_result.scalar_one_or_none()

    return ClientRead(
        **client.model_dump(),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.put("/{client_id}/compliance-profile", response_model=ComplianceProfileRead)
async def upsert_compliance_profile(
    client_id: UUID,
    body: ComplianceProfileCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client_id))
    cp = result.scalar_one_or_none()

    if cp:
        for field, value in body.model_dump().items():
            setattr(cp, field, value)
    else:
        cp = ComplianceProfile(client_id=client_id, **body.model_dump())

    session.add(cp)
    await session.commit()
    await session.refresh(cp)
    return ComplianceProfileRead(**cp.model_dump())
