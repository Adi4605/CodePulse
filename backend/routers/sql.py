from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

import database as db
from auth import get_optional_user, get_required_user
from models import SqlRunRequest, StatusUpdate
from rate_limit import rate_limit
from seed_data.sql_curriculum import SQL_CURRICULUM
from sql_runner import get_sample_tables, run_sql_query

router = APIRouter(prefix="/sql", tags=["sql"])

_SQL_BY_ID = {q["id"]: q for q in SQL_CURRICULUM}


def _uid(user: dict | None) -> str | None:
    return user.get("id") if isinstance(user, dict) else None


@router.get("/curriculum")
def get_sql_curriculum(user: dict | None = Depends(get_optional_user)):
    sql_progress = db.get_sql_progress_map(user_id=_uid(user))
    phases_map: dict[int, dict] = {}
    for q in SQL_CURRICULUM:
        p_num = q["phase"]
        if p_num not in phases_map:
            phases_map[p_num] = {
                "phase": p_num,
                "phase_name": q["phase_name"],
                "questions": [],
            }
        q_copy = dict(q)
        q_copy["status"] = sql_progress.get(q["id"], "not_started")
        phases_map[p_num]["questions"].append(q_copy)
    return list(phases_map.values())


@router.get("/schema")
def get_sql_schema_tables():
    return get_sample_tables()


@router.get("/questions/{question_id}")
def get_sql_question(question_id: str, user: dict | None = Depends(get_optional_user)):
    q = _SQL_BY_ID.get(question_id)
    if not q:
        raise HTTPException(status_code=404, detail="SQL Question not found")
    sql_progress = db.get_sql_progress_map(user_id=_uid(user))
    q_copy = dict(q)
    q_copy["status"] = sql_progress.get(question_id, "not_started")
    return q_copy


@router.post("/run", dependencies=[Depends(rate_limit("sql_exec", 60, 60))])
def execute_sql(req: SqlRunRequest):
    q_data = _SQL_BY_ID.get(req.question_id)
    if not q_data:
        raise HTTPException(status_code=404, detail=f"SQL Question '{req.question_id}' not found")
    return run_sql_query(req.query, q_data["optimal_solution"])


@router.patch("/questions/{question_id}/status")
def update_sql_status(
    question_id: str,
    body: StatusUpdate,
    user: dict = Depends(get_required_user),
):
    if question_id not in _SQL_BY_ID:
        raise HTTPException(status_code=404, detail=f"SQL Question '{question_id}' not found")
    return db.update_sql_progress_db(question_id, body.status, user_id=_uid(user))
