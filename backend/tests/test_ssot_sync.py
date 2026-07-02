"""Source-of-Truth sync: Filing Hub owns filing status; the Documents page's
checklist owns document status.

Covers:
  - Filing a GST cycle flips the matching ComplianceEvent (calendar mirror) to 'filed'.
  - cycle.doc_status is derived from the client's GST DocumentChecklist:
    PATCHing checklist items re-derives readiness on every open cycle.
  - A client with no GST checklist is never doc-blocked (doc_status 'received').
  - link-document attaches files but does NOT drive doc_status (checklist owns it).
"""
import uuid
from datetime import date

import pytest_asyncio

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.document_checklist import DocumentChecklist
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


async def test_checklist_patch_syncs_cycle_doc_status(
    auth_client, gst_client, seed, session_factory
):
    """The Documents-page checklist is the single owner of doc readiness:
    receiving items re-derives doc_status on every open cycle of the client
    (partial → received), and full receipt snaps the workflow to Ready to File."""
    cycle_id, item1_id, item2_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-02", frequency="monthly", status="pending_data", doc_status="not_received",
        ))
        s.add(DocumentChecklist(
            id=item1_id, firm_id=seed["firm_id"], client_id=gst_client,
            doc_type="sales_register", label="Sales Register", service_type="gst", status="pending",
        ))
        s.add(DocumentChecklist(
            id=item2_id, firm_id=seed["firm_id"], client_id=gst_client,
            doc_type="purchase_register", label="Purchase Register", service_type="gst", status="pending",
        ))
        await s.commit()

    # First item received → partial readiness.
    res = await auth_client.patch(f"/api/document-checklist/{item1_id}", json={"status": "received"})
    assert res.status_code == 200, res.text
    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        assert cycle.doc_status == "partially_received"

    # Second item received → fully received; workflow snaps to data_verified.
    res = await auth_client.patch(f"/api/document-checklist/{item2_id}", json={"status": "received"})
    assert res.status_code == 200, res.text
    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        assert cycle.doc_status == "received"
        assert cycle.status == "data_verified"


async def test_na_items_do_not_block_readiness(
    auth_client, gst_client, seed, session_factory
):
    """Marking the only pending item N/A leaves nothing applicable outstanding
    → cycle is fully ready (same rule as the Documents page's pending count)."""
    cycle_id, item_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-03", frequency="monthly", status="pending_data", doc_status="not_received",
        ))
        s.add(DocumentChecklist(
            id=item_id, firm_id=seed["firm_id"], client_id=gst_client,
            doc_type="bank_statement", label="Bank Statement", service_type="gst", status="pending",
        ))
        await s.commit()

    res = await auth_client.patch(f"/api/document-checklist/{item_id}", json={"status": "not_applicable"})
    assert res.status_code == 200, res.text
    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        assert cycle.doc_status == "received"


async def test_link_document_does_not_drive_doc_status(
    auth_client, gst_client, seed, session_factory
):
    """link-document only attaches a file to a cycle. With a still-pending GST
    checklist, readiness stays not_received — the checklist owns doc status."""
    cycle_id, doc_id, item_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=seed["firm_id"], client_id=gst_client,
            period="2026-05", frequency="monthly", status="pending_data", doc_status="not_received",
        ))
        s.add(DocumentChecklist(
            id=item_id, firm_id=seed["firm_id"], client_id=gst_client,
            doc_type="sales_register", label="Sales Register", service_type="gst", status="pending",
        ))
        s.add(Document(
            id=doc_id, firm_id=seed["firm_id"], client_id=gst_client, filename="sales.pdf",
            storage_path="local/sales", source="manual", review_status="accepted",
        ))
        await s.commit()

    res = await auth_client.post(
        f"/api/gst-filing/{cycle_id}/link-document",
        json={"document_id": str(doc_id), "is_relevant": True},
    )
    assert res.status_code == 200, res.text

    async with session_factory() as s:
        cycle = await s.get(GSTFilingCycle, cycle_id)
        assert cycle.doc_status == "not_received"


async def test_no_gst_checklist_never_blocks_filing(
    auth_client, gst_client, seed, session_factory
):
    """A client with no GST checklist has nothing tracked — generated cycles
    come up fully ready instead of being doc-blocked forever."""
    res = await auth_client.post(
        "/api/gst-filing/generate",
        json={"period": "2026-06", "frequency": "monthly"},
    )
    assert res.status_code == 200, res.text
    rows = [r for r in res.json() if r["client_id"] == str(gst_client)]
    assert rows, "expected a cycle generated for the checklist-less client"
    assert rows[0]["doc_status"] == "received"
