import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class TimelineEntry(SQLModel, table=True):
    __tablename__ = "timeline_entries"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)
    entry_type: str = Field(default="system")
    ref_id: uuid.UUID | None = Field(default=None)
    summary: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
