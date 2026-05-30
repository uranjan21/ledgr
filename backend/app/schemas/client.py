from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, field_validator


class DocChecklistItemCreate(BaseModel):
    """One document requirement selected during client onboarding."""
    doc_type: str
    label: str
    service_type: str                   # gst | tds | itr | roc | audit
    frequency: str                      # monthly | quarterly | annually
    required: bool = True
    is_custom: bool = False
    description: str = ""


class ComplianceProfileCreate(BaseModel):
    gst_applicable: bool = False
    gst_scheme: str | None = None
    tds_applicable: bool = False
    itr_type: str | None = None
    roc_applicable: bool = False
    audit_applicable: bool = False
    notes: str | None = None


class ComplianceProfileRead(ComplianceProfileCreate):
    id: UUID
    client_id: UUID


class ClientCreate(BaseModel):
    name: str
    client_type: str = "individual"
    pan: str | None = None
    gstin: str | None = None
    cin: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    mobile: str | None = None
    address: str | None = None
    status: str = "active"
    tags: list[str] = []
    onboarded_on: date | None = None
    assigned_user_id: UUID | None = None
    priority: str = "medium"
    gst_frequency: str | None = None
    billing_amount: float | None = None
    billing_frequency: str | None = None
    portal_username: str | None = None
    portal_password_hint: str | None = None
    compliance_profile: ComplianceProfileCreate | None = None
    doc_checklist: list[DocChecklistItemCreate] = []


class ClientUpdate(BaseModel):
    name: str | None = None
    client_type: str | None = None
    pan: str | None = None
    gstin: str | None = None
    cin: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    mobile: str | None = None
    address: str | None = None
    status: str | None = None
    tags: list[str] | None = None
    assigned_user_id: UUID | None = None
    priority: str | None = None
    gst_frequency: str | None = None
    billing_amount: float | None = None
    billing_frequency: str | None = None
    portal_username: str | None = None
    portal_password_hint: str | None = None


class ClientRead(BaseModel):
    id: UUID
    firm_id: UUID
    name: str
    client_type: str
    pan: str | None
    gstin: str | None
    cin: str | None
    email: str | None
    phone: str | None
    mobile: str | None
    address: str | None
    status: str
    tags: list[str]
    onboarded_on: date | None
    assigned_user_id: UUID | None
    is_archived: bool
    priority: str
    gst_frequency: str | None
    billing_amount: float | None
    billing_frequency: str | None
    portal_username: str | None
    portal_password_hint: str | None
    created_at: datetime
    updated_at: datetime
    compliance_profile: ComplianceProfileRead | None = None
