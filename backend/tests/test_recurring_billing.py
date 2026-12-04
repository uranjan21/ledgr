"""Recurring billing config per client + invoice auto-generation."""
import uuid
from datetime import date

import pytest_asyncio

from app.models.client import Client
from app.models.firm import Firm
from app.models.recurring_billing import RecurringBilling


@pytest_asyncio.fixture
async def rb_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Recurring Co", client_type="proprietorship"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def other_firm_rb(session_factory):
    """A recurring billing config belonging to a totally different firm."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    other_rb_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="individual"))
        s.add(RecurringBilling(
            id=other_rb_id, firm_id=other_firm_id, client_id=other_client_id,
            service_name="GST Filing", amount=5000, frequency="monthly",
            next_billing_date=date(2026, 8, 1),
        ))
        await s.commit()
    return other_rb_id


async def _make_rb(auth_client, client_id, service_name="GST Filing", frequency="monthly", next_billing_date="2026-08-01"):
    res = await auth_client.post("/api/recurring-billing", json={
        "client_id": str(client_id), "service_name": service_name,
        "amount": 5000, "frequency": frequency, "next_billing_date": next_billing_date,
    })
    assert res.status_code == 201, res.text
    return res.json()


async def test_create_recurring_billing(auth_client, rb_client):
    body = await _make_rb(auth_client, rb_client)
    assert body["service_name"] == "GST Filing"
    assert body["amount"] == 5000
    assert body["frequency"] == "monthly"
    assert body["is_active"] is True
    assert body["client_name"] == "Recurring Co"
    assert body["last_billed_date"] is None


async def test_create_recurring_billing_missing_client_404(auth_client):
    res = await auth_client.post("/api/recurring-billing", json={
        "client_id": str(uuid.uuid4()), "service_name": "ITR", "amount": 1000,
        "frequency": "annually", "next_billing_date": "2026-12-01",
    })
    assert res.status_code == 404


async def test_list_recurring_billing(auth_client, rb_client):
    await _make_rb(auth_client, rb_client, service_name="TDS Filing")
    res = await auth_client.get("/api/recurring-billing")
    assert res.status_code == 200, res.text
    body = res.json()
    assert any(rb["service_name"] == "TDS Filing" for rb in body)


async def test_list_recurring_billing_filtered_by_client(auth_client, rb_client, session_factory, seed):
    other_cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=other_cid, firm_id=seed["firm_id"], name="Second Co", client_type="individual"))
        await s.commit()

    await _make_rb(auth_client, rb_client, service_name="For First Client")
    await _make_rb(auth_client, other_cid, service_name="For Second Client")

    res = await auth_client.get("/api/recurring-billing", params={"client_id": str(rb_client)})
    assert res.status_code == 200, res.text
    body = res.json()
    assert all(rb["client_id"] == str(rb_client) for rb in body)
    assert any(rb["service_name"] == "For First Client" for rb in body)


async def test_update_recurring_billing(auth_client, rb_client):
    created = await _make_rb(auth_client, rb_client)
    res = await auth_client.patch(f"/api/recurring-billing/{created['id']}", json={
        "amount": 7500, "is_active": False,
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["amount"] == 7500
    assert body["is_active"] is False


async def test_update_missing_recurring_billing_404(auth_client):
    res = await auth_client.patch(f"/api/recurring-billing/{uuid.uuid4()}", json={"amount": 100})
    assert res.status_code == 404


async def test_delete_recurring_billing(auth_client, rb_client):
    created = await _make_rb(auth_client, rb_client)
    res = await auth_client.delete(f"/api/recurring-billing/{created['id']}")
    assert res.status_code == 204

    lst = (await auth_client.get("/api/recurring-billing")).json()
    assert created["id"] not in [rb["id"] for rb in lst]


async def test_delete_missing_recurring_billing_404(auth_client):
    res = await auth_client.delete(f"/api/recurring-billing/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_generate_invoice_from_recurring_advances_next_billing_date(auth_client, rb_client):
    created = await _make_rb(auth_client, rb_client, frequency="monthly", next_billing_date="2026-08-01")
    res = await auth_client.post(f"/api/recurring-billing/{created['id']}/generate-invoice")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["invoice_id"]
    assert body["client_name"] == "Recurring Co"
    # 5000 + 18% GST = 5900
    assert body["total"] == 5900

    # next_billing_date should have advanced by 1 month, last_billed_date set to the old date.
    listed = (await auth_client.get("/api/recurring-billing")).json()
    rb = next(r for r in listed if r["id"] == created["id"])
    assert rb["last_billed_date"] == "2026-08-01"
    assert rb["next_billing_date"] == "2026-09-01"


async def test_generate_invoice_from_recurring_quarterly_advances_three_months(auth_client, rb_client):
    created = await _make_rb(auth_client, rb_client, frequency="quarterly", next_billing_date="2026-01-15")
    res = await auth_client.post(f"/api/recurring-billing/{created['id']}/generate-invoice")
    assert res.status_code == 200, res.text

    listed = (await auth_client.get("/api/recurring-billing")).json()
    rb = next(r for r in listed if r["id"] == created["id"])
    assert rb["next_billing_date"] == "2026-04-15"


async def test_generate_invoice_creates_real_invoice_visible_in_invoices_api(auth_client, rb_client):
    created = await _make_rb(auth_client, rb_client)
    res = await auth_client.post(f"/api/recurring-billing/{created['id']}/generate-invoice")
    invoice_id = res.json()["invoice_id"]

    invoices = (await auth_client.get("/api/invoices")).json()
    assert invoice_id in [inv["id"] for inv in invoices]


async def test_generate_invoice_missing_recurring_billing_404(auth_client):
    res = await auth_client.post(f"/api/recurring-billing/{uuid.uuid4()}/generate-invoice")
    assert res.status_code == 404


async def test_recurring_billing_from_other_firm_not_reachable(auth_client, other_firm_rb):
    """A recurring billing config from a different firm must 404, not leak."""
    res = await auth_client.patch(f"/api/recurring-billing/{other_firm_rb}", json={"amount": 1})
    assert res.status_code == 404

    res = await auth_client.delete(f"/api/recurring-billing/{other_firm_rb}")
    assert res.status_code == 404

    res = await auth_client.post(f"/api/recurring-billing/{other_firm_rb}/generate-invoice")
    assert res.status_code == 404

    lst = (await auth_client.get("/api/recurring-billing")).json()
    assert str(other_firm_rb) not in [rb["id"] for rb in lst]


# ── Regression: billing the same client twice in one month ───────────────────

async def _make_schedule(auth_client, cid, name="Monthly retainer"):
    res = await auth_client.post("/api/recurring-billing", json={
        "client_id": str(cid), "service_name": name, "amount": 1000,
        "frequency": "monthly", "next_billing_date": str(date.today()),
        "is_active": True,
    })
    assert res.status_code in (200, 201), res.text
    return res.json()["id"]


async def test_second_invoice_in_the_same_month_does_not_500(auth_client, rb_client):
    """The invoice number used to be fixed per client per month.

    It was built as INV-{year}-{month}-{client[:4]}, so a second generation in
    the same month collided with uq_invoices_firm_number, raised an unhandled
    IntegrityError and returned HTTP 500 — on the normal path for any
    correction or re-issue of a monthly retainer.
    """
    rb_id = await _make_schedule(auth_client, rb_client)

    numbers = []
    for _ in range(4):
        res = await auth_client.post(f"/api/recurring-billing/{rb_id}/generate-invoice")
        assert res.status_code in (200, 201), f"HTTP {res.status_code}: {res.text}"
        numbers.append(res.json()["invoice_number"])

    assert len(set(numbers)) == 4, f"invoice numbers must be unique, got {numbers}"
    assert numbers[0] in numbers[1], "later numbers should extend the first, not replace it"


async def test_generated_invoice_numbers_are_sequential(auth_client, rb_client):
    rb_id = await _make_schedule(auth_client, rb_client, "Sequence check")
    first = (await auth_client.post(f"/api/recurring-billing/{rb_id}/generate-invoice")).json()["invoice_number"]
    second = (await auth_client.post(f"/api/recurring-billing/{rb_id}/generate-invoice")).json()["invoice_number"]
    assert second == f"{first}-2"
