"""Settings: firm profile, staff mgmt, client export/archive/delete, audit log,
offices, task templates, automation rules, reminder config — RBAC + tenant isolation."""
import uuid

import pytest_asyncio

from app.core.security import hash_password
from app.models.client import Client
from app.models.firm import Firm
from app.models.office import Office
from app.models.user import User


@pytest_asyncio.fixture
async def settings_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Settings Co", client_type="proprietorship"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def staff_client(client, session_factory, seed):
    """A second, staff-role user in the same firm, logged in."""
    uid = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(id=uid, firm_id=seed["firm_id"], name="Staffer", email="staff-set@test.ledgr.in",
                    role="staff", password_hash=hash_password("staff1234")))
        await s.commit()
    res = await client.post("/api/auth/login", json={"email": "staff-set@test.ledgr.in", "password": "staff1234"})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client


@pytest_asyncio.fixture
async def other_firm_client(session_factory):
    """A client belonging to a completely different firm."""
    firm_id, client_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=firm_id, name="Other Co", ca_name="Other CA"))
        s.add(Client(id=client_id, firm_id=firm_id, name="Other Client", client_type="proprietorship"))
        await s.commit()
    return client_id


# ── Firm profile ──────────────────────────────────────────────────────────────

async def test_get_firm(auth_client, seed):
    res = await auth_client.get("/api/settings/firm")
    assert res.status_code == 200, res.text
    assert res.json()["id"] == str(seed["firm_id"])
    assert res.json()["ai_escalation_mode"] == "auto"


async def test_update_firm_as_owner(auth_client):
    res = await auth_client.patch("/api/settings/firm", json={"name": "Renamed & Co", "phone": "9999999999"})
    assert res.status_code == 200, res.text
    assert res.json()["name"] == "Renamed & Co"
    assert res.json()["phone"] == "9999999999"


async def test_update_firm_invalid_escalation_mode_rejected(auth_client):
    res = await auth_client.patch("/api/settings/firm", json={"ai_escalation_mode": "invalid"})
    assert res.status_code == 400


async def test_update_firm_requires_owner(staff_client):
    res = await staff_client.patch("/api/settings/firm", json={"name": "Hacked Co"})
    assert res.status_code == 403


# ── Staff ─────────────────────────────────────────────────────────────────────

async def test_list_staff(auth_client, seed):
    res = await auth_client.get("/api/settings/staff")
    assert res.status_code == 200, res.text
    assert any(u["email"] == seed["email"] for u in res.json())


async def test_add_staff_as_owner(auth_client):
    res = await auth_client.post("/api/settings/staff", json={
        "name": "New Hire", "email": "newhire@test.ledgr.in", "password": "newhire123",
    })
    assert res.status_code == 201, res.text
    assert res.json()["role"] == "staff"


async def test_add_staff_duplicate_email_rejected(auth_client, seed):
    res = await auth_client.post("/api/settings/staff", json={
        "name": "Dup", "email": seed["email"], "password": "whatever1",
    })
    assert res.status_code == 400


async def test_add_staff_requires_owner(staff_client):
    res = await staff_client.post("/api/settings/staff", json={
        "name": "Sneaky", "email": "sneaky@test.ledgr.in", "password": "sneaky123",
    })
    assert res.status_code == 403


# ── Client export / archive / delete ─────────────────────────────────────────

async def test_export_client_data(auth_client, settings_client):
    res = await auth_client.post(f"/api/settings/clients/{settings_client}/export")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["client"]["id"] == str(settings_client)
    assert body["tasks"] == []
    assert body["documents"] == []


async def test_export_missing_client_404(auth_client):
    res = await auth_client.post(f"/api/settings/clients/{uuid.uuid4()}/export")
    assert res.status_code == 404


async def test_export_other_firm_client_404(auth_client, other_firm_client):
    res = await auth_client.post(f"/api/settings/clients/{other_firm_client}/export")
    assert res.status_code == 404


async def test_archive_client_requires_name_confirmation(auth_client, settings_client):
    res = await auth_client.post(f"/api/settings/clients/{settings_client}/archive",
                                  json={"client_name_confirm": "Wrong Name"})
    assert res.status_code == 400


