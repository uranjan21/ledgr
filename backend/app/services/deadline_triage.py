"""Deadline Triage agent — ranks upcoming/overdue compliance deadlines and
suggests a load-balanced staff assignment for each.

Fully deterministic: it scores every open compliance event with a fixed
urgency × penalty × client-value rule, sorts by risk, and greedily assigns the
least-loaded firm user. Zero AI tokens. Data is bulk-fetched and joined in
Python to avoid N+1 query loops. The CA reviews the triage and acts.
"""
from __future__ import annotations

from datetime import date, timedelta
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.gst_filing import GSTFilingCycle
from app.models.task import Task
from app.models.user import User

_DONE_EVENT_STATUSES = ("filed", "na")

# Penalty weight by kind (lowercased substring match). Order: higher first.
_PENALTY_HIGH = ("gstr3b", "tds", "itr", "roc", "aoc", "mgt")
_PENALTY_MED = ("gstr1", "gstr9", "advance")

_CLIENT_VALUE = {"high": 3, "medium": 2, "low": 1}


def _urgency_weight(days_left: int) -> int:
    if days_left < 0:
        return 4
    if days_left == 0:
        return 4
    if 1 <= days_left <= 3:
        return 3
    if 4 <= days_left <= 7:
        return 2
    return 1


def _penalty_weight(kind: str) -> int:
    k = (kind or "").lower()
    if any(token in k for token in _PENALTY_HIGH):
        return 3
    if any(token in k for token in _PENALTY_MED):
        return 2
    return 1


def _risk_band(score: int) -> str:
    if score >= 24:
        return "critical"
    if score >= 12:
        return "high"
    return "medium"


def _pretty_kind(kind: str) -> str:
    k = (kind or "").lower()
    labels = {
        "gstr1": "GSTR-1", "gstr3b": "GSTR-3B", "gstr9": "GSTR-9",
        "tds_payment": "TDS payment", "tds": "TDS", "itr": "ITR",
        "advance_tax": "Advance Tax", "roc_form8": "ROC Form 8",
        "roc_form11": "ROC Form 11", "aoc4": "AOC-4", "mgt7": "MGT-7",
    }
    return labels.get(k, (kind or "filing").upper())


def _reason(days_left: int, penalty: int, client_value: int, kind: str) -> str:
    if days_left < 0:
        when = f"Overdue by {abs(days_left)} days"
    elif days_left == 0:
        when = "Due today"
    elif days_left == 1:
        when = "Due in 1 day"
    else:
        when = f"Due in {days_left} days"

    pen_label = {3: "high-penalty", 2: "medium-penalty", 1: "low-penalty"}[penalty]
    val_label = {3: "high-value", 2: "medium-value", 1: "low-value"}[client_value]
    return f"{when} · {pen_label} {_pretty_kind(kind)} · {val_label} client"


