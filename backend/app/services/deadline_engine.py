from datetime import date
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.compliance import ComplianceEvent, ComplianceProfile

INDIAN_FY_START_MONTH = 4


def get_fy_range(ref_date: date | None = None) -> tuple[date, date]:
    ref = ref_date or date.today()
    if ref.month >= INDIAN_FY_START_MONTH:
        start = date(ref.year, 4, 1)
        end = date(ref.year + 1, 3, 31)
    else:
        start = date(ref.year - 1, 4, 1)
        end = date(ref.year, 3, 31)
    return start, end


def generate_gst_deadlines(client_name: str, scheme: str, fy_start: date, fy_end: date) -> list[dict]:
    events = []
    year = fy_start.year

    for month_offset in range(12):
        m = ((INDIAN_FY_START_MONTH - 1 + month_offset) % 12) + 1
        y = year if m >= INDIAN_FY_START_MONTH else year + 1
        period = date(y, m, 1)
        period_label = period.strftime("%b %Y")

        if scheme in ("regular", "qrmp"):
            next_m = m % 12 + 1
            next_y = y if next_m > m else y + 1
            gstr1_due = date(next_y, next_m, 11)
            events.append({"kind": "gstr1", "title": f"GSTR-1 — {period_label}", "period_label": period_label, "due_date": gstr1_due})

        next_m = m % 12 + 1
        next_y = y if next_m > m else y + 1
        gstr3b_due = date(next_y, next_m, 20)
        events.append({"kind": "gstr3b", "title": f"GSTR-3B — {period_label}", "period_label": period_label, "due_date": gstr3b_due})

    gstr9_due = date(fy_end.year, 12, 31)
    events.append({"kind": "gstr9", "title": f"GSTR-9 Annual Return — FY {fy_start.year}-{fy_end.year % 100}", "period_label": f"FY {fy_start.year}-{fy_end.year % 100}", "due_date": gstr9_due})

    return events


def generate_tds_deadlines(fy_start: date, fy_end: date) -> list[dict]:
    events = []
    year = fy_start.year

    for month_offset in range(12):
        m = ((INDIAN_FY_START_MONTH - 1 + month_offset) % 12) + 1
        y = year if m >= INDIAN_FY_START_MONTH else year + 1
        period_label = date(y, m, 1).strftime("%b %Y")

        if m == 3:
            payment_due = date(y, 4, 30)
        else:
            next_m = m % 12 + 1
            next_y = y if next_m > m else y + 1
            payment_due = date(next_y, next_m, 7)
        events.append({"kind": "tds_payment", "title": f"TDS Payment — {period_label}", "period_label": period_label, "due_date": payment_due})

    quarters = [
        ("Q1 (Apr-Jun)", date(year, 7, 31)),
        ("Q2 (Jul-Sep)", date(year, 10, 31)),
        ("Q3 (Oct-Dec)", date(year + 1, 1, 31)),
        ("Q4 (Jan-Mar)", date(year + 1, 5, 31)),
    ]
    for label, due in quarters:
        events.append({"kind": "tds_return", "title": f"TDS Return 24Q/26Q — {label}", "period_label": label, "due_date": due})

    return events


def generate_itr_deadlines(audit_applicable: bool, fy_start: date, fy_end: date) -> list[dict]:
    ay = fy_end.year + 1
    events = []

    if audit_applicable:
        events.append({"kind": "tax_audit", "title": f"Tax Audit Report (3CA/3CB-3CD) — AY {ay}-{(ay + 1) % 100}", "period_label": f"AY {ay}", "due_date": date(fy_end.year, 9, 30)})
        events.append({"kind": "itr", "title": f"ITR Filing (Audit) — AY {ay}-{(ay + 1) % 100}", "period_label": f"AY {ay}", "due_date": date(fy_end.year, 10, 31)})
    else:
        events.append({"kind": "itr", "title": f"ITR Filing — AY {ay}-{(ay + 1) % 100}", "period_label": f"AY {ay}", "due_date": date(fy_end.year, 7, 31)})

    advance_tax_dates = [
        (date(fy_start.year, 6, 15), "15 Jun"),
        (date(fy_start.year, 9, 15), "15 Sep"),
        (date(fy_start.year, 12, 15), "15 Dec"),
        (date(fy_end.year, 3, 15), "15 Mar"),
    ]
    for dt, label in advance_tax_dates:
        events.append({"kind": "advance_tax", "title": f"Advance Tax — {label}", "period_label": label, "due_date": dt})

    return events


