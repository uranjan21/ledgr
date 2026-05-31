"""Smoke tests: health, auth-gating, and a couple of read endpoints."""


async def test_health(client):
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


async def test_protected_route_rejects_anonymous(client, seed):
    res = await client.get("/api/clients")
    assert res.status_code in (401, 403)


async def test_clients_list_authed(auth_client, seed):
    res = await auth_client.get("/api/clients")
    assert res.status_code == 200, res.text
    assert isinstance(res.json(), list)


async def test_filing_summary_authed(auth_client, seed):
    res = await auth_client.get("/api/gst-filing/summary")
    assert res.status_code == 200, res.text
    assert isinstance(res.json(), dict)
