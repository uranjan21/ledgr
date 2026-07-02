"""Tasks: Kanban/table CRUD, filters, multi-assignee, projects, tenant isolation."""
import uuid
from datetime import date, timedelta

import pytest_asyncio

from app.core.security import hash_password
from app.models.client import Client
from app.models.firm import Firm
from app.models.project import Project
from app.models.task import Task
from app.models.user import User


@pytest_asyncio.fixture
async def task_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Task Co", client_type="proprietorship"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def second_user(session_factory, seed):
    """Another user in the same firm — valid assignee target."""
    uid = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(id=uid, firm_id=seed["firm_id"], name="Second Staffer", email="second-task@test.ledgr.in",
                    role="staff", password_hash=hash_password("second1234")))
        await s.commit()
    return uid


@pytest_asyncio.fixture
async def other_firm_task(session_factory):
    """A task belonging to a completely different firm."""
    firm_id, task_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=firm_id, name="Other Co", ca_name="Other CA"))
        s.add(Task(id=task_id, firm_id=firm_id, title="Foreign task"))
        await s.commit()
    return task_id


async def test_create_task_minimal(auth_client):
    res = await auth_client.post("/api/tasks", json={"title": "Follow up with client"})
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["title"] == "Follow up with client"
    assert body["status"] == "todo"
    assert body["priority"] == "med"


async def test_create_task_with_client_writes_timeline(auth_client, task_client, seed, session_factory):
    res = await auth_client.post("/api/tasks", json={"title": "GST filing", "client_id": str(task_client)})
    assert res.status_code == 201, res.text
    assert res.json()["client_name"] == "Task Co"

    from app.models.timeline import TimelineEntry
    from sqlmodel import select
    async with session_factory() as s:
        rows = (await s.execute(select(TimelineEntry).where(TimelineEntry.client_id == task_client))).scalars().all()
        assert any("Task created" in r.summary for r in rows)


async def test_create_task_with_multi_assignee(auth_client, seed, second_user):
    res = await auth_client.post("/api/tasks", json={
        "title": "Shared task",
        "assignee_id": str(seed["user_id"]),
        "assignee_ids": [str(second_user)],
    })
    assert res.status_code == 201, res.text
    body = res.json()
    assert str(seed["user_id"]) in body["assignee_ids"]
    assert str(second_user) in body["assignee_ids"]


async def test_create_task_rejects_assignee_outside_firm(auth_client):
    outsider_id = uuid.uuid4()
    res = await auth_client.post("/api/tasks", json={"title": "Bad assign", "assignee_id": str(outsider_id)})
    assert res.status_code == 400


async def test_create_task_with_project(auth_client, seed, session_factory):
    proj_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Project(id=proj_id, firm_id=seed["firm_id"], name="Q1 Audit"))
        await s.commit()
    res = await auth_client.post("/api/tasks", json={"title": "Audit fieldwork", "project_id": str(proj_id)})
    assert res.status_code == 201, res.text
    assert res.json()["project_name"] == "Q1 Audit"


async def test_list_tasks(auth_client):
    await auth_client.post("/api/tasks", json={"title": "Task A"})
    await auth_client.post("/api/tasks", json={"title": "Task B"})
    res = await auth_client.get("/api/tasks")
    assert res.status_code == 200, res.text
    titles = [t["title"] for t in res.json()]
    assert "Task A" in titles and "Task B" in titles


async def test_list_tasks_filter_by_status_and_priority(auth_client):
    await auth_client.post("/api/tasks", json={"title": "Urgent one", "priority": "urgent"})
    await auth_client.post("/api/tasks", json={"title": "Low one", "priority": "low"})
    res = await auth_client.get("/api/tasks", params={"priority": "urgent"})
    assert res.status_code == 200, res.text
    titles = [t["title"] for t in res.json()]
    assert "Urgent one" in titles
    assert "Low one" not in titles


