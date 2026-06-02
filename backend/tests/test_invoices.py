"""Invoice edit (PATCH) + delete (DELETE)."""
import uuid

import pytest_asyncio

from app.models.client import Client


@pytest_asyncio.fixture
async def inv_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Edit Co", client_type="proprietorship"))
        await s.commit()
    return cid


async def _make(auth_client, cid, number="INV-ED-1"):
    res = await auth_client.post("/api/invoices", json={
        "client_id": str(cid), "number": number,
        "line_items": [{"description": "GST filing", "quantity": 1, "rate": 5000, "amount": 5000}],
        "subtotal": 5000, "gst_amount": 900, "total": 5900,
    })
    assert res.status_code == 201, res.text
    return res.json()["id"]


async def test_edit_invoice_updates_fields(auth_client, inv_client):
    inv_id = await _make(auth_client, inv_client)
    res = await auth_client.patch(f"/api/invoices/{inv_id}", json={
        "line_items": [{"description": "GST + TDS", "quantity": 2, "rate": 4000, "amount": 8000}],
        "subtotal": 8000, "gst_amount": 1440, "total": 9440, "number": "INV-ED-1B",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["total"] == 9440
    assert body["number"] == "INV-ED-1B"


async def test_edit_to_duplicate_number_rejected(auth_client, inv_client):
    await _make(auth_client, inv_client, number="INV-DUP-A")
    b = await _make(auth_client, inv_client, number="INV-DUP-B")
    res = await auth_client.patch(f"/api/invoices/{b}", json={"number": "INV-DUP-A"})
    assert res.status_code == 409


async def test_delete_invoice(auth_client, inv_client):
    inv_id = await _make(auth_client, inv_client, number="INV-DEL-1")
    res = await auth_client.delete(f"/api/invoices/{inv_id}")
    assert res.status_code == 204
    # Gone from the list.
    lst = (await auth_client.get("/api/invoices")).json()
    assert inv_id not in [i["id"] for i in lst]


async def test_delete_missing_invoice_404(auth_client):
    res = await auth_client.delete(f"/api/invoices/{uuid.uuid4()}")
    assert res.status_code == 404
