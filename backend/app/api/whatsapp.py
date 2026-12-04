"""WhatsApp integration API.

Inbound : Meta webhook (verify + receive) → match client by phone → download
          media → Document(source=whatsapp, review_status=pending) + message log.
Review  : list pending docs, accept, reject(reason)→auto-reply to the client.
Config  : per-firm WhatsApp settings; mock simulator for end-to-end testing.
"""
import hashlib
import hmac
import logging
import re
import uuid as uuid_lib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core import storage
from app.core.config import settings
from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.document import Document
from app.models.firm import Firm
from app.models.document_checklist import DocumentChecklist
from app.models.cycle_document_link import CycleDocumentLink
from app.models.gst_filing import GSTFilingCycle
from app.models.user import User
from app.models.whatsapp import WhatsAppConfig, WhatsAppMessage
from app.services.whatsapp import InboundMessage, get_provider
from app.services.whatsapp.meta import parse_webhook

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])


# ── Helpers ───────────────────────────────────────────────────────────────────

def _normalize_phone(num: str | None) -> str:
    """Reduce a phone number to its last 10 digits for matching (India)."""
    if not num:
        return ""
    digits = re.sub(r"\D", "", num)
    return digits[-10:] if len(digits) >= 10 else digits


def _outbound_phone(num: str | None) -> str | None:
    """Format a phone number for the WhatsApp API (full international, no +).
    10-digit Indian numbers get 91 prepended; numbers already carrying a
    country code (11+ digits) are passed through as-is."""
    if not num:
        return None
    digits = re.sub(r"\D", "", num)
    if len(digits) == 10:
        return "91" + digits
    return digits or None


async def _match_client(session: AsyncSession, firm_id: uuid_lib.UUID, from_number: str) -> Client | None:
    target = _normalize_phone(from_number)
    if not target:
        return None
    res = await session.execute(select(Client).where(Client.firm_id == firm_id))
    for c in res.scalars().all():
        if _normalize_phone(c.mobile) == target or _normalize_phone(c.phone) == target:
            return c
    return None


async def _firm_id_for_phone_number_id(session: AsyncSession, pnid: str) -> uuid_lib.UUID | None:
    if not pnid:
        return None
    res = await session.execute(select(WhatsAppConfig).where(WhatsAppConfig.phone_number_id == pnid))
    cfg = res.scalar_one_or_none()
    if cfg:
        return cfg.firm_id
    
    # Fallback to the default single-tenant firm if the ID matches our .env configuration
    if pnid == settings.WHATSAPP_PHONE_NUMBER_ID:
        firm_res = await session.execute(select(Firm.id).limit(1))
        return firm_res.scalar_one_or_none()
        
    return None


def _store_media(
    firm_id: uuid_lib.UUID,
    client_id: uuid_lib.UUID,
    content: bytes,
    filename: str,
    mime_type: str | None = None,
) -> str:
    """Persist inbound WhatsApp media and return its storage key.

    `filename` comes straight off the Meta webhook payload, so it is attacker-
    controlled: it is sanitized here (the same helper the staff and portal
    upload paths use) before it can reach a filesystem path.
    """
    from app.api.documents import sanitize_filename

    stored = f"{uuid_lib.uuid4().hex}_{sanitize_filename(filename)}"
    storage_path = f"{firm_id}/{client_id}/{stored}"
    storage.save(storage_path, content, mime_type)
    return storage_path


