from datetime import datetime, timezone, date
from uuid import UUID
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from pydantic import BaseModel

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id, require_owner
from app.models.client import Client
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.models.whatsapp import WhatsAppConfig, WhatsAppMessage
from app.schemas.invoice import (
    ADJUSTMENT_TYPES,
    InvoiceAdjustmentCreate,
    InvoiceApprovalCreate,
    InvoiceCreate,
    InvoiceRead,
    InvoiceRejectionCreate,
    InvoiceUpdate,
)
from app.services.payments import build_upi_link
from app.services.whatsapp import get_provider

router = APIRouter(prefix="/invoices", tags=["invoices"])


def _pdf_escape(value: object) -> str:
    return str(value).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _simple_invoice_pdf(invoice: Invoice, client: Client, firm: Firm) -> bytes:
    lines = [
        "Invoice",
        f"Number: {invoice.number}",
        f"Issued: {invoice.issued_on or 'Not issued'}",
        f"Due: {invoice.due_on or 'Not set'}",
        "",
        f"From: {firm.name}",
        f"CA: {firm.ca_name}",
        f"Membership: {firm.membership_no or '-'}",
        f"Firm GSTIN: {firm.gstin or '-'}",
        "",
        f"Bill To: {client.name}",
        f"Client GSTIN: {client.gstin or '-'}",
        "",
        "Line Items:",
    ]
    for item in invoice.line_items:
        lines.append(
            f"{item.get('description', '')} | Qty {item.get('quantity', 0)} | "
            f"Rate Rs. {float(item.get('rate', 0)):,.2f} | Amount Rs. {float(item.get('amount', 0)):,.2f}"
        )
    lines.extend([
        "",
        f"Subtotal: Rs. {invoice.subtotal:,.2f}",
        f"GST: Rs. {invoice.gst_amount:,.2f}",
    ])
    if invoice.adjustment_amount > 0:
        lines.append(f"Discount: -Rs. {invoice.adjustment_amount:,.2f}")
    lines.append(f"Total: Rs. {invoice.total:,.2f}")

    y = 780
    content = ["BT", "/F1 11 Tf", "50 800 Td"]
    for line in lines:
        content.append(f"1 0 0 1 50 {y} Tm ({_pdf_escape(line)}) Tj")
        y -= 18
    content.append("ET")
    stream = "\n".join(content).encode("latin-1", errors="replace")

    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for index, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{index} 0 obj\n".encode())
        pdf.extend(obj)
        pdf.extend(b"\nendobj\n")
    xref_at = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode())
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_at}\n%%EOF\n".encode())
    return bytes(pdf)


@router.get("", response_model=list[InvoiceRead])
async def list_invoices(
    client_id: UUID | None = None,
    status_filter: str | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Invoice, Client.name).join(Client, Invoice.client_id == Client.id).where(Invoice.firm_id == firm_id)
    if client_id:
        q = q.where(Invoice.client_id == client_id)
    if status_filter:
        q = q.where(Invoice.status == status_filter)
    q = q.order_by(Invoice.created_at.desc())
    result = await session.execute(q)
    return [InvoiceRead(**inv.model_dump(), client_name=cn) for inv, cn in result.all()]


@router.post("", response_model=InvoiceRead, status_code=201)
async def create_invoice(
    body: InvoiceCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    # Invoice numbers must be unique within a firm (accounting integrity).
    if body.number:
        dup = await session.execute(
            select(Invoice.id).where(Invoice.firm_id == firm_id, Invoice.number == body.number)
        )
        if dup.first() is not None:
            raise HTTPException(status_code=409, detail=f"Invoice number '{body.number}' already exists.")

    invoice = Invoice(firm_id=firm_id, **body.model_dump())
    session.add(invoice)
    await session.flush()

    timeline = TimelineEntry(
        firm_id=firm_id,
        client_id=body.client_id,
        entry_type="invoice",
        ref_id=invoice.id,
        summary=f"Invoice #{invoice.number} created — ₹{invoice.total:,.2f}",
    )
    session.add(timeline)
    await session.commit()
    await session.refresh(invoice)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name)


_APPROVAL_ONLY_STATUSES = {"pending_approval", "approved", "rejected"}


