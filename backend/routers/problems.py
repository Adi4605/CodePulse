from __future__ import annotations

import os
import uuid
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response

import database as db
from auth import get_optional_user, get_required_user
from judge0_client import run_judge0_batch, test_judge0_connection, trace_remote_code
from leetcode_fetcher import fetch_leetcode_question
from models import (
    AddProblemRequest,
    Judge0TestKeyRequest,
    LeetCodeFetchRequest,
    PlatformFetchRequest,
    RemoteRunCodeRequest,
    RemoteTraceRequest,
    RunCodeRequest,
    StatusUpdate,
    TraceRequest,
    TraceResult,
    TraceStep,
)
from platform_fetcher import fetch_platform_question, search_platform_questions
from rate_limit import rate_limit
from tracer import run_batch, run_trace

router = APIRouter(tags=["problems"])


def _uid(user: dict | None) -> str | None:
    return user.get("id") if isinstance(user, dict) else None


def _find_matching_problem(all_probs: list[dict], plat: str, ref: str, lc_num: int, title: str) -> dict | None:
    p_plat_target = (plat or "leetcode").strip().lower()
    p_ref_target = (ref or "").strip().lower()
    title_target = (title or "").strip().lower()

    for p in all_probs:
        p_plat = (p.get("platform") or "leetcode").strip().lower()
        p_ref = str(p.get("platform_ref") or "").strip().lower()
        if p_plat_target == "leetcode" and lc_num > 0 and p.get("lc_number") == lc_num and p_plat == "leetcode":
            return p
        if p_ref_target and p_plat == p_plat_target and p_ref == p_ref_target:
            return p
        if title_target and p_plat == p_plat_target and p.get("title", "").strip().lower() == title_target:
            return p
    return None


def _attach_duplicate_meta(result: dict, user_id: str | None = None) -> dict:
    existing = _find_matching_problem(
        db.get_all_problems(user_id=user_id),
        result.get("platform") or "leetcode",
        str(result.get("platform_ref") or ""),
        int(result.get("lc_number") or 0),
        result.get("title") or "",
    )
    result["already_exists"] = existing is not None
    if existing:
        result["existing_id"] = existing.get("id")
        result["existing_day_id"] = existing.get("day_id")
        result["existing_status"] = existing.get("status")
    return result


@router.get("/days")
def list_days(user: dict | None = Depends(get_optional_user)):
    return db.get_all_days(user_id=_uid(user))


@router.get("/days/{day_id}")
def get_day(day_id: str, user: dict | None = Depends(get_optional_user)):
    day = db.get_day(day_id, user_id=_uid(user))
    if not day:
        raise HTTPException(status_code=404, detail=f"Day '{day_id}' not found")
    return day


@router.get("/days/{day_id}/review")
def get_day_review(day_id: str, user: dict | None = Depends(get_optional_user)):
    day = db.get_day(day_id, user_id=_uid(user))
    if not day:
        raise HTTPException(status_code=404, detail=f"Day '{day_id}' not found")
    review_problems = [p for p in day.get("problems", []) if p.get("status") == "needs_review"]
    return {"day_id": day_id, "review_problems": review_problems}


@router.get("/problems")
def list_problems(user: dict | None = Depends(get_optional_user)):
    return db.get_all_problems(user_id=_uid(user))


@router.get("/problems/{problem_id}")
def get_problem(problem_id: str, user: dict | None = Depends(get_optional_user)):
    problem = db.get_problem(problem_id, user_id=_uid(user))
    if not problem:
        raise HTTPException(status_code=404, detail=f"Problem '{problem_id}' not found")
    return problem


@router.post("/problems", status_code=201)
def add_problem(
    req: AddProblemRequest,
    response: Response,
    user: dict = Depends(get_required_user),
):
    uid = _uid(user)
    req_plat = (req.platform or "leetcode").strip().lower()
    req_ref = (req.platform_ref or "").strip()
    existing = _find_matching_problem(
        db.get_all_problems(user_id=uid),
        req_plat,
        req_ref,
        req.lc_number,
        req.title,
    )

    problem_dict = req.model_dump()
    problem_dict["platform"] = req_plat
    if not problem_dict.get("platform_ref") and req.lc_number > 0:
        problem_dict["platform_ref"] = str(req.lc_number)

    if existing:
        if not existing.get("owner_id"):
            raise HTTPException(
                status_code=409,
                detail="This built-in curriculum problem cannot be overwritten. Open it directly from the curriculum!",
            )
        if existing.get("owner_id") != uid:
            raise HTTPException(status_code=403, detail="Cannot overwrite another user's problem.")
        response.status_code = 200
        problem_dict["id"] = existing["id"]
        if "status" in existing:
            problem_dict["status"] = existing["status"]
    else:
        problem_dict["id"] = f"{req_plat[:2]}_{str(uuid.uuid4())[:8]}"

    try:
        return db.upsert_problem(problem_dict, user_id=uid)
    except PermissionError as pe:
        raise HTTPException(status_code=409, detail=str(pe))


@router.get("/platforms/search", dependencies=[Depends(rate_limit("platform_search", 40, 60))])
def api_search_platforms(
    platform: str = "all",
    q: str = "",
    limit: int = Query(default=24, ge=1, le=50),
):
    try:
        items = search_platform_questions(platform=platform, query=q, limit=limit)
        return {"platform": platform, "query": q, "results": items}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Platform search failed: {str(exc)}")


@router.post("/platforms/fetch", dependencies=[Depends(rate_limit("platform_fetch", 20, 60))])
def api_fetch_platform_question(
    req: PlatformFetchRequest,
    user: dict | None = Depends(get_optional_user),
):
    try:
        result = fetch_platform_question(req.platform, req.query)
        return _attach_duplicate_meta(result, user_id=_uid(user))
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch from {req.platform}: {str(exc)}")


