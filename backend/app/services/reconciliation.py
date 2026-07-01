"""GST Reconciliation agent — cross-checks each client's sales vs purchase
registers per period and flags GST integrity issues.

Fully deterministic: it bulk-fetches the firm's already-extracted sales_register
and purchase_register documents + non-archived clients, groups them by
(client, period) in Python (no N+1), and runs pure arithmetic/rule checks over
the extracted ₹-figures. Zero AI tokens. The CA reviews the flags and acts.

Bank statements are intentionally ignored — their "Credits"/"Debits" are
transaction COUNTS, not amounts, so they cannot be reconciled here.
"""
from __future__ import annotations

from collections import defaultdict
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.document import Document

_SEVERITY_RANK = {"high": 0, "medium": 1, "low": 2}

# Standard combined GST slabs (CGST+SGST or IGST), in percent.
_STD_SLABS = (0.0, 5.0, 12.0, 18.0, 28.0)
_SLAB_TOLERANCE = 1.5

_RECON_DOC_CLASSES = ("sales_register", "purchase_register")


def _amount(v) -> float:
    """Parse a value that may be a ₹-string ('₹14,87,279'), a plain number, or
    None into a float. Strips '₹', commas and spaces; returns 0.0 on a blank or
    unparseable value."""
    if v is None:
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace("₹", "").replace(",", "").replace(" ", "").strip()
    if not s:
        return 0.0
    try:
        return float(s)
    except ValueError:
        return 0.0


def _rupees(x: float) -> str:
    """Format a float as a plain-thousands-grouped ₹ string, e.g. '₹63,349'."""
    return f"₹{int(round(x)):,}"


