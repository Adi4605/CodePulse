"""
_sandbox_worker.py – Isolated child-process executor & tracer for user Python code.
Runs via stdin/stdout JSON so infinite loops are hard-killed cleanly and stdout never races threads.
"""
from __future__ import annotations

import bisect
import builtins
import collections
from collections import Counter, OrderedDict, defaultdict, deque
import copy
import functools
from functools import lru_cache
import heapq
from io import StringIO
import itertools
import json
import math
from math import inf
import sys
import traceback
from typing import Any, Dict, List, Optional, Set, Tuple

from helpers import (
    GraphNode,
    ListNode,
    TreeNode,
    build_graph_from_adj,
    list_to_listnode,
    list_to_treenode,
    listnode_to_list,
    normalize_output,
    serialize_graph,
    serialize_value,
    treenode_to_dict,
)

MAX_STEPS = 500
MAX_STDOUT_CHARS = 32768


def _apply_os_resource_limits() -> None:
    """Enforce CPU & address-space caps on Linux/Docker deployments to block memory/CPU bombs."""
    try:
        import resource
    except ImportError:
        return
    try:
        mem_bytes = 384 * 1024 * 1024  # 384 MB virtual address space cap
        resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
    except (ValueError, OSError):
        pass
    try:
        resource.setrlimit(resource.RLIMIT_CPU, (5, 5))
    except (ValueError, OSError):
        pass

ALLOWED_IMPORTS = {
    "bisect",
    "collections",
    "copy",
    "dataclasses",
    "decimal",
    "enum",
    "fractions",
    "functools",
    "heapq",
    "itertools",
    "json",
    "math",
    "operator",
    "random",
    "re",
    "statistics",
    "string",
    "typing",
}

BLOCKED_BUILTINS = {
    "breakpoint",
    "compile",
    "eval",
    "exec",
    "exit",
    "input",
    "open",
    "quit",
}


def _safe_import(name: str, globals=None, locals=None, fromlist=(), level: int = 0):
    root = (name or "").split(".")[0]
    if root not in ALLOWED_IMPORTS:
        raise ImportError(f"Import of '{name}' is blocked in CodePulse sandbox.")
    return builtins.__import__(name, globals, locals, fromlist, level)


def _make_safe_builtins() -> dict[str, Any]:
    safe = {k: getattr(builtins, k) for k in dir(builtins) if k not in BLOCKED_BUILTINS}
    safe["__import__"] = _safe_import
    return safe


def _build_namespace() -> dict[str, Any]:
    return {
        "__builtins__": _make_safe_builtins(),
        "ListNode": ListNode,
        "TreeNode": TreeNode,
        "GraphNode": GraphNode,
        "list_to_listnode": list_to_listnode,
        "listnode_to_list": listnode_to_list,
        "list_to_treenode": list_to_treenode,
        "treenode_to_dict": treenode_to_dict,
        "build_graph_from_adj": build_graph_from_adj,
        "serialize_graph": serialize_graph,
        # Standard LeetCode type & helper aliases
        "Any": Any,
        "Dict": Dict,
        "List": List,
        "Optional": Optional,
        "Set": Set,
        "Tuple": Tuple,
        "Counter": Counter,
        "OrderedDict": OrderedDict,
        "defaultdict": defaultdict,
        "deque": deque,
        "bisect": bisect,
        "collections": collections,
        "functools": functools,
        "lru_cache": lru_cache,
        "heapq": heapq,
        "itertools": itertools,
        "math": math,
        "inf": inf,
    }


def _snapshot_locals(local_vars: dict[str, Any]) -> dict[str, Any]:
    snap: dict[str, Any] = {}
    for k, v in local_vars.items():
        if k.startswith("__"):
            continue
        try:
            snap[k] = copy.deepcopy(v)
        except Exception:
            try:
                snap[k] = repr(v)
            except Exception:
                snap[k] = "<untracked>"
    return snap


class IsolatedStepTracer:
    def __init__(self, code: str, function_name: str):
        self.code = code
        self.function_name = function_name
        self.steps: list[dict] = []
        self._current_step = 0
        self._source_lines = code.split("\n")
        self._in_target_function = False
        self._prev_locals: dict[str, Any] = {}

    def _trace_calls(self, frame, event, arg):
        if event == "call":
            if frame.f_code.co_name == self.function_name:
                self._in_target_function = True
                return self._trace_lines
            if self._in_target_function and frame.f_code.co_filename in ("<solution>", "<string>"):
                return self._trace_lines
        return None

    def _trace_lines(self, frame, event, arg):
        if self._current_step >= MAX_STEPS:
            return None
        if frame.f_code.co_filename not in ("<solution>", "<string>"):
            return self._trace_lines
        if event not in ("line", "return", "exception"):
            return self._trace_lines

        lineno = frame.f_lineno
        local_vars = dict(frame.f_locals)

        serialized: dict[str, Any] = {}
        for k, v in local_vars.items():
            if k.startswith("__"):
                continue
            try:
                serialized[k] = serialize_value(v)
            except Exception:
                serialized[k] = {"type": "primitive", "value": repr(v)}

        try:
            code_line = self._source_lines[lineno - 1].strip()
        except IndexError:
            code_line = ""

        explanation = self._generate_explanation(event, lineno, code_line, local_vars, arg)
        self.steps.append({
            "step_number": self._current_step,
            "line_number": lineno,
            "code_line": code_line,
            "variables": serialized,
            "step_explanation": explanation,
            "event": event,
        })
        self._current_step += 1
        self._prev_locals = _snapshot_locals(local_vars)
        return self._trace_lines

    def _generate_explanation(
        self, event: str, lineno: int, code_line: str, current_locals: dict, arg: Any
    ) -> str:
        if event == "return":
            return f"Returned {repr(normalize_output(arg))}"
        if event == "exception":
            exc_type, exc_val, _ = arg
            return f"Error: {exc_type.__name__}: {exc_val}"

        changes: list[str] = []
        for k, v in current_locals.items():
            if k.startswith("__"):
                continue
            if k not in self._prev_locals:
                changes.append(f"{k} = {repr(v)}")
            else:
                try:
                    if self._prev_locals[k] != v:
                        changes.append(f"{k}: {repr(self._prev_locals[k])} → {repr(v)}")
                except Exception:
                    pass

        if changes:
            return ", ".join(changes)
        if code_line.startswith(("if ", "elif ")):
            cond = code_line[:-1] if code_line.endswith(":") else code_line
            return f"Check condition: {cond}"
        if code_line.startswith("while "):
            cond = code_line[:-1] if code_line.endswith(":") else code_line
            return f"Check loop: {cond}"
        if code_line.startswith("for "):
            return f"Next loop iteration ({code_line.rstrip(':')})"
        if code_line.startswith("return "):
            return f"Evaluating {code_line}"
        if code_line:
            return f"Run: {code_line}"
        return f"Line {lineno}"


