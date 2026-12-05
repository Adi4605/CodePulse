"""
rate_limit.py – Lightweight sliding-window rate limiter for public execution & auth endpoints.
"""
from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request

from auth import get_optional_user

_LOCK = threading.Lock()
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def _client_key(request: Request, user: dict | None) -> str:
    if user and user.get("id"):
        return f"user:{user['id']}"
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        ip = forwarded.split(",")[0].strip()
    else:
        ip = request.client.host if request.client else "unknown"
    return f"ip:{ip}"


def rate_limit(bucket: str, max_calls: int, window_seconds: int = 60):
    """Return a FastAPI dependency enforcing `max_calls` per `window_seconds` per IP/user."""

    def _dependency(
        request: Request,
        user: dict | None = Depends(get_optional_user),
    ) -> None:
        if os.environ.get("CODEPULSE_DISABLE_RATE_LIMIT") == "1":
            return
        now = time.monotonic()
        key = f"{bucket}:{_client_key(request, user)}"
        cutoff = now - window_seconds
        with _LOCK:
            if len(_BUCKETS) > 1000:
                stale_keys = [k for k, dq in _BUCKETS.items() if not dq or dq[-1] < now - 300]
                for sk in stale_keys:
                    del _BUCKETS[sk]
            q = _BUCKETS[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= max_calls:
                raise HTTPException(
                    status_code=429,
                    detail=f"Rate limit exceeded for {bucket}. Please wait a moment and try again.",
                )
            q.append(now)

    return _dependency
