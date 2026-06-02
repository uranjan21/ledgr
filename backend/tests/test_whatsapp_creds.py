"""Per-firm WhatsApp credentials: self-serve config, encryption, routing.

Covers:
  - PUT /config stores credentials and never echoes the secret back.
  - The factory builds a Meta provider from the firm's OWN encrypted token.
  - The webhook handshake accepts a firm's own verify token.
  - Embedded Signup exchange 400s cleanly when the server isn't configured for it.
"""
import uuid

import pytest_asyncio

from app.core.crypto import decrypt_secret, encrypt_secret
from app.models.whatsapp import WhatsAppConfig
from app.services.whatsapp.factory import get_provider
from app.services.whatsapp.meta import MetaCloudProvider
from app.services.whatsapp.mock import MockProvider


def test_crypto_round_trip():
    enc = encrypt_secret("EAAGsecret123")
    assert enc != "EAAGsecret123"          # actually encrypted
    assert decrypt_secret(enc) == "EAAGsecret123"
    assert decrypt_secret(None) is None
    assert decrypt_secret("garbage") is None  # rotated/corrupt → None, no crash


def test_factory_uses_per_firm_token():
    """A firm with its own encrypted token + phone number gets a real Meta provider."""
    cfg = WhatsAppConfig(
        firm_id=uuid.uuid4(), provider="meta",
        phone_number_id="111222333",
        access_token_enc=encrypt_secret("EAAG-firm-token"),
    )
    provider = get_provider(cfg)
    assert isinstance(provider, MetaCloudProvider)
    assert provider.token == "EAAG-firm-token"
    assert provider.phone_number_id == "111222333"


def test_factory_falls_back_to_mock_without_creds():
    cfg = WhatsAppConfig(firm_id=uuid.uuid4(), provider="meta")  # no token
    assert isinstance(get_provider(cfg), MockProvider)


async def test_config_put_stores_secret_and_never_returns_it(auth_client):
    res = await auth_client.put("/api/whatsapp/config", json={
        "access_token": "EAAG-super-secret-1234",
        "phone_number_id": "999888777",
        "app_secret": "appsecretxyz",
        "verify_token": "my-verify-token",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    # Secret-free view only.
    assert "access_token" not in body and "app_secret" not in body
    assert body["connected"] is True
    assert body["access_token_last4"] == "1234"
    assert body["app_secret_set"] is True
    assert body["provider"] == "meta"          # auto-switched on token save
    assert body["verify_token"] == "my-verify-token"   # non-secret, shown to paste into Meta


async def test_config_put_clears_secret_with_empty_string(auth_client):
    await auth_client.put("/api/whatsapp/config", json={"access_token": "EAAG-tok-9999", "phone_number_id": "5"})
    res = await auth_client.put("/api/whatsapp/config", json={"access_token": ""})
    assert res.status_code == 200, res.text
    assert res.json()["connected"] is False
    assert res.json()["access_token_last4"] is None


async def test_webhook_get_accepts_firm_verify_token(auth_client, seed, session_factory):
    """A firm sets its own verify token; Meta's handshake to the shared URL passes."""
    async with session_factory() as s:
        s.add(WhatsAppConfig(firm_id=seed["firm_id"], verify_token="firm-secret-verify", phone_number_id="p1"))
        await s.commit()
    res = await auth_client.get(
        "/api/whatsapp/webhook",
        params={"hub.mode": "subscribe", "hub.verify_token": "firm-secret-verify", "hub.challenge": "CHALLENGE42"},
    )
    assert res.status_code == 200
    assert res.text == "CHALLENGE42"


async def test_webhook_get_rejects_unknown_token(auth_client):
    res = await auth_client.get(
        "/api/whatsapp/webhook",
        params={"hub.mode": "subscribe", "hub.verify_token": "nope", "hub.challenge": "x"},
    )
    assert res.status_code == 403


async def test_embedded_signup_exchange_unconfigured_returns_400(auth_client):
    """Without META_APP_ID/SECRET the server tells the firm to use manual creds."""
    res = await auth_client.post("/api/whatsapp/connect/exchange", json={"code": "abc123"})
    assert res.status_code == 400
    assert "manual" in res.json()["detail"].lower()
