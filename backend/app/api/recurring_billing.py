"""Recurring billing config per client + invoice auto-generation."""
from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.invoice import Invoice
from app.models.recurring_billing import RecurringBilling
from app.models.user import User

router = APIRouter(prefix="/recurring-billing", tags=["recurring-billing"])


class RecurringBillingCreate(BaseModel):
    client_id: UUID
    service_name: str
    amount: float
    frequency: str           # monthly / quarterly / annually
    next_billing_date: date
    is_active: bool = True


class RecurringBillingUpdate(BaseModel):
    service_name: str | None = None
    amount: float | None = None
    frequency: str | None = None
    next_billing_date: date | None = None
    is_active: bool | None = None


class RecurringBillingRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    client_name: str | None
    service_name: str
    amount: float
    frequency: str
    next_billing_date: date
    last_billed_date: date | None
    is_active: bool
    created_at: datetime


async def _enrich(rb: RecurringBilling, session: AsyncSession) -> RecurringBillingRead:
    client = await session.get(Client, rb.client_id)
    return RecurringBillingRead(
        **rb.model_dump(),
        client_name=client.name if client else None,
    )


@router.get("", response_model=list[RecurringBillingRead])
async def list_recurring(
    client_id: UUID | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(RecurringBilling).where(RecurringBilling.firm_id == firm_id)
    if client_id:
        q = q.where(RecurringBilling.client_id == client_id)
    result = await session.execute(q)
    items = result.scalars().all()
    return [await _enrich(rb, session) for rb in items]


@router.post("", response_model=RecurringBillingRead, status_code=status.HTTP_201_CREATED)
async def create_recurring(
    body: RecurringBillingCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    rb = RecurringBilling(firm_id=firm_id, **body.model_dump())
    session.add(rb)
    await session.commit()
    await session.refresh(rb)
    return await _enrich(rb, session)


@router.patch("/{rb_id}", response_model=RecurringBillingRead)
async def update_recurring(
    rb_id: UUID,
    body: RecurringBillingUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    rb = await session.get(RecurringBilling, rb_id)
    if not rb or rb.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(rb, field, value)
    session.add(rb)
    await session.commit()
    await session.refresh(rb)
    return await _enrich(rb, session)


@router.delete("/{rb_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recurring(
    rb_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    rb = await session.get(RecurringBilling, rb_id)
    if not rb or rb.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Not found")
    await session.delete(rb)
    await session.commit()


@router.post("/{rb_id}/generate-invoice", response_model=dict)
async def generate_invoice_from_recurring(
    rb_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """
    Auto-generate a draft Invoice from a RecurringBilling record,
    advances next_billing_date by frequency, and returns the new invoice id.
    """
    rb = await session.get(RecurringBilling, rb_id)
    if not rb or rb.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Not found")

    client = await session.get(Client, rb.client_id)

    # Invoice number: stable, readable prefix per client per month, with a
    # sequence suffix so a second invoice in the same month does not collide
    # with uq_invoices_firm_number. Without the suffix, billing a client twice
    # in one month raised IntegrityError and surfaced as a 500.
    now = datetime.now(timezone.utc)
    base = f"INV-{now.year}-{now.month:02d}-{str(rb.client_id)[:4].upper()}"
    taken = set(
        (
            await session.execute(
                select(Invoice.number).where(
                    Invoice.firm_id == firm_id,
                    Invoice.number.like(f"{base}%"),
                )
            )
        )
        .scalars()
        .all()
    )
    inv_number = base
    seq = 1
    while inv_number in taken:
        seq += 1
        inv_number = f"{base}-{seq}"

    gst_rate = 0.18
    amount = rb.amount
    gst_amount = round(amount * gst_rate, 2)
    total = round(amount + gst_amount, 2)

    invoice = Invoice(
        firm_id=firm_id,
        client_id=rb.client_id,
        number=inv_number,
        line_items=[{
            "description": rb.service_name,
            "quantity": 1,
            "rate": amount,
            "amount": amount,
        }],
        subtotal=amount,
        gst_amount=gst_amount,
        total=total,
        status="draft",
        issued_on=now.date(),
    )
    session.add(invoice)

    # Advance next_billing_date
    from dateutil.relativedelta import relativedelta  # type: ignore
    delta_map = {
        "monthly": relativedelta(months=1),
        "quarterly": relativedelta(months=3),
        "annually": relativedelta(years=1),
    }
    delta = delta_map.get(rb.frequency, relativedelta(months=1))
    rb.last_billed_date = rb.next_billing_date
    rb.next_billing_date = rb.next_billing_date + delta
    session.add(rb)

    try:
        await session.commit()
    except IntegrityError:
        # Two concurrent generations picked the same sequence number. The
        # read-then-insert above narrows the window but cannot close it, so
        # report a retryable conflict instead of a 500.
        await session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another invoice was created for this client at the same moment. Please retry.",
        )
    await session.refresh(invoice)
    return {
        "invoice_id": str(invoice.id),
        "invoice_number": invoice.number,
        "total": invoice.total,
        "client_name": client.name if client else None,
    }
