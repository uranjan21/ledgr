"""Document Collection Tracker — generate/list/update/bulk-remind/summary."""
import uuid

import pytest_asyncio

from app.models.client import Client
from app.models.document import Document
from app.models.document_checklist import DocumentChecklist


@pytest_asyncio.fixture
async def dc_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Checklist Co", client_type="individual",
                      status="active", email="checklist@client.test"))
        await s.commit()
    return cid


async def test_get_doc_types(auth_client):
    res = await auth_client.get("/api/document-checklist/doc-types")
    assert res.status_code == 200, res.text
    types = res.json()
    assert any(t["doc_type"] == "form_16" for t in types)


async def test_get_service_templates(auth_client):
    res = await auth_client.get("/api/document-checklist/templates")
    assert res.status_code == 200, res.text
    assert isinstance(res.json(), dict)


async def test_generate_checklist_for_active_clients(auth_client, dc_client):
    res = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16", "pan_card"],
    })
    assert res.status_code == 200, res.text
    items = res.json()
    assert len(items) == 2
    assert {i["doc_type"] for i in items} == {"form_16", "pan_card"}
    assert all(i["client_name"] == "Checklist Co" for i in items)
    assert all(i["status"] == "pending" for i in items)


async def test_generate_checklist_skips_existing(auth_client, dc_client):
    first = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16"],
    })
    assert len(first.json()) == 1

    second = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16", "pan_card"],
    })
    # form_16 already exists for this period → only pan_card newly created.
    # generate_checklist re-fetches the whole period's list, so both are returned.
    body = second.json()
    doc_types = [i["doc_type"] for i in body]
    assert doc_types.count("form_16") == 1
    assert "pan_card" in doc_types


async def test_generate_checklist_scoped_to_client_ids(auth_client, seed, session_factory):
    other_cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=other_cid, firm_id=seed["firm_id"], name="Other Active Co", client_type="individual", status="active"))
        await s.commit()

    res = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["pan_card"], "client_ids": [str(other_cid)],
    })
    assert res.status_code == 200, res.text
    items = res.json()
    assert len(items) == 1
    assert items[0]["client_name"] == "Other Active Co"


async def test_list_checklist_filters(auth_client, dc_client):
    await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16", "pan_card"],
    })

    res = await auth_client.get("/api/document-checklist", params={"period": "FY 2025-26"})
    assert res.status_code == 200, res.text
    assert len(res.json()) == 2

    filtered = await auth_client.get("/api/document-checklist", params={"client_id": str(dc_client)})
    assert filtered.status_code == 200, filtered.text
    assert len(filtered.json()) == 2

    by_status = await auth_client.get("/api/document-checklist", params={"status": "received"})
    assert by_status.status_code == 200, by_status.text
    assert by_status.json() == []


async def test_update_checklist_item_marks_received(auth_client, dc_client):
    generated = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16"],
    })
    item_id = generated.json()[0]["id"]

    res = await auth_client.patch(f"/api/document-checklist/{item_id}", json={"status": "received"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "received"
    assert body["received_date"] is not None


async def test_update_checklist_item_attach_document(auth_client, seed, dc_client, session_factory):
    generated = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16"],
    })
    item_id = generated.json()[0]["id"]

    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Document(id=doc_id, firm_id=seed["firm_id"], client_id=dc_client, filename="form16.pdf", storage_path="x"))
        await s.commit()

    res = await auth_client.patch(f"/api/document-checklist/{item_id}", json={"document_id": str(doc_id)})
    assert res.status_code == 200, res.text
    assert res.json()["document_id"] == str(doc_id)


async def test_update_checklist_item_attach_foreign_document_404(auth_client, dc_client, session_factory):
    generated = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16"],
    })
    item_id = generated.json()[0]["id"]

    other_firm_id = uuid.uuid4()
    other_doc_id = uuid.uuid4()
    from app.models.firm import Firm
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Document(id=other_doc_id, firm_id=other_firm_id, client_id=dc_client, filename="x.pdf", storage_path="x"))
        await s.commit()

    res = await auth_client.patch(f"/api/document-checklist/{item_id}", json={"document_id": str(other_doc_id)})
    assert res.status_code == 404


async def test_update_missing_checklist_item_404(auth_client):
    res = await auth_client.patch(f"/api/document-checklist/{uuid.uuid4()}", json={"status": "received"})
    assert res.status_code == 404


async def test_bulk_remind_marks_reminded(auth_client, dc_client):
    await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16", "pan_card"],
    })

    res = await auth_client.post("/api/document-checklist/bulk-remind", json={})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["reminded_count"] == 2
    assert body["clients_notified"] == 1
    assert len(body["details"]) == 1
    assert set(body["details"][0]["documents"]) == {"Form 16", "PAN Card Copy"}


async def test_bulk_remind_scoped_to_checklist_ids(auth_client, dc_client):
    generated = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16", "pan_card"],
    })
    item_id = generated.json()[0]["id"]

    res = await auth_client.post("/api/document-checklist/bulk-remind", json={"checklist_ids": [item_id]})
    assert res.status_code == 200, res.text
    assert res.json()["reminded_count"] == 1


async def test_checklist_summary(auth_client, dc_client):
    generated = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16", "pan_card"],
    })
    item_id = generated.json()[0]["id"]
    await auth_client.patch(f"/api/document-checklist/{item_id}", json={"status": "received"})

    res = await auth_client.get("/api/document-checklist/summary", params={"period": "FY 2025-26"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["total"] == 2
    assert body["received"] == 1
    assert body["pending"] == 1


async def test_delete_checklist_item(auth_client, dc_client):
    generated = await auth_client.post("/api/document-checklist/generate", json={
        "period": "FY 2025-26", "doc_types": ["form_16"],
    })
    item_id = generated.json()[0]["id"]

    res = await auth_client.delete(f"/api/document-checklist/{item_id}")
    assert res.status_code == 204

    listing = (await auth_client.get("/api/document-checklist")).json()
    assert item_id not in [i["id"] for i in listing]


async def test_delete_missing_checklist_item_404(auth_client):
    res = await auth_client.delete(f"/api/document-checklist/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_checklist_tenant_isolated(auth_client, session_factory):
    """A checklist item belonging to another firm must not be readable/editable."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    other_item_id = uuid.uuid4()
    from app.models.firm import Firm

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="individual"))
        s.add(DocumentChecklist(
            id=other_item_id, firm_id=other_firm_id, client_id=other_client_id,
            doc_type="form_16", label="Form 16", status="pending",
        ))
        await s.commit()

    res = await auth_client.patch(f"/api/document-checklist/{other_item_id}", json={"status": "received"})
    assert res.status_code == 404

    res2 = await auth_client.delete(f"/api/document-checklist/{other_item_id}")
    assert res2.status_code == 404
