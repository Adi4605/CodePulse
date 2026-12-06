"""
routers/interview.py – Resume-based BYOK AI Mock Interviewer API.
Handles PDF/text resume extraction, provider connectivity checks, multi-turn interviews,
live code/SQL challenge pairing, structured scorecards, and per-user history.
"""
from __future__ import annotations

import os
import random
import re
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException

import database as db
from auth import get_optional_user, get_required_user
from llm_client import (
    PUBLIC_PROVIDER_METADATA,
    build_interviewer_system_prompt,
    call_llm_chat,
    evaluate_interview_scorecard,
    resolve_credentials,
    test_api_key,
)
from models import (
    InterviewFinishRequest,
    InterviewStartRequest,
    InterviewTestKeyRequest,
    InterviewTurnRequest,
    ResumeParseRequest,
)
from rate_limit import rate_limit
from resume_parser import analyze_resume_text, extract_text_from_pdf_base64, redact_sensitive_pii
from seed_data.pattern_anchors import PATTERN_ANCHORS
from seed_data.sql_curriculum import SQL_CURRICULUM

router = APIRouter(prefix="/interview", tags=["interview"])


def _uid(user: dict | None) -> str | None:
    return user.get("id") if isinstance(user, dict) else None


def _pick_matched_problem(target_role: str, resume_text: str, user_id: str | None) -> dict[str, Any]:
    # Match SQL track on explicit SQL/data/analyst roles (never on SWE resumes mentioning "Data Structures")
    if re.search(r"\b(sql|analyst|analytics|data\s+analyst|data\s+engineer|data\s+scientist|database|dba)\b", target_role or "", re.IGNORECASE):
        prog = db.get_sql_progress_map(user_id=user_id)
        pool = [q for q in SQL_CURRICULUM if prog.get(q["id"]) != "mastered"] or SQL_CURRICULUM
        chosen = random.choice(pool[:15])
        return {
            "id": chosen["id"],
            "title": chosen["title"],
            "pattern": chosen.get("pattern", "SQL"),
            "difficulty": chosen.get("difficulty", "Medium"),
            "track": "sql",
            "tables_used": chosen.get("tables_used") or [],
            "statement": (chosen.get("task_description") or chosen.get("business_context") or "")[:900],
        }
    probs = db.get_all_problems(user_id=user_id)
    unmastered = [p for p in probs if p.get("status") != "mastered"] or probs
    chosen = random.choice(unmastered[:25] if len(unmastered) > 25 else unmastered)
    return {
        "id": chosen["id"],
        "title": chosen["title"],
        "pattern": chosen.get("pattern", "Algorithms"),
        "difficulty": chosen.get("difficulty", "Medium"),
        "track": "python",
        "function_name": chosen.get("function_name", "solution"),
        "statement": (chosen.get("description_preview") or chosen.get("explanation_30sec") or "")[:900],
    }


@router.get("/providers")
def get_providers():
    return {
        "providers": PUBLIC_PROVIDER_METADATA,
        "demo_available": bool(os.environ.get("CODEPULSE_DEMO_API_KEY", "").strip()),
    }


@router.get("/resume")
def get_saved_resume(user: dict | None = Depends(get_optional_user)):
    uid = _uid(user)
    if not uid:
        return {"resume": None}
    return {"resume": db.get_user_resume(uid)}


@router.delete("/resume")
def remove_saved_resume(user: dict = Depends(get_required_user)):
    db.delete_user_resume(user["id"])
    return {"status": "deleted"}


@router.post("/resume/parse", dependencies=[Depends(rate_limit("resume_parse", 20, 60))])
def parse_resume(req: ResumeParseRequest, user: dict | None = Depends(get_optional_user)):
    try:
        raw_text = req.resume_text or ""
        if req.resume_pdf_base64:
            raw_text = extract_text_from_pdf_base64(req.resume_pdf_base64)
        analyzed = analyze_resume_text(raw_text)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

    record = {
        "filename": req.filename or ("Pasted Resume" if not req.resume_pdf_base64 else "resume.pdf"),
        **analyzed,
    }
    uid = _uid(user)
    if uid:
        record = db.save_user_resume(uid, record)
    return {"resume": record, "saved_to_account": bool(uid)}


@router.post("/test-key", dependencies=[Depends(rate_limit("llm_test_key", 15, 60))])
def check_api_key(
    req: InterviewTestKeyRequest,
    x_llm_api_key: str | None = Header(default=None),
):
    try:
        prov, model, key, resolved_url = resolve_credentials(
            req.provider, req.model, x_llm_api_key, req.custom_base_url
        )
        return test_api_key(prov, key, model, custom_base_url=resolved_url)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.get("/history")
