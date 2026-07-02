"""Client groups: grouping clients for filtering/reporting, un-grouping on delete."""
import uuid

import pytest_asyncio

from app.models.client import Client
from app.models.client_group import ClientGroup
from app.models.firm import Firm


@pytest_asyncio.fixture
async def other_firm_group(session_factory):
    """A client group belonging to a totally different firm."""
    other_firm_id = uuid.uuid4()
    other_group_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(ClientGroup(id=other_group_id, firm_id=other_firm_id, name="Other Group"))
        await s.commit()
    return other_group_id


async def test_create_client_group(auth_client):
    res = await auth_client.post("/api/client-groups", json={"name": "JP Group"})
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["name"] == "JP Group"
    assert body["client_count"] == 0


async def test_list_client_groups_with_counts(auth_client, session_factory, seed):
    create_res = await auth_client.post("/api/client-groups", json={"name": "Sharma Family"})
    group_id = create_res.json()["id"]

    async with session_factory() as s:
        s.add(Client(id=uuid.uuid4(), firm_id=seed["firm_id"], name="Client A", client_type="individual", group_id=uuid.UUID(group_id)))
        s.add(Client(id=uuid.uuid4(), firm_id=seed["firm_id"], name="Client B", client_type="individual", group_id=uuid.UUID(group_id)))
        await s.commit()

    res = await auth_client.get("/api/client-groups")
    assert res.status_code == 200, res.text
    group = next(g for g in res.json() if g["id"] == group_id)
    assert group["client_count"] == 2


async def test_list_client_groups_excludes_soft_deleted_clients_from_count(auth_client, session_factory, seed):
    from datetime import datetime, timezone

    create_res = await auth_client.post("/api/client-groups", json={"name": "Deleted Test Group"})
    group_id = create_res.json()["id"]

    async with session_factory() as s:
        s.add(Client(
            id=uuid.uuid4(), firm_id=seed["firm_id"], name="Active Client",
            client_type="individual", group_id=uuid.UUID(group_id),
        ))
        s.add(Client(
            id=uuid.uuid4(), firm_id=seed["firm_id"], name="Deleted Client",
            client_type="individual", group_id=uuid.UUID(group_id),
            deleted_at=datetime.now(timezone.utc),
        ))
        await s.commit()

    res = await auth_client.get("/api/client-groups")
    group = next(g for g in res.json() if g["id"] == group_id)
    assert group["client_count"] == 1


async def test_rename_client_group(auth_client):
    create_res = await auth_client.post("/api/client-groups", json={"name": "Old Name"})
    group_id = create_res.json()["id"]

    res = await auth_client.patch(f"/api/client-groups/{group_id}", json={"name": "New Name"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["name"] == "New Name"
    assert body["client_count"] == 0


async def test_rename_missing_client_group_404(auth_client):
    res = await auth_client.patch(f"/api/client-groups/{uuid.uuid4()}", json={"name": "Ghost"})
    assert res.status_code == 404


async def test_delete_client_group_ungroups_clients(auth_client, session_factory, seed):
    create_res = await auth_client.post("/api/client-groups", json={"name": "To Delete"})
    group_id = create_res.json()["id"]

    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Grouped Client", client_type="individual", group_id=uuid.UUID(group_id)))
        await s.commit()

    res = await auth_client.delete(f"/api/client-groups/{group_id}")
    assert res.status_code == 204

    # Group is gone.
    lst = (await auth_client.get("/api/client-groups")).json()
    assert group_id not in [g["id"] for g in lst]

    # Client keeps its data but is un-grouped (not deleted).
    client_res = await auth_client.get(f"/api/clients/{client_id}")
    assert client_res.status_code == 200, client_res.text
    assert client_res.json()["group_id"] is None
    assert client_res.json()["name"] == "Grouped Client"


async def test_delete_missing_client_group_404(auth_client):
    res = await auth_client.delete(f"/api/client-groups/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_client_group_from_other_firm_not_reachable(auth_client, other_firm_group):
    """A client group from a different firm must 404, not leak."""
    res = await auth_client.patch(f"/api/client-groups/{other_firm_group}", json={"name": "Hacked"})
    assert res.status_code == 404

    res = await auth_client.delete(f"/api/client-groups/{other_firm_group}")
    assert res.status_code == 404

    lst = (await auth_client.get("/api/client-groups")).json()
    assert str(other_firm_group) not in [g["id"] for g in lst]
