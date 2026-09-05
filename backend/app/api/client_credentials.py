from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.crypto import decrypt_secret, encrypt_secret
from app.core.database import get_session
from app.core.deps import get_firm_id, require_maintainer_plus
from app.models.audit_log import AuditLog
from app.models.client import Client
from app.models.client_credential import ClientCredential
from app.models.user import User
from app.schemas.client_credential import (
    ClientCredentialCreate,
    ClientCredentialRead,
    ClientCredentialReveal,
    ClientCredentialUpdate,
)

router = APIRouter(tags=["client-credentials"])


def _to_read(cred: ClientCredential) -> ClientCredentialRead:
    return ClientCredentialRead(
        id=cred.id, client_id=cred.client_id, label=cred.label, username=cred.username,
        has_password=bool(cred.password_encrypted), notes=cred.notes,
        created_at=cred.created_at, updated_at=cred.updated_at,
    )


async def _get_client(client_id: UUID, firm_id: UUID, session: AsyncSession) -> Client:
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")
    return client


@router.get("/clients/{client_id}/credentials", response_model=list[ClientCredentialRead])
async def list_client_credentials(
    client_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    await _get_client(client_id, firm_id, session)
    result = await session.execute(
        select(ClientCredential).where(ClientCredential.client_id == client_id).order_by(ClientCredential.label)
    )
    return [_to_read(c) for c in result.scalars().all()]


@router.post("/clients/{client_id}/credentials", response_model=ClientCredentialRead, status_code=status.HTTP_201_CREATED)
async def create_client_credential(
    client_id: UUID,
    body: ClientCredentialCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    await _get_client(client_id, firm_id, session)
    cred = ClientCredential(
        firm_id=firm_id, client_id=client_id, label=body.label, username=body.username,
        password_encrypted=encrypt_secret(body.password) if body.password else None,
        notes=body.notes,
    )
    session.add(cred)
    await session.commit()
    await session.refresh(cred)
    return _to_read(cred)


@router.patch("/client-credentials/{credential_id}", response_model=ClientCredentialRead)
async def update_client_credential(
    credential_id: UUID,
    body: ClientCredentialUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    cred = await session.get(ClientCredential, credential_id)
    if not cred or cred.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Credential not found")

    data = body.model_dump(exclude_unset=True)
    if "password" in data:
        password = data.pop("password")
        cred.password_encrypted = encrypt_secret(password) if password else None
    for field, value in data.items():
        setattr(cred, field, value)

    session.add(cred)
    await session.commit()
    await session.refresh(cred)
    return _to_read(cred)


@router.delete("/client-credentials/{credential_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_client_credential(
    credential_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    cred = await session.get(ClientCredential, credential_id)
    if not cred or cred.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Credential not found")
    await session.delete(cred)
    await session.commit()


@router.post("/client-credentials/{credential_id}/reveal", response_model=ClientCredentialReveal)
async def reveal_client_credential(
    credential_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(require_maintainer_plus),
):
    """Decrypt and return a stored government-portal password.

    Gated to maintainer+ and audited. These are live credentials for the
    client's GST, e-filing, MCA and TRACES accounts — reading one is more
    sensitive than deleting a document, which is already maintainer-gated, and
    a firm needs to be able to answer "who looked at this, and when".
    """
    cred = await session.get(ClientCredential, credential_id)
    if not cred or cred.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Credential not found")

    session.add(AuditLog(
        firm_id=firm_id,
        actor_user_id=user.id,
        action="credential_revealed",
        target_type="client_credential",
        target_id=cred.id,
        # The label and client, never the secret itself.
        detail={"label": cred.label, "client_id": str(cred.client_id)},
    ))
    await session.commit()

    return ClientCredentialReveal(password=decrypt_secret(cred.password_encrypted))
