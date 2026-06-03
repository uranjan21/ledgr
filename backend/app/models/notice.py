"""Government / statutory notices logged against a client.

A logged notice optionally auto-creates a deterministic compliance deadline
(ComplianceEvent) and a follow-up Task when a response_due date is set.
"""
import uuid
from datetime import date, datetime, timezone

from sqlmodel import Field, SQLModel


class Notice(SQLModel, table=True):
    __tablename__ = "notices"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    notice_type: str = Field(max_length=50)        # GST | Income Tax | TDS | ROC / MCA | PF / ESI | Other
    authority: str = Field(default="", max_length=255)  # issuing dept/office
    notice_date: date
    response_due: date | None = Field(default=None)
    status: str = Field(default="open", max_length=20)  # open | in_progress | responded | closed
    reference_no: str | None = Field(default=None, max_length=255)
    subject: str = Field(default="", max_length=500)
    notes: str | None = Field(default=None)

    # Links to the deterministic artefacts auto-created when a response_due is set.
    created_event_id: uuid.UUID | None = Field(default=None)
    created_task_id: uuid.UUID | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