async def build_reconciliation(firm_id: UUID, session: AsyncSession) -> dict:
    # --- 1) Non-archived clients (firm-scoped) → dict by id. ---
    clients = (await session.execute(
        select(Client).where(
            Client.firm_id == firm_id,
            Client.is_archived == False,  # noqa: E712
        )
    )).scalars().all()
    client_by_id = {c.id: c for c in clients}

    # All sales/purchase register docs with extracted fields (firm-scoped).
    docs = (await session.execute(
        select(Document).where(
            Document.firm_id == firm_id,
            Document.doc_class.in_(_RECON_DOC_CLASSES),
            Document.extracted_fields.is_not(None),
        )
    )).scalars().all()

    # --- 2) Group by (client_id, period); keep latest of each doc class. ---
    # Latest = last one in created order (default fetch order); just overwrite.
    sales_by_group: dict[tuple[UUID, str], dict] = {}
    purchase_by_group: dict[tuple[UUID, str], dict] = {}
    groups: dict[tuple[UUID, str], None] = {}

    for doc in docs:
        if doc.client_id not in client_by_id:
            continue
        fields = doc.extracted_fields or {}
        period = fields.get("Period")
        if not period:
            continue
        key = (doc.client_id, period)
        groups[key] = None
        if doc.doc_class == "sales_register":
            sales_by_group[key] = fields
        elif doc.doc_class == "purchase_register":
            purchase_by_group[key] = fields

    # --- 3 & 4) Compute figures + flags per (client, period). ---
    periods: list[dict] = []
    for (client_id, period) in groups:
        client = client_by_id[client_id]
        sales = sales_by_group.get((client_id, period))
        purchase = purchase_by_group.get((client_id, period))
        has_sales = sales is not None
        has_purchase = purchase is not None

        # Sales-derived figures (0 when no sales doc).
        sales_taxable = s_cgst = s_sgst = s_igst = output_tax = 0.0
        if has_sales:
            sales_taxable = _amount(sales.get("Taxable Value"))
            s_cgst = _amount(sales.get("CGST"))
            s_sgst = _amount(sales.get("SGST"))
            s_igst = _amount(sales.get("IGST"))
            output_tax = s_cgst + s_sgst + s_igst

        # Purchase-derived figures (0 when no purchase doc).
        purchase_taxable = p_cgst = p_sgst = input_itc = 0.0
        if has_purchase:
            purchase_taxable = _amount(purchase.get("Taxable Value"))
            p_cgst = _amount(purchase.get("Input CGST"))
            p_sgst = _amount(purchase.get("Input SGST"))
            input_itc = p_cgst + p_sgst

        net_gst_payable = output_tax - input_itc
        effective_rate = (
            round(output_tax / sales_taxable * 100, 1)
            if sales_taxable > 0 else 0.0
        )

        flags: list[dict] = []

        # a) [high] Intra-state CGST/SGST split mismatch (sales).
        if has_sales and s_igst <= 1 and abs(s_cgst - s_sgst) > max(1.0, 0.01 * max(s_cgst, s_sgst)):
            flags.append({
                "severity": "high",
                "category": "cgst_sgst_mismatch",
                "message": (
                    f"Sales CGST ({_rupees(s_cgst)}) ≠ SGST ({_rupees(s_sgst)}) — "
                    f"intra-state GST must split equally."
                ),
            })
        # a) [high] Same check on the purchase (input) side.
        if has_purchase and abs(p_cgst - p_sgst) > max(1.0, 0.01 * max(p_cgst, p_sgst)):
            flags.append({
                "severity": "high",
                "category": "cgst_sgst_mismatch",
                "message": (
                    f"Input CGST ({_rupees(p_cgst)}) ≠ Input SGST ({_rupees(p_sgst)}) — "
                    f"intra-state GST must split equally."
                ),
            })

        # b) [medium] Effective GST rate doesn't match a standard slab.
        if has_sales and sales_taxable > 0:
            if not any(abs(effective_rate - slab) <= _SLAB_TOLERANCE for slab in _STD_SLABS):
                flags.append({
                    "severity": "medium",
                    "category": "gst_rate_anomaly",
                    "message": (
                        f"Effective GST rate {effective_rate}% on sales doesn't match a "
                        f"standard slab (5/12/18/28%)."
                    ),
                })

        # c) [low] Input credit exceeds output tax → net carry-forward.
        if has_sales and has_purchase and input_itc > output_tax:
            flags.append({
                "severity": "low",
                "category": "itc_exceeds_output",
                "message": (
                    f"Input credit ({_rupees(input_itc)}) exceeds output tax "
                    f"({_rupees(output_tax)}) — net credit carry-forward this period."
                ),
            })

        # d) [medium] Only one register present for the period.
        if has_sales != has_purchase:
            present = "sales" if has_sales else "purchase"
            flags.append({
                "severity": "medium",
                "category": "missing_counterpart",
                "message": (
                    f"Only the {present} register is available for {period}; the other "
                    f"is missing for reconciliation."
                ),
            })

        periods.append({
            "client_id": str(client.id),
            "client_name": client.name,
            "period": period,
            "has_sales": has_sales,
            "has_purchase": has_purchase,
            "sales_taxable": round(sales_taxable, 2),
            "output_tax": round(output_tax, 2),
            "purchase_taxable": round(purchase_taxable, 2),
            "input_itc": round(input_itc, 2),
            "net_gst_payable": round(net_gst_payable, 2),
            "effective_rate": effective_rate,
            "flags": flags,
        })

    # --- 5 & 6) Sort: high-flag groups first, then #flags desc, then payable desc. ---
    def _has_high(p: dict) -> bool:
        return any(f["severity"] == "high" for f in p["flags"])

    periods.sort(key=lambda p: (
        0 if _has_high(p) else 1,
        -len(p["flags"]),
        -p["net_gst_payable"],
    ))

    n_with_any_flag = sum(1 for p in periods if p["flags"])
    high = sum(1 for p in periods for f in p["flags"] if f["severity"] == "high")
    medium = sum(1 for p in periods for f in p["flags"] if f["severity"] == "medium")
    low = sum(1 for p in periods for f in p["flags"] if f["severity"] == "low")

    return {
        "periods": periods,
        "counts": {
            "periods": len(periods),
            "flagged_periods": n_with_any_flag,
            "high": high,
            "medium": medium,
            "low": low,
        },
    }
