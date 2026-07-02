"""Dashboard: read-heavy aggregation endpoint — sane shapes for empty firm and seeded firm."""
import uuid
from datetime import date, timedelta

import pytest_asyncio

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.invoice import Invoice
from app.models.task import Task


@pytest_asyncio.fixture
async def dash_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Dash Co", client_type="proprietorship",
                      status="active", is_archived=False))
        await s.commit()
    return cid


async def test_dashboard_empty_firm_returns_sane_shape(auth_client):
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    body = res.json()
    stats = body["stats"]
    assert stats["active_clients"] == 0
    assert stats["tasks_done_this_week"] == 0
    assert stats["revenue_billed_this_month"] == 0
    assert stats["documents_pending_review"] == 0
    assert stats["unpaid_invoices_amount"] == 0
    assert stats["unpaid_invoices_count"] == 0
    assert stats["total_billed"] == 0
    assert stats["total_collected"] == 0
    assert stats["filings_by_type"] == {}
    assert body["deadlines_today"] == []
    assert body["overdue_deadlines"] == []
    assert body["upcoming_deadlines"] == []
    assert body["at_risk_clients"] == []
    assert body["overdue_tasks_count"] == 0
    assert body["oldest_pending_task"] is None


async def test_dashboard_requires_auth(client):
    res = await client.get("/api/dashboard")
    assert res.status_code in (401, 403)


async def test_dashboard_counts_active_clients(auth_client, dash_client):
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    assert res.json()["stats"]["active_clients"] == 1


async def test_dashboard_archived_client_not_counted_active(auth_client, seed, session_factory):
    async with session_factory() as s:
        s.add(Client(id=uuid.uuid4(), firm_id=seed["firm_id"], name="Archived Co",
                      client_type="proprietorship", status="active", is_archived=True))
        await s.commit()
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    assert res.json()["stats"]["active_clients"] == 0


async def test_dashboard_pending_documents_counted(auth_client, dash_client, seed, session_factory):
    async with session_factory() as s:
        s.add(Document(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client, filename="p.pdf",
                        storage_path="x/p.pdf", review_status="pending"))
        s.add(Document(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client, filename="a.pdf",
                        storage_path="x/a.pdf", review_status="accepted"))
        await s.commit()
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    assert res.json()["stats"]["documents_pending_review"] == 1


async def test_dashboard_unpaid_invoices(auth_client, dash_client, seed, session_factory):
    async with session_factory() as s:
        s.add(Invoice(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client, number="INV-1",
                       total=1000, status="sent"))
        s.add(Invoice(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client, number="INV-2",
                       total=500, status="paid", paid_on=date.today()))
        await s.commit()
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    stats = res.json()["stats"]
    assert stats["unpaid_invoices_amount"] == 1000
    assert stats["unpaid_invoices_count"] == 1
    assert stats["total_billed"] == 1500
    assert stats["total_collected"] == 500
    assert stats["revenue_billed_this_month"] == 500


async def test_dashboard_deadlines_today_overdue_upcoming(auth_client, dash_client, seed, session_factory):
    today = date.today()
    async with session_factory() as s:
        s.add(ComplianceEvent(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client,
                               kind="gst", title="GSTR-3B", due_date=today, status="upcoming"))
        s.add(ComplianceEvent(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client,
                               kind="tds", title="TDS return", due_date=today - timedelta(days=2), status="overdue"))
        s.add(ComplianceEvent(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client,
                               kind="itr", title="ITR filing", due_date=today + timedelta(days=3), status="upcoming"))
        await s.commit()
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["deadlines_today"]) == 1
    assert len(body["overdue_deadlines"]) == 1
    assert len(body["upcoming_deadlines"]) == 1
    # filings_by_type classification
    assert "GST" in body["stats"]["filings_by_type"]
    assert "TDS" in body["stats"]["filings_by_type"]
    assert "ITR" in body["stats"]["filings_by_type"]


async def test_dashboard_overdue_tasks_and_oldest_pending(auth_client, dash_client, seed, session_factory):
    today = date.today()
    async with session_factory() as s:
        s.add(Task(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client, title="Old overdue",
                    due_date=today - timedelta(days=10), status="todo"))
        s.add(Task(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=dash_client, title="Recent overdue",
                    due_date=today - timedelta(days=1), status="todo"))
        await s.commit()
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["overdue_tasks_count"] == 2
    assert body["oldest_pending_task"] is not None
    assert body["oldest_pending_task"]["title"] == "Old overdue"


async def test_dashboard_isolated_from_other_firm_data(auth_client, session_factory):
    from app.models.firm import Firm
    other_firm_id, other_client_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Firm", ca_name="Other CA"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client",
                      client_type="proprietorship", status="active", is_archived=False))
        s.add(Invoice(id=uuid.uuid4(), firm_id=other_firm_id, client_id=other_client_id, number="OTH-1",
                       total=99999, status="paid", paid_on=date.today()))
        await s.commit()
    res = await auth_client.get("/api/dashboard")
    assert res.status_code == 200, res.text
    stats = res.json()["stats"]
    assert stats["active_clients"] == 0
    assert stats["total_billed"] == 0
