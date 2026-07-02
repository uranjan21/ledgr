from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel


class ComplianceEventCreate(BaseModel):
    client_id: UUID
    kind: str
    title: str
    period_label: str | None = None
    due_date: date
    status: str = "upcoming"


class ComplianceEventUpdate(BaseModel):
    status: str | None = None
    filed_on: date | None = None
    proof_document_id: UUID | None = None
    due_date: date | None = None
    title: str | None = None


class ComplianceEventRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    kind: str
    title: str
    period_label: str | None
    due_date: date
    status: str
    filed_on: date | None
    proof_document_id: UUID | None
    govt_sync_status: str | None = None
    govt_sync_message: str | None = None
    last_synced_at: datetime | None = None
    created_at: datetime
    client_name: str | None = None
