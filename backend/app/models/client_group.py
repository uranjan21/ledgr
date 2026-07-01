import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class ClientGroup(SQLModel, table=True):
    """Groups clients together (e.g. 'JP Group') for filtering/reporting."""
    __tablename__ = "client_groups"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