async def _ingest_inbound(session: AsyncSession, firm_id: uuid_lib.UUID, client: Client, inbound: InboundMessage, provider) -> Document | None:
    """Download media (if any), create a pending Document + log the message."""
    document: Document | None = None
    if inbound.media:
        content, mime = await provider.download_media(inbound.media.media_id)
        filename = inbound.media.filename or f"whatsapp_{datetime.now(timezone.utc):%Y%m%d_%H%M%S}"
        storage_path = _store_media(firm_id, client.id, content, filename, mime)
        document = Document(
            firm_id=firm_id, client_id=client.id, filename=filename,
            storage_path=storage_path, mime_type=mime, size=len(content),
            source="whatsapp", review_status="pending", wa_message_id=inbound.wa_message_id,
        )
        session.add(document)
        await session.flush()

    session.add(WhatsAppMessage(
        firm_id=firm_id, client_id=client.id, direction="inbound",
        wa_message_id=inbound.wa_message_id, from_number=inbound.from_number,
        msg_type=inbound.msg_type, body=inbound.text,
        media_id=inbound.media.media_id if inbound.media else None,
        document_id=document.id if document else None, status="received",
    ))
    return document


def _signature_ok(raw: bytes, signature: str | None, secrets: list[str]) -> bool:
    """Validate Meta's X-Hub-Signature-256 against any of the candidate app secrets.

    `secrets` = the per-firm app secret(s) for the phone numbers in this payload,
    plus the global env secret. If none are configured, signing isn't enforced
    (dev/mock). With secrets set, the signature must match one of them.
    """
    secrets = [s for s in secrets if s]
    if not secrets:
        # No secret configured: allow unsigned only outside production (dev/mock).
        # In production an unsigned/unverifiable webhook must be rejected so an
        # attacker who knows a phone_number_id can't forge inbound messages.
        return not settings.is_production
    if not signature or not signature.startswith("sha256="):
        return False
    provided = signature.split("=", 1)[1]
    for secret in secrets:
        expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
        if hmac.compare_digest(expected, provided):
            return True
    return False


def _payload_phone_number_ids(payload: dict) -> set[str]:
    """Pull every phone_number_id referenced in a webhook payload."""
    pnids: set[str] = set()
    for entry in payload.get("entry", []) or []:
        for change in entry.get("changes", []) or []:
            pnid = ((change.get("value") or {}).get("metadata") or {}).get("phone_number_id")
            if pnid:
                pnids.add(pnid)
    return pnids


# ── Webhook (public — Meta calls these) ─────────────────────────────────────────

@router.get("/webhook")
async def verify_webhook(request: Request, session: AsyncSession = Depends(get_session)):
    """Meta webhook verification handshake. Accepts the global verify token OR any
    firm's own verify token (so each firm can self-register the same webhook URL)."""
    params = request.query_params
    if params.get("hub.mode") != "subscribe":
        raise HTTPException(status_code=403, detail="Verification failed")
    token = params.get("hub.verify_token") or ""
    ok = bool(token) and token == settings.WHATSAPP_VERIFY_TOKEN
    if not ok and token:
        match = (await session.execute(
            select(WhatsAppConfig).where(WhatsAppConfig.verify_token == token)
        )).scalar_one_or_none()
        ok = match is not None
    if ok:
        return Response(content=params.get("hub.challenge", ""), media_type="text/plain")
    raise HTTPException(status_code=403, detail="Verification failed")


