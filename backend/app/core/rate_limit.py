"""
Lightweight in-memory rate limiter.

For production at scale this should be Redis-backed; for a single-machine Fly
deployment this is adequate and adds zero external deps. Defends auth and any
other expensive endpoint against brute force.

Usage:
    from app.core.rate_limit import RateLimiter, rate_limit_dep

    auth_limiter = RateLimiter(max_calls=10, period_seconds=60)

    @router.post("/login", dependencies=[Depends(rate_limit_dep(auth_limiter))])
    async def login(...):
        ...
"""
from __future__ import annotations

import time
import threading
from collections import deque
from typing import Callable

from fastapi import HTTPException, Request, status


class RateLimiter:
    """Sliding-window counter, keyed by client IP."""

    def __init__(self, max_calls: int, period_seconds: float):
        self.max_calls = max_calls
        self.period = period_seconds
        self._buckets: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> tuple[bool, int]:
        """Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.period
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            # Drop entries outside the window.
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_calls:
                retry = max(1, int(self.period - (now - bucket[0])))
                return False, retry
            bucket.append(now)
        return True, 0


def _client_key(request: Request) -> str:
    # X-Forwarded-For is set by Fly / common proxies. Fall back to peer.
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit_dep(limiter: RateLimiter) -> Callable[[Request], None]:
    """FastAPI dependency factory."""
    def dep(request: Request) -> None:
        key = _client_key(request)
        ok, retry = limiter.check(key)
        if not ok:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please try again shortly.",
                headers={"Retry-After": str(retry)},
            )
    return dep
