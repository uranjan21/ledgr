import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class GSTFilingCycle(SQLModel, table=True):
    """
    Tracks one GST filing cycle per client per period.
    Period format:
      monthly   → "2026-01", "2026-02" ...
      quarterly → "2026-Q1", "2026-Q2" ...
      annually  → "2025-26"  (Indian FY)

    Status flow:
      pending_data → data_requested → data_received →
      data_verified → filing_in_progress → filed
    """
    __tablename__ = "gst_filing_cycles"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    # Period identification
    period: str = Field(max_length=20)        # e.g. "2026-01", "2026-Q1"
    frequency: str = Field(max_length=20)     # monthly/quarterly/annually
    return_type: str | None = Field(default=None, max_length=30)  # GSTR-3B, GSTR-1, etc.

    # Workflow status
    status: str = Field(default="pending_data", max_length=30)
    # pending_data | data_requested | data_received | data_verified | filing_in_progress | filed

    # Document collection
    doc_status: str = Field(default="not_received", max_length=30)
    # not_received | partially_received | received
    doc_notes: str | None = Field(default=None)

    # Reminder tracking
    reminder_count: int = Field(default=0)
    last_reminder_at: datetime | None = Field(default=None)

    # Filing tracking
    assigned_to: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    portal_opened_at: datetime | None = Field(default=None)
    filed_at: datetime | None = Field(default=None)
    # Email confirmation tracking
    confirmation_email_received_at: datetime | None = Field(default=None)
    gst_portal_url: str | None = Field(default=None)
    escalation_status: str = Field(default="normal", max_length=20)  # normal|escalated|resolved
    acknowledgement_number: str | None = Field(default=None, max_length=100)  # ARN from GST portal

    # GSP/tax-API sync tracking (see app/services/gsp) — populated by the daily
    # sync job and the manual "Sync now" action.
    last_synced_at: datetime | None = Field(default=None)
    last_sync_status: str | None = Field(default=None, max_length=20)  # ok | error | not_configured
    last_sync_error: str | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
