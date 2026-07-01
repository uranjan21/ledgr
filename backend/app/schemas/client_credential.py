from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class ClientCredentialCreate(BaseModel):
    label: str
    username: str | None = None
    password: str | None = None
    notes: str | None = None


class ClientCredentialUpdate(BaseModel):
    label: str | None = None
    username: str | None = None
    password: str | None = None
    notes: str | None = None


class ClientCredentialRead(BaseModel):
    id: UUID
    client_id: UUID
    label: str
    username: str | None
    has_password: bool
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ClientCredentialReveal(BaseModel):
    password: str | None