_LINKED_LIST_KEYS = {"head", "head1", "head2", "l1", "l2", "list1", "list2", "linked_list", "linkedlist", "list_node", "listnode"}


def _prepare_inputs(test_input: dict) -> dict:
    converted: dict[str, Any] = {}
    for key, val in test_input.items():
        k_lower = key.lower()
        if k_lower.endswith("_vals") or k_lower == "vals" or k_lower in ("adj_list", "wordlist", "word_list", "edge_list", "edges_list"):
            converted[key] = copy.deepcopy(val)
        elif isinstance(val, list) and (k_lower in _LINKED_LIST_KEYS or k_lower.startswith("head")):
            converted[key] = list_to_listnode(val) if val else None
        elif isinstance(val, list) and ("tree" in k_lower or "root" in k_lower):
            converted[key] = list_to_treenode(val)
        elif isinstance(val, list) and val and isinstance(val[0], list) and ("adj" in k_lower or "graph" in k_lower):
            converted[key] = build_graph_from_adj(val)
        else:
            converted[key] = copy.deepcopy(val)
    return converted


def _execute_single(
    code: str, function_name: str, func_args: dict, trace: bool = True
) -> tuple[list, Any, str, str | None]:
    ns = _build_namespace()
    stdout_capture = StringIO()
    old_stdout = sys.stdout
    old_trace = sys.gettrace()
    tracer = None
    error_str = None
    out_val = None
    # Redirect stdout BEFORE top-level exec so module-level print() never corrupts JSON IPC
    sys.stdout = stdout_capture
    try:
        exec(compile(code, "<solution>", "exec"), ns)
        if function_name not in ns:
            raise ValueError(f"Function '{function_name}' not found in submitted code.")
        target_fn = ns[function_name]

        tracer = IsolatedStepTracer(code, function_name) if trace else None
        if tracer:
            sys.settrace(tracer._trace_calls)
        raw_out = target_fn(**func_args)
        out_val = normalize_output(raw_out)
    except Exception:
        sys.settrace(None)
        error_str = traceback.format_exc()
    finally:
        sys.settrace(old_trace)
        sys.stdout = old_stdout

    steps = tracer.steps if tracer else []
    captured_stdout = stdout_capture.getvalue()
    if len(captured_stdout) > MAX_STDOUT_CHARS:
        captured_stdout = captured_stdout[:MAX_STDOUT_CHARS] + "\n... [stdout truncated at 32KB]"
    return steps, out_val, captured_stdout, error_str


def _outputs_match(actual: Any, expected: Any) -> bool:
    """Strict comparison avoiding Python's bool/int equivalence (True == 1, False == 0)."""
    if type(actual) is bool or type(expected) is bool:
        return type(actual) is type(expected) and actual == expected
    if isinstance(actual, list) and isinstance(expected, list):
        return len(actual) == len(expected) and all(_outputs_match(a, b) for a, b in zip(actual, expected))
    if isinstance(actual, dict) and isinstance(expected, dict):
        return actual.keys() == expected.keys() and all(_outputs_match(actual[k], expected[k]) for k in actual)
    return actual == expected


def main():
    _apply_os_resource_limits()
    payload = json.loads(sys.stdin.read())
    mode = payload.get("mode", "trace")
    code = payload.get("code", "")
    fn_name = payload.get("function_name", "solution")

    if mode == "batch":
        cases = payload.get("test_cases") or []
        results = []
        for tc in cases:
            raw_in = tc.get("input", {})
            args = _prepare_inputs(raw_in)
            try:
                _, output, stdout, error = _execute_single(code, fn_name, args, trace=False)
            except Exception:
                output, stdout, error = None, "", traceback.format_exc()
            expected = tc.get("expected")
            passed = _outputs_match(output, expected) if error is None else False
            results.append({
                "label": tc.get("label", ""),
                "input": raw_in,
                "output": output,
                "actual": output,
                "stdout": stdout,
                "error": error,
                "expected": expected,
                "passed": passed,
            })
        print(json.dumps({"results": results}, allow_nan=False, default=str))
        return

    raw_args = payload.get("func_args") or {}
    args = _prepare_inputs(raw_args)
    try:
        steps, output, stdout, error = _execute_single(code, fn_name, args, trace=True)
    except Exception:
        steps, output, stdout, error = [], None, "", traceback.format_exc()
    print(json.dumps({
        "steps": steps,
        "final_output": output,
        "stdout": stdout,
        "error": error,
    }, allow_nan=False, default=str))


if __name__ == "__main__":
    main()