def list_interview_history(user: dict | None = Depends(get_optional_user)):
    uid = _uid(user)
    if not uid:
        return []
    return db.list_mock_interviews(uid)


@router.delete("/history/{interview_id}")
def remove_interview_history(interview_id: str, user: dict = Depends(get_required_user)):
    db.delete_mock_interview(user["id"], interview_id)
    return {"status": "deleted"}


@router.post("/start", dependencies=[Depends(rate_limit("llm_interview", 20, 60))])
def start_interview(
    req: InterviewStartRequest,
    x_llm_api_key: str | None = Header(default=None),
    user: dict | None = Depends(get_optional_user),
):
    uid = _uid(user)
    resume_text = redact_sensitive_pii(req.resume_text or "") if (req.resume_text or "").strip() else ""
    skills = list(req.resume_skills or [])

    if not resume_text and uid:
        saved_resume = db.get_user_resume(uid)
        if saved_resume:
            resume_text = saved_resume.get("sanitized_text", "")
            if not skills:
                skills = saved_resume.get("detected_skills", [])

    if len(resume_text) < 40:
        raise HTTPException(status_code=400, detail="Please upload or paste your resume before starting a mock interview.")

    try:
        prov, model, key, resolved_url = resolve_credentials(
            req.provider, req.model, x_llm_api_key, req.custom_base_url
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

    matched_problem = (
        _pick_matched_problem(req.target_role, resume_text, uid)
        if req.interview_type == "technical_mixed"
        else None
    )

    sys_prompt = build_interviewer_system_prompt(
        resume_text=resume_text,
        target_role=req.target_role,
        interview_type=req.interview_type,
        max_turns=req.max_turns,
        matched_problem=matched_problem,
    )

    try:
        opening = call_llm_chat(
            provider=prov,
            api_key=key,
            model=model,
            system_prompt=sys_prompt,
            messages=[
                {
                    "role": "user",
                    "content": "Greet the candidate briefly and ask Question 1 based directly on their resume.",
                }
            ],
            temperature=0.45,
            max_tokens=450,
            custom_base_url=resolved_url,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    now_iso = datetime.now(timezone.utc).isoformat()
    session_obj: dict[str, Any] = {
        "id": f"iv_{uuid.uuid4().hex[:12]}",
        "provider": prov,
        "model": model,
        "target_role": req.target_role,
        "interview_type": req.interview_type,
        "max_turns": req.max_turns,
        "turn_count": 0,
        "status": "active",
        "resume_snapshot": resume_text[:9500],
        "detected_skills": skills[:20],
        "matched_problem": matched_problem,
        "messages": [{"role": "assistant", "content": opening, "timestamp": now_iso}],
        "scorecard": None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    if uid:
        session_obj = db.save_mock_interview(uid, session_obj)

    return {"interview": session_obj}


def _load_or_validate_session(uid: str | None, interview_id: str | None, ephemeral_session: dict | None) -> dict[str, Any]:
    session_obj = None
    if uid and interview_id:
        session_obj = db.get_mock_interview(uid, interview_id)
    if session_obj is None and isinstance(ephemeral_session, dict):
        session_obj = dict(ephemeral_session)
        # Prevent cross-user IDOR when persisting migrated/ephemeral sessions under a signed-in user
        eph_id = str(session_obj.get("id") or "")
        if uid and (not eph_id or _session_id_taken_by_other(eph_id, uid)):
            session_obj["id"] = f"iv_{uuid.uuid4().hex[:12]}"
        elif not eph_id:
            session_obj["id"] = f"iv_{uuid.uuid4().hex[:12]}"

    if not session_obj:
        raise HTTPException(status_code=404, detail="Interview session not found. Please start a new interview.")

    raw_msgs = session_obj.get("messages")
    if raw_msgs is None:
        raw_msgs = []
    if not isinstance(raw_msgs, list):
        raise HTTPException(status_code=400, detail="Invalid interview transcript payload.")
    clean_msgs: list[dict[str, Any]] = []
    for m in raw_msgs:
        if isinstance(m, dict) and m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str):
            clean_msgs.append({"role": m["role"], "content": m["content"], "timestamp": m.get("timestamp", "")})
    session_obj["messages"] = clean_msgs
    try:
        session_obj["max_turns"] = max(1, min(12, int(session_obj.get("max_turns") or 6)))
        session_obj["turn_count"] = max(0, int(session_obj.get("turn_count") or 0))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid interview session turn metadata.")
    return session_obj


def _session_id_taken_by_other(interview_id: str, uid: str) -> bool:
    conn = db._connect()
    try:
        row = conn.execute("SELECT user_id FROM mock_interviews WHERE id = ?", (interview_id,)).fetchone()
        return row is not None and row["user_id"] != uid
    finally:
        conn.close()


@router.post("/turn", dependencies=[Depends(rate_limit("llm_interview", 45, 60))])
def send_interview_turn(
    req: InterviewTurnRequest,
    x_llm_api_key: str | None = Header(default=None),
    user: dict | None = Depends(get_optional_user),
):
    uid = _uid(user)
    session_obj = _load_or_validate_session(uid, req.interview_id, req.ephemeral_session)

    if session_obj.get("status") == "completed" or session_obj.get("scorecard"):
        raise HTTPException(status_code=400, detail="This interview is already completed. Start a new session to continue.")
    if int(session_obj.get("turn_count", 0)) >= int(session_obj.get("max_turns", 6)):
        raise HTTPException(status_code=400, detail="All planned interview turns are complete. Click 'Finish & Generate Scorecard'.")

    try:
        prov, model, key, resolved_url = resolve_credentials(
            req.provider, req.model, x_llm_api_key, req.custom_base_url
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

    now_iso = datetime.now(timezone.utc).isoformat()
    user_msg_text = req.answer.strip()
    if req.code_context.strip():
        user_msg_text = f"{user_msg_text}\n\n[Candidate Code/SQL Shared]:\n```\n{req.code_context.strip()[:5000]}\n```"

    messages = list(session_obj.get("messages") or [])
    messages.append({"role": "user", "content": user_msg_text, "timestamp": now_iso})
    next_turn_num = int(session_obj.get("turn_count", 0)) + 1
    max_turns = int(session_obj.get("max_turns", 6))

    sys_prompt = build_interviewer_system_prompt(
        resume_text=session_obj.get("resume_snapshot", ""),
        target_role=session_obj.get("target_role", "Software Engineer"),
        interview_type=session_obj.get("interview_type", "resume_deep_dive"),
        max_turns=max_turns,
        matched_problem=session_obj.get("matched_problem"),
    )
    if next_turn_num >= max_turns:
        sys_prompt += (
            "\n\nNote: This is the final turn. Give brief constructive closing remarks on their last answer "
            "and let them know they can click 'Finish & Generate Scorecard' for full feedback."
        )

    try:
        reply = call_llm_chat(
            provider=prov,
            api_key=key,
            model=model,
            system_prompt=sys_prompt,
            messages=[{"role": m["role"], "content": m["content"]} for m in messages[-16:]],
            temperature=0.45,
            max_tokens=500,
            custom_base_url=resolved_url,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    messages.append({"role": "assistant", "content": reply, "timestamp": datetime.now(timezone.utc).isoformat()})
    session_obj["messages"] = messages
    session_obj["turn_count"] = next_turn_num
    session_obj["provider"] = prov
    session_obj["model"] = model
    if next_turn_num >= max_turns:
        session_obj["status"] = "ready_for_scorecard"

    if uid:
        session_obj = db.save_mock_interview(uid, session_obj)

    return {"interview": session_obj}


@router.post("/finish", dependencies=[Depends(rate_limit("llm_interview", 20, 60))])
def finish_interview(
    req: InterviewFinishRequest,
    x_llm_api_key: str | None = Header(default=None),
    user: dict | None = Depends(get_optional_user),
):
    uid = _uid(user)
    session_obj = _load_or_validate_session(uid, req.interview_id, req.ephemeral_session)

    messages = session_obj.get("messages") or []
    if sum(1 for m in messages if m.get("role") == "user") == 0:
        raise HTTPException(status_code=400, detail="Answer at least one interview question before generating a scorecard.")

    try:
        prov, model, key, resolved_url = resolve_credentials(
            req.provider, req.model, x_llm_api_key, req.custom_base_url
        )
        scorecard = evaluate_interview_scorecard(
            provider=prov,
            api_key=key,
            model=model,
            resume_text=session_obj.get("resume_snapshot", ""),
            target_role=session_obj.get("target_role", "Software Engineer"),
            interview_type=session_obj.get("interview_type", "resume_deep_dive"),
            transcript=messages,
            available_patterns=list(PATTERN_ANCHORS.keys()),
            custom_base_url=resolved_url,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    session_obj["scorecard"] = scorecard
    session_obj["status"] = "completed"
    if uid:
        session_obj = db.save_mock_interview(uid, session_obj)

    return {"interview": session_obj}
