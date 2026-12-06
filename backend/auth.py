"""
auth.py – Self-contained cryptographic password hashing (scrypt) and HS256 JWT tokens.
Zero third-party crypto dependencies required; works identically in local dev & Docker production.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path
from typing import Any

from fastapi import Cookie, Depends, Header, HTTPException

import database as db

_ENV_DB_PATH = os.environ.get("CODEPULSE_DB_PATH", "").strip()
_SECRET_FILE = (Path(_ENV_DB_PATH).parent / ".secret_key") if _ENV_DB_PATH else (Path(__file__).parent / ".secret_key")
_CACHED_SECRET_KEY: bytes | None = None
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30  # 30 days
AUTH_COOKIE_NAME = "cp_session"


def _get_secret_key() -> bytes:
    global _CACHED_SECRET_KEY
    env_key = os.environ.get("CODEPULSE_SECRET_KEY", "").strip()
    if env_key:
        return env_key.encode("utf-8")
    if _CACHED_SECRET_KEY is not None:
        return _CACHED_SECRET_KEY
    if _SECRET_FILE.exists():
        raw = _SECRET_FILE.read_text(encoding="utf-8").strip()
        if raw:
            _CACHED_SECRET_KEY = raw.encode("utf-8")
            return _CACHED_SECRET_KEY
    generated = secrets.token_hex(32)
    try:
        _SECRET_FILE.parent.mkdir(parents=True, exist_ok=True)
        _SECRET_FILE.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    _CACHED_SECRET_KEY = generated.encode("utf-8")
    return _CACHED_SECRET_KEY


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, digest_hex = stored_hash.split("$", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except Exception:
        return False
    computed = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return hmac.compare_digest(computed, expected)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(s: str) -> bytes:
    padding = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + padding)


def create_access_token(user_id: str, username: str, token_version: int = 1) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    now = int(time.time())
    payload_obj = {
        "sub": user_id,
        "username": username,
        "tv": int(token_version),
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    payload = _b64url_encode(json.dumps(payload_obj, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(_get_secret_key(), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any] | None:
    if not token or token.count(".") != 2:
        return None
    try:
        header_b64, payload_b64, sig_b64 = token.split(".", 2)
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(_get_secret_key(), signing_input, hashlib.sha256).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def _extract_token(authorization: str | None, cookie_token: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        tok = authorization[7:].strip()
        if tok:
            return tok
    if cookie_token:
        return cookie_token.strip()
    return None


def get_optional_user(
    authorization: str | None = Header(default=None),
    cp_session: str | None = Cookie(default=None),
) -> dict[str, Any] | None:
    token = _extract_token(authorization, cp_session)
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        return None
    user = db.get_user_by_id(payload["sub"])
    if not user:
        return None
    try:
        token_tv = int(payload.get("tv", 1))
    except (TypeError, ValueError):
        return None
    if token_tv != db.get_user_token_version(user["id"]):
        return None
    return user


def get_required_user(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required. Please sign in to save and sync your data.")
    return user
