"""Salary records: owner-only CRUD, duplicate prevention, summary."""
import uuid

import pytest_asyncio

from app.core.security import hash_password
from app.models.firm import Firm
from app.models.user import User


@pytest_asyncio.fixture
async def other_firm_salary(session_factory):
    """A salary record that belongs to a totally different firm."""
    other_firm_id = uuid.uuid4()
    other_user_id = uuid.uuid4()
    from app.models.salary import SalaryRecord

    record_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(User(
            id=other_user_id, firm_id=other_firm_id, name="Other Employee",
            email="other-emp@test.ledgr.in", role="staff", password_hash=hash_password("whatever1"),
        ))
        s.add(SalaryRecord(
            id=record_id, firm_id=other_firm_id, user_id=other_user_id, month="2026-06",
            gross_salary=50000, deductions=0, net_salary=50000,
        ))
        await s.commit()
    return record_id


@pytest_asyncio.fixture
async def staff_client(client, seed, session_factory):
    """A second AsyncClient-equivalent: same `client`, but authenticated as staff (non-owner)."""
    staff_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(
            id=staff_id, firm_id=seed["firm_id"], name="Staff Person",
            email="staff-person@test.ledgr.in", role="staff", password_hash=hash_password("staffpass1"),
        ))
        await s.commit()

    res = await client.post("/api/auth/login", json={"email": "staff-person@test.ledgr.in", "password": "staffpass1"})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client, staff_id


async def _make_employee(session_factory, seed, name="Employee One", email="employee1@test.ledgr.in"):
    uid = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(
            id=uid, firm_id=seed["firm_id"], name=name,
            email=email, role="staff", password_hash=hash_password("emppass123"),
        ))
        await s.commit()
    return uid


async def test_create_salary_record(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed)
    res = await auth_client.post("/api/salary", json={
        "user_id": str(emp_id), "month": "2026-06", "gross_salary": 60000, "deductions": 5000,
    })
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["gross_salary"] == 60000
    assert body["deductions"] == 5000
    assert body["net_salary"] == 55000
    assert body["status"] == "pending"
    assert body["employee_name"] == "Employee One"
    assert body["firm_id"] == str(seed["firm_id"])


async def test_create_duplicate_month_rejected(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed, name="Dup Emp", email="dupemp@test.ledgr.in")
    payload = {"user_id": str(emp_id), "month": "2026-07", "gross_salary": 40000}
    res1 = await auth_client.post("/api/salary", json=payload)
    assert res1.status_code == 201, res1.text
    res2 = await auth_client.post("/api/salary", json=payload)
    assert res2.status_code == 400


async def test_create_salary_unknown_employee_404(auth_client):
    res = await auth_client.post("/api/salary", json={
        "user_id": str(uuid.uuid4()), "month": "2026-06", "gross_salary": 30000,
    })
    assert res.status_code == 404


async def test_list_salary_records(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed, name="Listed Emp", email="listedemp@test.ledgr.in")
    await auth_client.post("/api/salary", json={"user_id": str(emp_id), "month": "2026-05", "gross_salary": 45000})
    res = await auth_client.get("/api/salary")
    assert res.status_code == 200, res.text
    body = res.json()
    assert any(r["employee_name"] == "Listed Emp" for r in body)


async def test_update_salary_record_marks_paid_and_sets_paid_on(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed, name="Update Emp", email="updateemp@test.ledgr.in")
    create_res = await auth_client.post("/api/salary", json={
        "user_id": str(emp_id), "month": "2026-04", "gross_salary": 70000, "deductions": 10000,
    })
    record_id = create_res.json()["id"]

    res = await auth_client.patch(f"/api/salary/{record_id}", json={"status": "paid"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "paid"
    assert body["paid_on"] is not None
    assert body["net_salary"] == 60000


async def test_update_salary_recalculates_net(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed, name="Net Emp", email="netemp@test.ledgr.in")
    create_res = await auth_client.post("/api/salary", json={
        "user_id": str(emp_id), "month": "2026-03", "gross_salary": 50000, "deductions": 0,
    })
    record_id = create_res.json()["id"]

    res = await auth_client.patch(f"/api/salary/{record_id}", json={"gross_salary": 80000, "deductions": 20000})
    assert res.status_code == 200, res.text
    assert res.json()["net_salary"] == 60000


async def test_update_missing_salary_record_404(auth_client):
    res = await auth_client.patch(f"/api/salary/{uuid.uuid4()}", json={"status": "paid"})
    assert res.status_code == 404


async def test_delete_salary_record(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed, name="Delete Emp", email="deleteemp@test.ledgr.in")
    create_res = await auth_client.post("/api/salary", json={"user_id": str(emp_id), "month": "2026-02", "gross_salary": 20000})
    record_id = create_res.json()["id"]

    res = await auth_client.delete(f"/api/salary/{record_id}")
    assert res.status_code == 204

    lst = (await auth_client.get("/api/salary")).json()
    assert record_id not in [r["id"] for r in lst]


async def test_delete_missing_salary_record_404(auth_client):
    res = await auth_client.delete(f"/api/salary/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_salary_summary(auth_client, session_factory, seed):
    emp_id = await _make_employee(session_factory, seed, name="Summary Emp", email="summaryemp@test.ledgr.in")
    await auth_client.post("/api/salary", json={"user_id": str(emp_id), "month": "2026-01", "gross_salary": 30000})
    res = await auth_client.get("/api/salary/summary")
    assert res.status_code == 200, res.text
    body = res.json()
    entry = next((e for e in body if e["employee_name"] == "Summary Emp"), None)
    assert entry is not None
    assert entry["total_gross"] == 30000
    assert entry["pending_count"] == 1


async def test_salary_record_from_other_firm_not_visible(auth_client, other_firm_salary):
    """A salary record belonging to another firm must not be reachable via PATCH/DELETE (404, not leaked)."""
    res = await auth_client.patch(f"/api/salary/{other_firm_salary}", json={"status": "paid"})
    assert res.status_code == 404

    res = await auth_client.get("/api/salary")
    ids = [r["id"] for r in res.json()]
    assert str(other_firm_salary) not in ids


async def test_staff_role_forbidden_from_salary_endpoints(staff_client, session_factory, seed):
    """salary.py gates every endpoint behind require_owner — a staff user must get 403."""
    c, staff_id = staff_client
    res = await c.get("/api/salary")
    assert res.status_code == 403

    res = await c.post("/api/salary", json={"user_id": str(staff_id), "month": "2026-06", "gross_salary": 10000})
    assert res.status_code == 403

    res = await c.patch(f"/api/salary/{uuid.uuid4()}", json={"status": "paid"})
    assert res.status_code == 403

    res = await c.delete(f"/api/salary/{uuid.uuid4()}")
    assert res.status_code == 403

    res = await c.get("/api/salary/summary")
    assert res.status_code == 403
