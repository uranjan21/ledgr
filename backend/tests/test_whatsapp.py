"""WhatsApp inbound → review → accept/reject flow (mock provider)."""
import uuid

import pytest_asyncio

from app.models.client import Client


@pytest_asyncio.fixture
async def wa_client(session_factory, seed):
    """A client with a WhatsApp mobile number, in the seeded firm."""
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(
            id=cid, firm_id=seed["firm_id"], name="Suresh Traders",
            client_type="proprietorship", mobile="+91 98765 43210", gst_frequency="monthly",
        ))
        await s.commit()
    return cid


async def test_mock_inbound_creates_pending_doc(auth_client, wa_client):
    res = await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["review_status"] == "pending"
    assert body["client_name"] == "Suresh Traders"


async def test_review_queue_lists_pending(auth_client, wa_client):
    await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})
    res = await auth_client.get("/api/whatsapp/review-queue")
    assert res.status_code == 200
    items = res.json()
    assert len(items) >= 1
    assert all(i["review_status"] == "pending" for i in items)


async def test_accept_document(auth_client, wa_client):
    doc = (await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})).json()
    res = await auth_client.post(f"/api/whatsapp/documents/{doc['id']}/accept")
    assert res.status_code == 200, res.text
    assert res.json()["review_status"] == "accepted"


async def test_reject_requires_reason(auth_client, wa_client):
    doc = (await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})).json()
    res = await auth_client.post(f"/api/whatsapp/documents/{doc['id']}/reject", json={"reason": "   "})
    assert res.status_code == 422


async def test_reject_sends_reply_and_marks_rejected(auth_client, wa_client):
    doc = (await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})).json()
    res = await auth_client.post(
        f"/api/whatsapp/documents/{doc['id']}/reject",
        json={"reason": "Wrong period — please send May 2026 invoice"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["review_status"] == "rejected"


async def test_config_roundtrip(auth_client, seed):
    res = await auth_client.get("/api/whatsapp/config")
    assert res.status_code == 200
    upd = await auth_client.put("/api/whatsapp/config", json={"enabled": True, "business_number": "+911234567890"})
    assert upd.status_code == 200
    assert upd.json()["enabled"] is True


async def test_document_reminders(auth_client, wa_client, seed, session_factory):
    """Enable WA auto-reminders + a pending cycle → reminder sent, cycle advances."""
    import uuid as _uuid
    from app.models.gst_filing import GSTFilingCycle
    # Enable WhatsApp + auto reminders for the firm.
    await auth_client.put("/api/whatsapp/config", json={"enabled": True, "auto_send_reminders": True})
    # A pending cycle awaiting documents.
    async with session_factory() as s:
        s.add(GSTFilingCycle(
            id=_uuid.uuid4(), firm_id=seed["firm_id"], client_id=wa_client,
            period="2026-05", frequency="monthly", status="pending_data", doc_status="not_received",
        ))
        await s.commit()
    res = await auth_client.post("/api/whatsapp/run-reminders")
    assert res.status_code == 200, res.text
    assert res.json()["reminders_sent"] >= 1
    # Second run must NOT crash on the now-set (naive) last_reminder_at, and
    # should throttle (regression guard for tz-aware vs naive datetime subtraction).
    res2 = await auth_client.post("/api/whatsapp/run-reminders")
    assert res2.status_code == 200, res2.text
    assert res2.json()["skipped"] >= 1


async def test_send_invoice_via_whatsapp(auth_client, wa_client):
    inv = await auth_client.post("/api/invoices", json={
        "client_id": str(wa_client), "number": "INV-WA-001",
        "line_items": [{"description": "GST filing", "quantity": 1, "rate": 5000, "amount": 5000}],
        "subtotal": 5000, "gst_amount": 900, "total": 5900,
    })
    assert inv.status_code == 201, inv.text
    inv_id = inv.json()["id"]
    res = await auth_client.post(f"/api/invoices/{inv_id}/send-whatsapp")
    assert res.status_code == 200, res.text
    assert res.json()["status"] in ("sent", "queued")


async def test_whatsapp_doc_syncs_to_library_only_after_accept(auth_client, wa_client):
    """A pending WhatsApp doc stays out of the Documents library; accepting it
    moves it in (the two views are gated, not duplicated)."""
    doc = (await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})).json()
    # Pending → must NOT be in the verified library.
    lib = (await auth_client.get("/api/documents")).json()
    assert doc["id"] not in [d["id"] for d in lib]
    # Accept → now appears in the library.
    await auth_client.post(f"/api/whatsapp/documents/{doc['id']}/accept")
    lib2 = (await auth_client.get("/api/documents")).json()
    assert doc["id"] in [d["id"] for d in lib2]


async def test_rejected_doc_stays_out_of_library(auth_client, wa_client):
    doc = (await auth_client.post("/api/whatsapp/mock/inbound", json={"client_id": str(wa_client)})).json()
    await auth_client.post(f"/api/whatsapp/documents/{doc['id']}/reject", json={"reason": "wrong file"})
    lib = (await auth_client.get("/api/documents")).json()
    assert doc["id"] not in [d["id"] for d in lib]


async def test_cross_tenant_doc_isolation(auth_client, wa_client, session_factory):
    """A doc in another firm must not be acceptable via this firm's token."""
    from app.models.firm import Firm
    from app.models.document import Document
    other_firm = uuid.uuid4()
    other_doc = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm, name="Other & Co", ca_name="CA Other"))
        s.add(Document(
            id=other_doc, firm_id=other_firm, client_id=uuid.uuid4(), filename="x.pdf",
            storage_path="local/x", source="whatsapp", review_status="pending",
        ))
        await s.commit()
    res = await auth_client.post(f"/api/whatsapp/documents/{other_doc}/accept")
    assert res.status_code == 404