async def test_archive_client(auth_client, settings_client):
    res = await auth_client.post(f"/api/settings/clients/{settings_client}/archive",
                                  json={"client_name_confirm": "Settings Co"})
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "archived"


async def test_archive_client_requires_maintainer_plus(staff_client, settings_client):
    res = await staff_client.post(f"/api/settings/clients/{settings_client}/archive",
                                   json={"client_name_confirm": "Settings Co"})
    assert res.status_code == 403


async def test_hard_delete_client_requires_owner(staff_client, settings_client):
    res = await staff_client.post(f"/api/settings/clients/{settings_client}/delete",
                                   json={"client_name_confirm": "Settings Co"})
    assert res.status_code == 403


async def test_hard_delete_client(auth_client, settings_client):
    res = await auth_client.post(f"/api/settings/clients/{settings_client}/delete",
                                  json={"client_name_confirm": "Settings Co"})
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "deleted"
    # Actually gone.
    check = await auth_client.post(f"/api/settings/clients/{settings_client}/export")
    assert check.status_code == 404


# ── Audit log ─────────────────────────────────────────────────────────────────

async def test_audit_log_requires_owner(staff_client):
    res = await staff_client.get("/api/settings/audit-log")
    assert res.status_code == 403


async def test_audit_log_records_actions(auth_client, settings_client):
    await auth_client.post(f"/api/settings/clients/{settings_client}/archive",
                            json={"client_name_confirm": "Settings Co"})
    res = await auth_client.get("/api/settings/audit-log")
    assert res.status_code == 200, res.text
    actions = [l["action"] for l in res.json()]
    assert "archive_client" in actions


# ── Offices ───────────────────────────────────────────────────────────────────

async def test_create_and_list_offices(auth_client):
    res = await auth_client.post("/api/settings/offices", json={"name": "HQ", "city": "Mumbai", "is_primary": True})
    assert res.status_code == 201, res.text
    office_id = res.json()["id"]

    lst = await auth_client.get("/api/settings/offices")
    assert lst.status_code == 200, lst.text
    assert any(o["id"] == office_id for o in lst.json())


async def test_create_second_primary_office_unsets_first(auth_client, seed, session_factory):
    first_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Office(id=first_id, firm_id=seed["firm_id"], name="First", is_primary=True))
        await s.commit()

    res = await auth_client.post("/api/settings/offices", json={"name": "Second", "is_primary": True})
    assert res.status_code == 201, res.text

    lst = (await auth_client.get("/api/settings/offices")).json()
    primaries = [o for o in lst if o["is_primary"]]
    assert len(primaries) == 1
    assert primaries[0]["name"] == "Second"


async def test_update_office(auth_client):
    created = await auth_client.post("/api/settings/offices", json={"name": "Branch"})
    office_id = created.json()["id"]
    res = await auth_client.patch(f"/api/settings/offices/{office_id}", json={"city": "Pune"})
    assert res.status_code == 200, res.text
    assert res.json()["name"] == "Branch"


async def test_update_missing_office_404(auth_client):
    res = await auth_client.patch(f"/api/settings/offices/{uuid.uuid4()}", json={"city": "Nowhere"})
    assert res.status_code == 404


async def test_delete_primary_office_rejected(auth_client):
    created = await auth_client.post("/api/settings/offices", json={"name": "Main", "is_primary": True})
    office_id = created.json()["id"]
    res = await auth_client.delete(f"/api/settings/offices/{office_id}")
    assert res.status_code == 400


async def test_delete_non_primary_office(auth_client):
    created = await auth_client.post("/api/settings/offices", json={"name": "Secondary", "is_primary": False})
    office_id = created.json()["id"]
    res = await auth_client.delete(f"/api/settings/offices/{office_id}")
    assert res.status_code == 204


async def test_offices_require_owner_to_create(staff_client):
    res = await staff_client.post("/api/settings/offices", json={"name": "Sneaky Office"})
    assert res.status_code == 403


# ── Task templates ────────────────────────────────────────────────────────────

