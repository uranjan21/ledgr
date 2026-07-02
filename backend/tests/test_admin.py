"""Admin: staff CRUD, staff stats, payment overview — all owner-gated."""
import uuid

import pytest_asyncio

from app.core.security import hash_password, verify_password
from app.models.audit_log import AuditLog
from app.models.client import Client
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.task import Task
from app.models.user import User


@pytest_asyncio.fixture
async def staff_client(client, seed, session_factory):
    """A second, staff-role user in the same firm, logged in (admin.py is owner-only)."""
    staff_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(
            id=staff_id, firm_id=seed["firm_id"], name="Staff Person",
            email="staff-admin@test.ledgr.in", role="staff", password_hash=hash_password("staffpass1"),
        ))
        await s.commit()

    res = await client.post("/api/auth/login", json={"email": "staff-admin@test.ledgr.in", "password": "staffpass1"})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client, staff_id


# ── staff CRUD ────────────────────────────────────────────────────────────────

async def test_list_staff_as_owner(auth_client, seed):
    res = await auth_client.get("/api/admin/staff")
    assert res.status_code == 200, res.text
    emails = [u["email"] for u in res.json()]
    assert seed["email"] in emails


async def test_list_staff_forbidden_for_staff_role(staff_client):
    c, _ = staff_client
    res = await c.get("/api/admin/staff")
    assert res.status_code == 403


async def test_create_staff(auth_client, session_factory):
    res = await auth_client.post("/api/admin/staff", json={
        "name": "New Hire", "email": "newhire@test.ledgr.in", "password": "newhirepass1", "role": "maintainer",
    })
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["role"] == "maintainer"
    assert body["email"] == "newhire@test.ledgr.in"

    # Password was actually hashed, not stored in plaintext.
    async with session_factory() as s:
        from sqlmodel import select
        user = (await s.execute(select(User).where(User.email == "newhire@test.ledgr.in"))).scalar_one()
        assert user.password_hash != "newhirepass1"
        assert verify_password("newhirepass1", user.password_hash)


async def test_create_staff_duplicate_email_rejected(auth_client, seed):
    res = await auth_client.post("/api/admin/staff", json={
        "name": "Dup", "email": seed["email"], "password": "whatever123",
    })
    assert res.status_code == 400


async def test_create_staff_forbidden_for_staff_role(staff_client):
    c, _ = staff_client
    res = await c.post("/api/admin/staff", json={"name": "x", "email": "x@test.ledgr.in", "password": "xpassword1"})
    assert res.status_code == 403


async def test_create_staff_rejects_unknown_fields(auth_client):
    """StaffCreate has extra='forbid' — an unexpected field must 422, not be silently ignored."""
    res = await auth_client.post("/api/admin/staff", json={
        "name": "x", "email": "extra@test.ledgr.in", "password": "xpassword1", "is_superuser": True,
    })
    assert res.status_code == 422


