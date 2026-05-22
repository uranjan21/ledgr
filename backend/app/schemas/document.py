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
    uploaded_by: UUID | None
    created_at: datetime
