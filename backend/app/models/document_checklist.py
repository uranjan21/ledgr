import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class DocumentChecklist(SQLModel, table=True):
    __tablename__ = "document_checklists"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)
    doc_type: str = Field(max_length=100)  # e.g. form_16, bank_statement, pan_card
    label: str = Field(max_length=255)      # Human-readable label
    status: str = Field(default="pending")  # pending, received, not_applicable, reminded
    period: str | None = Field(default=None, max_length=50)  # e.g. "FY 2025-26", "Q1 2025"
    notes: str | None = Field(default=None)
    received_date: datetime | None = Field(default=None)
    document_id: uuid.UUID | None = Field(default=None, foreign_key="documents.id")  # linked uploaded doc
    last_reminded_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