async def test_create_and_list_task_templates(auth_client):
    res = await auth_client.post("/api/settings/task-templates", json={
        "name": "Monthly GST", "compliance_type": "GST", "default_priority": "high",
        "checklist": [{"label": "GSTR-3B", "done": False}],
    })
    assert res.status_code == 201, res.text
    tmpl_id = res.json()["id"]

    lst = await auth_client.get("/api/settings/task-templates")
    assert lst.status_code == 200, lst.text
    assert any(t["id"] == tmpl_id for t in lst.json())


async def test_update_task_template(auth_client):
    created = await auth_client.post("/api/settings/task-templates", json={"name": "Old Name"})
    tmpl_id = created.json()["id"]
    res = await auth_client.patch(f"/api/settings/task-templates/{tmpl_id}", json={"name": "New Name"})
    assert res.status_code == 200, res.text
    assert res.json()["name"] == "New Name"


async def test_update_missing_task_template_404(auth_client):
    res = await auth_client.patch(f"/api/settings/task-templates/{uuid.uuid4()}", json={"name": "X"})
    assert res.status_code == 404


async def test_delete_task_template(auth_client):
    created = await auth_client.post("/api/settings/task-templates", json={"name": "To Delete"})
    tmpl_id = created.json()["id"]
    res = await auth_client.delete(f"/api/settings/task-templates/{tmpl_id}")
    assert res.status_code == 204


# ── Automation rules ──────────────────────────────────────────────────────────

async def test_create_and_list_automation_rules(auth_client):
    res = await auth_client.post("/api/settings/automation-rules", json={
        "name": "Overdue reminder", "trigger": "task_overdue", "action": "send_reminder",
    })
    assert res.status_code == 201, res.text
    rule_id = res.json()["id"]

    lst = await auth_client.get("/api/settings/automation-rules")
    assert lst.status_code == 200, lst.text
    assert any(r["id"] == rule_id for r in lst.json())


async def test_automation_rules_require_owner(staff_client):
    res = await staff_client.get("/api/settings/automation-rules")
    assert res.status_code == 403
    res2 = await staff_client.post("/api/settings/automation-rules", json={
        "name": "Sneaky", "trigger": "x", "action": "y",
    })
    assert res2.status_code == 403


async def test_update_automation_rule(auth_client):
    created = await auth_client.post("/api/settings/automation-rules", json={
        "name": "Rule A", "trigger": "invoice_unpaid", "action": "send_reminder",
    })
    rule_id = created.json()["id"]
    res = await auth_client.patch(f"/api/settings/automation-rules/{rule_id}", json={"is_enabled": False})
    assert res.status_code == 200, res.text
    assert res.json()["is_enabled"] is False


async def test_delete_automation_rule(auth_client):
    created = await auth_client.post("/api/settings/automation-rules", json={
        "name": "Rule B", "trigger": "document_uploaded", "action": "assign_task",
    })
    rule_id = created.json()["id"]
    res = await auth_client.delete(f"/api/settings/automation-rules/{rule_id}")
    assert res.status_code == 204


async def test_delete_missing_automation_rule_404(auth_client):
    res = await auth_client.delete(f"/api/settings/automation-rules/{uuid.uuid4()}")
    assert res.status_code == 404


# ── Reminder config ───────────────────────────────────────────────────────────

async def test_get_reminder_config_defaults(auth_client):
    res = await auth_client.get("/api/settings/reminders")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["reminder_days_before"] == [7, 3, 1]
    assert body["default_channel"] == "whatsapp"


async def test_update_reminder_config(auth_client):
    res = await auth_client.patch("/api/settings/reminders", json={
        "reminder_days_before": [5, 2], "auto_send_enabled": True,
    })
    assert res.status_code == 200, res.text
    assert res.json()["reminder_days_before"] == [5, 2]
    assert res.json()["auto_send_enabled"] is True

    # Persisted: a subsequent GET reflects it.
    get_res = await auth_client.get("/api/settings/reminders")
    assert get_res.json()["reminder_days_before"] == [5, 2]


async def test_update_reminder_config_requires_owner(staff_client):
    res = await staff_client.patch("/api/settings/reminders", json={"auto_send_enabled": True})
    assert res.status_code == 403
