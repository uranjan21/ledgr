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


async def test_health_reports_database_status(client):
    """The platform's health probe must fail when the DB is unreachable."""
    res = await client.get("/api/health")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["service"] == "ledgr"


async def test_health_is_503_when_the_database_is_down(client, monkeypatch):
    """A 'degraded' 200 would keep a broken instance in the load balancer."""
    import app.main as main

    async def _down(_session) -> bool:
        return False

    monkeypatch.setattr(main, "check_db", _down)

    res = await client.get("/api/health")
    assert res.status_code == 503
    assert res.json()["database"] == "unreachable"


async def test_token_with_a_non_uuid_subject_is_401_not_500(client):
    """A token we signed whose `sub` isn't a UUID used to raise ValueError."""
    from app.core.security import create_access_token

    token = create_access_token({"sub": "not-a-uuid", "firm_id": "x", "role": "owner"})
    res = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401, res.text
