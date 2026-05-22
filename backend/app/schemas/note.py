from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class NoteCreate(BaseModel):
    client_id: UUID
    body: str


class NoteRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    body: str
    created_by: UUID | None
    created_at: datetime
