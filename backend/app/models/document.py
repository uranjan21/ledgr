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
    mime_type: str | None = Field(default=None, max_length=100)
    size: int | None = Field(default=None)
    doc_class: str | None = Field(default=None, max_length=100)
    ai_summary: str | None = Field(default=None)
    extracted_fields: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    uploaded_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
