import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class DocumentChecklist(SQLModel, table=True):
    __tablename__ = "document_checklists"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    # What document
    doc_type: str = Field(max_length=100)
    label: str = Field(max_length=255)

    # Which service and filing frequency this belongs to
    service_type: str | None = Field(default=None, max_length=50)   # gst | tds | itr | roc | audit
    frequency: str | None = Field(default=None, max_length=20)       # monthly | quarterly | annually

    # Is this document required or just recommended
    required: bool = Field(default=True)

    # Was this manually added by the CA (vs template-generated)
    is_custom: bool = Field(default=False)

    # Tracking
    status: str = Field(default="pending")          # pending | received | not_applicable | reminded
    period: str | None = Field(default=None, max_length=50)          # e.g. "May 2026", "Q1 FY 2026-27"
    notes: str | None = Field(default=None)
    received_date: datetime | None = Field(default=None)
    document_id: uuid.UUID | None = Field(default=None, foreign_key="documents.id")
    last_reminded_at: datetime | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