async def test_list_tasks_my_tasks_filter(auth_client, seed):
    await auth_client.post("/api/tasks", json={"title": "Mine", "assignee_id": str(seed["user_id"])})
    await auth_client.post("/api/tasks", json={"title": "Unassigned"})
    res = await auth_client.get("/api/tasks", params={"my_tasks": True})
    assert res.status_code == 200, res.text
    titles = [t["title"] for t in res.json()]
    assert "Mine" in titles
    assert "Unassigned" not in titles


async def test_list_tasks_backlog_filter(auth_client):
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    await auth_client.post("/api/tasks", json={"title": "Overdue", "due_date": yesterday})
    await auth_client.post("/api/tasks", json={"title": "Future", "due_date": tomorrow})
    res = await auth_client.get("/api/tasks", params={"backlog": True})
    assert res.status_code == 200, res.text
    titles = [t["title"] for t in res.json()]
    assert "Overdue" in titles
    assert "Future" not in titles


async def test_update_task(auth_client):
    created = await auth_client.post("/api/tasks", json={"title": "Draft title"})
    task_id = created.json()["id"]
    res = await auth_client.patch(f"/api/tasks/{task_id}", json={"title": "Final title", "status": "in_progress"})
    assert res.status_code == 200, res.text
    assert res.json()["title"] == "Final title"
    assert res.json()["status"] == "in_progress"


async def test_update_task_to_done_writes_timeline(auth_client, task_client, session_factory):
    created = await auth_client.post("/api/tasks", json={"title": "Finish me", "client_id": str(task_client)})
    task_id = created.json()["id"]
    res = await auth_client.patch(f"/api/tasks/{task_id}", json={"status": "done"})
    assert res.status_code == 200, res.text

    from app.models.timeline import TimelineEntry
    from sqlmodel import select
    async with session_factory() as s:
        rows = (await s.execute(select(TimelineEntry).where(TimelineEntry.client_id == task_client))).scalars().all()
        assert any("Task completed" in r.summary for r in rows)


async def test_update_task_rejects_assignee_outside_firm(auth_client):
    created = await auth_client.post("/api/tasks", json={"title": "Reassign me"})
    task_id = created.json()["id"]
    res = await auth_client.patch(f"/api/tasks/{task_id}", json={"assignee_id": str(uuid.uuid4())})
    assert res.status_code == 400


async def test_update_missing_task_404(auth_client):
    res = await auth_client.patch(f"/api/tasks/{uuid.uuid4()}", json={"title": "Nope"})
    assert res.status_code == 404


async def test_update_other_firm_task_404(auth_client, other_firm_task):
    res = await auth_client.patch(f"/api/tasks/{other_firm_task}", json={"title": "Hijacked"})
    assert res.status_code == 404


async def test_delete_task(auth_client):
    created = await auth_client.post("/api/tasks", json={"title": "Delete me"})
    task_id = created.json()["id"]
    res = await auth_client.delete(f"/api/tasks/{task_id}")
    assert res.status_code == 204
    lst = (await auth_client.get("/api/tasks")).json()
    assert task_id not in [t["id"] for t in lst]


async def test_delete_missing_task_404(auth_client):
    res = await auth_client.delete(f"/api/tasks/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_delete_other_firm_task_404(auth_client, other_firm_task):
    res = await auth_client.delete(f"/api/tasks/{other_firm_task}")
    assert res.status_code == 404


# ── Projects ──────────────────────────────────────────────────────────────────

async def test_create_and_list_projects(auth_client):
    res = await auth_client.post("/api/tasks/projects", json={"name": "New Project"})
    assert res.status_code == 201, res.text
    assert res.json()["color"] == "#114b3f"
    assert res.json()["status"] == "active"

    lst = await auth_client.get("/api/tasks/projects")
    assert lst.status_code == 200, lst.text
    assert any(p["name"] == "New Project" for p in lst.json())


async def test_projects_scoped_to_firm(auth_client, session_factory):
    other_firm_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Firm", ca_name="Other CA"))
        s.add(Project(id=uuid.uuid4(), firm_id=other_firm_id, name="Foreign Project"))
        await s.commit()
    lst = await auth_client.get("/api/tasks/projects")
    assert lst.status_code == 200, lst.text
    assert not any(p["name"] == "Foreign Project" for p in lst.json())
