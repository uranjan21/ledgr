"""Auth flow: login, token validation, /me."""


async def test_login_success(client, seed):
    res = await client.post("/api/auth/login", json={"email": seed["email"], "password": seed["password"]})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["access_token"]
    assert body["email"] == seed["email"]
    assert body["role"] == "owner"
    assert body["name"] == "CA Test Owner"


async def test_login_wrong_password(client, seed):
    res = await client.post("/api/auth/login", json={"email": seed["email"], "password": "wrong-password"})
    assert res.status_code == 401


async def test_login_unknown_email(client, seed):
    res = await client.post("/api/auth/login", json={"email": "nobody@nowhere.in", "password": "whatever"})
    assert res.status_code == 401


async def test_me_requires_auth(client, seed):
    res = await client.get("/api/auth/me")
    # HTTPBearer rejects missing credentials before the handler runs.
    assert res.status_code in (401, 403)


async def test_me_returns_current_user(auth_client, seed):
    res = await auth_client.get("/api/auth/me")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["email"] == seed["email"]
    assert body["firm_id"] == str(seed["firm_id"])


# ── /auth/refresh — sliding session against the 8h token lifetime ────────────

async def test_refresh_requires_auth(client, seed):
    res = await client.post("/api/auth/refresh")
    assert res.status_code in (401, 403)


async def test_refresh_returns_usable_token(auth_client, client, seed):
    res = await auth_client.post("/api/auth/refresh")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["access_token"]
    assert body["email"] == seed["email"]
    assert body["firm_id"] == str(seed["firm_id"])

    # The new token must actually authenticate — a refresh that hands back a
    # token the API won't accept would silently log the user out at expiry.
    res2 = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}
    )
    assert res2.status_code == 200, res2.text
    assert res2.json()["email"] == seed["email"]


async def test_refresh_rejects_garbage_token(client, seed):
    res = await client.post(
        "/api/auth/refresh", headers={"Authorization": "Bearer not-a-real-jwt"}
    )
    assert res.status_code == 401