@router.post("/leetcode/fetch", dependencies=[Depends(rate_limit("platform_fetch", 20, 60))])
def api_fetch_leetcode(
    req: LeetCodeFetchRequest,
    user: dict | None = Depends(get_optional_user),
):
    try:
        result = fetch_leetcode_question(req.query)
        return _attach_duplicate_meta(result, user_id=_uid(user))
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch from LeetCode: {str(exc)}")


@router.patch("/problems/{problem_id}/status")
def update_status(
    problem_id: str,
    body: StatusUpdate,
    user: dict = Depends(get_required_user),
):
    try:
        return db.update_progress(problem_id, body.status, user_id=_uid(user))
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Problem '{problem_id}' not found")


def _ensure_server_sandbox_enabled() -> None:
    flag = os.environ.get("CODEPULSE_DISABLE_SERVER_SANDBOX", "").strip().lower()
    if flag in ("1", "true", "yes") or (flag == "" and bool(os.environ.get("VERCEL"))):
        raise HTTPException(
            status_code=400,
            detail="Server Python execution is disabled on serverless deployments; CodePulse uses your browser WebAssembly runtime instead.",
        )


@router.post("/trace", dependencies=[Depends(rate_limit("trace_exec", 45, 60))])
def trace_problem(
    req: TraceRequest,
    user: dict | None = Depends(get_optional_user),
) -> TraceResult:
    _ensure_server_sandbox_enabled()
    problem = db.get_problem(req.problem_id, user_id=_uid(user))
    if not problem:
        raise HTTPException(status_code=404, detail=f"Problem '{req.problem_id}' not found")

    if req.custom_input is not None:
        raw_input = req.custom_input
    elif req.test_case_index is not None:
        test_cases = problem.get("test_cases", [])
        if req.test_case_index < 0 or req.test_case_index >= len(test_cases):
            raise HTTPException(status_code=400, detail="test_case_index out of range")
        raw_input = test_cases[req.test_case_index]["input"]
    else:
        test_cases = problem.get("test_cases", [])
        if not test_cases:
            raise HTTPException(status_code=400, detail="No test cases available and no custom_input provided")
        raw_input = test_cases[0]["input"]

    if req.custom_code is not None:
        if not req.custom_code.strip():
            raise HTTPException(
                status_code=400,
                detail="Your code editor is empty. Write your Python solution before running Dry-Run.",
            )
        code = req.custom_code
    else:
        code = problem["solution_code"]

    steps_raw, final_output, stdout, error = run_trace(code, problem["function_name"], raw_input)
    steps = [TraceStep(**s) for s in steps_raw]
    return TraceResult(steps=steps, final_output=final_output, stdout=stdout, error=error)


@router.post("/run-code", dependencies=[Depends(rate_limit("python_exec", 45, 60))])
def run_code(req: RunCodeRequest):
    _ensure_server_sandbox_enabled()
    results = run_batch(req.code, req.function_name, req.test_cases)
    return {"results": results}


@router.post("/judge0/test-key", dependencies=[Depends(rate_limit("judge0_test", 15, 60))])
def test_judge0_key(
    req: Judge0TestKeyRequest,
    x_judge0_api_key: str | None = Header(default=None),
):
    try:
        return test_judge0_connection(req.judge0_provider, x_judge0_api_key, req.judge0_base_url)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/run-remote", dependencies=[Depends(rate_limit("remote_exec", 30, 60))])
def run_remote_code(
    req: RemoteRunCodeRequest,
    x_judge0_api_key: str | None = Header(default=None),
    user: dict | None = Depends(get_optional_user),
):
    schema_cases = None
    if req.problem_id:
        prob = db.get_problem(req.problem_id, user_id=_uid(user))
        if prob and prob.get("test_cases"):
            schema_cases = prob["test_cases"]
    try:
        return run_judge0_batch(
            code=req.code,
            language=req.language,
            function_name=req.function_name,
            test_cases=req.test_cases,
            provider=req.judge0_provider,
            api_key=x_judge0_api_key,
            custom_base_url=req.judge0_base_url,
            schema_cases=schema_cases,
            problem_id=req.problem_id,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/trace-remote", dependencies=[Depends(rate_limit("remote_trace", 30, 60))])
def trace_remote_endpoint(
    req: RemoteTraceRequest,
    x_judge0_api_key: str | None = Header(default=None),
    user: dict | None = Depends(get_optional_user),
):
    schema_cases = None
    if req.problem_id:
        prob = db.get_problem(req.problem_id, user_id=_uid(user))
        if prob and prob.get("test_cases"):
            schema_cases = prob["test_cases"]
    try:
        return trace_remote_code(
            code=req.code,
            language=req.language,
            function_name=req.function_name,
            func_args=req.func_args,
            test_cases=schema_cases,
            provider=req.judge0_provider,
            api_key=x_judge0_api_key,
            custom_base_url=req.judge0_base_url,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/seed", dependencies=[Depends(rate_limit("seed_db", 3, 60))])
def seed_db(wipe: bool = Query(default=False), user: dict = Depends(get_required_user)):
    """Populate missing seed days/problems safely (wipe=true requires CODEPULSE_ALLOW_WIPE=1)."""
    if wipe and os.environ.get("CODEPULSE_ALLOW_WIPE") != "1":
        raise HTTPException(status_code=403, detail="Database wipe is disabled on this server.")
    try:
        from seed_data.all_days import ALL_DAYS
        stats = db.initialize_db(ALL_DAYS, wipe=wipe)
        return {"message": "Database seeded successfully", **stats}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Seed failed: {str(exc)}")
