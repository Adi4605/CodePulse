/* Browser-isolated Pyodide WebAssembly worker for zero-server Python execution & Dry-Run tracing. */

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/';

const RUNTIME_PY = `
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

MAX_STEPS = 500
MAX_STDOUT_CHARS = 32768

class ListNode:
    def __init__(self, val: int = 0, next: "ListNode | None" = None):
        self.val = val
        self.next = next

    def __repr__(self) -> str:
        return f"ListNode({self.val})"

def list_to_listnode(arr):
    if not arr:
        return None
    head = ListNode(arr[0])
    cur = head
    for val in arr[1:]:
        cur.next = ListNode(val)
        cur = cur.next
    return head

def listnode_to_list(node):
    result = []
    seen = set()
    while node is not None:
        if id(node) in seen:
            result.append(f"<cycle back to {node.val}>")
            break
        seen.add(id(node))
        result.append(node.val)
        node = node.next
    return result

class TreeNode:
    def __init__(self, val: int = 0, left: "TreeNode | None" = None, right: "TreeNode | None" = None):
        self.val = val
        self.left = left
        self.right = right

    def __repr__(self) -> str:
        return f"TreeNode({self.val})"

def list_to_treenode(arr):
    if not arr or arr[0] is None:
        return None
    root = TreeNode(arr[0])
    queue = deque([root])
    i = 1
    while queue and i < len(arr):
        node = queue.popleft()
        if i < len(arr) and arr[i] is not None:
            node.left = TreeNode(arr[i])
            queue.append(node.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            node.right = TreeNode(arr[i])
            queue.append(node.right)
        i += 1
    return root

def treenode_to_dict(node, _visited=None):
    if node is None:
        return None
    visited = _visited if _visited is not None else set()
    nid = id(node)
    if nid in visited or len(visited) >= 2000:
        return {"val": "<cycle>", "left": None, "right": None}
    branch_visited = visited | {nid}
    return {
        "val": node.val,
        "left": treenode_to_dict(node.left, branch_visited),
        "right": treenode_to_dict(node.right, branch_visited),
    }

def treenode_to_list(node):
    if node is None:
        return []
    out = []
    q = deque([node])
    seen = set()
    while q and len(out) < 2000:
        cur = q.popleft()
        if cur is None or id(cur) in seen:
            out.append(None)
        else:
            seen.add(id(cur))
            out.append(cur.val)
            q.append(cur.left)
            q.append(cur.right)
    while out and out[-1] is None:
        out.pop()
    return out

class GraphNode:
    def __init__(self, val: int = 0, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []

    def __repr__(self) -> str:
        return f"GraphNode({self.val})"

def build_graph_from_adj(adj_list):
    if not adj_list:
        return None
    nodes = [GraphNode(i + 1) for i in range(len(adj_list))]
    for i, neighbors in enumerate(adj_list):
        nodes[i].neighbors = [nodes[n - 1] for n in neighbors if isinstance(n, int) and 1 <= n <= len(nodes)]
    return nodes[0]

def serialize_graph(node):
    if node is None:
        return []
    visited = {}
    queue = [node]
    while queue:
        current = queue.pop(0)
        if current.val not in visited:
            visited[current.val] = current
            queue.extend(current.neighbors)
    adj = []
    for i in range(1, len(visited) + 1):
        adj.append([n.val for n in visited[i].neighbors] if i in visited else [])
    return adj

def _json_safe_float(val):
    if math.isfinite(val):
        return val
    if math.isnan(val):
        return "NaN"
    return "Infinity" if val > 0 else "-Infinity"

def serialize_value(val):
    if isinstance(val, ListNode):
        return {"type": "linked_list", "values": listnode_to_list(val)}
    if isinstance(val, TreeNode):
        return {"type": "tree", "root": treenode_to_dict(val)}
    if isinstance(val, GraphNode):
        return {"type": "graph", "adj": serialize_graph(val)}
    if isinstance(val, bool):
        return {"type": "primitive", "value": val}
    if isinstance(val, float):
        return {"type": "primitive", "value": _json_safe_float(val)}
    if isinstance(val, (int, str, type(None))):
        return {"type": "primitive", "value": val}
    if isinstance(val, set):
        return {"type": "set", "values": [serialize_value(v) for v in sorted(val, key=str)]}
    if isinstance(val, tuple):
        return {"type": "tuple", "values": [serialize_value(v) for v in val]}
    if isinstance(val, list):
        return {"type": "array", "values": [serialize_value(v) for v in val]}
    if isinstance(val, dict):
        return {
            "type": "hashmap",
            "entries": [{"key": serialize_value(k), "value": serialize_value(v)} for k, v in val.items()],
        }
    return {"type": "primitive", "value": repr(val)}

def normalize_output(val):
    if isinstance(val, ListNode):
        return listnode_to_list(val)
    if isinstance(val, TreeNode):
        return treenode_to_list(val)
    if isinstance(val, GraphNode):
        return serialize_graph(val)
    if isinstance(val, float):
        return _json_safe_float(val)
    if isinstance(val, tuple):
        return [normalize_output(v) for v in val]
    if isinstance(val, list):
        return [normalize_output(v) for v in val]
    if isinstance(val, set):
        items = [normalize_output(v) for v in val]
        try:
            return sorted(items)
        except TypeError:
            return sorted(items, key=lambda x: (type(x).__name__, repr(x)))
    if isinstance(val, dict):
        return {str(k): normalize_output(v) for k, v in val.items()}
    return val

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

def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = (name or "").split(".")[0]
    if root not in ALLOWED_IMPORTS:
        raise ImportError(f"Import of '{name}' is blocked in CodePulse sandbox.")
    return builtins.__import__(name, globals, locals, fromlist, level)

def _make_safe_builtins():
    safe = {k: getattr(builtins, k) for k in dir(builtins) if k not in BLOCKED_BUILTINS}
    safe["__import__"] = _safe_import
    return safe

def _build_namespace():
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

def _snapshot_locals(local_vars):
    snap = {}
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
        self.steps = []
        self._current_step = 0
        self._source_lines = code.split("\\n")
        self._in_target_function = False
        self._prev_locals = {}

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
        serialized = {}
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

    def _generate_explanation(self, event, lineno, code_line, current_locals, arg):
        if event == "return":
            return f"Returned {repr(normalize_output(arg))}"
        if event == "exception":
            exc_type, exc_val, _ = arg
            return f"Error: {exc_type.__name__}: {exc_val}"
        changes = []
        for k, v in current_locals.items():
            if k.startswith("__"):
                continue
            if k not in self._prev_locals:
                changes.append(f"{k} = {repr(v)}")
            else:
                try:
                    if self._prev_locals[k] != v:
                        changes.append(f"{k}: {repr(self._prev_locals[k])} -> {repr(v)}")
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


def _prepare_inputs(test_input):
    converted = {}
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

def _canonicalize(val):
    if isinstance(val, list):
        items = [_canonicalize(v) for v in val]
        return sorted(items, key=lambda x: json.dumps(x, sort_keys=True, default=str))
    if isinstance(val, dict):
        return {str(k): _canonicalize(v) for k, v in sorted(val.items(), key=lambda kv: str(kv[0]))}
    return val

def _outputs_match(actual, expected, ignore_order=False):
    if type(actual) is bool or type(expected) is bool:
        return type(actual) is type(expected) and actual == expected
    if isinstance(actual, (int, float)) and isinstance(expected, (int, float)):
        if math.isnan(actual) and math.isnan(expected):
            return True
        return abs(float(actual) - float(expected)) < 1e-6
    if isinstance(actual, list) and isinstance(expected, list):
        if ignore_order:
            return _outputs_match(_canonicalize(actual), _canonicalize(expected), ignore_order=False)
        return len(actual) == len(expected) and all(_outputs_match(a, b, ignore_order=False) for a, b in zip(actual, expected))
    if isinstance(actual, dict) and isinstance(expected, dict):
        return actual.keys() == expected.keys() and all(_outputs_match(actual[k], expected[k], ignore_order=ignore_order) for k in actual)
    return actual == expected

def _execute_single(code, function_name, func_args, trace=True):
    ns = _build_namespace()
    stdout_capture = StringIO()
    old_stdout = sys.stdout
    old_trace = sys.gettrace()
    tracer = None
    error_str = None
    out_val = None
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
        captured_stdout = captured_stdout[:MAX_STDOUT_CHARS] + "\\n... [stdout truncated at 32KB]"
    return steps, out_val, captured_stdout, error_str

def _cp_dispatch(payload_json):
    payload = json.loads(payload_json)
    mode = payload.get("mode", "trace")
    code = payload.get("code", "")
    fn_name = payload.get("function_name", "solution")
    ignore_order = bool(payload.get("ignore_order", False))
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
            passed = _outputs_match(output, expected, ignore_order=ignore_order) if error is None else False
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
        return json.dumps({"results": results}, allow_nan=False, default=str)

    raw_args = payload.get("func_args") or {}
    args = _prepare_inputs(raw_args)
    try:
        steps, output, stdout, error = _execute_single(code, fn_name, args, trace=True)
    except Exception:
        steps, output, stdout, error = [], None, "", traceback.format_exc()
    return json.dumps({
        "steps": steps,
        "final_output": output,
        "stdout": stdout,
        "error": error,
    }, allow_nan=False, default=str)
`;

let pyodideReadyPromise = null;

async function ensurePyodide() {
  if (!pyodideReadyPromise) {
    pyodideReadyPromise = (async () => {
      const mod = await import(`${PYODIDE_INDEX_URL}pyodide.mjs`);
      const py = await mod.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      await py.runPythonAsync(RUNTIME_PY);
      return py;
    })();
  }
  return pyodideReadyPromise;
}

self.onmessage = async (event) => {
  const { id, payload } = event.data || {};
  let py;
  try {
    py = await ensurePyodide();
  } catch (bootErr) {
    self.postMessage({
      id,
      ok: false,
      bootError: true,
      error: bootErr?.message || 'Could not load Pyodide WebAssembly runtime.',
    });
    return;
  }

  try {
    py.globals.set('_cp_req_json', JSON.stringify(payload));
    const resultJson = py.runPython('_cp_dispatch(_cp_req_json)');
    py.globals.delete('_cp_req_json');
    self.postMessage({ id, ok: true, data: JSON.parse(resultJson) });
  } catch (execErr) {
    self.postMessage({
      id,
      ok: false,
      bootError: false,
      error: execErr?.message || 'Python execution failed inside browser sandbox.',
    });
  }
};
