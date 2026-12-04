"""
Document blob storage.

One place that knows where a document's bytes actually live. Every upload path
(staff upload, client portal, WhatsApp ingest) writes through `save()`, and every
reader (preview, download, AI extraction) reads through `load()`, so the local
disk / Supabase fallback and the historical key formats are handled once.

Layout
------
Bytes live on local disk under ``storage/<firm_id>/<client_id>/<stored_name>``
and, when Supabase is configured, are mirrored to the ``documents`` bucket under
the same key. Local disk is the fast path; Supabase is what survives a redeploy
on a host with an ephemeral filesystem (Render, Fly, Railway, Heroku), which is
every host this project targets except a VPS with a mounted volume.

Key formats
-----------
``Document.storage_path`` has two historical shapes:

* ``"<firm>/<client>/<name>"``          — staff uploads (``api/documents.py``)
* ``"local/<firm>/<client>/<name>"``    — portal, WhatsApp and seeded rows

Both address the same file. `normalize_key()` collapses them, so callers never
have to remember which writer produced a row. New rows are written without the
prefix; the old ones keep working.
"""
from __future__ import annotations

import logging
from pathlib import Path, PurePosixPath

from app.core.config import settings

logger = logging.getLogger(__name__)

#: Root of the local blob tree, resolved once so traversal checks are absolute.
STORAGE_ROOT = Path("storage").resolve()

#: Supabase Storage bucket holding the mirrored objects.
BUCKET = "documents"

_LEGACY_PREFIX = "local/"


class StoragePathError(ValueError):
    """A storage key that does not resolve inside STORAGE_ROOT."""


def normalize_key(storage_path: str) -> str:
    """Collapse the historical key shapes to one canonical, relative key.

    Raises `StoragePathError` for anything that would escape the storage root —
    an absolute path, a `..` segment, or a Windows drive letter. Keys reach us
    from the database, but the values originally came from user-supplied
    filenames, so they are validated on every use rather than trusted once.
    """
    raw = (storage_path or "").strip().replace("\\", "/")
    if not raw:
        raise StoragePathError("Empty storage path.")

    if raw.startswith(_LEGACY_PREFIX):
        raw = raw[len(_LEGACY_PREFIX):]

    # Reject rather than silently rewrite: an absolute path or a drive letter in
    # a storage_path means the row was written by something that did not go
    # through save(), and quietly reinterpreting it as relative would hide that.
    if raw.startswith("/") or (len(raw) > 1 and raw[1] == ":"):
        raise StoragePathError(f"Unsafe storage path: {storage_path!r}")

    pure = PurePosixPath(raw)
    if not pure.parts:
        raise StoragePathError("Empty storage path.")
    if any(part in ("..", ".", "") for part in pure.parts):
        raise StoragePathError(f"Unsafe storage path: {storage_path!r}")

    return pure.as_posix()


def local_path(storage_path: str) -> Path:
    """Absolute on-disk path for a key, guaranteed to sit inside STORAGE_ROOT."""
    candidate = (STORAGE_ROOT / normalize_key(storage_path)).resolve()
    # Belt and braces: normalize_key already rejects traversal, but a symlink
    # inside the tree could still point outward.
    if not candidate.is_relative_to(STORAGE_ROOT):
        raise StoragePathError(f"Unsafe storage path: {storage_path!r}")
    return candidate


def supabase_enabled() -> bool:
    """True when a Supabase service-role key is configured for object storage."""
    return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY)


def _client():
    from supabase import create_client

    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)


def save(storage_path: str, content: bytes, mime_type: str | None = None) -> None:
    """Persist bytes locally and, when configured, mirror them to Supabase.

    The local write is authoritative — if it fails the caller sees the error and
    no `Document` row is created. The Supabase mirror is best-effort and logged
    on failure, because losing the durable copy must not fail an upload the user
    has already completed.
    """
    target = local_path(storage_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)

    if not supabase_enabled():
        return

    key = normalize_key(storage_path)
    try:
        _client().storage.from_(BUCKET).upload(
            key,
            content,
            {"content-type": mime_type or "application/octet-stream", "upsert": "true"},
        )
    except Exception:
        logger.warning(
            "Supabase mirror failed for %s — only the local copy exists, which "
            "will not survive a redeploy on an ephemeral filesystem.",
            key,
            exc_info=True,
        )


def load(storage_path: str) -> bytes | None:
    """Return the document bytes, or None if neither backend has them.

    Tries local disk first (fast, and always current), then Supabase — the order
    that matters after a redeploy, when disk is empty but the mirror is intact.
    """
    try:
        key = normalize_key(storage_path)
    except StoragePathError:
        logger.warning("Refusing to read unsafe storage path %r", storage_path)
        return None

    path = local_path(key)
    if path.exists():
        return path.read_bytes()

    if not supabase_enabled():
        return None

    for candidate in _download_candidates(storage_path, key):
        try:
            return _client().storage.from_(BUCKET).download(candidate)
        except Exception:
            continue

    logger.warning("Storage miss for %s — not on disk and not in Supabase.", key)
    return None


def delete(storage_path: str) -> None:
    """Remove a document from both backends. Never raises."""
    try:
        key = normalize_key(storage_path)
    except StoragePathError:
        logger.warning("Refusing to delete unsafe storage path %r", storage_path)
        return

    path = local_path(key)
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logger.warning("Could not delete local file for %s", key, exc_info=True)

    if not supabase_enabled():
        return

    try:
        # Remove both key shapes: rows written before this module was introduced
        # may have been mirrored under the "local/" prefix.
        _client().storage.from_(BUCKET).remove(
            list(_download_candidates(storage_path, key))
        )
    except Exception:
        logger.warning(
            "Supabase delete failed for %s — possible orphaned object.", key, exc_info=True
        )


def _download_candidates(storage_path: str, key: str) -> tuple[str, ...]:
    """Object keys to try in Supabase, newest convention first.

    Uploads before this module mirrored the raw `storage_path`, so a row saved
    as ``local/<firm>/...`` has its object under that literal key. New writes
    use the normalized key. Try both rather than orphaning old objects.
    """
    raw = (storage_path or "").strip().replace("\\", "/")
    if raw and raw != key:
        return (key, raw)
    return (key,)
