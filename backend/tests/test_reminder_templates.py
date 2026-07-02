"""Reminder template CRUD + deterministic render — owner-gated mutations."""
import uuid

import pytest_asyncio

from app.core.security import hash_password
from app.models.client import Client
from app.models.firm import Firm
from app.models.gst_filing import GSTFilingCycle
from app.models.reminder_template import ReminderTemplate
from app.models.user import User


@pytest_asyncio.fixture
async def staff_client(client, seed, session_factory):
    """A second, staff-role user in the same firm, logged in (mutations are owner-only)."""
    staff_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(
            id=staff_id, firm_id=seed["firm_id"], name="Staff Person",
            email="staff-tpl@test.ledgr.in", role="staff", password_hash=hash_password("staffpass1"),
        ))
        await s.commit()

    res = await client.post("/api/auth/login", json={"email": "staff-tpl@test.ledgr.in", "password": "staffpass1"})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client


async def test_list_seeds_default_library(auth_client):
    res = await auth_client.get("/api/reminder-templates")
    assert res.status_code == 200, res.text
    templates = res.json()
    assert len(templates) >= 10
    assert all(t["is_active"] for t in templates)


async def test_list_filters_by_category(auth_client):
    await auth_client.get("/api/reminder-templates")  # seed
    res = await auth_client.get("/api/reminder-templates", params={"category": "payment_due"})
    assert res.status_code == 200, res.text
    assert all(t["category"] == "payment_due" for t in res.json())


async def test_create_template_as_owner(auth_client):
    res = await auth_client.post("/api/reminder-templates", json={
        "name": "Custom nudge", "channel": "whatsapp", "body_template": "Hi {client_name}!", "category": "general",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["name"] == "Custom nudge"
    assert body["is_default"] is False


async def test_create_template_forbidden_for_staff(staff_client):
    res = await staff_client.post("/api/reminder-templates", json={
        "name": "Should fail", "channel": "sms", "body_template": "x",
    })
    assert res.status_code == 403


async def test_update_template(auth_client):
    created = await auth_client.post("/api/reminder-templates", json={
        "name": "Editable", "channel": "sms", "body_template": "old text",
    })
    tpl_id = created.json()["id"]

    res = await auth_client.patch(f"/api/reminder-templates/{tpl_id}", json={
        "name": "Edited", "channel": "email", "body_template": "new text", "category": "greeting",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["name"] == "Edited"
    assert body["body_template"] == "new text"


async def test_update_missing_template_404(auth_client):
    res = await auth_client.patch(f"/api/reminder-templates/{uuid.uuid4()}", json={
        "name": "x", "channel": "sms", "body_template": "x",
    })
    assert res.status_code == 404


async def test_delete_template_deactivates(auth_client):
    created = await auth_client.post("/api/reminder-templates", json={
        "name": "To delete", "channel": "sms", "body_template": "bye",
    })
    tpl_id = created.json()["id"]

    res = await auth_client.delete(f"/api/reminder-templates/{tpl_id}")
    assert res.status_code == 204

    listing = (await auth_client.get("/api/reminder-templates")).json()
    assert tpl_id not in [t["id"] for t in listing]


async def test_render_template_with_client_context(auth_client, seed, session_factory):
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Render Co", client_type="company"))
        await s.commit()

    created = await auth_client.post("/api/reminder-templates", json={
        "name": "Render test", "channel": "whatsapp", "body_template": "Hi {client_name}, please respond.",
    })
    tpl_id = created.json()["id"]

    res = await auth_client.post(f"/api/reminder-templates/{tpl_id}/render", json={"client_id": str(client_id)})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["text"] == "Hi Render Co, please respond."
    assert "{" not in body["text"]


async def test_render_template_with_cycle_derives_client(auth_client, seed, session_factory):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    cycle_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=firm_id, name="Cycle Render Co", client_type="company"))
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=firm_id, client_id=client_id, period="2026-06",
            frequency="monthly", return_type="GSTR-3B",
        ))
        await s.commit()

    created = await auth_client.post("/api/reminder-templates", json={
        "name": "Cycle render", "channel": "whatsapp", "body_template": "Hi {client_name}, your {return_type} is pending.",
    })
    tpl_id = created.json()["id"]

    res = await auth_client.post(f"/api/reminder-templates/{tpl_id}/render", json={"cycle_id": str(cycle_id)})
    assert res.status_code == 200, res.text
    assert "Cycle Render Co" in res.json()["text"]


async def test_render_missing_template_404(auth_client):
    res = await auth_client.post(f"/api/reminder-templates/{uuid.uuid4()}/render", json={})
    assert res.status_code == 404


async def test_render_missing_client_404(auth_client):
    created = await auth_client.post("/api/reminder-templates", json={
        "name": "Bad client ref", "channel": "sms", "body_template": "hi",
    })
    tpl_id = created.json()["id"]
    res = await auth_client.post(f"/api/reminder-templates/{tpl_id}/render", json={"client_id": str(uuid.uuid4())})
    assert res.status_code == 404


async def test_template_tenant_isolated(auth_client, session_factory):
    """A template belonging to another firm must not be editable/renderable."""
    other_firm_id = uuid.uuid4()
    other_tpl_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(ReminderTemplate(
            id=other_tpl_id, firm_id=other_firm_id, name="Other's template",
            channel="sms", body_template="secret", is_default=False,
        ))
        await s.commit()

    res = await auth_client.patch(f"/api/reminder-templates/{other_tpl_id}", json={
        "name": "hijacked", "channel": "sms", "body_template": "x",
    })
    assert res.status_code == 404

    res2 = await auth_client.delete(f"/api/reminder-templates/{other_tpl_id}")
    assert res2.status_code == 404