@router.patch("/{invoice_id}", response_model=InvoiceRead)
async def update_invoice(
    invoice_id: UUID,
    body: InvoiceUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    # Editing the number must preserve firm-wide uniqueness.
    if body.number is not None and body.number != invoice.number:
        dup = await session.execute(
            select(Invoice.id).where(
                Invoice.firm_id == firm_id, Invoice.number == body.number, Invoice.id != invoice_id
            )
        )
        if dup.first() is not None:
            raise HTTPException(status_code=409, detail=f"Invoice number '{body.number}' already exists.")

    if body.status in _APPROVAL_ONLY_STATUSES:
        raise HTTPException(
            status_code=422,
            detail="Use the submit-for-approval/approve/reject actions for this status change.",
        )
    # Non-owner staff can't send a draft straight to the client — it must go
    # through Admin approval first. Owners (solo-CA usage) can send directly.
    if body.status == "sent" and invoice.status == "draft" and user.role != "owner":
        raise HTTPException(
            status_code=403,
            detail="Submit this invoice for Admin approval before sending it to the client.",
        )

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(invoice, field, value)

    session.add(invoice)
    await session.commit()
    await session.refresh(invoice)
    client = await session.get(Client, invoice.client_id)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name if client else None)


@router.post("/{invoice_id}/submit-for-approval", response_model=InvoiceRead)
async def submit_invoice_for_approval(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Staff/maintainer hands a draft bill to the Admin (owner) for review before it can be sent."""
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status != "draft":
        raise HTTPException(status_code=422, detail="Only draft invoices can be submitted for approval.")

    invoice.status = "pending_approval"
    session.add(invoice)
    session.add(TimelineEntry(
        firm_id=firm_id, client_id=invoice.client_id, entry_type="invoice", ref_id=invoice.id,
        summary=f"Invoice #{invoice.number} submitted for approval by {user.name}",
    ))
    await session.commit()
    await session.refresh(invoice)
    client = await session.get(Client, invoice.client_id)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name if client else None)


@router.post("/{invoice_id}/approve", response_model=InvoiceRead)
async def approve_invoice(
    invoice_id: UUID,
    body: InvoiceApprovalCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    owner: User = Depends(require_owner),
):
    """Admin approves a submitted bill — may add/subtract line items or apply a discount first."""
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status != "pending_approval":
        raise HTTPException(status_code=422, detail="Only invoices pending approval can be approved.")

    if body.line_items is not None:
        invoice.line_items = body.line_items
    if body.subtotal is not None:
        invoice.subtotal = body.subtotal
    if body.gst_amount is not None:
        invoice.gst_amount = body.gst_amount
    if body.adjustment_amount is not None:
        if body.adjustment_type not in ADJUSTMENT_TYPES:
            raise HTTPException(status_code=422, detail=f"adjustment_type must be one of {ADJUSTMENT_TYPES}")
        invoice.adjustment_amount = body.adjustment_amount
        invoice.adjustment_type = body.adjustment_type
        invoice.adjustment_reason = body.adjustment_reason
        invoice.adjustment_by = owner.id
        invoice.adjustment_at = datetime.now(timezone.utc)

    if invoice.adjustment_amount > invoice.subtotal + invoice.gst_amount:
        raise HTTPException(status_code=422, detail="Adjustment cannot exceed the billed amount.")

    invoice.total = round(invoice.subtotal + invoice.gst_amount - invoice.adjustment_amount, 2)
    invoice.status = "approved"
    session.add(invoice)
    session.add(TimelineEntry(
        firm_id=firm_id, client_id=invoice.client_id, entry_type="invoice", ref_id=invoice.id,
        summary=f"Invoice #{invoice.number} approved by {owner.name} — total ₹{invoice.total:,.2f}",
    ))
    await session.commit()
    await session.refresh(invoice)
    client = await session.get(Client, invoice.client_id)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name if client else None)


@router.post("/{invoice_id}/reject", response_model=InvoiceRead)
async def reject_invoice(
    invoice_id: UUID,
    body: InvoiceRejectionCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    owner: User = Depends(require_owner),
):
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status != "pending_approval":
        raise HTTPException(status_code=422, detail="Only invoices pending approval can be rejected.")

    invoice.status = "rejected"
    session.add(invoice)
    session.add(TimelineEntry(
        firm_id=firm_id, client_id=invoice.client_id, entry_type="invoice", ref_id=invoice.id,
        summary=f"Invoice #{invoice.number} rejected by {owner.name}" + (f": {body.reason}" if body.reason else ""),
    ))
    await session.commit()
    await session.refresh(invoice)
    client = await session.get(Client, invoice.client_id)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name if client else None)


@router.post("/{invoice_id}/adjustment", response_model=InvoiceRead)
async def adjust_invoice(
    invoice_id: UUID,
    body: InvoiceAdjustmentCreate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """
    Reconcile a billed vs. actually-collected mismatch (e.g. billed 5k, client
    paid 4k on relationship terms). Covers both a discount applied before the
    client pays (pre_payment_discount) and one recorded after payment to match
    what was actually received (cash_discount), plus a full write_off.
    """
    if body.adjustment_type not in ADJUSTMENT_TYPES:
        raise HTTPException(status_code=422, detail=f"adjustment_type must be one of {ADJUSTMENT_TYPES}")
    if body.amount < 0:
        raise HTTPException(status_code=422, detail="Adjustment amount cannot be negative.")

    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    max_adjustment = invoice.subtotal + invoice.gst_amount
    if body.amount > max_adjustment:
        raise HTTPException(status_code=422, detail=f"Adjustment cannot exceed the billed amount (₹{max_adjustment:,.2f}).")

    invoice.adjustment_amount = body.amount
    invoice.adjustment_type = body.adjustment_type
    invoice.adjustment_reason = body.reason
    invoice.adjustment_by = user.id
    invoice.adjustment_at = datetime.now(timezone.utc)
    invoice.total = round(invoice.subtotal + invoice.gst_amount - body.amount, 2)
    session.add(invoice)

    session.add(TimelineEntry(
        firm_id=firm_id,
        client_id=invoice.client_id,
        entry_type="invoice",
        ref_id=invoice.id,
        summary=(
            f"Invoice #{invoice.number} adjusted by ₹{body.amount:,.2f} "
            f"({body.adjustment_type.replace('_', ' ')}) — new total ₹{invoice.total:,.2f}"
            + (f": {body.reason}" if body.reason else "")
        ),
    ))

    await session.commit()
    await session.refresh(invoice)
    client = await session.get(Client, invoice.client_id)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name if client else None)


@router.delete("/{invoice_id}", status_code=204)
async def delete_invoice(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Permanently delete an invoice (tenant-scoped). Drops its timeline entries too."""
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    # Remove related timeline entries so the audit trail isn't left dangling.
    refs = await session.execute(
        select(TimelineEntry).where(
            TimelineEntry.firm_id == firm_id,
            TimelineEntry.entry_type == "invoice",
            TimelineEntry.ref_id == invoice_id,
        )
    )
    for entry in refs.scalars().all():
        await session.delete(entry)

    await session.delete(invoice)
    await session.commit()
    return Response(status_code=204)


PAYMENT_METHODS = ("upi", "card", "cash", "bank_transfer", "cheque")


class MarkPaidRequest(BaseModel):
    payment_method: str  # upi | card | cash | bank_transfer | cheque
    payment_reference: str | None = None
    paid_on: date | None = None  # defaults to today
    notes: str | None = None


@router.post("/{invoice_id}/mark-paid", response_model=InvoiceRead)
async def mark_paid(
    invoice_id: UUID,
    body: MarkPaidRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Mark an invoice as paid — records payment method, date, and optional reference."""
    if body.payment_method not in PAYMENT_METHODS:
        raise HTTPException(status_code=422, detail=f"payment_method must be one of {PAYMENT_METHODS}")

    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status == "paid":
        raise HTTPException(status_code=422, detail="Invoice is already paid.")

    from datetime import date as date_type
    invoice.status = "paid"
    invoice.paid_on = body.paid_on or date_type.today()
    invoice.payment_method = body.payment_method
    invoice.payment_reference = body.payment_reference
    session.add(invoice)

    session.add(TimelineEntry(
        firm_id=firm_id,
        client_id=invoice.client_id,
        entry_type="invoice",
        ref_id=invoice.id,
        summary=(
            f"Invoice #{invoice.number} marked paid — ₹{invoice.total:,.2f} via "
            f"{body.payment_method.replace('_', ' ')}"
            + (f" (ref: {body.payment_reference})" if body.payment_reference else "")
        ),
    ))
    await session.commit()
    await session.refresh(invoice)
    client = await session.get(Client, invoice.client_id)
    return InvoiceRead(**invoice.model_dump(), client_name=client.name if client else None)


@router.get("/{invoice_id}/pdf")
async def export_invoice_pdf(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    client = await session.get(Client, invoice.client_id)
    firm = await session.get(Firm, firm_id)
    if not client or not firm:
        raise HTTPException(status_code=404, detail="Invoice context not found")

    rows = "".join(
        f"""
        <tr>
          <td>{escape(str(item.get("description", "")))}</td>
          <td class="num">{float(item.get("quantity", 0)):g}</td>
          <td class="num">Rs. {float(item.get("rate", 0)):,.2f}</td>
          <td class="num">Rs. {float(item.get("amount", 0)):,.2f}</td>
        </tr>
        """
        for item in invoice.line_items
    )
    html = f"""
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body {{ font-family: Arial, sans-serif; color: #111827; font-size: 13px; }}
          .top {{ display: flex; justify-content: space-between; margin-bottom: 32px; }}
          h1 {{ font-size: 28px; margin: 0 0 8px; }}
          h2 {{ font-size: 16px; margin: 0 0 6px; }}
          .muted {{ color: #6b7280; line-height: 1.5; }}
          table {{ width: 100%; border-collapse: collapse; margin-top: 24px; }}
          th {{ text-align: left; background: #f3f4f6; }}
          th, td {{ padding: 10px; border-bottom: 1px solid #e5e7eb; }}
          .num {{ text-align: right; }}
          .totals {{ margin-left: auto; margin-top: 20px; width: 280px; }}
          .totals div {{ display: flex; justify-content: space-between; padding: 6px 0; }}
          .grand {{ font-weight: 700; font-size: 16px; border-top: 1px solid #d1d5db; }}
        </style>
      </head>
      <body>
        <div class="top">
          <div>
            <h1>Invoice</h1>
            <div class="muted">#{escape(invoice.number)}</div>
            <div class="muted">Issued: {invoice.issued_on or "Not issued"}</div>
            <div class="muted">Due: {invoice.due_on or "Not set"}</div>
          </div>
          <div>
            <h2>{escape(firm.name)}</h2>
            <div class="muted">{escape(firm.ca_name)}</div>
            <div class="muted">Membership: {escape(firm.membership_no or "-")}</div>
            <div class="muted">GSTIN: {escape(firm.gstin or "-")}</div>
            <div class="muted">{escape(firm.address or "")}</div>
          </div>
        </div>
        <div>
          <h2>Bill To</h2>
          <div>{escape(client.name)}</div>
          <div class="muted">{escape(client.email or "")}</div>
          <div class="muted">GSTIN: {escape(client.gstin or "-")}</div>
        </div>
        <table>
          <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
          <tbody>{rows}</tbody>
        </table>
        <div class="totals">
          <div><span>Subtotal</span><span>Rs. {invoice.subtotal:,.2f}</span></div>
          <div><span>GST</span><span>Rs. {invoice.gst_amount:,.2f}</span></div>
          {f'<div><span>Discount{" (" + escape(invoice.adjustment_reason) + ")" if invoice.adjustment_reason else ""}</span><span>-Rs. {invoice.adjustment_amount:,.2f}</span></div>' if invoice.adjustment_amount > 0 else ""}
          <div class="grand"><span>Total</span><span>Rs. {invoice.total:,.2f}</span></div>
        </div>
      </body>
    </html>
    """

    try:
        from weasyprint import HTML

        pdf = HTML(string=html).write_pdf()
    except Exception:
        pdf = _simple_invoice_pdf(invoice, client, firm)

    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{invoice.number}.pdf"'},
    )


class SendWhatsAppResult(BaseModel):
    status: str
    upi_link: str | None = None


@router.post("/{invoice_id}/send-whatsapp", response_model=SendWhatsAppResult)
async def send_invoice_whatsapp(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """Send the invoice (amount + UPI pay link) to the client's WhatsApp."""
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")
    client = await session.get(Client, invoice.client_id)
    to = (client.mobile or client.phone) if client else None
    if not to:
        raise HTTPException(status_code=422, detail="Client has no WhatsApp/phone number on file.")

    firm = await session.get(Firm, firm_id)
    upi_link = build_upi_link(firm.upi_id, firm.name, invoice.total, f"Invoice {invoice.number}") if firm and firm.upi_id else None

    lines = [
        f"🧾 *Invoice {invoice.number}* from {firm.name if firm else 'your CA'}",
        f"Amount due: ₹{invoice.total:,.2f}",
    ]
    if invoice.issued_on:
        lines.append(f"Issued: {invoice.issued_on}")
    if upi_link:
        lines.append(f"\nPay instantly via UPI:\n{upi_link}")
    text = "\n".join(lines)

    cfg = (await session.execute(select(WhatsAppConfig).where(WhatsAppConfig.firm_id == firm_id))).scalar_one_or_none()
    provider = get_provider(cfg)
    result = await provider.send_text(to, text)

    session.add(WhatsAppMessage(
        firm_id=firm_id, client_id=invoice.client_id, direction="outbound",
        wa_message_id=result.message_id, to_number=to, msg_type="text",
        body=text, status=result.status, error=result.error,
    ))
    # Move a draft invoice to "sent" once delivered.
    if invoice.status == "draft" and result.status != "failed":
        invoice.status = "sent"
        session.add(invoice)
    await session.commit()
    return SendWhatsAppResult(status=result.status, upi_link=upi_link)