@router.post("/webhook")
async def receive_webhook(request: Request, session: AsyncSession = Depends(get_session)):
    from app.core.crypto import decrypt_secret
    raw = await request.body()
    try:
        payload = await request.json()
        logger.info("WhatsApp Webhook Payload: %s", payload)
    except Exception as e:
        logger.error("Failed to parse JSON payload: %s", e)
        raise HTTPException(status_code=400, detail="Invalid JSON")

    # Gather the app secrets for the firms this payload targets, to verify the
    # signature against the right per-firm secret (falling back to the global one).
    pnids = _payload_phone_number_ids(payload)
    configs_by_pnid: dict[str, WhatsAppConfig] = {}
    if pnids:
        rows = (await session.execute(
            select(WhatsAppConfig).where(WhatsAppConfig.phone_number_id.in_(pnids))
        )).scalars().all()
        configs_by_pnid = {c.phone_number_id: c for c in rows if c.phone_number_id}
    secrets = [decrypt_secret(c.app_secret_enc) for c in configs_by_pnid.values()]
    secrets.append(settings.WHATSAPP_APP_SECRET)
    if not _signature_ok(raw, request.headers.get("X-Hub-Signature-256"), secrets):
        raise HTTPException(status_code=403, detail="Bad signature")

    for inbound in parse_webhook(payload):
        config = configs_by_pnid.get(inbound.phone_number_id)
        firm_id = config.firm_id if config else await _firm_id_for_phone_number_id(session, inbound.phone_number_id)
        if not firm_id:
            logger.warning("WhatsApp inbound for unknown phone_number_id %s", inbound.phone_number_id)
            continue
        client = await _match_client(session, firm_id, inbound.from_number)
        if not client:
            # Unmatched sender — log without a client so the CA can see it.
            session.add(WhatsAppMessage(
                firm_id=firm_id, direction="inbound", wa_message_id=inbound.wa_message_id,
                from_number=inbound.from_number, msg_type=inbound.msg_type, body=inbound.text,
                status="received", error="unmatched_sender",
            ))
            continue
        # Use the firm's own provider (its token) for media download / auto-replies.
        provider = get_provider(config)
        await _ingest_inbound(session, firm_id, client, inbound, provider)
    await session.commit()
    return {"status": "ok"}


# ── Review queue (authenticated) ────────────────────────────────────────────────

class ReviewDoc(BaseModel):
    id: uuid_lib.UUID
    client_id: uuid_lib.UUID
    client_name: str | None
    filename: str
    mime_type: str | None
    size: int | None
    review_status: str
    created_at: datetime


@router.get("/review-queue", response_model=list[ReviewDoc])
async def review_queue(
    status_filter: str = "pending",
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
):
    q = select(Document, Client.name).join(Client, Client.id == Document.client_id).where(
        Document.firm_id == firm_id, Document.source == "whatsapp",
    )
    if status_filter != "all":
        q = q.where(Document.review_status == status_filter)
    q = q.order_by(Document.created_at.desc())
    res = await session.execute(q)
    return [
        ReviewDoc(
            id=d.id, client_id=d.client_id, client_name=name, filename=d.filename,
            mime_type=d.mime_type, size=d.size, review_status=d.review_status, created_at=d.created_at,
        )
        for d, name in res.all()
    ]


class AcceptRequest(BaseModel):
    checklist_item_id: uuid_lib.UUID | None = None


