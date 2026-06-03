"""Notice Inbox — deterministic CRUD + auto-created deadline/task (no AI in tests)."""
import uuid
from datetime import date, timedelta

import pytest
from sqlmodel import select

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.task import Task


@pytest.mark.asyncio
async def test_create_notice_autocreates_deadline_and_task(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=firm_id, name="Noticed Co", client_type="company", status="active"))
        await s.commit()

    due = (date.today() + timedelta(days=15)).isoformat()
    res = await auth_client.post("/api/compliance/notices", json={
        "client_id": str(client_id),
        "notice_type": "GST",
        "authority": "CGST Mumbai",
        "notice_date": date.today().isoformat(),
        "response_due": due,
        "reference_no": "DIN-123",
        "subject": "Scrutiny of GSTR-3B mismatch",
        "notes": None,
    })
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["client_name"] == "Noticed Co"
    assert body["status"] == "open"

    # GET returns it.
    listing = await auth_client.get("/api/compliance/notices")
    assert listing.status_code == 200
    assert any(n["id"] == body["id"] for n in listing.json())

    # A compliance event (kind=notice) + a high-priority task were auto-created.
    async with session_factory() as s:
        events = (await s.execute(
            select(ComplianceEvent).where(
                ComplianceEvent.client_id == client_id, ComplianceEvent.kind == "notice"
            )
        )).scalars().all()
        assert len(events) == 1
        assert events[0].title == "Scrutiny of GSTR-3B mismatch"

        tasks = (await s.execute(
            select(Task).where(Task.client_id == client_id, Task.priority == "high")
        )).scalars().all()
        assert len(tasks) == 1
        assert "Respond to notice" in tasks[0].title


@pytest.mark.asyncio
async def test_notice_status_patch(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=firm_id, name="Patch Co", client_type="company", status="active"))
        await s.commit()

    res = await auth_client.post("/api/compliance/notices", json={
        "client_id": str(client_id),
        "notice_type": "Income Tax",
        "authority": "CPC Bengaluru",
        "notice_date": date.today().isoformat(),
        "response_due": None,
        "subject": "143(1) intimation",
    })
    notice_id = res.json()["id"]

    patched = await auth_client.patch(f"/api/compliance/notices/{notice_id}", json={"status": "in_progress"})
    assert patched.status_code == 200, patched.text
    assert patched.json()["status"] == "in_progress"

    # Invalid status rejected.
    bad = await auth_client.patch(f"/api/compliance/notices/{notice_id}", json={"status": "nonsense"})
    assert bad.status_code == 400


@pytest.mark.asyncio
async def test_notice_parse_requires_text(auth_client):
    res = await auth_client.post("/api/compliance/notices/parse", json={"raw_text": "   "})
    assert res.status_code == 400
