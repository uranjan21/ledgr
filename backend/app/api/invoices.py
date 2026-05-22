from uuid import UUID
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.client import Client
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.timeline import TimelineEntry
from app.schemas.invoice import InvoiceCreate, InvoiceRead, InvoiceUpdate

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
        f"Total: Rs. {invoice.total:,.2f}",
    ])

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


@router.patch("/{invoice_id}", response_model=InvoiceRead)
async def update_invoice(
    invoice_id: UUID,
    body: InvoiceUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    invoice = await session.get(Invoice, invoice_id)
    if not invoice or invoice.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(invoice, field, value)

    session.add(invoice)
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