async def test_update_staff(auth_client, session_factory, seed):
    created = await auth_client.post("/api/admin/staff", json={
        "name": "Editable", "email": "editable@test.ledgr.in", "password": "editpass123",
    })
    user_id = created.json()["id"]

    res = await auth_client.patch(f"/api/admin/staff/{user_id}", json={"name": "Edited Name", "role": "maintainer"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["name"] == "Edited Name"
    assert body["role"] == "maintainer"


async def test_update_missing_staff_404(auth_client):
    res = await auth_client.patch(f"/api/admin/staff/{uuid.uuid4()}", json={"name": "Ghost"})
    assert res.status_code == 404


async def test_update_staff_tenant_isolated(auth_client, session_factory):
    other_firm_id = uuid.uuid4()
    other_user_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(User(
            id=other_user_id, firm_id=other_firm_id, name="Other Staff",
            email="other-staff@test.ledgr.in", role="staff", password_hash=hash_password("otherpass1"),
        ))
        await s.commit()

    res = await auth_client.patch(f"/api/admin/staff/{other_user_id}", json={"name": "Hijacked"})
    assert res.status_code == 404


async def test_delete_staff(auth_client):
    created = await auth_client.post("/api/admin/staff", json={
        "name": "To Delete", "email": "todelete@test.ledgr.in", "password": "deletepass1",
    })
    user_id = created.json()["id"]

    res = await auth_client.delete(f"/api/admin/staff/{user_id}")
    assert res.status_code == 204

    listing = (await auth_client.get("/api/admin/staff")).json()
    assert user_id not in [u["id"] for u in listing]


async def test_delete_self_rejected(auth_client, seed):
    res = await auth_client.delete(f"/api/admin/staff/{seed['user_id']}")
    assert res.status_code == 400


async def test_delete_missing_staff_404(auth_client):
    res = await auth_client.delete(f"/api/admin/staff/{uuid.uuid4()}")
    assert res.status_code == 404


# ── staff stats ───────────────────────────────────────────────────────────────

async def test_staff_stats_task_counts(auth_client, seed, session_factory):
    """Fixed (was app/api/admin.py:134): get_staff_stats used to query
    TimelineEntry.created_by, a column that doesn't exist on that model
    (TimelineEntry is per-client, not per-user) — every call 500'd. Now reads
    from AuditLog.actor_user_id instead, which is actually actor-scoped."""
    staff_id = uuid.uuid4()
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(
            id=staff_id, firm_id=seed["firm_id"], name="Stat Staffer",
            email="stat-staffer@test.ledgr.in", role="staff", password_hash=hash_password("statpass1"),
        ))
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Stats Co", client_type="individual"))
        s.add(Task(firm_id=seed["firm_id"], client_id=client_id, title="Done task", status="done", assignee_id=staff_id))
        s.add(Task(firm_id=seed["firm_id"], client_id=client_id, title="Pending task", status="todo", assignee_id=staff_id))
        s.add(AuditLog(
            firm_id=seed["firm_id"], actor_user_id=staff_id, action="task_status_changed",
            target_type="task", detail={"to": "done"},
        ))
        # A different actor's audit entry in the same firm — must not leak into this staffer's stats.
        s.add(AuditLog(
            firm_id=seed["firm_id"], actor_user_id=seed["user_id"], action="client_created",
            target_type="client",
        ))
        await s.commit()

    res = await auth_client.get(f"/api/admin/staff/{staff_id}/stats")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["tasks_done"] == 1
    assert body["tasks_pending"] == 1
    assert len(body["recent_activity"]) == 1
    assert body["recent_activity"][0]["type"] == "task"
    assert body["recent_activity"][0]["summary"] == "Task Status Changed"


async def test_staff_stats_missing_user_404(auth_client):
    res = await auth_client.get(f"/api/admin/staff/{uuid.uuid4()}/stats")
    assert res.status_code == 404


async def test_staff_stats_forbidden_for_staff_role(staff_client):
    c, staff_id = staff_client
    res = await c.get(f"/api/admin/staff/{staff_id}/stats")
    assert res.status_code == 403


# ── payment overview ──────────────────────────────────────────────────────────

async def test_payment_overview(auth_client, seed, session_factory):
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Payer Co", client_type="company"))
        s.add(Invoice(firm_id=seed["firm_id"], client_id=client_id, number="INV-A1", total=1000, status="paid"))
        s.add(Invoice(firm_id=seed["firm_id"], client_id=client_id, number="INV-A2", total=2000, status="sent"))
        await s.commit()

    res = await auth_client.get("/api/admin/payments")
    assert res.status_code == 200, res.text
    body = res.json()
    row = next(r for r in body if r["client_id"] == str(client_id))
    assert row["client_name"] == "Payer Co"
    assert row["total_billed"] == 3000
    assert row["total_paid"] == 1000
    assert row["total_outstanding"] == 2000
    assert row["invoice_count"] == 2


async def test_payment_overview_excludes_archived_clients(auth_client, seed, session_factory):
    archived_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=archived_id, firm_id=seed["firm_id"], name="Archived Co", client_type="company", is_archived=True))
        s.add(Invoice(firm_id=seed["firm_id"], client_id=archived_id, number="INV-ARCH", total=500, status="paid"))
        await s.commit()

    res = await auth_client.get("/api/admin/payments")
    assert res.status_code == 200, res.text
    assert archived_id.__str__() not in [r["client_id"] for r in res.json()]


async def test_payment_overview_forbidden_for_staff_role(staff_client):
    c, _ = staff_client
    res = await c.get("/api/admin/payments")
    assert res.status_code == 403
