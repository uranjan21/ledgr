from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id, require_owner
from app.models.salary import SalaryRecord
from app.models.user import User

router = APIRouter(prefix="/salary", tags=["salary"])


class SalaryCreate(BaseModel):
    user_id: UUID
    month: str                 # YYYY-MM
    gross_salary: float
    deductions: float = 0
    notes: str | None = None


class SalaryUpdate(BaseModel):
    gross_salary: float | None = None
    deductions: float | None = None
    status: str | None = None  # pending | paid | on_hold
    paid_on: date | None = None
    payment_ref: str | None = None
    notes: str | None = None


class SalaryRead(BaseModel):
    id: UUID
    firm_id: UUID
    user_id: UUID
    month: str
    gross_salary: float
    deductions: float
    net_salary: float
    status: str
    paid_on: date | None
    payment_ref: str | None
    notes: str | None
    created_at: datetime
    employee_name: str | None = None


@router.get("", response_model=list[SalaryRead])
async def list_salary_records(
    user_id: UUID | None = None,
    month: str | None = None,
    status_filter: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    caller: User = Depends(require_owner),
):
    q = select(SalaryRecord, User.name).join(User, SalaryRecord.user_id == User.id).where(SalaryRecord.firm_id == firm_id)
    if user_id:
        q = q.where(SalaryRecord.user_id == user_id)
    if month:
        q = q.where(SalaryRecord.month == month)
    if status_filter:
        q = q.where(SalaryRecord.status == status_filter)
    q = q.order_by(SalaryRecord.month.desc(), User.name)
    result = await session.execute(q)
    return [SalaryRead(**r.model_dump(), employee_name=name) for r, name in result.all()]


@router.post("", response_model=SalaryRead, status_code=201)
async def create_salary_record(
    body: SalaryCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    caller: User = Depends(require_owner),
):
    # Check duplicate for same user+month
    existing = await session.execute(
        select(SalaryRecord).where(
            SalaryRecord.firm_id == firm_id,
            SalaryRecord.user_id == body.user_id,
            SalaryRecord.month == body.month,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail=f"Salary record for {body.month} already exists for this employee")

    employee = await session.get(User, body.user_id)
    if not employee or employee.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Employee not found")

    record = SalaryRecord(
        firm_id=firm_id,
        user_id=body.user_id,
        month=body.month,
        gross_salary=body.gross_salary,
        deductions=body.deductions,
        net_salary=body.gross_salary - body.deductions,
        notes=body.notes,
        created_by=caller.id,
    )
    session.add(record)
    await session.commit()
    await session.refresh(record)
    return SalaryRead(**record.model_dump(), employee_name=employee.name)


@router.patch("/{record_id}", response_model=SalaryRead)
async def update_salary_record(
    record_id: UUID,
    body: SalaryUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    caller: User = Depends(require_owner),
):
    record = await session.get(SalaryRecord, record_id)
    if not record or record.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Record not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(record, field, value)

    # Recalculate net if gross/deductions changed
    record.net_salary = record.gross_salary - record.deductions
    record.updated_at = datetime.now(timezone.utc)

    # Auto-set paid_on if marking as paid
    if body.status == "paid" and not record.paid_on:
        record.paid_on = date.today()

    session.add(record)
    await session.commit()
    await session.refresh(record)

    employee = await session.get(User, record.user_id)
    return SalaryRead(**record.model_dump(), employee_name=employee.name if employee else None)


@router.delete("/{record_id}", status_code=204)
async def delete_salary_record(
    record_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    caller: User = Depends(require_owner),
):
    record = await session.get(SalaryRecord, record_id)
    if not record or record.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Record not found")
    await session.delete(record)
    await session.commit()


@router.get("/summary", response_model=list[dict])
async def salary_summary(
    month: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    caller: User = Depends(require_owner),
):
    """Per-employee salary summary — total paid, pending, YTD."""
    q = select(SalaryRecord, User.name).join(User, SalaryRecord.user_id == User.id).where(SalaryRecord.firm_id == firm_id)
    if month:
        q = q.where(SalaryRecord.month == month)
    result = await session.execute(q)
    rows = result.all()

    from collections import defaultdict
    summary: dict[str, dict] = defaultdict(lambda: {"employee_name": "", "user_id": "", "total_gross": 0, "total_net": 0, "paid_count": 0, "pending_count": 0, "records": []})
    for r, name in rows:
        s = summary[str(r.user_id)]
        s["employee_name"] = name
        s["user_id"] = str(r.user_id)
        s["total_gross"] += r.gross_salary
        s["total_net"] += r.net_salary
        if r.status == "paid":
            s["paid_count"] += 1
        else:
            s["pending_count"] += 1
        s["records"].append({"month": r.month, "net": r.net_salary, "status": r.status})

    return list(summary.values())