def generate_roc_deadlines(client_type: str, fy_start: date, fy_end: date) -> list[dict]:
    events = []
    if client_type in ("pvt_ltd", "llp"):
        if client_type == "pvt_ltd":
            events.append({"kind": "roc_aoc4", "title": f"ROC AOC-4 — FY {fy_start.year}-{fy_end.year % 100}", "period_label": f"FY {fy_start.year}-{fy_end.year % 100}", "due_date": date(fy_end.year, 10, 29)})
            events.append({"kind": "roc_mgt7", "title": f"ROC MGT-7 — FY {fy_start.year}-{fy_end.year % 100}", "period_label": f"FY {fy_start.year}-{fy_end.year % 100}", "due_date": date(fy_end.year, 11, 28)})
        elif client_type == "llp":
            events.append({"kind": "roc_form11", "title": f"LLP Form 11 — FY {fy_start.year}-{fy_end.year % 100}", "period_label": f"FY {fy_start.year}-{fy_end.year % 100}", "due_date": date(fy_end.year, 5, 30)})
            events.append({"kind": "roc_form8", "title": f"LLP Form 8 — FY {fy_start.year}-{fy_end.year % 100}", "period_label": f"FY {fy_start.year}-{fy_end.year % 100}", "due_date": date(fy_end.year, 10, 30)})
    return events


async def generate_deadlines_for_client(client_id: UUID, firm_id: UUID, session: AsyncSession) -> int:
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        return 0

    cp_result = await session.execute(select(ComplianceProfile).where(ComplianceProfile.client_id == client_id))
    cp = cp_result.scalar_one_or_none()
    if not cp:
        return 0

    fy_start, fy_end = get_fy_range()
    all_events: list[dict] = []

    if cp.gst_applicable:
        all_events.extend(generate_gst_deadlines(client.name, cp.gst_scheme or "regular", fy_start, fy_end))
    if cp.tds_applicable:
        all_events.extend(generate_tds_deadlines(fy_start, fy_end))
    all_events.extend(generate_itr_deadlines(cp.audit_applicable, fy_start, fy_end))
    if cp.roc_applicable:
        all_events.extend(generate_roc_deadlines(client.client_type, fy_start, fy_end))

    count = 0
    for evt in all_events:
        existing = await session.execute(
            select(ComplianceEvent).where(
                ComplianceEvent.client_id == client_id,
                ComplianceEvent.kind == evt["kind"],
                ComplianceEvent.period_label == evt.get("period_label"),
            )
        )
        if existing.scalar_one_or_none():
            continue

        today = date.today()
        status = "upcoming"
        if evt["due_date"] < today:
            status = "overdue"
        elif evt["due_date"] == today:
            status = "due"

        ce = ComplianceEvent(
            firm_id=firm_id,
            client_id=client_id,
            kind=evt["kind"],
            title=evt["title"],
            period_label=evt.get("period_label"),
            due_date=evt["due_date"],
            status=status,
        )
        session.add(ce)
        count += 1

    await session.commit()
    return count


async def refresh_all_statuses(firm_id: UUID, session: AsyncSession) -> None:
    today = date.today()
    q = select(ComplianceEvent).where(
        ComplianceEvent.firm_id == firm_id,
        ComplianceEvent.status.not_in(["filed", "na"]),
    )
    result = await session.execute(q)
    for event in result.scalars().all():
        if event.due_date < today:
            event.status = "overdue"
        elif event.due_date == today:
            event.status = "due"
        else:
            event.status = "upcoming"
        session.add(event)
    await session.commit()
