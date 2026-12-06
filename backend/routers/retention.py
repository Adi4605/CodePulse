from __future__ import annotations

import random
from fastapi import APIRouter, Depends, Query

import database as db
from auth import get_optional_user, get_required_user
from models import (
    RetentionReviewRequest,
    SaveNoteRequest,
    SaveSolutionRequest,
    ScheduleRevisionRequest,
)
from quiz_bank import QUIZ_QUESTION_BANK
from seed_data.pattern_anchors import get_anchor_for_problem
from seed_data.sql_curriculum import SQL_CURRICULUM

router = APIRouter(tags=["retention"])
_SQL_BY_ID = {q["id"]: q for q in SQL_CURRICULUM}


def _uid(user: dict | None) -> str | None:
    return user.get("id") if isinstance(user, dict) else None


def _enrich_retention_meta(
    problem_id: str,
    problem_type: str,
    meta: dict,
    user_id: str | None = None,
) -> dict:
    enriched = dict(meta)
    if problem_type == "python":
        p = db.get_problem(problem_id, user_id=user_id)
        if p:
            enriched.setdefault("title", p.get("title"))
            enriched.setdefault("pattern", p.get("pattern"))
            enriched.setdefault("difficulty", p.get("difficulty"))
            enriched.setdefault("lc_number", p.get("lc_number"))
            enriched.setdefault("topic", p.get("topic"))
    elif problem_type == "sql":
        q = _SQL_BY_ID.get(problem_id)
        if q:
            enriched.setdefault("title", q.get("title"))
            enriched.setdefault("pattern", q.get("pattern"))
            enriched.setdefault("difficulty", q.get("difficulty"))
            enriched.setdefault("phase", q.get("phase"))
    return enriched


@router.post("/retention/review")
def record_review(req: RetentionReviewRequest, user: dict = Depends(get_required_user)):
    uid = _uid(user)
    meta = _enrich_retention_meta(req.problem_id, req.type, req.meta or {}, user_id=uid)
    return db.record_retention_review(
        problem_id=req.problem_id,
        recall_score=req.recall_score,
        problem_type=req.type,
        meta=meta,
        user_id=uid,
    )


@router.post("/retention/schedule")
def schedule_revision(req: ScheduleRevisionRequest, user: dict = Depends(get_required_user)):
    uid = _uid(user)
    meta = _enrich_retention_meta(req.problem_id, req.type, req.meta or {}, user_id=uid)
    return db.schedule_problem_revision(
        problem_id=req.problem_id,
        days_from_now=req.days_from_now,
        problem_type=req.type,
        meta=meta,
        user_id=uid,
    )


@router.get("/retention/due")
def get_due_reviews(user: dict | None = Depends(get_optional_user)):
    return db.get_retention_due_problems(user_id=_uid(user))


@router.get("/retention/stats")
def get_retention_stats(user: dict | None = Depends(get_optional_user)):
    return db.get_retention_stats(user_id=_uid(user))


@router.get("/anchors/{pattern_name:path}")
def get_anchor(pattern_name: str):
    return get_anchor_for_problem(pattern_name)


@router.get("/quiz/sprint")
def get_quiz_sprint():
    sample_size = min(5, len(QUIZ_QUESTION_BANK))
    return random.sample(QUIZ_QUESTION_BANK, sample_size)


@router.post("/solutions/save")
def save_solution(req: SaveSolutionRequest, user: dict = Depends(get_required_user)):
    return db.save_user_solution(
        problem_id=req.problem_id,
        code=req.code,
        problem_type=req.type,
        meta=req.meta,
        user_id=_uid(user),
    )


@router.get("/solutions/{problem_id}")
def get_solution(
    problem_id: str,
    language: str | None = Query(default=None),
    user: dict | None = Depends(get_optional_user),
):
    record = db.get_user_solution(problem_id, user_id=_uid(user), language=language)
    if not record:
        return {"problem_id": problem_id, "code": None, "languages": {}}
    return record


@router.get("/solutions")
def list_all_solutions(user: dict | None = Depends(get_optional_user)):
    return db.get_all_user_solutions(user_id=_uid(user))


@router.post("/notes/save")
def save_note(req: SaveNoteRequest, user: dict = Depends(get_required_user)):
    return db.save_user_note(problem_id=req.problem_id, content=req.content, user_id=_uid(user))


@router.get("/notes/{problem_id}")
def get_note(problem_id: str, user: dict | None = Depends(get_optional_user)):
    return db.get_user_note(problem_id, user_id=_uid(user))


@router.get("/notes")
def list_all_notes(user: dict | None = Depends(get_optional_user)):
    return db.get_all_user_notes(user_id=_uid(user))
