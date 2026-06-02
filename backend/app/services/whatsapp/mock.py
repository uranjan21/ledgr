"""Mock WhatsApp provider — no external calls. Lets the entire inbound/review/
outbound flow be exercised end-to-end in dev and tests."""
import uuid

from app.services.whatsapp.base import SendResult, WhatsAppProvider

# A minimal valid PDF so downloaded "documents" open in a viewer during testing.
_MOCK_PDF = (
    b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
    b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n"
    b"trailer<</Root 1 0 R>>\n%%EOF"
)


class MockProvider(WhatsAppProvider):
    name = "mock"

    async def send_text(self, to: str, body: str) -> SendResult:
        return SendResult(message_id=f"mock-{uuid.uuid4().hex[:12]}", status="sent")

    async def send_document(
        self, to: str, *, filename: str, link=None, content=None,
        mime_type: str = "application/pdf", caption: str | None = None,
    ) -> SendResult:
        return SendResult(message_id=f"mock-{uuid.uuid4().hex[:12]}", status="sent")

    async def download_media(self, media_id: str) -> tuple[bytes, str]:
        return (_MOCK_PDF, "application/pdf")