async def build_deadline_triage(
    firm_id: UUID,
    session: AsyncSession,
    window_days: int = 14,
    limit: int = 100,
) -> dict:
    today = date.today()
    horizon = today + timedelta(days=window_days)

    # --- 1) Non-archived clients (firm-scoped) → dict by id. Firm users. ---
    clients = (await session.execute(
        select(Client).where(
            Client.firm_id == firm_id,
            Client.is_archived == False,  # noqa: E712
        )
    )).scalars().all()
    client_by_id = {c.id: c for c in clients}
    client_ids = list(client_by_id.keys())

    users = (await session.execute(
        select(User).where(User.firm_id == firm_id)
    )).scalars().all()
    user_by_id = {u.id: u for u in users}

    # --- 2) Open compliance events within the window (or overdue). ---
    events: list[ComplianceEvent] = []
    if client_ids:
        events = (await session.execute(
            select(ComplianceEvent).where(
                ComplianceEvent.firm_id == firm_id,
                ComplianceEvent.client_id.in_(client_ids),
                ComplianceEvent.status.notin_(_DONE_EVENT_STATUSES),
                ComplianceEvent.due_date <= horizon,
            )
        )).scalars().all()

    # --- 3) Score each event. ---
    scored: list[dict] = []
    for ev in events:
        client = client_by_id.get(ev.client_id)
        if client is None:
            continue
        days_left = (ev.due_date - today).days
        urgency = _urgency_weight(days_left)
        penalty = _penalty_weight(ev.kind)
        client_value = _CLIENT_VALUE.get(client.priority, 2)
        risk_score = urgency * penalty * client_value
        scored.append({
            "_event": ev,
            "_client": client,
            "days_left": days_left,
            "urgency": urgency,
            "penalty": penalty,
            "client_value": client_value,
            "risk_score": risk_score,
            "risk_band": _risk_band(risk_score),
        })

    # --- 4) Sort by risk_score DESC, then due_date ASC (stable). ---
    scored.sort(key=lambda s: (-s["risk_score"], s["_event"].due_date))

    # --- 5) Load-balanced staff assignment. ---
    # Base load: open GST cycles + open tasks per user.
    projected_load: dict[UUID, int] = {uid: 0 for uid in user_by_id}
    if users:
        cycles = (await session.execute(
            select(GSTFilingCycle).where(
                GSTFilingCycle.firm_id == firm_id,
                GSTFilingCycle.assigned_to.in_(list(user_by_id.keys())),
                GSTFilingCycle.status != "filed",
            )
        )).scalars().all()
        for cyc in cycles:
            if cyc.assigned_to in projected_load:
                projected_load[cyc.assigned_to] += 1

        tasks = (await session.execute(
            select(Task).where(
                Task.firm_id == firm_id,
                Task.assignee_id.in_(list(user_by_id.keys())),
                Task.status != "done",
            )
        )).scalars().all()
        for t in tasks:
            if t.assignee_id in projected_load:
                projected_load[t.assignee_id] += 1

    base_load = dict(projected_load)  # snapshot of current load for workload report
    assigned_from_triage: dict[UUID, int] = {uid: 0 for uid in user_by_id}

    def _pick_least_loaded() -> UUID:
        # Deterministic tie-break: lowest load, then user name asc.
        return min(
            user_by_id.keys(),
            key=lambda uid: (projected_load[uid], user_by_id[uid].name),
        )

    for s in scored:
        client = s["_client"]
        suggested: str | None = None
        if not user_by_id:
            suggested = None
        elif client.assigned_user_id in user_by_id:
            # Already assigned to a firm user — don't change projected load.
            suggested = user_by_id[client.assigned_user_id].name
        else:
            picked = _pick_least_loaded()
            projected_load[picked] += 1
            assigned_from_triage[picked] += 1
            suggested = user_by_id[picked].name
        s["suggested_assignee"] = suggested

    # --- 6) Build item dicts. ---
    items: list[dict] = []
    for s in scored:
        ev = s["_event"]
        client = s["_client"]
        items.append({
            "client_id": str(client.id),
            "client_name": client.name,
            "kind": ev.kind,
            "title": ev.title,
            "due_date": ev.due_date.isoformat(),
            "days_left": s["days_left"],
            "urgency": s["urgency"],
            "penalty": s["penalty"],
            "client_value": s["client_value"],
            "risk_score": s["risk_score"],
            "risk_band": s["risk_band"],
            "suggested_assignee": s["suggested_assignee"],
            "reason": _reason(s["days_left"], s["penalty"], s["client_value"], ev.kind),
        })

    # --- 7) Truncate + counts + workload. ---
    items = items[:limit]

    counts = {
        "total": len(scored),
        "critical": sum(1 for s in scored if s["risk_band"] == "critical"),
        "high": sum(1 for s in scored if s["risk_band"] == "high"),
        "overdue": sum(1 for s in scored if s["days_left"] < 0),
        "today": sum(1 for s in scored if s["days_left"] == 0),
    }

    workload = sorted(
        (
            {
                "user_name": user_by_id[uid].name,
                "current_load": base_load[uid],
                "assigned_from_triage": assigned_from_triage[uid],
            }
            for uid in user_by_id
        ),
        key=lambda w: w["user_name"],
    )

    return {"items": items, "counts": counts, "workload": workload}
