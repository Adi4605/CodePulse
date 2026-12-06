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
_MAX_BUCKETS = 5000


def _client_key(request: Request, user: dict | None) -> str:
    if user and user.get("id"):
        return f"user:{user['id']}"
    # Only honor X-Forwarded-For when explicitly behind a trusted reverse proxy,
    # and take the rightmost proxy-appended address rather than attacker-spoofed leftmost entries.
    if os.environ.get("CODEPULSE_TRUST_PROXY", "").lower() in ("1", "true", "yes"):
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            parts = [p.strip() for p in forwarded.split(",") if p.strip()]
            if parts:
                return f"ip:{parts[-1]}"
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
                # Hard bound memory usage under header-flood conditions
                while len(_BUCKETS) >= _MAX_BUCKETS:
                    oldest_key = next(iter(_BUCKETS))
                    del _BUCKETS[oldest_key]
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
