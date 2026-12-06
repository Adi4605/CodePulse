"""
routers/auth.py – User registration, login, session info, workspace sync, and JSON backup/restore.
"""
from __future__ import annotations

import os
import re
import secrets
from fastapi import APIRouter, Depends, HTTPException, Response

import database as db
from auth import (
    AUTH_COOKIE_NAME,
    TOKEN_TTL_SECONDS,
    create_access_token,
    get_optional_user,
    get_required_user,
    hash_password,
    verify_password,
)
from models import (
    BackupImportRequest,
    ChangePasswordRequest,
    GuestSyncPayload,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    WorkspaceStateRequest,
)
from rate_limit import rate_limit

router = APIRouter(tags=["auth"])
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _set_auth_cookie(response: Response, token: str) -> None:
    is_secure = os.environ.get("CODEPULSE_COOKIE_SECURE", "").lower() in ("1", "true", "yes")
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        max_age=TOKEN_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=is_secure,
    )


@router.post("/auth/register", status_code=201, dependencies=[Depends(rate_limit("auth_register", 10, 60))])
def register(req: RegisterRequest, response: Response):
    if not _EMAIL_RE.match(req.email.strip()):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    pw_hash = hash_password(req.password)
    try:
        user = db.create_user(
            username=req.username,
            email=req.email,
            password_hash=pw_hash,
            display_name=req.display_name,
        )
    except ValueError as ve:
        raise HTTPException(status_code=409, detail=str(ve))

    if req.guest_data is not None:
        workspace = db.merge_guest_data(user["id"], req.guest_data.model_dump())
    else:
        workspace = db.get_workspace_state(user["id"]).get("state", {})

    token = create_access_token(user["id"], user["username"])
    _set_auth_cookie(response, token)
    return {"token": token, "user": user, "workspace_state": workspace}


@router.post("/auth/login", dependencies=[Depends(rate_limit("auth_login", 20, 60))])
def login(req: LoginRequest, response: Response):
    record = db.get_user_for_login(req.identifier)
    if not record or not verify_password(req.password, record.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid username/email or password.")

    user = {k: v for k, v in record.items() if k not in ("password_hash", "recovery_hash", "token_version")}
    if req.guest_data is not None:
        workspace = db.merge_guest_data(user["id"], req.guest_data.model_dump())
    else:
        workspace = db.get_workspace_state(user["id"]).get("state", {})

    token = create_access_token(user["id"], user["username"], token_version=int(record.get("token_version", 1)))
    _set_auth_cookie(response, token)
    return {"token": token, "user": user, "workspace_state": workspace}


@router.post("/auth/logout")
def logout(response: Response):
    is_secure = os.environ.get("CODEPULSE_COOKIE_SECURE", "").lower() in ("1", "true", "yes")
    response.delete_cookie(
        key=AUTH_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=is_secure,
    )
    return {"status": "logged_out"}


@router.get("/auth/me")
def get_me(user: dict | None = Depends(get_optional_user)):
    uid = user.get("id") if isinstance(user, dict) else None
    if not uid:
        return {"authenticated": False, "user": None, "workspace_state": {}}
    ws = db.get_workspace_state(uid)
    return {"authenticated": True, "user": user, "workspace_state": ws.get("state", {})}


@router.put("/auth/workspace")
def save_workspace(req: WorkspaceStateRequest, user: dict = Depends(get_required_user)):
    return db.save_workspace_state(user["id"], req.state)


@router.post("/auth/sync")
def sync_guest_workspace(req: GuestSyncPayload, user: dict = Depends(get_required_user)):
    merged = db.merge_guest_data(user["id"], req.model_dump())
    return {"workspace_state": merged}


@router.post("/auth/password")
def change_password(req: ChangePasswordRequest, response: Response, user: dict = Depends(get_required_user)):
    full = db.get_user_for_login(user["username"])
    if not full or not verify_password(req.current_password, full.get("password_hash", "")):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    new_tv = db.update_user_password(user["id"], hash_password(req.new_password))
    fresh_token = create_access_token(user["id"], user["username"], token_version=new_tv)
    _set_auth_cookie(response, fresh_token)
    return {"status": "password_updated", "token": fresh_token}


@router.post("/auth/recovery-key")
def generate_recovery_key(user: dict = Depends(get_required_user)):
    raw = secrets.token_hex(6).upper()
    formatted = f"CP-{raw[:4]}-{raw[4:8]}-{raw[8:12]}"
    db.set_user_recovery_hash(user["id"], hash_password(formatted))
    return {"recovery_key": formatted}


@router.post("/auth/reset-password", dependencies=[Depends(rate_limit("auth_reset", 10, 60))])
def reset_password_with_recovery(req: ResetPasswordRequest):
    record = db.get_user_for_login(req.identifier)
    rec_hash = record.get("recovery_hash", "") if record else ""
    normalized_key = req.recovery_key.strip().upper()
    if not record or not rec_hash or not verify_password(normalized_key, rec_hash):
        raise HTTPException(status_code=400, detail="Invalid identifier or recovery key.")
    db.consume_recovery_and_set_password(record["id"], hash_password(req.new_password))
    return {"status": "password_reset"}


@router.get("/account/export")
def export_backup(user: dict = Depends(get_required_user)):
    return db.export_user_backup(user["id"])


@router.post("/account/import")
def import_backup(req: BackupImportRequest, user: dict = Depends(get_required_user)):
    counts = db.import_user_backup(user["id"], req.backup)
    return {"status": "imported", "counts": counts}
