"""Config normalization — guards the classic async-driver deploy footgun."""
from app.core.config import Settings


def test_postgresql_url_gets_asyncpg_driver():
    assert Settings._normalize_db_url("postgresql://u:p@h:5432/db") == \
        "postgresql+asyncpg://u:p@h:5432/db"


def test_postgres_short_scheme_normalized():
    assert Settings._normalize_db_url("postgres://u:p@h/db") == \
        "postgresql+asyncpg://u:p@h/db"


def test_already_async_url_unchanged():
    url = "postgresql+asyncpg://u:p@h/db"
    assert Settings._normalize_db_url(url) == url


def test_sqlite_url_unchanged():
    url = "sqlite+aiosqlite:///./test.db"
    assert Settings._normalize_db_url(url) == url
