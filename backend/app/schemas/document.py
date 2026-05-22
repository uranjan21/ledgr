from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class DocumentRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    filename: str
    storage_path: str
    mime_type: str | None
    size: int | None
    doc_class: str | None
    ai_summary: str | None
    extracted_fields: dict[str, Any] | None
    ai_analyzed_at: datetime | None
    uploaded_by: UUID | None
    last_edited_by: UUID | None
    last_edited_at: datetime | None
    created_at: datetime
