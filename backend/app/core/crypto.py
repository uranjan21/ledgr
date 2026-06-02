"""
Symmetric encryption for secrets stored at rest (per-firm WhatsApp tokens, app
secrets). Uses Fernet (AES-128-CBC + HMAC).

Key resolution:
  1. WHATSAPP_ENC_KEY env (a urlsafe-base64 32-byte Fernet key) if set, else
  2. derived deterministically from JWT_SECRET (sha256 → urlsafe-base64).

Deriving from JWT_SECRET means no extra ops setup for a basic deploy. If you
rotate JWT_SECRET, previously-stored tokens become unreadable — firms simply
re-connect. Set a dedicated WHATSAPP_ENC_KEY to decouple the two.
"""
import base64
import hashlib
import logging

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

logger = logging.getLogger(__name__)


def _fernet() -> Fernet:
    raw = (settings.WHATSAPP_ENC_KEY or "").strip()
    if raw:
        key = raw.encode()
    else:
        # Derive a stable 32-byte key from JWT_SECRET.
        digest = hashlib.sha256(settings.JWT_SECRET.encode()).digest()
        key = base64.urlsafe_b64encode(digest)
    return Fernet(key)


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a secret for storage. Returns urlsafe token text."""
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_secret(ciphertext: str | None) -> str | None:
    """Decrypt a stored secret. Returns None on missing/garbled/rotated-key data."""
    if not ciphertext:
        return None
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except (InvalidToken, ValueError, TypeError):
        logger.warning("Could not decrypt a stored secret (key rotated or corrupt).")
        return None
