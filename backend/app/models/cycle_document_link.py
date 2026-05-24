"""Link submitted documents to filing cycles."""
import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class CycleDocumentLink(SQLModel, table=True):
    __tablename__ = "cycle_document_links"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    cycle_id: uuid.UUID = Field(foreign_key="gst_filing_cycles.id", index=True)
    document_id: uuid.UUID = Field(foreign_key="documents.id", index=True)

    # CA's assessment
    is_relevant: bool = Field(default=True)
    notes: str | None = Field(default=None)

    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
