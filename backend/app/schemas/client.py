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


class ClientCredentialCreateSchema(BaseModel):
    portal: str
    username: str
    password_cleartext: str

ITR_TYPES = ("audited", "non_audited", "salaried")


class ComplianceProfileCreate(BaseModel):
    gst_applicable: bool = False
    gst_scheme: str | None = None
    tds_applicable: bool = False
    itr_type: str | None = None
    roc_applicable: bool = False
    audit_applicable: bool = False
    notes: str | None = None

    @field_validator("itr_type")
    @classmethod
    def _validate_itr_type(cls, v: str | None) -> str | None:
        if v is not None and v not in ITR_TYPES:
            raise ValueError(f"itr_type must be one of {ITR_TYPES}")
        return v


class ComplianceProfileRead(ComplianceProfileCreate):
    id: UUID
    client_id: UUID


class ClientGroupCreate(BaseModel):
    name: str


class ClientGroupRead(BaseModel):
    id: UUID
    firm_id: UUID
    name: str
    client_count: int = 0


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
    group_id: UUID | None = None
    onboarded_on: date | None = None
    assigned_user_id: UUID | None = None
    priority: str = "medium"
    gst_frequency: str | None = None
    billing_amount: float | None = None
    billing_frequency: str | None = None
    compliance_profile: ComplianceProfileCreate | None = None
    doc_checklist: list[DocChecklistItemCreate] = []
    portal_credentials: list[ClientCredentialCreateSchema] = []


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
    group_id: UUID | None = None
    assigned_user_id: UUID | None = None
    priority: str | None = None
    gst_frequency: str | None = None
    billing_amount: float | None = None
    billing_frequency: str | None = None
    is_archived: bool | None = None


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
    group_id: UUID | None
    onboarding_status: str
    onboarded_on: date | None
    assigned_user_id: UUID | None
    is_archived: bool
    priority: str
    gst_frequency: str | None
    billing_amount: float | None
    billing_frequency: str | None
    created_at: datetime
    updated_at: datetime
    compliance_profile: ComplianceProfileRead | None = None


class ClientApprove(BaseModel):
    billing_amount: float | None = None
    billing_frequency: str | None = None
