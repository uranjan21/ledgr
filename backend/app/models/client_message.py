import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class ClientMessage(SQLModel, table=True):
    __tablename__ = "client_messages"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    channel: str = Field(default="email")          # email | whatsapp | sms
    trigger: str = Field(default="custom")          # work_done | payment_reminder | doc_request | custom
    subject: str | None = Field(default=None, max_length=300)
    body: str

    status: str = Field(default="draft")           # draft | sent
    sent_at: datetime | None = Field(default=None)
    sent_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")

    # AI draft metadata
    ai_generated: bool = Field(default=False)
    context_note: str | None = Field(default=None)   # what the user told the AI

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
