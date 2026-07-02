"""Deadline generation endpoints — thin wrappers around app/services/deadline_engine."""
import uuid
from datetime import date, timedelta

import pytest_asyncio
from sqlmodel import select

from app.models.client import Client
from app.models.compliance import ComplianceEvent, ComplianceProfile


@pytest_asyncio.fixture
async def gst_client(session_factory, seed):
    """An active client with a GST-applicable compliance profile."""
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Deadline Co", client_type="company", status="active"))
        s.add(ComplianceProfile(client_id=cid, gst_applicable=True, gst_scheme="regular"))
        await s.commit()
    return cid


async def test_generate_client_deadlines(auth_client, gst_client, seed, session_factory):
    res = await auth_client.post(f"/api/compliance/generate/{gst_client}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["generated"] > 0

    async with session_factory() as s:
        events = (await s.execute(
            select(ComplianceEvent).where(ComplianceEvent.client_id == gst_client)
        )).scalars().all()
        assert len(events) == body["generated"]
        assert any(e.kind == "gstr3b" for e in events)


async def test_generate_client_deadlines_idempotent(auth_client, gst_client):
    """Calling twice must not duplicate events (dedup by kind+period_label)."""
    first = await auth_client.post(f"/api/compliance/generate/{gst_client}")
    assert first.status_code == 200, first.text
    second = await auth_client.post(f"/api/compliance/generate/{gst_client}")
    assert second.status_code == 200, second.text
    assert second.json()["generated"] == 0


async def test_generate_client_deadlines_unknown_client_generates_zero(auth_client):
    """No profile/no client → 0 generated (not a 404 — see deadline_engine.generate_deadlines_for_client)."""
    res = await auth_client.post(f"/api/compliance/generate/{uuid.uuid4()}")
    assert res.status_code == 200, res.text
    assert res.json()["generated"] == 0


async def test_generate_all_deadlines(auth_client, gst_client):
    res = await auth_client.post("/api/compliance/generate-all")
    assert res.status_code == 200, res.text
    assert res.json()["generated"] > 0


async def test_refresh_statuses_marks_overdue(auth_client, seed, gst_client, session_factory):
    async with session_factory() as s:
        s.add(ComplianceEvent(
            firm_id=seed["firm_id"], client_id=gst_client, kind="gstr3b",
            title="Overdue filing", due_date=date.today() - timedelta(days=3), status="upcoming",
        ))
        await s.commit()

    res = await auth_client.post("/api/compliance/refresh-statuses")
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "refreshed"

    async with session_factory() as s:
        events = (await s.execute(
            select(ComplianceEvent).where(ComplianceEvent.client_id == gst_client, ComplianceEvent.kind == "gstr3b")
        )).scalars().all()
        assert all(e.status == "overdue" for e in events)


async def test_generate_deadlines_tenant_isolated(auth_client, session_factory):
    """A client in another firm must not have deadlines generated via our firm's call."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    from app.models.firm import Firm

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="company", status="active"))
        s.add(ComplianceProfile(client_id=other_client_id, gst_applicable=True))
        await s.commit()

    res = await auth_client.post(f"/api/compliance/generate/{other_client_id}")
    assert res.status_code == 200, res.text
    assert res.json()["generated"] == 0
