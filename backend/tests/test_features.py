"""Feature flags: what the product promises when a feature is switched off.

Ledgr ships with AI and government-portal sync off. Two things have to hold for
that to be honest rather than broken, and both are easy to regress:

  - Every route that would reach the model refuses *before* doing any work, with
    a message that says "coming soon" rather than looking like a failure.
  - The flags the API enforces are the same ones the interface reads, so a
    feature cannot be dark in the API while a button for it is still on screen.

These tests deliberately do NOT use the `ai_on` fixture — they are about the
off state. The routes' own contracts (400s, 404s, tenant scoping) are covered
in test_ai.py, which turns the feature on.
"""
import uuid

import pytest

from app.core.config import settings
from app.core.features import AI_COMING_SOON, ai_enabled, govt_sync_enabled


# ── The published flags ──────────────────────────────────────────────────────

async def test_features_endpoint_reports_both_off_by_default(client):
    """The interface reads this. If it ever reports `ai: true` by default, the
    UI starts rendering AI controls over routes that answer 503."""
    res = await client.get("/api/features")
    assert res.status_code == 200
    assert res.json() == {"ai": False, "govt_portal_sync": False}


async def test_features_endpoint_needs_no_auth(client):
    """Gated behind a token, the login page could not read it — and it exposes
    no tenant data, only what this build can do."""
    res = await client.get("/api/features")
    assert res.status_code == 200


def test_ai_reported_available_only_with_both_flag_and_key(monkeypatch):
    """A flag on with no key behind it is a half-finished deploy, not an
    available feature: reporting it as available would put a working button in
    front of a guaranteed 503."""
    monkeypatch.setattr(settings, "AI_ENABLED", True)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", "")
    assert ai_enabled() is False

    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", "sk-ant-test")
    assert ai_enabled() is True

    monkeypatch.setattr(settings, "AI_ENABLED", False)
    assert ai_enabled() is False


# ── Every AI route refuses while the feature is off ──────────────────────────

AI_ROUTES = [
    ("get", "/api/ai/daily-brief", None),
    ("get", "/api/ai/backlog-plan", None),
    ("post", "/api/ai/draft-reminder", {"client_id": str(uuid.uuid4()), "context": "x"}),
    ("post", f"/api/ai/extract-document/{uuid.uuid4()}", None),
    ("post", "/api/ai/document-qa", {"document_id": str(uuid.uuid4()), "question": "what is this"}),
    ("post", "/api/ai/analyze-documents", {"document_ids": [str(uuid.uuid4())], "purpose": "file GSTR-3B"}),
    ("post", "/api/compliance/notices/parse", {"raw_text": "notice text"}),
    ("post", "/api/messages/draft", {"client_id": str(uuid.uuid4()), "trigger": "custom"}),
]


@pytest.mark.parametrize("method,path,payload", AI_ROUTES, ids=[r[1] for r in AI_ROUTES])
async def test_ai_route_is_503_coming_soon_while_disabled(auth_client, method, path, payload):
    res = await (auth_client.get(path) if method == "get" else auth_client.post(path, json=payload))
    assert res.status_code == 503, f"{path} -> {res.status_code}: {res.text}"
    assert res.json()["detail"] == AI_COMING_SOON


@pytest.mark.parametrize("method,path,payload", AI_ROUTES, ids=[r[1] for r in AI_ROUTES])
async def test_disabled_ai_route_says_coming_soon_not_misconfigured(auth_client, method, path, payload):
    """The two off-states must read differently. "not configured" is an operator
    error that sends someone hunting for a missing key; this one is a product
    state and there is nothing to fix."""
    res = await (auth_client.get(path) if method == "get" else auth_client.post(path, json=payload))
    detail = res.json()["detail"].lower()
    assert "coming soon" in detail
    assert "not configured" not in detail


async def test_disabled_ai_route_refuses_before_touching_the_database(auth_client):
    """Guard first, lookups second. Extraction for a document id that does not
    exist must answer "coming soon", not 404 — a switched-off endpoint should
    not be usable to probe which ids exist."""
    res = await auth_client.post(f"/api/ai/extract-document/{uuid.uuid4()}")
    assert res.status_code == 503


# ── The assistant keeps working without AI ──────────────────────────────────

async def test_assistant_still_answers_from_the_statutory_faq(auth_client):
    """The FAQ is a real feature that costs nothing. Switching AI off must not
    take it with them."""
    res = await auth_client.post("/api/ai/chat", json={"message": "what is the late fee for GST returns?"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "faq"
    assert body["tokens"] == 0
    assert "late fee" in body["response"].lower()


async def test_assistant_still_answers_from_live_firm_data(auth_client, seed):
    res = await auth_client.post("/api/ai/chat", json={"message": "which clients have outstanding invoices?"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "data"
    assert body["tokens"] == 0


async def test_assistant_says_coming_soon_rather_than_failing(auth_client):
    """A question neither the FAQ nor the data queries can answer. This answers
    200, not 503: the panel works, it just cannot answer this one yet."""
    res = await auth_client.post("/api/ai/chat", json={
        "message": "write me a haiku about depreciation schedules",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "coming_soon"
    assert body["tokens"] == 0
    assert "coming soon" in body["response"].lower()


async def test_forcing_ai_also_lands_on_coming_soon(auth_client):
    """`force_ai` skips the deterministic router. With AI off there is nothing
    behind it, and it must not 500 or fall through to a model call."""
    res = await auth_client.post("/api/ai/chat", json={
        "message": "anything at all", "force_ai": True,
    })
    assert res.status_code == 200, res.text
    assert res.json()["source"] == "coming_soon"


async def test_ai_usage_still_reports_while_the_feature_is_off(auth_client):
    """Pure DB aggregation, no model call — it stays available so the budget
    screens don't break."""
    res = await auth_client.get("/api/ai/usage")
    assert res.status_code == 200


# ── Government portal sync ──────────────────────────────────────────────────

def test_sync_reported_off_by_default():
    assert govt_sync_enabled() is False


def test_sandbox_credentials_alone_cannot_enable_portal_sync(monkeypatch):
    """The flag is checked before the credentials on purpose: a stray key in an
    environment file must not be enough to start calling a real government
    portal on a firm's behalf."""
    from app.services.gsp import get_adapter
    from app.services.gsp.manual import ManualGSPAdapter

    monkeypatch.setattr(settings, "SANDBOX_API_KEY", "key")
    monkeypatch.setattr(settings, "SANDBOX_API_SECRET", "secret")
    monkeypatch.setattr(settings, "GOVT_SYNC_ENABLED", False)

    assert isinstance(get_adapter(), ManualGSPAdapter)
    assert govt_sync_enabled() is False


async def test_manual_adapter_message_reads_as_coming_soon_not_as_an_error():
    """A CA reads this string in Filing Hub. It should tell them what to do, not
    report a failed integration."""
    from app.models.client import Client
    from app.services.gsp.manual import ManualGSPAdapter

    result = await ManualGSPAdapter().check_status(
        Client(firm_id=uuid.uuid4(), name="X", client_type="individual"),
        kind="gst",
        period_label="Oct 2026",
    )
    # The wire status is unchanged — FilingHubPage.tsx and test_ssot_sync.py key off it.
    assert result.status == "not_configured"
    assert "coming soon" in result.error.lower()
