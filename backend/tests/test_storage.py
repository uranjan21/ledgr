"""Blob storage: key normalization, traversal rejection, round-trip, delete.

`app/core/storage.py` is the only module that turns a database-held
`Document.storage_path` into a filesystem path, so its traversal guard is a real
security boundary — those paths originate from user-supplied filenames (staff
upload, client portal, and the WhatsApp webhook, which is unauthenticated).
"""
import pytest

from app.core import storage
from app.core.storage import StoragePathError


@pytest.fixture
def storage_root():
    """The temp storage root that conftest's autouse fixture already installed."""
    return storage.STORAGE_ROOT


# ── normalize_key ────────────────────────────────────────────────────────────

def test_plain_key_is_unchanged():
    assert storage.normalize_key("firm/client/file.pdf") == "firm/client/file.pdf"


def test_legacy_local_prefix_is_stripped():
    """Portal, WhatsApp and seeded rows wrote a 'local/' prefix for the same file."""
    assert storage.normalize_key("local/firm/client/file.pdf") == "firm/client/file.pdf"


def test_both_key_shapes_resolve_to_the_same_file():
    """The bug this module fixes: 'local/<x>' rows never resolved on disk."""
    assert storage.normalize_key("local/f/c/x.pdf") == storage.normalize_key("f/c/x.pdf")


@pytest.mark.parametrize("bad", [
    "../../etc/passwd",
    "local/../../etc/passwd",
    "firm/../../../etc/passwd",
    "/etc/passwd",
    "local//etc/passwd",
    r"..\..\windows\system32",
    "",
    "   ",
])
def test_traversal_and_absolute_paths_are_rejected(bad):
    with pytest.raises(StoragePathError):
        storage.normalize_key(bad)


def test_backslashes_are_normalized_not_treated_as_filename():
    assert storage.normalize_key(r"firm\client\file.pdf") == "firm/client/file.pdf"


# ── local_path ───────────────────────────────────────────────────────────────

def test_local_path_stays_inside_storage_root(storage_root):
    assert storage.local_path("f/c/x.pdf").is_relative_to(storage_root)


def test_local_path_rejects_escape(storage_root):
    with pytest.raises(StoragePathError):
        storage.local_path("../../escape.pdf")


# ── save / load / delete ─────────────────────────────────────────────────────

def test_save_then_load_round_trip(storage_root):
    storage.save("firm/client/report.pdf", b"hello", "application/pdf")
    assert storage.load("firm/client/report.pdf") == b"hello"


def test_save_creates_parent_directories(storage_root):
    storage.save("a/b/c/d.txt", b"x", "text/plain")
    assert (storage_root / "a/b/c/d.txt").read_bytes() == b"x"


def test_legacy_prefixed_row_reads_the_file_written_without_it(storage_root):
    """A portal upload stored as 'local/...' must be servable by the CA."""
    storage.save("firm/client/scan.jpg", b"jpegbytes", "image/jpeg")
    assert storage.load("local/firm/client/scan.jpg") == b"jpegbytes"


def test_load_returns_none_when_missing(storage_root):
    assert storage.load("firm/client/nope.pdf") is None


def test_load_returns_none_for_unsafe_path_instead_of_raising(storage_root):
    """Readers treat a bad key as a miss — a malformed row must not 500 a page."""
    assert storage.load("../../etc/passwd") is None


def test_delete_removes_the_file(storage_root):
    storage.save("firm/client/gone.txt", b"bye", "text/plain")
    storage.delete("firm/client/gone.txt")
    assert storage.load("firm/client/gone.txt") is None


def test_delete_is_idempotent(storage_root):
    storage.delete("firm/client/never-existed.txt")  # must not raise


def test_delete_accepts_the_legacy_prefix(storage_root):
    storage.save("firm/client/p.txt", b"x", "text/plain")
    storage.delete("local/firm/client/p.txt")
    assert storage.load("firm/client/p.txt") is None


def test_delete_ignores_unsafe_path(storage_root):
    storage.delete("../../etc/passwd")  # must not raise, must not delete anything


# ── Supabase mirroring ───────────────────────────────────────────────────────

def test_supabase_disabled_without_credentials(monkeypatch):
    monkeypatch.setattr(storage.settings, "SUPABASE_URL", "")
    monkeypatch.setattr(storage.settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    assert storage.supabase_enabled() is False


def test_supabase_enabled_needs_both_values(monkeypatch):
    monkeypatch.setattr(storage.settings, "SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setattr(storage.settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    assert storage.supabase_enabled() is False


def test_save_succeeds_when_the_supabase_mirror_fails(storage_root, monkeypatch, caplog):
    """An upload the user already completed must not fail on a mirror error."""
    monkeypatch.setattr(storage, "supabase_enabled", lambda: True)
    monkeypatch.setattr(storage, "_client", lambda: (_ for _ in ()).throw(RuntimeError("boom")))

    storage.save("firm/client/x.pdf", b"data", "application/pdf")

    assert storage.load("firm/client/x.pdf") == b"data"
    assert "Supabase mirror failed" in caplog.text
