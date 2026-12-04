from uuid import UUID
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id, is_staff, require_owner
from app.models.client import Client
from app.models.compliance import ComplianceProfile
from app.models.document_checklist import DocumentChecklist
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.schemas.client import (
    ClientApprove,
    ClientCreate,
    ClientRead,
    ClientUpdate,
    ComplianceProfileCreate,
    ComplianceProfileRead,
)

router = APIRouter(prefix="/clients", tags=["clients"])


def _reject_billing_fields_if_not_owner(user: User, has_billing_fields: bool) -> None:
    """Billing setup (retainer amount/frequency) is Admin(owner)-only; employees onboard
    everything else and leave billing for the Admin to configure at approval time."""
    if has_billing_fields and user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the firm Admin (owner) can set billing amount/frequency for a client.",
        )


def _redact_billing_for_staff(payload: dict, user: User) -> dict:
    """Strip a client's retainer fee from reads by staff.

    Writing these fields is already owner-only (see above), but every role
    could read them, so a staff account could pull the firm's whole fee book
    from the client list. Owners and maintainers manage clients and keep the
    visibility; staff lose only the fee, not the client.
    """
    if is_staff(user):
        payload = {**payload, "billing_amount": None, "billing_frequency": None}
    return payload


@router.get("", response_model=list[ClientRead])
async def list_clients(
    status_filter: str | None = None,
    search: str | None = None,
    group_id: UUID | None = None,
    onboarding_status: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    q = select(Client).where(Client.firm_id == firm_id, Client.is_archived == False, Client.deleted_at == None)
    if status_filter:
        q = q.where(Client.status == status_filter)
    if search:
        q = q.where(Client.name.ilike(f"%{search}%"))
    if group_id:
        q = q.where(Client.group_id == group_id)
    # By default, hide clients still awaiting Admin approval from the everyday
    # client list — billing/filing isn't live for them yet. Pass an explicit
    # onboarding_status to see a specific bucket (e.g. the approval queue).
    q = q.where(Client.onboarding_status == onboarding_status) if onboarding_status else q.where(Client.onboarding_status == "approved")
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
            **_redact_billing_for_staff(c.model_dump(), user),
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
    _reject_billing_fields_if_not_owner(user, body.billing_amount is not None or body.billing_frequency is not None)

    onboarding_status = "approved" if user.role == "owner" else "pending_approval"
    client = Client(
        firm_id=firm_id, onboarding_status=onboarding_status,
        **body.model_dump(exclude={"compliance_profile", "doc_checklist", "portal_credentials"}),
    )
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
        summary=(
            f"Client '{client.name}' onboarded by {user.name} — awaiting Admin approval"
            if onboarding_status == "pending_approval"
            else f"Client '{client.name}' onboarded"
        ),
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

    if getattr(body, "portal_credentials", None):
        from app.models.client_credential import ClientCredential
        from app.core.crypto import encrypt_secret
        for cred in body.portal_credentials:
            cc = ClientCredential(
                client_id=client.id,
                firm_id=firm_id,
                label=cred.portal,
                username=cred.username,
                password_encrypted=encrypt_secret(cred.password_cleartext)
            )
            session.add(cc)

    await session.commit()
    await session.refresh(client)

    return ClientRead(
        **_redact_billing_for_staff(client.model_dump(), user),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.get("/{client_id}", response_model=ClientRead)
async def get_client(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id or client.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Client not found")

    cp_result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client.id))
    cp = cp_result.scalar_one_or_none()

    return ClientRead(
        **_redact_billing_for_staff(client.model_dump(), user),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.patch("/{client_id}", response_model=ClientRead)
async def update_client(
    client_id: UUID,
    body: ClientUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id or client.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Client not found")

    body_fields = body.model_dump(exclude_unset=True)
    _reject_billing_fields_if_not_owner(user, "billing_amount" in body_fields or "billing_frequency" in body_fields)

    for field, value in body_fields.items():
        setattr(client, field, value)
    session.add(client)
    await session.commit()
    await session.refresh(client)

    cp_result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client.id))
    cp = cp_result.scalar_one_or_none()

    return ClientRead(
        **_redact_billing_for_staff(client.model_dump(), user),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.post("/{client_id}/approve", response_model=ClientRead)
async def approve_client(
    client_id: UUID,
    body: ClientApprove,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    owner: User = Depends(require_owner),
):
    """Admin approves an employee-onboarded client, optionally setting billing at the same time."""
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id or client.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Client not found")
    if client.onboarding_status == "approved":
        raise HTTPException(status_code=409, detail="Client is already approved.")

    client.onboarding_status = "approved"
    if body.billing_amount is not None:
        client.billing_amount = body.billing_amount
    if body.billing_frequency is not None:
        client.billing_frequency = body.billing_frequency
    session.add(client)

    session.add(TimelineEntry(
        firm_id=firm_id, client_id=client.id, entry_type="system",
        summary=f"Client '{client.name}' approved by {owner.name}",
    ))

    await session.commit()
    await session.refresh(client)

    cp_result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client.id))
    cp = cp_result.scalar_one_or_none()
    return ClientRead(
        **client.model_dump(),
        compliance_profile=ComplianceProfileRead(**cp.model_dump()) if cp else None,
    )


@router.post("/{client_id}/reject", response_model=ClientRead)
async def reject_client(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    owner: User = Depends(require_owner),
):
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id or client.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Client not found")

    client.onboarding_status = "rejected"
    session.add(client)
    session.add(TimelineEntry(
        firm_id=firm_id, client_id=client.id, entry_type="system",
        summary=f"Client '{client.name}' onboarding rejected by {owner.name}",
    ))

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


@router.delete("/{client_id}", status_code=204)
async def delete_client(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    owner: User = Depends(require_owner),
):
    """Soft delete (archive) a client."""
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    client.is_archived = True
    client.deleted_at = datetime.now(timezone.utc)
    session.add(client)
    
    session.add(TimelineEntry(
        firm_id=firm_id, client_id=client.id, entry_type="system",
        summary=f"Client '{client.name}' was soft-deleted by {owner.name}",
    ))

    await session.commit()
