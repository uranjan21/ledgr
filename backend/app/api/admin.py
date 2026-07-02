from datetime import datetime, timezone
from uuid import UUID

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

# Type alias used by Staff schemas. Adding new roles requires touching this AND
# the deps in core/deps.py — keep them in sync.
StaffRole = Literal["owner", "maintainer", "staff"]

from app.core.database import get_session
from app.core.deps import get_firm_id, require_owner
from app.core.security import hash_password
from app.models.audit_log import AuditLog
from app.models.invoice import Invoice
from app.models.task import Task
from app.models.user import User

router = APIRouter(prefix="/admin", tags=["admin"])


class StaffUpdate(BaseModel):
    """Mutation schema — only allow whitelisted fields, with role validated."""
    model_config = {"extra": "forbid"}

    name: str | None = None
    role: StaffRole | None = None


class StaffCreate(BaseModel):
    model_config = {"extra": "forbid"}

    name: str
    email: str
    password: str
    role: StaffRole = "staff"


@router.get("/staff", dependencies=[Depends(require_owner)])
async def list_staff(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    result = await session.execute(select(User).where(User.firm_id == firm_id).order_by(User.name))
    users = result.scalars().all()
    return [{"id": str(u.id), "name": u.name, "email": u.email, "role": u.role, "avatar_url": u.avatar_url, "created_at": u.created_at.isoformat()} for u in users]


@router.post("/staff", dependencies=[Depends(require_owner)], status_code=201)
async def create_staff(
    body: StaffCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    existing = await session.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already in use")
    staff = User(
        firm_id=firm_id, name=body.name, email=body.email,
        role=body.role, password_hash=hash_password(body.password),
    )
    session.add(staff)
    await session.commit()
    await session.refresh(staff)
    return {"id": str(staff.id), "name": staff.name, "email": staff.email, "role": staff.role}


@router.patch("/staff/{user_id}", dependencies=[Depends(require_owner)])
async def update_staff(
    user_id: UUID,
    body: StaffUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    user = await session.get(User, user_id)
    if not user or user.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="User not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return {"id": str(user.id), "name": user.name, "email": user.email, "role": user.role}


@router.delete("/staff/{user_id}", status_code=204, dependencies=[Depends(require_owner)])
async def delete_staff(
    user_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    caller: User = Depends(require_owner),
):
    user = await session.get(User, user_id)
    if not user or user.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == caller.id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    await session.delete(user)
    await session.commit()


@router.get("/staff/{user_id}/stats", dependencies=[Depends(require_owner)])
async def get_staff_stats(
    user_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    user = await session.get(User, user_id)
    if not user or user.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="User not found")

    tasks_done = (await session.execute(
        select(func.count()).select_from(Task).where(
            Task.firm_id == firm_id, Task.assignee_id == user_id, Task.status == "done"
        )
    )).scalar() or 0

    tasks_pending = (await session.execute(
        select(func.count()).select_from(Task).where(
            Task.firm_id == firm_id, Task.assignee_id == user_id, Task.status != "done"
        )
    )).scalar() or 0

    # Filter to this user's activity only — the firm_id filter alone would
    # return the entire firm's audit trail, leaking every action to whoever
    # is viewing one staff member's stats page. TimelineEntry has no actor
    # column (it's per-client, not per-user) — AuditLog (actor_user_id) is
    # the one that's actually scoped to who did something.
    audit = await session.execute(
        select(AuditLog)
        .where(AuditLog.firm_id == firm_id, AuditLog.actor_user_id == user_id)
        .order_by(AuditLog.created_at.desc())
        .limit(50)
    )

    return {
        "user": {"id": str(user.id), "name": user.name, "email": user.email, "role": user.role},
        "tasks_done": tasks_done,
        "tasks_pending": tasks_pending,
        "recent_activity": [
            {"summary": a.action.replace("_", " ").title(), "type": a.target_type, "created_at": a.created_at.isoformat()}
            for a in audit.scalars().all()
        ],
    }


@router.get("/payments", dependencies=[Depends(require_owner)])
async def payment_overview(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Payment overview — single query via GROUP BY instead of N+1 per client."""
    from collections import defaultdict
    from app.models.client import Client
    from sqlalchemy import case

    # Fetch all invoices for the firm in one query, join client name
    inv_result = await session.execute(
        select(Invoice, Client.name)
        .join(Client, Invoice.client_id == Client.id)
        .where(Invoice.firm_id == firm_id, Client.is_archived == False)
    )
    rows = inv_result.all()

    # Aggregate in Python — avoids complex GROUP BY with conditional sums
    agg: dict[str, dict] = defaultdict(lambda: {
        "client_name": "",
        "total_billed": 0.0,
        "total_paid": 0.0,
        "total_outstanding": 0.0,
        "invoice_count": 0,
    })
    for inv, client_name in rows:
        key = str(inv.client_id)
        a = agg[key]
        a["client_name"] = client_name
        a["total_billed"] += inv.total
        a["invoice_count"] += 1
        if inv.status == "paid":
            a["total_paid"] += inv.total
        if inv.status in ("sent", "overdue"):
            a["total_outstanding"] += inv.total

    overview = [
        {"client_id": cid, **data}
        for cid, data in agg.items()
    ]
    return sorted(overview, key=lambda x: x["total_outstanding"], reverse=True)
