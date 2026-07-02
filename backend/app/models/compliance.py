import uuid
from datetime import date, datetime, timezone

from sqlmodel import Field, SQLModel


class ComplianceProfile(SQLModel, table=True):
    __tablename__ = "compliance_profiles"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", unique=True, index=True)
    gst_applicable: bool = Field(default=False)
    gst_scheme: str | None = Field(default=None)
    tds_applicable: bool = Field(default=False)
    itr_type: str | None = Field(default=None, max_length=20)
    roc_applicable: bool = Field(default=False)
    audit_applicable: bool = Field(default=False)
    notes: str | None = Field(default=None)


class ComplianceEvent(SQLModel, table=True):
    __tablename__ = "compliance_events"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)
    kind: str = Field(max_length=50)
    title: str = Field(max_length=500)
    period_label: str | None = Field(default=None, max_length=100)
    due_date: date
    status: str = Field(default="upcoming")
    filed_on: date | None = Field(default=None)
    proof_document_id: uuid.UUID | None = Field(default=None, foreign_key="documents.id")
    govt_sync_status: str | None = Field(default=None, max_length=50)
    govt_sync_message: str | None = Field(default=None)
    last_synced_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
