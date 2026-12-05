"""
tracer.py – Subprocess-isolated execution & step tracing for user Python code.
"""
from __future__ import annotations

import copy
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

from helpers import (
    build_graph_from_adj,
    list_to_listnode,
    list_to_treenode,
)

MAX_STEPS = 500
TIMEOUT_SECONDS = 5
BACKEND_DIR = Path(__file__).parent
WORKER_PATH = BACKEND_DIR / "_sandbox_worker.py"


def _invoke_worker(payload: dict[str, Any]) -> dict[str, Any]:
    env = os.environ.copy()
    existing_pp = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = f"{BACKEND_DIR}{os.pathsep}{existing_pp}" if existing_pp else str(BACKEND_DIR)
    proc = subprocess.run(
        [sys.executable, str(WORKER_PATH)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        timeout=TIMEOUT_SECONDS,
        cwd=str(BACKEND_DIR),
        env=env,
    )
    if proc.returncode != 0 and not proc.stdout.strip():
        raise RuntimeError(proc.stderr.strip() or f"Sandbox worker exited with code {proc.returncode}")
    return json.loads(proc.stdout)


def run_trace(code: str, function_name: str, func_args: dict) -> tuple[list, Any, str, str | None]:
    """
    Execute & trace user code in an isolated child process with hard OS timeout.
    Returns (steps, final_output, stdout, error_or_None).
    """
    try:
        data = _invoke_worker({
            "mode": "trace",
            "code": code,
            "function_name": function_name,
            "func_args": func_args,
        })
        return (
            data.get("steps") or [],
            data.get("final_output"),
            data.get("stdout") or "",
            data.get("error"),
        )
    except subprocess.TimeoutExpired:
        return [], None, "", f"Execution timed out after {TIMEOUT_SECONDS} seconds."
    except Exception as exc:
        return [], None, "", str(exc)


def run_batch(
    code: str, function_name: str, test_cases: list[dict]
) -> list[dict[str, Any]]:
    """Run all test cases in one isolated worker subprocess and return per-case results."""
    try:
        data = _invoke_worker({
            "mode": "batch",
            "code": code,
            "function_name": function_name,
            "test_cases": test_cases,
        })
        return data.get("results") or []
    except subprocess.TimeoutExpired:
        return [
            {
                "label": tc.get("label", ""),
                "input": tc.get("input", {}),
                "output": None,
                "actual": None,
                "stdout": "",
                "error": f"Execution timed out after {TIMEOUT_SECONDS} seconds.",
                "expected": tc.get("expected"),
                "passed": False,
            }
            for tc in test_cases
        ]
    except Exception as exc:
        return [
            {
                "label": tc.get("label", ""),
                "input": tc.get("input", {}),
                "output": None,
                "actual": None,
                "stdout": "",
                "error": str(exc),
                "expected": tc.get("expected"),
                "passed": False,
            }
            for tc in test_cases
        ]


def prepare_inputs(problem: dict, test_input: dict) -> dict:
    """
    Convert raw JSON values to proper Python objects (or deepcopy raw JSON structures).
    Retained for direct Python callers and input inspection.
    """
    converted: dict = {}
    for key, val in (test_input or {}).items():
        k_lower = key.lower()
        if k_lower.endswith("_vals") or k_lower == "vals":
            converted[key] = copy.deepcopy(val)
        elif isinstance(val, list) and ("head" in k_lower or k_lower.endswith("list")):
            converted[key] = list_to_listnode(val) if val else None
        elif isinstance(val, list) and ("tree" in k_lower or "root" in k_lower):
            converted[key] = list_to_treenode(val)
        elif isinstance(val, list) and val and isinstance(val[0], list) and ("adj" in k_lower or "graph" in k_lower):
            converted[key] = build_graph_from_adj(val)
        else:
            converted[key] = copy.deepcopy(val)
    return converted
