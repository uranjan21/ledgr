"""Source-of-Truth sync: Filing Hub owns filing status + period readiness.

Covers:
  - Filing a GST cycle flips the matching ComplianceEvent (calendar mirror) to 'filed'.
  - Linking an accepted relevant document auto-derives cycle.doc_status = 'received'.
  - link-document no longer crashes (regression for the old `body.get()` on a Pydantic model).
"""
import uuid
from datetime import date

import pytest_asyncio

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.gst_filing import GSTFilingCycle


@pytest_asyncio.fixture
async def gst_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(
            id=cid, firm_id=seed["firm_id"], name="Ravi Constructions",
            client_type="proprietorship", mobile="+91 90000 00001", gst_frequency="monthly",
        ))
        await s.commit()
    return cid


async def test_filing_cycle_flips_matching_calendar_event(
    auth_client, gst_client, seed, session_factory
):
    """Mark a GST cycle filed → the GSTR-3B calendar event for that month flips to filed."""
    cycle_id, event_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-01", frequency="monthly", return_type="GSTR-3B",
            status="data_verified", doc_status="received",
        ))
        s.add(ComplianceEvent(
            id=event_id, firm_id=seed["firm_id"], client_id=gst_client,
            kind="gstr3b", title="GSTR-3B — Jan 2026", period_label="Jan 2026",
            due_date=date(2026, 2, 20), status="upcoming",
        ))
        await s.commit()

    res = await auth_client.patch(f"/api/gst-filing/{cycle_id}", json={"status": "filed"})
    assert res.status_code == 200, res.text

    async with session_factory() as s:
        event = await s.get(ComplianceEvent, event_id)
        assert event.status == "filed"
        assert event.filed_on is not None


async def test_cycle_sync_mirrors_status_onto_calendar_event(
    auth_client, gst_client, seed, session_factory
):
    """POST /gst-filing/{id}/sync (manual adapter, not_configured) mirrors
    govt_sync_status/govt_sync_message/last_synced_at onto the matching
    calendar event — not just the terminal 'filed' flip."""
    cycle_id, event_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-04", frequency="monthly", return_type="GSTR-3B",
            status="data_verified", doc_status="received",
        ))
        s.add(ComplianceEvent(
            id=event_id, firm_id=seed["firm_id"], client_id=gst_client,
            kind="gstr3b", title="GSTR-3B — Apr 2026", period_label="Apr 2026",
            due_date=date(2026, 5, 20), status="upcoming",
        ))
        await s.commit()

    res = await auth_client.post(f"/api/gst-filing/{cycle_id}/sync")
    assert res.status_code == 200, res.text

    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        event = await s.get(ComplianceEvent, event_id)
        assert cycle.last_sync_status == "not_configured"
        assert event.govt_sync_status == "NOT_CONFIGURED"
        assert event.govt_sync_message == cycle.last_sync_error
        assert event.last_synced_at is not None
        # Workflow status stays owned by the cycle — sync alone never files it.
        assert event.status == "upcoming"


async def test_link_accepted_doc_derives_received(
    auth_client, gst_client, seed, session_factory
):
    """Linking a relevant accepted doc auto-sets the cycle's readiness to 'received'."""
    cycle_id, doc_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-02", frequency="monthly", status="pending_data", doc_status="not_received",
        ))
        s.add(Document(
            id=doc_id, firm_id=seed["firm_id"], client_id=gst_client, filename="sales.pdf",
            storage_path="local/sales", source="manual", review_status="accepted",
        ))
        await s.commit()

    # This call used to crash (body.get on a Pydantic model) — now returns 200.
    res = await auth_client.post(
        f"/api/gst-filing/{cycle_id}/link-document",
        json={"document_id": str(doc_id), "is_relevant": True},
    )
    assert res.status_code == 200, res.text

    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        assert cycle.doc_status == "received"


async def test_pending_doc_does_not_mark_received(
    auth_client, gst_client, seed, session_factory
):
    """A linked but still-pending doc gives partial readiness, not full."""
    cycle_id, doc_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-03", frequency="monthly", status="pending_data", doc_status="not_received",
        ))
        s.add(Document(
            id=doc_id, firm_id=seed["firm_id"], client_id=gst_client, filename="pending.pdf",
            storage_path="local/pending", source="whatsapp", review_status="pending",
        ))
        await s.commit()

    res = await auth_client.post(
        f"/api/gst-filing/{cycle_id}/link-document",
        json={"document_id": str(doc_id), "is_relevant": True},
    )
    assert res.status_code == 200, res.text

    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        assert cycle.doc_status == "partially_received"
