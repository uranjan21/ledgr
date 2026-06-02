import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class Document(SQLModel, table=True):
    __tablename__ = "documents"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)
    filename: str = Field(max_length=500)
    storage_path: str
    mime_type: str | None = Field(default=None, max_length=200)
    size: int | None = Field(default=None)

    # AI analysis
    doc_class: str | None = Field(default=None, max_length=100)
    ai_summary: str | None = Field(default=None)
    extracted_fields: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    ai_analyzed_at: datetime | None = Field(default=None)

    # Source + review workflow (WhatsApp-received docs need CA accept/reject)
    source: str = Field(default="manual", max_length=20)           # manual | portal | whatsapp
    review_status: str = Field(default="accepted", max_length=20)  # pending | accepted | rejected
    review_reason: str | None = Field(default=None)
    reviewed_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    reviewed_at: datetime | None = Field(default=None)
    wa_message_id: str | None = Field(default=None, max_length=128, index=True)

    # Permissions / tracking
    uploaded_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    last_edited_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    last_edited_at: datetime | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
