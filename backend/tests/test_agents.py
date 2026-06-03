"""Agentic endpoints — reminder + filing-readiness agents (deterministic)."""
import uuid
from datetime import date, timedelta

import pytest

from app.models.client import Client
from app.models.compliance import ComplianceEvent, ComplianceProfile
from app.models.gst_filing import GSTFilingCycle


@pytest.mark.asyncio
async def test_reminder_suggestions_shape(auth_client):
    res = await auth_client.get("/api/agents/reminder-suggestions")
    assert res.status_code == 200, res.text
    body = res.json()
    assert "suggestions" in body and "counts" in body
    assert {"total", "high", "document", "payment"} <= set(body["counts"])


@pytest.mark.asyncio
async def test_filing_ready_lists_ready_cycle(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=firm_id, name="Ready Co", client_type="company", mobile="9876500000"))
        # Docs all in, verified, not filed → should surface as ready to file.
        s.add(GSTFilingCycle(
            firm_id=firm_id, client_id=client_id, period="2026-06", frequency="monthly",
            return_type="GSTR-3B", status="data_verified", doc_status="received",
        ))
        # A not-ready cycle (docs missing) must NOT appear.
        s.add(GSTFilingCycle(
            firm_id=firm_id, client_id=client_id, period="2026-07", frequency="monthly",
            return_type="GSTR-3B", status="pending_data", doc_status="not_received",
        ))
        await s.commit()

    res = await auth_client.get("/api/agents/filing-ready")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["count"] == 1
    item = body["items"][0]
    assert item["client_name"] == "Ready Co"
    assert item["return_type"] == "GSTR-3B"
    assert item["status"] == "data_verified"


@pytest.mark.asyncio
async def test_risk_flags_gst_no_filing_and_missing_gstin(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    async with session_factory() as s:
        # GST-applicable client with no GSTIN and no filing cycle.
        s.add(Client(
            id=client_id, firm_id=firm_id, name="No Filing Co", client_type="company",
            status="active", gstin=None, pan="ABCDE1234F",
        ))
        s.add(ComplianceProfile(client_id=client_id, gst_applicable=True))
        await s.commit()

    res = await auth_client.get("/api/agents/risk-flags")
    assert res.status_code == 200, res.text
    body = res.json()
    flags = body["flags"]
    mine = [f for f in flags if f["client_id"] == str(client_id)]
    cats = {f["category"] for f in mine}
    assert "gst_no_filing" in cats   # rule 1
    assert "missing_gstin" in cats   # rule 3


@pytest.mark.asyncio
async def test_risk_flags_missing_pan(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(
            id=client_id, firm_id=firm_id, name="No PAN Co", client_type="company",
            status="active", pan=None,
        ))
        await s.commit()

    res = await auth_client.get("/api/agents/risk-flags")
    assert res.status_code == 200, res.text
    body = res.json()
    mine = [f for f in body["flags"] if f["client_id"] == str(client_id)]
    cats = {f["category"] for f in mine}
    assert "missing_pan" in cats   # rule 4


@pytest.mark.asyncio
async def test_deadline_triage_overdue_gstr3b_high_value(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(
            id=client_id, firm_id=firm_id, name="Triage Co", client_type="company",
            status="active", priority="high",
        ))
        s.add(ComplianceEvent(
            firm_id=firm_id, client_id=client_id, kind="gstr3b",
            title="GSTR-3B June", status="overdue", due_date=date.today() - timedelta(days=5),
        ))
        await s.commit()

    res = await auth_client.get("/api/agents/deadline-triage")
    assert res.status_code == 200, res.text
    body = res.json()
    mine = [i for i in body["items"] if i["client_id"] == str(client_id)]
    assert len(mine) == 1
    item = mine[0]
    assert item["kind"] == "gstr3b"
    assert item["days_left"] == -5
    assert item["risk_score"] == 36          # urgency 4 × penalty 3 × value 3
    assert item["risk_band"] == "critical"
    assert body["counts"]["overdue"] >= 1
