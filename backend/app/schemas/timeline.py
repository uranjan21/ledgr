from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class TimelineEntryRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    entry_type: str
    ref_id: UUID | None
    summary: str
    created_at: datetime
