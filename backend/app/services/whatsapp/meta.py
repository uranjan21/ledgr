"""Meta WhatsApp Cloud API provider (graph.facebook.com).

Outbound send + media download. Inbound webhook parsing is the static
`parse_webhook` used by the webhook route.
"""
import logging

import httpx

from app.services.whatsapp.base import (
    InboundMedia,
    InboundMessage,
    SendResult,
    WhatsAppProvider,
)

logger = logging.getLogger(__name__)


class MetaCloudProvider(WhatsAppProvider):
    name = "meta"

    def __init__(self, access_token: str, phone_number_id: str, api_version: str = "v21.0"):
        self.token = access_token
        self.phone_number_id = phone_number_id
        self.base = f"https://graph.facebook.com/{api_version}"

    @property
    def _headers(self) -> dict:
        return {"Authorization": f"Bearer {self.token}"}

    async def _post_message(self, payload: dict) -> SendResult:
        url = f"{self.base}/{self.phone_number_id}/messages"
        try:
            async with httpx.AsyncClient(timeout=20) as c:
                r = await c.post(url, headers=self._headers, json=payload)
            if r.status_code >= 400:
                logger.warning("WhatsApp send failed %s: %s", r.status_code, r.text)
                return SendResult(message_id=None, status="failed", error=r.text[:300])
            data = r.json()
            mid = (data.get("messages") or [{}])[0].get("id")
            return SendResult(message_id=mid, status="sent")
        except Exception as exc:  # network/timeout
            logger.warning("WhatsApp send error", exc_info=True)
            return SendResult(message_id=None, status="failed", error=str(exc))

    async def send_text(self, to: str, body: str) -> SendResult:
        return await self._post_message({
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to,
            "type": "text",
            "text": {"preview_url": True, "body": body},
        })

    async def send_document(
        self, to: str, *, filename: str, link: str | None = None, content: bytes | None = None,
        mime_type: str = "application/pdf", caption: str | None = None,
    ) -> SendResult:
        doc: dict = {"filename": filename}
        if link:
            doc["link"] = link
        elif content is not None:
            media_id = await self._upload_media(content, filename, mime_type)
            if not media_id:
                return SendResult(message_id=None, status="failed", error="media upload failed")
            doc["id"] = media_id
        if caption:
            doc["caption"] = caption
        return await self._post_message({
            "messaging_product": "whatsapp", "to": to, "type": "document", "document": doc,
        })

    async def _upload_media(self, content: bytes, filename: str, mime_type: str) -> str | None:
        url = f"{self.base}/{self.phone_number_id}/media"
        try:
            async with httpx.AsyncClient(timeout=30) as c:
                r = await c.post(
                    url, headers=self._headers,
                    data={"messaging_product": "whatsapp", "type": mime_type},
                    files={"file": (filename, content, mime_type)},
                )
            return r.json().get("id") if r.status_code < 400 else None
        except Exception:
            logger.warning("WhatsApp media upload error", exc_info=True)
            return None

    async def download_media(self, media_id: str) -> tuple[bytes, str]:
        async with httpx.AsyncClient(timeout=30) as c:
            meta = await c.get(f"{self.base}/{media_id}", headers=self._headers)
            meta.raise_for_status()
            info = meta.json()
            media_url = info["url"]
            mime = info.get("mime_type", "application/octet-stream")
            blob = await c.get(media_url, headers=self._headers)
            blob.raise_for_status()
            return blob.content, mime


def parse_webhook(payload: dict) -> list[InboundMessage]:
    """Convert a Meta webhook payload into normalized InboundMessage objects.
    Tolerant of status-only callbacks (returns [])."""
    out: list[InboundMessage] = []
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            phone_number_id = (value.get("metadata") or {}).get("phone_number_id", "")
            for msg in value.get("messages", []):
                mtype = msg.get("type", "")
                wa_id = msg.get("id", "")
                frm = msg.get("from", "")
                if mtype == "text":
                    out.append(InboundMessage(
                        wa_message_id=wa_id, from_number=frm, phone_number_id=phone_number_id,
                        msg_type="text", text=(msg.get("text") or {}).get("body"),
                    ))
                elif mtype in ("document", "image"):
                    node = msg.get(mtype, {})
                    out.append(InboundMessage(
                        wa_message_id=wa_id, from_number=frm, phone_number_id=phone_number_id,
                        msg_type=mtype,
                        text=node.get("caption"),
                        media=InboundMedia(
                            media_id=node.get("id", ""),
                            mime_type=node.get("mime_type", "application/octet-stream"),
                            filename=node.get("filename"),
                        ),
                    ))
    return out