@router.post("/documents/{document_id}/accept", response_model=ReviewDoc)
async def accept_document(
    document_id: uuid_lib.UUID,
    body: AcceptRequest | None = None,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")
    doc.review_status = "accepted"
    doc.review_reason = None
    doc.reviewed_by = user.id
    doc.reviewed_at = datetime.now(timezone.utc)
    session.add(doc)

    checklist_item_id = body.checklist_item_id if body else None

    if checklist_item_id:
        # Explicit categorization: CA told us which checklist item this doc fulfills.
        item = await session.get(DocumentChecklist, checklist_item_id)
        if not item or item.firm_id != firm_id or item.client_id != doc.client_id:
            raise HTTPException(status_code=404, detail="Checklist item not found")
        item.status = "received"
        item.received_date = datetime.now(timezone.utc)
        item.document_id = doc.id
        item.updated_at = datetime.now(timezone.utc)
        session.add(item)
        # Copy the checklist doc_type onto the document so future auto-matching works.
        if not doc.doc_class:
            doc.doc_class = item.doc_type
            session.add(doc)
        # Auto-link to open GST filing cycles for this client.
        open_cycles = (await session.execute(
            select(GSTFilingCycle).where(
                GSTFilingCycle.firm_id == firm_id,
                GSTFilingCycle.client_id == doc.client_id,
                GSTFilingCycle.status != "filed",
            )
        )).scalars().all()
        for cycle in open_cycles:
            # Only link if not already linked
            existing_link = (await session.execute(
                select(CycleDocumentLink).where(
                    CycleDocumentLink.cycle_id == cycle.id,
                    CycleDocumentLink.document_id == doc.id,
                )
            )).scalar_one_or_none()
            if not existing_link:
                session.add(CycleDocumentLink(
                    firm_id=firm_id, cycle_id=cycle.id, document_id=doc.id,
                ))
        # Mirror checklist changes onto filing cycles.
        from app.services.checklist_sync import sync_gst_cycles_for_client
        await session.flush()
        await sync_gst_cycles_for_client(session, firm_id, doc.client_id)
    else:
        # Fallback: auto-match using AI classification (existing behavior).
        # Keep Filing Hub period-readiness in sync with this per-file review (SSOT).
        from app.api.gst_filing import recompute_cycles_for_document
        await recompute_cycles_for_document(doc.id, session)
        # Tick off the matching onboarding checklist item, if the doc is classified.
        from app.services.checklist_sync import auto_receive_for_document
        await auto_receive_for_document(session, doc)

    await session.commit()
    client = await session.get(Client, doc.client_id)
    return ReviewDoc(
        id=doc.id, client_id=doc.client_id, client_name=client.name if client else None,
        filename=doc.filename, mime_type=doc.mime_type, size=doc.size,
        review_status=doc.review_status, created_at=doc.created_at,
    )


class PendingChecklistItem(BaseModel):
    id: uuid_lib.UUID
    doc_type: str
    label: str
    service_type: str | None
    status: str


@router.get("/client/{client_id}/pending-checklist", response_model=list[PendingChecklistItem])
async def client_pending_checklist(
    client_id: uuid_lib.UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
):
    """Return pending/reminded checklist items for a client — used by the
    accept-with-categorization dialog so the CA can map incoming documents."""
    items = (await session.execute(
        select(DocumentChecklist).where(
            DocumentChecklist.firm_id == firm_id,
            DocumentChecklist.client_id == client_id,
            DocumentChecklist.status.in_(["pending", "reminded"]),
        ).order_by(DocumentChecklist.service_type, DocumentChecklist.label)
    )).scalars().all()
    return [
        PendingChecklistItem(
            id=i.id, doc_type=i.doc_type, label=i.label,
            service_type=i.service_type, status=i.status,
        )
        for i in items
    ]


class RejectRequest(BaseModel):
    reason: str


@router.post("/documents/{document_id}/reject", response_model=ReviewDoc)
async def reject_document(
    document_id: uuid_lib.UUID,
    body: RejectRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")
    reason = body.reason.strip()
    if not reason:
        raise HTTPException(status_code=422, detail="A rejection reason is required.")

    doc.review_status = "rejected"
    doc.review_reason = reason
    doc.reviewed_by = user.id
    doc.reviewed_at = datetime.now(timezone.utc)
    session.add(doc)

    client = await session.get(Client, doc.client_id)
    cfg = (await session.execute(select(WhatsAppConfig).where(WhatsAppConfig.firm_id == firm_id))).scalar_one_or_none()

    # Auto-reply to the client's WhatsApp with the rejection + reason.
    to = _outbound_phone((client.mobile or client.phone) if client else None)
    if to:
        provider = get_provider(cfg)
        text = (
            f"❌ Document *{doc.filename}* could not be accepted.\n\n"
            f"Reason: {reason}\n\n"
            f"Please re-share the corrected document. — verified by your CA"
        )
        result = await provider.send_text(to, text)
        session.add(WhatsAppMessage(
            firm_id=firm_id, client_id=doc.client_id, direction="outbound",
            wa_message_id=result.message_id, to_number=to, msg_type="text",
            body=text, status=result.status, error=result.error,
        ))

    from app.api.gst_filing import recompute_cycles_for_document
    await recompute_cycles_for_document(doc.id, session)
    await session.commit()
    return ReviewDoc(
        id=doc.id, client_id=doc.client_id, client_name=client.name if client else None,
        filename=doc.filename, mime_type=doc.mime_type, size=doc.size,
        review_status=doc.review_status, created_at=doc.created_at,
    )


# ── Config + mock simulator (authenticated) ─────────────────────────────────────

class ConfigRead(BaseModel):
    enabled: bool
    provider: str
    phone_number_id: str | None
    business_number: str | None
    waba_id: str | None
    auto_send_reminders: bool
    # Connection status (secrets are NEVER returned — only whether/last-4).
    connected: bool
    access_token_last4: str | None
    app_secret_set: bool
    verify_token: str | None        # non-secret challenge string — shown so the CA can paste it into Meta
    webhook_path: str               # the path to register in Meta (prefix with your server's public URL)
    # Embedded Signup availability (so the UI knows whether to show the "Connect" button)
    embedded_signup_available: bool
    meta_app_id: str | None
    meta_config_id: str | None


class ConfigUpdate(BaseModel):
    enabled: bool | None = None
    provider: str | None = None
    phone_number_id: str | None = None
    business_number: str | None = None
    waba_id: str | None = None
    auto_send_reminders: bool | None = None
    # Write-only credentials. Send a value to set, "" to clear, omit to leave unchanged.
    access_token: str | None = None
    app_secret: str | None = None
    verify_token: str | None = None


async def _get_or_create_config(session: AsyncSession, firm_id: uuid_lib.UUID) -> WhatsAppConfig:
    cfg = (await session.execute(select(WhatsAppConfig).where(WhatsAppConfig.firm_id == firm_id))).scalar_one_or_none()
    if not cfg:
        cfg = WhatsAppConfig(firm_id=firm_id, provider=settings.WHATSAPP_PROVIDER)
        session.add(cfg)
        await session.commit()
        await session.refresh(cfg)
    return cfg


def _config_read(cfg: WhatsAppConfig) -> ConfigRead:
    """Build the safe, secret-free view of a firm's WhatsApp config."""
    from app.core.crypto import decrypt_secret
    token = decrypt_secret(cfg.access_token_enc)
    return ConfigRead(
        enabled=cfg.enabled,
        provider=cfg.provider,
        phone_number_id=cfg.phone_number_id,
        business_number=cfg.business_number,
        waba_id=cfg.waba_id,
        auto_send_reminders=cfg.auto_send_reminders,
        connected=bool(token and cfg.phone_number_id),
        access_token_last4=(token[-4:] if token else None),
        app_secret_set=bool(cfg.app_secret_enc),
        verify_token=cfg.verify_token,
        webhook_path="/api/whatsapp/webhook",
        embedded_signup_available=bool(settings.META_APP_ID and settings.META_APP_SECRET),
        meta_app_id=settings.META_APP_ID or None,
        meta_config_id=settings.META_EMBEDDED_CONFIG_ID or None,
    )


@router.get("/config", response_model=ConfigRead)
async def get_config(session: AsyncSession = Depends(get_session), firm_id: uuid_lib.UUID = Depends(get_firm_id)):
    cfg = await _get_or_create_config(session, firm_id)
    return _config_read(cfg)


@router.put("/config", response_model=ConfigRead)
async def update_config(
    body: ConfigUpdate,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
):
    from app.core.crypto import encrypt_secret
    cfg = await _get_or_create_config(session, firm_id)
    data = body.model_dump(exclude_unset=True)

    # Credentials: encrypt on the way in; "" clears, value sets, omitted leaves as-is.
    if "access_token" in data:
        val = (data.pop("access_token") or "").strip()
        cfg.access_token_enc = encrypt_secret(val) if val else None
        if val:
            cfg.provider = "meta"
            cfg.connected_at = datetime.now(timezone.utc)
    if "app_secret" in data:
        val = (data.pop("app_secret") or "").strip()
        cfg.app_secret_enc = encrypt_secret(val) if val else None

    for field, value in data.items():
        setattr(cfg, field, value)

    cfg.updated_at = datetime.now(timezone.utc)
    session.add(cfg)
    await session.commit()
    await session.refresh(cfg)
    return _config_read(cfg)


class ExchangeRequest(BaseModel):
    """Payload from the Meta Embedded Signup JS callback."""
    code: str
    phone_number_id: str | None = None
    waba_id: str | None = None


@router.post("/connect/exchange", response_model=ConfigRead)
async def connect_exchange(
    body: ExchangeRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """
    Complete Meta Embedded Signup: exchange the returned code for this firm's
    access token and store it (encrypted) against their config — fully self-serve,
    no code or ops involvement.

    Requires META_APP_ID + META_APP_SECRET on the server. Without them, the firm
    uses the manual-credentials form instead (this returns 400).
    """
    if not (settings.META_APP_ID and settings.META_APP_SECRET):
        raise HTTPException(
            status_code=400,
            detail="Embedded Signup isn't configured on this server. Enter your WhatsApp credentials manually instead.",
        )

    import httpx
    from app.core.crypto import encrypt_secret

    token_url = f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/oauth/access_token"
    async with httpx.AsyncClient(timeout=20) as c:
        resp = await c.get(token_url, params={
            "client_id": settings.META_APP_ID,
            "client_secret": settings.META_APP_SECRET,
            "code": body.code,
        })
    if resp.status_code != 200:
        logger.warning("Embedded Signup token exchange failed: %s", resp.text[:300])
        raise HTTPException(status_code=502, detail="Could not complete WhatsApp connection. Please try again.")
    access_token = resp.json().get("access_token")
    if not access_token:
        raise HTTPException(status_code=502, detail="WhatsApp connection did not return a token.")

    cfg = await _get_or_create_config(session, firm_id)
    cfg.access_token_enc = encrypt_secret(access_token)
    if body.phone_number_id:
        cfg.phone_number_id = body.phone_number_id
    if body.waba_id:
        cfg.waba_id = body.waba_id
    cfg.provider = "meta"
    cfg.enabled = True
    cfg.connected_at = datetime.now(timezone.utc)
    cfg.updated_at = datetime.now(timezone.utc)
    session.add(cfg)
    await session.commit()
    await session.refresh(cfg)
    return _config_read(cfg)


@router.post("/run-reminders")
async def run_reminders_now(
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
    _user: User = Depends(get_current_user),
):
    """Manually trigger document reminders for this firm (also runs daily via cron).
    Requires WhatsApp enabled + auto_send_reminders on; returns how many were sent."""
    from app.services.whatsapp_reminders import run_document_reminders
    return await run_document_reminders(session, firm_id=firm_id)


class MockInboundRequest(BaseModel):
    client_id: uuid_lib.UUID
    filename: str = "GST_Invoice_Sample.pdf"
    caption: str | None = None


@router.post("/mock/inbound", response_model=ReviewDoc)
async def simulate_inbound(
    body: MockInboundRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: uuid_lib.UUID = Depends(get_firm_id),
):
    """Dev/testing: simulate a client sending a document on WhatsApp."""
    # Simulation endpoint — not available in production.
    if settings.is_production:
        raise HTTPException(status_code=404, detail="Not found")
    client = await session.get(Client, body.client_id)
    if not client or client.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Client not found")

    from app.services.whatsapp.base import InboundMedia
    from app.services.whatsapp.mock import MockProvider
    provider = MockProvider()
    inbound = InboundMessage(
        wa_message_id=f"mock-in-{uuid_lib.uuid4().hex[:10]}",
        from_number=client.mobile or client.phone or "0000000000",
        phone_number_id="mock", msg_type="document", text=body.caption,
        media=InboundMedia(media_id="mock-media", mime_type="application/pdf", filename=body.filename),
    )
    doc = await _ingest_inbound(session, firm_id, client, inbound, provider)
    await session.commit()
    if not doc:
        raise HTTPException(status_code=500, detail="Failed to ingest mock document")
    return ReviewDoc(
        id=doc.id, client_id=doc.client_id, client_name=client.name, filename=doc.filename,
        mime_type=doc.mime_type, size=doc.size, review_status=doc.review_status, created_at=doc.created_at,
    )
