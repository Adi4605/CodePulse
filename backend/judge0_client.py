"""
judge0_client.py – SSRF-safe Judge0 CE remote compiler adapter for Java 17 & C++17.
Judge0 API keys / tokens are passed per-request via HTTP header and never persisted or logged.
"""
from __future__ import annotations

import base64
import http.client
import json
import math
import re
import socket
import ssl
import threading
import time
import urllib.parse
from typing import Any

from llm_client import _resolve_verified_public_ip

DEFAULT_RAPIDAPI_URL = "https://judge0-ce.p.rapidapi.com"
_FN_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,79}$")
_ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")
_LANG_ID_CACHE: dict[str, dict[str, int]] = {}
_CACHE_LOCK = threading.Lock()
UNORDERED_PROBLEM_IDS = {"p002", "p003", "p016", "p050", "p052"}


def _infer_value_type(values: list[Any]) -> str:
    seen_types = {type(v).__name__ for v in values}
    if not seen_types or seen_types == {"NoneType"}:
        return "int"
    has_null = "NoneType" in seen_types
    non_null = [v for v in values if v is not None]
    nts = {type(v).__name__ for v in non_null}

    if nts <= {"bool"}:
        return "nullable_bool" if has_null else "bool"
    if nts <= {"int"}:
        return "nullable_int" if has_null else "int"
    if nts <= {"int", "float"}:
        return "nullable_double" if has_null else "double"
    if nts <= {"str"}:
        return "nullable_string" if has_null else "string"
    if nts == {"list"}:
        flat = [item for sub in non_null for item in sub]
        if not flat:
            return "list<int>"
        return f"list<{_infer_value_type(flat)}>"
    return "string"


def infer_problem_schema(test_cases: list[dict], function_name: str) -> dict[str, Any]:
    fn = (function_name or "solution").strip()
    if not _FN_NAME_RE.match(fn):
        raise ValueError(f"Unsafe or invalid function name '{fn}'.")

    param_order: list[str] = []
    param_samples: dict[str, list[Any]] = {}
    expected_samples: list[Any] = []

    for tc in test_cases or []:
        if not isinstance(tc, dict):
            continue
        inp = tc.get("input") or {}
        if isinstance(inp, dict):
            for k, v in inp.items():
                if k not in param_samples:
                    param_order.append(k)
                    param_samples[k] = []
                param_samples[k].append(v)
        if "expected" in tc:
            expected_samples.append(tc.get("expected"))

    params: list[tuple[str, str]] = []
    for name in param_order:
        if not _FN_NAME_RE.match(name):
            raise ValueError(f"Invalid test parameter name '{name}'.")
        params.append((name, _infer_value_type(param_samples[name])))

    ret_type = _infer_value_type(expected_samples) if expected_samples else "int"
    return {
        "function_name": fn,
        "params": params,
        "return_type": ret_type,
    }


def _java_type(t: str, is_return: bool = False) -> str:
    mapping = {
        "int": "int",
        "double": "double",
        "bool": "boolean",
        "string": "String",
        "nullable_int": "Integer",
        "nullable_bool": "Boolean",
        "nullable_double": "Double",
        "nullable_string": "String",
        "list<int>": "int[]",
        "list<double>": "double[]",
        "list<string>": "String[]",
        "list<bool>": "boolean[]",
        "list<nullable_int>": "List<Integer>",
        "list<nullable_double>": "List<Double>",
        "list<nullable_bool>": "List<Boolean>",
        "list<nullable_string>": "List<String>",
        "list<list<int>>": "List<List<Integer>>" if is_return else "int[][]",
        "list<list<double>>": "List<List<Double>>" if is_return else "double[][]",
        "list<list<string>>": "List<List<String>>" if is_return else "String[][]",
    }
    return mapping.get(t, "String")


def _java_cast_expr(t: str, expr: str, is_return_param: bool = False) -> str:
    if t == "int":
        return f"asInt({expr})"
    if t == "double":
        return f"asDouble({expr})"
    if t == "bool":
        return f"asBool({expr})"
    if t == "string":
        return f"asStr({expr})"
    if t == "nullable_int":
        return f"asBoxedInt({expr})"
    if t == "nullable_bool":
        return f"asBoxedBool({expr})"
    if t == "nullable_double":
        return f"asBoxedDouble({expr})"
    if t == "list<int>":
        return f"asIntArr({expr})"
    if t == "list<double>":
        return f"asDoubleArr({expr})"
    if t == "list<string>":
        return f"asStrArr({expr})"
    if t == "list<bool>":
        return f"asBoolArr({expr})"
    if t == "list<nullable_int>":
        return f"asBoxedIntList({expr})"
    if t == "list<nullable_double>":
        return f"asBoxedDoubleList({expr})"
    if t == "list<nullable_bool>":
        return f"asBoxedBoolList({expr})"
    if t == "list<nullable_string>":
        return f"asStrList({expr})"
    if t == "list<list<int>>":
        return f"asIntList2D({expr})" if is_return_param else f"asIntMat({expr})"
    if t == "list<list<double>>":
        return f"asDoubleList2D({expr})" if is_return_param else f"asDoubleMat({expr})"
    if t == "list<list<string>>":
        return f"asStrList2D({expr})" if is_return_param else f"asStrMat({expr})"
    return f"asStr({expr})"


def _cpp_type(t: str) -> str:
    mapping = {
        "int": "int",
        "double": "double",
        "bool": "bool",
        "string": "string",
        "nullable_int": "optional<int>",
        "nullable_bool": "optional<bool>",
        "nullable_double": "optional<double>",
        "nullable_string": "optional<string>",
        "list<int>": "vector<int>",
        "list<double>": "vector<double>",
        "list<string>": "vector<string>",
        "list<bool>": "vector<bool>",
        "list<nullable_int>": "vector<optional<int>>",
        "list<nullable_double>": "vector<optional<double>>",
        "list<nullable_bool>": "vector<optional<bool>>",
        "list<nullable_string>": "vector<optional<string>>",
        "list<list<int>>": "vector<vector<int>>",
        "list<list<double>>": "vector<vector<double>>",
        "list<list<string>>": "vector<vector<string>>",
    }
    return mapping.get(t, "string")


def _cpp_from_jval(t: str, expr: str) -> str:
    mapping = {
        "int": f"__cp_rt::as_int({expr})",
        "double": f"__cp_rt::as_double({expr})",
        "bool": f"__cp_rt::as_bool({expr})",
        "string": f"__cp_rt::as_str({expr})",
        "nullable_int": f"__cp_rt::as_opt_int({expr})",
        "nullable_bool": f"__cp_rt::as_opt_bool({expr})",
        "nullable_double": f"__cp_rt::as_opt_double({expr})",
        "nullable_string": f"__cp_rt::as_opt_str({expr})",
        "list<int>": f"__cp_rt::as_vec_int({expr})",
        "list<double>": f"__cp_rt::as_vec_double({expr})",
        "list<string>": f"__cp_rt::as_vec_str({expr})",
        "list<bool>": f"__cp_rt::as_vec_bool({expr})",
        "list<nullable_int>": f"__cp_rt::as_vec_opt_int({expr})",
        "list<nullable_double>": f"__cp_rt::as_vec_opt_double({expr})",
        "list<nullable_bool>": f"__cp_rt::as_vec_opt_bool({expr})",
        "list<nullable_string>": f"__cp_rt::as_vec_opt_str({expr})",
        "list<list<int>>": f"__cp_rt::as_vec_vec_int({expr})",
        "list<list<double>>": f"__cp_rt::as_vec_vec_double({expr})",
        "list<list<string>>": f"__cp_rt::as_vec_vec_str({expr})",
    }
    return mapping.get(t, f"__cp_rt::as_str({expr})")


def wrap_java_code(user_code: str, schema: dict[str, Any]) -> str:
    import_lines: list[str] = [
        "import java.util.*;",
        "import java.math.*;",
        "import java.io.*;",
    ]
    seen_imports = set(import_lines)
    body_lines: list[str] = []

    for raw_line in (user_code or "").splitlines():
        stripped = raw_line.strip()
        if re.match(r"^package\s+[^;]+;\s*$", stripped):
            continue
        if re.match(r"^import\s+[^;]+;\s*$", stripped):
            if stripped not in seen_imports:
                seen_imports.add(stripped)
                import_lines.append(stripped)
            continue
        body_lines.append(raw_line)

    cleaned_user = "\n".join(body_lines)
    cleaned_user = re.sub(r"\bpublic\s+(class|interface|enum)\b", r"\1", cleaned_user)
    if not re.search(r"\bclass\s+Solution\b", cleaned_user):
        if re.search(r"\bclass\s+Main\b", cleaned_user):
            cleaned_user = re.sub(r"\bclass\s+Main\b", "class __CpUserMain", cleaned_user)
            target_cls = "__CpUserMain"
        else:
            cleaned_user = f"class Solution {{\n{cleaned_user}\n}}"
            target_cls = "Solution"
    else:
        target_cls = "Solution"

    arg_extracts = []
    call_args = []
    for idx, (_pname, ptype) in enumerate(schema["params"]):
        jtype = _java_type(ptype, is_return=False)
        expr = _java_cast_expr(ptype, f"(tc.size() > {idx} ? tc.get({idx}) : null)", is_return_param=False)
        arg_extracts.append(f"                {jtype} arg{idx} = {expr};")
        call_args.append(f"arg{idx}")

    fn = schema["function_name"]
    args_joined = ", ".join(call_args)
    imports_block = "\n".join(import_lines)
    extract_block = "\n".join(arg_extracts)

    return f"""{imports_block}

{cleaned_user}

public class Main {{
    static int traceCount = 0;
    static void traceEmit(int ln, String code, Object... kv) {{
        if (traceCount >= 350) return;
        traceCount++;
        StringBuilder sb = new StringBuilder();
        sb.append("__CP_TRACE__{{\\"line\\":").append(ln).append(",\\"code\\":").append(esc(code)).append(",\\"vars\\":{{");
        for (int i = 0; i + 1 < kv.length; i += 2) {{
            if (i > 0) sb.append(",");
            sb.append(esc(String.valueOf(kv[i]))).append(":").append(toJson(kv[i + 1]));
        }}
        sb.append("}}}}");
        System.err.println(sb.toString());
    }}
    static final class JsonReader {{
        private final String s;
        private int p = 0;
        JsonReader(String s) {{ this.s = s == null ? "[]" : s; }}
        void skipWs() {{
            while (p < s.length() && Character.isWhitespace(s.charAt(p))) p++;
        }}
        Object parse() {{
            skipWs();
            if (p >= s.length()) return null;
            char c = s.charAt(p);
            if (c == '[') return parseArr();
            if (c == '{{') return parseObj();
            if (c == '"') return parseStr();
            if (c == 't') {{ p += 4; return Boolean.TRUE; }}
            if (c == 'f') {{ p += 5; return Boolean.FALSE; }}
            if (c == 'n') {{ p += 4; return null; }}
            return parseNum();
        }}
        List<Object> parseArr() {{
            p++;
            List<Object> out = new ArrayList<>();
            skipWs();
            if (p < s.length() && s.charAt(p) == ']') {{ p++; return out; }}
            while (p < s.length()) {{
                out.add(parse());
                skipWs();
                if (p < s.length() && s.charAt(p) == ',') {{ p++; continue; }}
                if (p < s.length() && s.charAt(p) == ']') {{ p++; break; }}
                break;
            }}
            return out;
        }}
        Map<String, Object> parseObj() {{
            p++;
            Map<String, Object> out = new LinkedHashMap<>();
            skipWs();
            if (p < s.length() && s.charAt(p) == '}}') {{ p++; return out; }}
            while (p < s.length()) {{
                skipWs();
                String k = parseStr();
                skipWs();
                if (p < s.length() && s.charAt(p) == ':') p++;
                out.put(k, parse());
                skipWs();
                if (p < s.length() && s.charAt(p) == ',') {{ p++; continue; }}
                if (p < s.length() && s.charAt(p) == '}}') {{ p++; break; }}
                break;
            }}
            return out;
        }}
        String parseStr() {{
            p++;
            StringBuilder sb = new StringBuilder();
            while (p < s.length()) {{
                char c = s.charAt(p++);
                if (c == '"') return sb.toString();
                if (c == '\\\\' && p < s.length()) {{
                    char e = s.charAt(p++);
                    if (e == '"' || e == '\\\\' || e == '/') sb.append(e);
                    else if (e == 'b') sb.append('\\b');
                    else if (e == 'f') sb.append('\\f');
                    else if (e == 'n') sb.append('\\n');
                    else if (e == 'r') sb.append('\\r');
                    else if (e == 't') sb.append('\\t');
                    else if (e == 'u' && p + 4 <= s.length()) {{
                        sb.append((char) Integer.parseInt(s.substring(p, p + 4), 16));
                        p += 4;
                    }}
                }} else {{
                    sb.append(c);
                }}
            }}
            return sb.toString();
        }}
        Number parseNum() {{
            int st = p;
            boolean isFloat = false;
            while (p < s.length()) {{
                char c = s.charAt(p);
                if ((c >= '0' && c <= '9') || c == '-') p++;
                else if (c == '.' || c == 'e' || c == 'E' || c == '+') {{ isFloat = true; p++; }}
                else break;
            }}
            String numStr = s.substring(st, p);
            if (isFloat) return Double.parseDouble(numStr);
            long v = Long.parseLong(numStr);
            if (v >= Integer.MIN_VALUE && v <= Integer.MAX_VALUE) return (int) v;
            return v;
        }}
    }}

    @SuppressWarnings("unchecked")
    static List<Object> asList(Object o) {{ return o instanceof List<?> ? (List<Object>) o : Collections.emptyList(); }}
    static int asInt(Object o) {{ return o == null ? 0 : ((Number) o).intValue(); }}
    static Integer asBoxedInt(Object o) {{ return o == null ? null : ((Number) o).intValue(); }}
    static double asDouble(Object o) {{ return o == null ? 0.0 : ((Number) o).doubleValue(); }}
    static Double asBoxedDouble(Object o) {{ return o == null ? null : ((Number) o).doubleValue(); }}
    static boolean asBool(Object o) {{ return Boolean.TRUE.equals(o); }}
    static Boolean asBoxedBool(Object o) {{ return (Boolean) o; }}
    static String asStr(Object o) {{ return o == null ? "" : String.valueOf(o); }}

    static int[] asIntArr(Object o) {{
        List<Object> l = asList(o);
        int[] r = new int[l.size()];
        for (int i = 0; i < l.size(); i++) r[i] = asInt(l.get(i));
        return r;
    }}
    static double[] asDoubleArr(Object o) {{
        List<Object> l = asList(o);
        double[] r = new double[l.size()];
        for (int i = 0; i < l.size(); i++) r[i] = asDouble(l.get(i));
        return r;
    }}
    static boolean[] asBoolArr(Object o) {{
        List<Object> l = asList(o);
        boolean[] r = new boolean[l.size()];
        for (int i = 0; i < l.size(); i++) r[i] = asBool(l.get(i));
        return r;
    }}
    static String[] asStrArr(Object o) {{
        List<Object> l = asList(o);
        String[] r = new String[l.size()];
        for (int i = 0; i < l.size(); i++) r[i] = asStr(l.get(i));
        return r;
    }}
    static List<Integer> asBoxedIntList(Object o) {{
        List<Object> l = asList(o);
        List<Integer> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(asBoxedInt(x));
        return r;
    }}
    static List<Double> asBoxedDoubleList(Object o) {{
        List<Object> l = asList(o);
        List<Double> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(asBoxedDouble(x));
        return r;
    }}
    static List<Boolean> asBoxedBoolList(Object o) {{
        List<Object> l = asList(o);
        List<Boolean> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(asBoxedBool(x));
        return r;
    }}
    static List<String> asStrList(Object o) {{
        List<Object> l = asList(o);
        List<String> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(x == null ? null : String.valueOf(x));
        return r;
    }}
    static int[][] asIntMat(Object o) {{
        List<Object> l = asList(o);
        int[][] r = new int[l.size()][];
        for (int i = 0; i < l.size(); i++) r[i] = asIntArr(l.get(i));
        return r;
    }}
    static double[][] asDoubleMat(Object o) {{
        List<Object> l = asList(o);
        double[][] r = new double[l.size()][];
        for (int i = 0; i < l.size(); i++) r[i] = asDoubleArr(l.get(i));
        return r;
    }}
    static String[][] asStrMat(Object o) {{
        List<Object> l = asList(o);
        String[][] r = new String[l.size()][];
        for (int i = 0; i < l.size(); i++) r[i] = asStrArr(l.get(i));
        return r;
    }}
    static List<List<Integer>> asIntList2D(Object o) {{
        List<Object> l = asList(o);
        List<List<Integer>> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(asBoxedIntList(x));
        return r;
    }}
    static List<List<Double>> asDoubleList2D(Object o) {{
        List<Object> l = asList(o);
        List<List<Double>> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(asBoxedDoubleList(x));
        return r;
    }}
    static List<List<String>> asStrList2D(Object o) {{
        List<Object> l = asList(o);
        List<List<String>> r = new ArrayList<>(l.size());
        for (Object x : l) r.add(asStrList(x));
        return r;
    }}

    static String esc(String s) {{
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\\"");
        for (int i = 0; i < s.length(); i++) {{
            char c = s.charAt(i);
            if (c == '"') sb.append("\\\\\\"");
            else if (c == '\\\\') sb.append("\\\\\\\\");
            else if (c == '\\n') sb.append("\\\\n");
            else if (c == '\\r') sb.append("\\\\r");
            else if (c == '\\t') sb.append("\\\\t");
            else if (c < 32) sb.append(String.format("\\\\u%04x", (int) c));
            else sb.append(c);
        }}
        sb.append("\\"");
        return sb.toString();
    }}

    static String toJson(Object val) {{
        if (val == null) return "null";
        if (val instanceof Boolean || val instanceof Integer || val instanceof Long) return String.valueOf(val);
        if (val instanceof Float || val instanceof Double) {{
            double d = ((Number) val).doubleValue();
            if (!Double.isFinite(d)) return esc(String.valueOf(d));
            return String.valueOf(d);
        }}
        if (val instanceof String || val instanceof Character) return esc(String.valueOf(val));
        if (val instanceof int[]) {{
            int[] a = (int[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(a[i]);
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof long[]) {{
            long[] a = (long[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(a[i]);
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof float[]) {{
            float[] a = (float[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(toJson((double) a[i]));
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof double[]) {{
            double[] a = (double[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(toJson(a[i]));
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof boolean[]) {{
            boolean[] a = (boolean[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(a[i]);
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof char[]) {{
            char[] a = (char[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(esc(String.valueOf(a[i])));
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof Object[]) {{
            Object[] a = (Object[]) val;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{
                if (i > 0) sb.append(",");
                sb.append(toJson(a[i]));
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof Collection<?>) {{
            Collection<?> c = (Collection<?>) val;
            StringBuilder sb = new StringBuilder("[");
            int idx = 0;
            for (Object item : c) {{
                if (idx++ > 0) sb.append(",");
                sb.append(toJson(item));
            }}
            return sb.append("]").toString();
        }}
        if (val instanceof Map<?, ?>) {{
            Map<?, ?> m = (Map<?, ?>) val;
            StringBuilder sb = new StringBuilder("{{");
            int idx = 0;
            for (Map.Entry<?, ?> e : m.entrySet()) {{
                if (idx++ > 0) sb.append(",");
                sb.append(esc(String.valueOf(e.getKey()))).append(":").append(toJson(e.getValue()));
            }}
            return sb.append("}}").toString();
        }}
        return esc(String.valueOf(val));
    }}

    public static void main(String[] args) throws Exception {{
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = br.readLine()) != null) sb.append(line).append('\\n');
        List<Object> cases = asList(new JsonReader(sb.toString()).parse());
        PrintStream realOut = System.out;
        {target_cls} sol = new {target_cls}();
        for (int i = 0; i < cases.size(); i++) {{
            List<Object> tc = asList(cases.get(i));
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            PrintStream cap = new PrintStream(baos, true, "UTF-8");
            System.setOut(cap);
            String outJson = "null";
            String errStr = null;
            try {{
{extract_block}
                Object res = sol.{fn}({args_joined});
                outJson = toJson(res);
            }} catch (Throwable t) {{
                errStr = t.getClass().getSimpleName() + (t.getMessage() != null ? ": " + t.getMessage() : "");
            }} finally {{
                System.setOut(realOut);
            }}
            cap.flush();
            String captured = baos.toString("UTF-8");
            if (captured.length() > 16384) captured = captured.substring(0, 16384) + "\\n... [truncated]";
            realOut.println("\\n__CP_CASE__" + "{{\\"actual\\":" + outJson + ",\\"stdout\\":" + esc(captured) + ",\\"error\\":" + (errStr == null ? "null" : esc(errStr)) + "}}");
        }}
    }}
}}
"""


def wrap_cpp_code(user_code: str, schema: dict[str, Any]) -> str:
    arg_extracts = []
    call_args = []
    for idx, (_pname, ptype) in enumerate(schema["params"]):
        ctype = _cpp_type(ptype)
        expr = _cpp_from_jval(ptype, f"(tc.size() > {idx} ? tc[{idx}] : __cp_rt::JVal{{}})")
        arg_extracts.append(f"            {ctype} arg{idx} = {expr};")
        call_args.append(f"arg{idx}")

    fn = schema["function_name"]
    args_joined = ", ".join(call_args)
    extract_block = "\n".join(arg_extracts)

    user_includes: list[str] = []
    user_body_lines: list[str] = []
    for raw_line in (user_code or "").splitlines():
        st = raw_line.strip()
        if st.startswith("#include "):
            if st not in user_includes:
                user_includes.append(st)
            continue
        user_body_lines.append(raw_line)

    cleaned_user = "\n".join(user_body_lines)
    # Rename user-supplied main() so our grading harness main() never collides
    cleaned_user = re.sub(r"\b(?:int|signed)\s+main\s*\(", "int __cp_user_unused_main(", cleaned_user)
    has_solution_cls = bool(re.search(r"\b(?:class|struct)\s+Solution\b", cleaned_user))
    user_includes_block = "\n".join(user_includes)
    sol_decl = "    Solution sol;\n" if has_solution_cls else ""
    call_expr = f"sol.{fn}({args_joined})" if has_solution_cls else f"{fn}({args_joined})"

    return f"""#include <iostream>
#include <vector>
#include <string>
#include <optional>
#include <sstream>
#include <iomanip>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <set>
#include <queue>
#include <stack>
#include <deque>
#include <algorithm>
#include <numeric>
#include <cmath>
#include <climits>
#include <cstring>
#include <cctype>
#include <stdexcept>
#include <memory>
{user_includes_block}

using namespace std;

namespace __cp_rt {{
    struct JVal {{
        enum Kind {{ JNULL, JBOOL, JNUM, JSTR, JARR }} kind = JNULL;
        bool b = false;
        long long i = 0;
        double d = 0.0;
        bool is_float = false;
        string s;
        vector<JVal> arr;
    }};

    struct Parser {{
        const string& src;
        size_t p = 0;
        void skip_ws() {{
            while (p < src.size() && isspace(static_cast<unsigned char>(src[p]))) ++p;
        }}
        JVal parse() {{
            skip_ws();
            if (p >= src.size()) return JVal{{}};
            char c = src[p];
            if (c == '[') return parse_arr();
            if (c == '{{') return parse_obj();
            if (c == '"') {{
                JVal v; v.kind = JVal::JSTR; v.s = parse_str(); return v;
            }}
            if (c == 't') {{ p += 4; JVal v; v.kind = JVal::JBOOL; v.b = true; return v; }}
            if (c == 'f') {{ p += 5; JVal v; v.kind = JVal::JBOOL; v.b = false; return v; }}
            if (c == 'n') {{ p += 4; return JVal{{}}; }}
            return parse_num();
        }}
        string parse_str() {{
            ++p;
            string out;
            while (p < src.size()) {{
                char c = src[p++];
                if (c == '"') return out;
                if (c == '\\\\' && p < src.size()) {{
                    char e = src[p++];
                    if (e == '"' || e == '\\\\' || e == '/') out.push_back(e);
                    else if (e == 'n') out.push_back('\\n');
                    else if (e == 'r') out.push_back('\\r');
                    else if (e == 't') out.push_back('\\t');
                    else if (e == 'b') out.push_back('\\b');
                    else if (e == 'f') out.push_back('\\f');
                    else if (e == 'u' && p + 4 <= src.size()) {{
                        unsigned int cp = 0;
                        try {{ cp = static_cast<unsigned int>(stoul(src.substr(p, 4), nullptr, 16)); }} catch (...) {{ cp = 0; }}
                        p += 4;
                        if (cp <= 0x7F) out.push_back(static_cast<char>(cp));
                        else if (cp <= 0x7FF) {{
                            out.push_back(static_cast<char>(0xC0 | ((cp >> 6) & 0x1F)));
                            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
                        }} else {{
                            out.push_back(static_cast<char>(0xE0 | ((cp >> 12) & 0x0F)));
                            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
                            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
                        }}
                    }} else out.push_back(e);
                }} else {{
                    out.push_back(c);
                }}
            }}
            return out;
        }}
        JVal parse_obj() {{
            ++p;
            skip_ws();
            if (p < src.size() && src[p] == '}}') {{ ++p; return JVal{{}}; }}
            while (p < src.size()) {{
                skip_ws();
                if (p < src.size() && src[p] == '"') parse_str();
                skip_ws();
                if (p < src.size() && src[p] == ':') ++p;
                parse();
                skip_ws();
                if (p < src.size() && src[p] == ',') {{ ++p; continue; }}
                if (p < src.size() && src[p] == '}}') {{ ++p; break; }}
                break;
            }}
            return JVal{{}};
        }}
        JVal parse_num() {{
            size_t st = p;
            bool flt = false;
            while (p < src.size()) {{
                char c = src[p];
                if ((c >= '0' && c <= '9') || c == '-') ++p;
                else if (c == '.' || c == 'e' || c == 'E' || c == '+') {{ flt = true; ++p; }}
                else break;
            }}
            string sub = src.substr(st, p - st);
            JVal v; v.kind = JVal::JNUM; v.is_float = flt;
            if (flt) {{ v.d = stod(sub); v.i = static_cast<long long>(v.d); }}
            else {{ v.i = stoll(sub); v.d = static_cast<double>(v.i); }}
            return v;
        }}
        JVal parse_arr() {{
            ++p;
            JVal v; v.kind = JVal::JARR;
            skip_ws();
            if (p < src.size() && src[p] == ']') {{ ++p; return v; }}
            while (p < src.size()) {{
                v.arr.push_back(parse());
                skip_ws();
                if (p < src.size() && src[p] == ',') {{ ++p; continue; }}
                if (p < src.size() && src[p] == ']') {{ ++p; break; }}
                break;
            }}
            return v;
        }}
    }};

    inline int as_int(const JVal& v) {{ return static_cast<int>(v.i); }}
    inline double as_double(const JVal& v) {{ return v.d; }}
    inline bool as_bool(const JVal& v) {{ return v.b; }}
    inline string as_str(const JVal& v) {{ return v.s; }}
    inline optional<int> as_opt_int(const JVal& v) {{
        if (v.kind == JVal::JNULL) return nullopt;
        return static_cast<int>(v.i);
    }}
    inline optional<bool> as_opt_bool(const JVal& v) {{
        if (v.kind == JVal::JNULL) return nullopt;
        return v.b;
    }}
    inline optional<double> as_opt_double(const JVal& v) {{
        if (v.kind == JVal::JNULL) return nullopt;
        return v.d;
    }}
    inline optional<string> as_opt_str(const JVal& v) {{
        if (v.kind == JVal::JNULL) return nullopt;
        return v.s;
    }}
    inline vector<int> as_vec_int(const JVal& v) {{
        vector<int> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_int(x));
        return r;
    }}
    inline vector<double> as_vec_double(const JVal& v) {{
        vector<double> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_double(x));
        return r;
    }}
    inline vector<bool> as_vec_bool(const JVal& v) {{
        vector<bool> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_bool(x));
        return r;
    }}
    inline vector<string> as_vec_str(const JVal& v) {{
        vector<string> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_str(x));
        return r;
    }}
    inline vector<optional<int>> as_vec_opt_int(const JVal& v) {{
        vector<optional<int>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_opt_int(x));
        return r;
    }}
    inline vector<optional<double>> as_vec_opt_double(const JVal& v) {{
        vector<optional<double>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_opt_double(x));
        return r;
    }}
    inline vector<optional<bool>> as_vec_opt_bool(const JVal& v) {{
        vector<optional<bool>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_opt_bool(x));
        return r;
    }}
    inline vector<optional<string>> as_vec_opt_str(const JVal& v) {{
        vector<optional<string>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_opt_str(x));
        return r;
    }}
    inline vector<vector<int>> as_vec_vec_int(const JVal& v) {{
        vector<vector<int>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_vec_int(x));
        return r;
    }}
    inline vector<vector<double>> as_vec_vec_double(const JVal& v) {{
        vector<vector<double>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_vec_double(x));
        return r;
    }}
    inline vector<vector<string>> as_vec_vec_str(const JVal& v) {{
        vector<vector<string>> r; r.reserve(v.arr.size());
        for (const auto& x : v.arr) r.push_back(as_vec_str(x));
        return r;
    }}

    inline string esc(const string& s) {{
        string out = "\\"";
        for (unsigned char c : s) {{
            if (c == '"') out += "\\\\\\"";
            else if (c == '\\\\') out += "\\\\\\\\";
            else if (c == '\\n') out += "\\\\n";
            else if (c == '\\r') out += "\\\\r";
            else if (c == '\\t') out += "\\\\t";
            else if (c < 32) {{
                char buf[8];
                snprintf(buf, sizeof(buf), "\\\\u%04x", c);
                out += buf;
            }} else out.push_back(static_cast<char>(c));
        }}
        out.push_back('"');
        return out;
    }}

    inline string to_json(bool v) {{ return v ? "true" : "false"; }}
    inline string to_json(int v) {{ return to_string(v); }}
    inline string to_json(unsigned int v) {{ return to_string(v); }}
    inline string to_json(long v) {{ return to_string(v); }}
    inline string to_json(unsigned long v) {{ return to_string(v); }}
    inline string to_json(long long v) {{ return to_string(v); }}
    inline string to_json(unsigned long long v) {{ return to_string(v); }}
    inline string to_json(float v) {{
        if (!std::isfinite(v)) return esc(std::isnan(v) ? "NaN" : (v > 0 ? "Infinity" : "-Infinity"));
        ostringstream os; os << setprecision(9) << v; return os.str();
    }}
    inline string to_json(double v) {{
        if (!std::isfinite(v)) return esc(std::isnan(v) ? "NaN" : (v > 0 ? "Infinity" : "-Infinity"));
        ostringstream os; os << setprecision(12) << v; return os.str();
    }}
    inline string to_json(const char* v) {{ return v ? esc(string(v)) : string("null"); }}
    inline string to_json(const string& v) {{ return esc(v); }}
    template <typename T>
    inline string to_json(const optional<T>& v) {{
        return v.has_value() ? to_json(*v) : string("null");
    }}
    inline string to_json(const vector<bool>& vec) {{
        string out = "[";
        for (size_t i = 0; i < vec.size(); ++i) {{
            if (i > 0) out.push_back(',');
            out += to_json(static_cast<bool>(vec[i]));
        }}
        out.push_back(']');
        return out;
    }}
    template <typename T>
    inline string to_json(const vector<T>& vec) {{
        string out = "[";
        for (size_t i = 0; i < vec.size(); ++i) {{
            if (i > 0) out.push_back(',');
            out += to_json(vec[i]);
        }}
        out.push_back(']');
        return out;
    }}
    template <typename T>
    inline string to_json(const set<T>& st) {{
        string out = "[";
        bool first = true;
        for (const auto& item : st) {{
            if (!first) out.push_back(',');
            first = false;
            out += to_json(item);
        }}
        out.push_back(']');
        return out;
    }}
    inline string to_json(char c) {{ return esc(string(1, c)); }}
    template <typename T>
    inline string to_json(const unordered_set<T>& st) {{
        string out = "[";
        bool first = true;
        for (const auto& item : st) {{
            if (!first) out.push_back(',');
            first = false;
            out += to_json(item);
        }}
        out.push_back(']');
        return out;
    }}
    template <typename A, typename B>
    inline string to_json(const pair<A, B>& pr) {{
        return "[" + to_json(pr.first) + "," + to_json(pr.second) + "]";
    }}
    template <typename K>
    inline string key_json(const K& k) {{ return esc(to_json(k)); }}
    inline string key_json(const string& k) {{ return esc(k); }}
    inline string key_json(const char* k) {{ return k ? esc(string(k)) : esc(""); }}
    template <typename K, typename V>
    inline string to_json(const map<K, V>& mp) {{
        string out = "{{";
        bool first = true;
        for (const auto& kv : mp) {{
            if (!first) out.push_back(',');
            first = false;
            out += key_json(kv.first) + ":" + to_json(kv.second);
        }}
        out.push_back('}}');
        return out;
    }}
    template <typename K, typename V>
    inline string to_json(const unordered_map<K, V>& mp) {{
        string out = "{{";
        bool first = true;
        for (const auto& kv : mp) {{
            if (!first) out.push_back(',');
            first = false;
            out += key_json(kv.first) + ":" + to_json(kv.second);
        }}
        out.push_back('}}');
        return out;
    }}
    template <int N> struct _rank : _rank<N - 1> {{}};
    template <> struct _rank<0> {{}};
    template <typename T>
    inline auto trace_json_impl(const T& v, _rank<1>) -> decltype(to_json(v)) {{ return to_json(v); }}
    template <typename T>
    inline string trace_json_impl(const T&, _rank<0>) {{ return esc("<object>"); }}
    template <typename T>
    inline string trace_json(const T& v) {{ return trace_json_impl(v, _rank<1>{{}}); }}
    inline int& trace_count() {{
        static int c = 0;
        return c;
    }}
    inline void trace_emit(int ln, const string& code, const vector<pair<string, string>>& kv) {{
        if (trace_count() >= 350) return;
        ++trace_count();
        cerr << "__CP_TRACE__{{\\"line\\":" << ln << ",\\"code\\":" << esc(code) << ",\\"vars\\":{{";
        for (size_t i = 0; i < kv.size(); ++i) {{
            if (i > 0) cerr << ",";
            cerr << esc(kv[i].first) << ":" << kv[i].second;
        }}
        cerr << "}}}}\\n";
    }}
}}

{cleaned_user}

int main() {{
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    ostringstream ss;
    ss << cin.rdbuf();
    string raw = ss.str();
    __cp_rt::Parser parser{{raw, 0}};
    __cp_rt::JVal casesVal = parser.parse();
{sol_decl}    streambuf* origBuf = cout.rdbuf();
    for (size_t i = 0; i < casesVal.arr.size(); ++i) {{
        const auto& tc = casesVal.arr[i].arr;
        ostringstream capBuf;
        cout.rdbuf(capBuf.rdbuf());
        string outJson = "null";
        string errStr;
        bool hasErr = false;
        try {{
{extract_block}
            auto res = {call_expr};
            outJson = __cp_rt::to_json(res);
        }} catch (const exception& ex) {{
            hasErr = true;
            errStr = ex.what();
        }} catch (...) {{
            hasErr = true;
            errStr = "C++ runtime exception";
        }}
        fflush(nullptr);
        cout.rdbuf(origBuf);
        string captured = capBuf.str();
        if (captured.size() > 16384) captured = captured.substr(0, 16384) + "\\n... [truncated]";
        cout << "\\n__CP_CASE__{{\\"actual\\":" << outJson
             << ",\\"stdout\\":" << __cp_rt::esc(captured)
             << ",\\"error\\":" << (hasErr ? __cp_rt::esc(errStr) : string("null"))
             << "}}\\n" << flush;
    }}
    return 0;
}}
"""


def resolve_judge0_endpoint(
    provider: str,
    api_key: str | None,
    custom_base_url: str | None = None,
) -> tuple[str, dict[str, str]]:
    prov = (provider or "godbolt").strip().lower()
    key = (api_key or "").strip()

    if prov == "godbolt":
        return "https://godbolt.org", {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "CodePulse/1.0",
        }

    if prov == "rapidapi":
        if len(key) < 10:
            raise ValueError(
                "Please enter your RapidAPI Judge0 key (stored only in your browser) or switch to Free Cloud Runner."
            )
        return DEFAULT_RAPIDAPI_URL, {
            "X-RapidAPI-Key": key,
            "X-RapidAPI-Host": "judge0-ce.p.rapidapi.com",
            "Content-Type": "application/json",
        }

    cleaned = (custom_base_url or "").strip().rstrip("/")
    if not cleaned:
        raise ValueError("Custom Judge0 provider requires an HTTPS Base URL.")
    parsed = urllib.parse.urlparse(cleaned)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise ValueError("Custom Judge0 Base URL must start with https:// and include a valid domain.")
    if parsed.username or parsed.password:
        raise ValueError("Custom Judge0 Base URL must not contain embedded credentials.")
    host = (parsed.hostname or "").strip().lower()
    if not host or host == "localhost" or host.endswith((".local", ".localhost", ".internal")):
        raise ValueError("Custom Judge0 Base URL cannot target localhost or internal domains.")
    _resolve_verified_public_ip(host, parsed.port or 443)

    headers = {"Content-Type": "application/json"}
    if key:
        headers["X-Auth-Token"] = key
    return cleaned, headers


def _pinned_https_request(
    method: str,
    url: str,
    headers: dict[str, str],
    body: bytes | None = None,
    timeout: int = 25,
) -> tuple[int, str]:
    parsed = urllib.parse.urlparse(url)
    host = parsed.hostname or ""
    port = parsed.port or 443
    pinned_ip = _resolve_verified_public_ip(host, port)
    path = parsed.path or "/"
    if parsed.query:
        path = f"{path}?{parsed.query}"

    ssl_ctx = ssl.create_default_context()
    sock = socket.create_connection((pinned_ip, port), timeout=timeout)
    try:
        tls_sock = ssl_ctx.wrap_socket(sock, server_hostname=host)
    except Exception:
        sock.close()
        raise

    conn = http.client.HTTPSConnection(host, port=port, timeout=timeout, context=ssl_ctx)
    conn.sock = tls_sock
    req_headers = {"Host": parsed.netloc, **headers}
    try:
        conn.request(method, path, body=body, headers=req_headers)
        resp = conn.getresponse()
        raw_text = resp.read().decode("utf-8", errors="replace")
        return resp.status, raw_text
    finally:
        conn.close()


def _pick_language_ids(base_url: str, headers: dict[str, str]) -> dict[str, int]:
    with _CACHE_LOCK:
        cached = _LANG_ID_CACHE.get(base_url)
        if cached:
            return dict(cached)
    defaults = {"java": 62, "cpp": 54}
    try:
        status, raw = _pinned_https_request("GET", f"{base_url}/languages", headers, timeout=12)
        if status == 200:
            items = json.loads(raw)
            if isinstance(items, list):
                best_java = (-1, defaults["java"])
                best_cpp = (-1, defaults["cpp"])
                for it in items:
                    lid = it.get("id")
                    name = str(it.get("name") or "").lower()
                    if not isinstance(lid, int):
                        continue
                    if "java" in name and "javascript" not in name and ("jdk" in name or name.startswith("java (")):
                        score = 3 if "17" in name else (2 if "13" in name or "21" in name else 1)
                        if score > best_java[0]:
                            best_java = (score, lid)
                    if "c++" in name and ("gcc" in name or "g++" in name):
                        score = 3 if "17" in name or "14." in name else (2 if "9.2" in name or "10." in name else 1)
                        if score > best_cpp[0]:
                            best_cpp = (score, lid)
                defaults = {"java": best_java[1], "cpp": best_cpp[1]}
                with _CACHE_LOCK:
                    _LANG_ID_CACHE[base_url] = dict(defaults)
    except Exception:
        pass
    return defaults


def _b64_encode(text: str) -> str:
    return base64.b64encode((text or "").encode("utf-8")).decode("ascii")


def _b64_decode(val: str | None) -> str:
    if not val:
        return ""
    try:
        return base64.b64decode(val.encode("ascii")).decode("utf-8", errors="replace")
    except Exception:
        return str(val)


def _canonicalize(val: Any) -> Any:
    if isinstance(val, list):
        items = [_canonicalize(v) for v in val]
        return sorted(items, key=lambda x: json.dumps(x, sort_keys=True, default=str))
    if isinstance(val, dict):
        return {str(k): _canonicalize(v) for k, v in sorted(val.items(), key=lambda kv: str(kv[0]))}
    return val


def _outputs_match(actual: Any, expected: Any, ignore_order: bool = False) -> bool:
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


def test_judge0_connection(
    provider: str,
    api_key: str | None,
    custom_base_url: str | None = None,
) -> dict[str, Any]:
    prov = (provider or "godbolt").strip().lower()
    if prov == "godbolt":
        _, headers = resolve_judge0_endpoint("godbolt", None)
        status, raw = _pinned_https_request("GET", "https://godbolt.org/api/compiler/g142", headers, timeout=15)
        if status != 200:
            raise RuntimeError(f"Compiler Explorer returned HTTP {status}: {raw[:180]}")
        return {"ok": True, "provider": "godbolt", "language_ids": {"java": "java2102", "cpp": "g142"}}
    base_url, headers = resolve_judge0_endpoint(provider, api_key, custom_base_url)
    status, raw = _pinned_https_request("GET", f"{base_url}/languages", headers, timeout=15)
    if status in (401, 403):
        raise ValueError("Judge0 API key rejected (401/403). Check your RapidAPI subscription or auth token.")
    if status == 429:
        raise ValueError("Judge0 rate/quota limit reached (429).")
    if status != 200:
        raise RuntimeError(f"Judge0 server returned HTTP {status}: {raw[:180]}")
    langs = _pick_language_ids(base_url, headers)
    return {"ok": True, "language_ids": langs}


def _execute_wrapped_source(
    full_source: str,
    language: str,
    stdin_json: str,
    provider: str,
    api_key: str | None = None,
    custom_base_url: str | None = None,
) -> dict[str, str]:
    """Execute wrapped Java/C++ program via free Compiler Explorer (godbolt) or Judge0."""
    prov = (provider or "godbolt").strip().lower()
    if prov == "godbolt":
        compiler_id = "java2102" if language == "java" else "g142"
        src_to_compile = full_source
        if language == "java":
            src_to_compile = re.sub(r"\bpublic\s+class\s+Main\b", "class Main", src_to_compile, count=1)
        req_body = json.dumps({
            "source": src_to_compile,
            "lang": "java" if language == "java" else "c++",
            "options": {
                "userArguments": "-std=c++17 -O2 -fdiagnostics-color=never" if language == "cpp" else "",
                "compilerOptions": {"executorRequest": True},
                "executeParameters": {"args": "", "stdin": stdin_json},
            },
        }).encode("utf-8")
        _, headers = resolve_judge0_endpoint("godbolt", None)
        status, raw = _pinned_https_request(
            "POST",
            f"https://godbolt.org/api/compiler/{compiler_id}/compile",
            headers,
            body=req_body,
            timeout=25,
        )
        if status == 429:
            raise ValueError("Free cloud compiler is busy (429). Wait a moment and run again.")
        if status not in (200, 201):
            raise RuntimeError(f"Compiler Explorer failed ({status}): {raw[:220]}")
        sub = json.loads(raw)
        build_res = sub.get("buildResult") or {}
        if int(build_res.get("code", 0) or 0) != 0:
            err_lines = [_ANSI_ESCAPE_RE.sub("", str(item.get("text", ""))) for item in (build_res.get("stderr") or [])]
            if not err_lines:
                err_lines = [_ANSI_ESCAPE_RE.sub("", str(item.get("text", ""))) for item in (build_res.get("stdout") or [])]
            return {"compile_error": "\n".join(err_lines).strip() or "Compilation failed.", "stdout": "", "stderr": "", "status_desc": "Compilation Error"}
        if sub.get("timedOut"):
            return {"compile_error": "", "stdout": "", "stderr": "Execution timed out on remote sandbox.", "status_desc": "Time Limit Exceeded"}
        stdout_txt = "\n".join(str(item.get("text", "")) for item in (sub.get("stdout") or []))
        stderr_txt = "\n".join(str(item.get("text", "")) for item in (sub.get("stderr") or []))
        exit_code = sub.get("code", 0)
        desc = "Accepted" if exit_code == 0 else f"Runtime Error (exit {exit_code})"
        return {"compile_error": "", "stdout": stdout_txt, "stderr": stderr_txt, "status_desc": desc}

    base_url, headers = resolve_judge0_endpoint(prov, api_key, custom_base_url)
    lang_ids = _pick_language_ids(base_url, headers)
    lang_id = lang_ids[language]
    req_body = json.dumps({
        "language_id": lang_id,
        "source_code": _b64_encode(full_source),
        "stdin": _b64_encode(stdin_json),
        "cpu_time_limit": 4.0,
        "wall_time_limit": 8.0,
    }).encode("utf-8")

    status, raw = _pinned_https_request(
        "POST",
        f"{base_url}/submissions?base64_encoded=true&wait=true",
        headers,
        body=req_body,
        timeout=30,
    )
    if status in (401, 403):
        raise ValueError("Judge0 API key rejected (401/403). Check your Judge0 key in Runner Settings.")
    if status == 429:
        raise ValueError("Judge0 rate/quota limit exceeded (429). Wait a moment before running again.")
    if status not in (200, 201):
        raise RuntimeError(f"Judge0 submission failed ({status}): {raw[:220]}")

    sub = json.loads(raw)
    token = sub.get("token")
    attempts = 0
    while (sub.get("status", {}).get("id") in (1, 2)) and token and attempts < 14:
        time.sleep(0.65)
        attempts += 1
        p_status, p_raw = _pinned_https_request(
            "GET",
            f"{base_url}/submissions/{urllib.parse.quote(str(token), safe='')}?base64_encoded=true",
            headers,
            timeout=15,
        )
        if p_status in (401, 403):
            raise ValueError("Judge0 API key rejected during poll (401/403).")
        if p_status == 429:
            raise ValueError("Judge0 rate limit exceeded while polling results (429). Retry in a few seconds.")
        if p_status == 200:
            sub = json.loads(p_raw)

    st_id = (sub.get("status") or {}).get("id", 0)
    st_desc = (sub.get("status") or {}).get("description", "Execution Failed")
    if st_id in (1, 2):
        raise RuntimeError("Judge0 remote queue timed out waiting for compilation/execution. Please retry.")
    if st_id == 6:
        return {"compile_error": (_b64_decode(sub.get("compile_output")) or st_desc).strip(), "stdout": "", "stderr": "", "status_desc": st_desc}

    stdout_txt = _b64_decode(sub.get("stdout"))
    stderr_txt = (_b64_decode(sub.get("stderr")) or _b64_decode(sub.get("message"))).strip()
    return {"compile_error": "", "stdout": stdout_txt, "stderr": stderr_txt, "status_desc": st_desc}


def run_judge0_batch(
    code: str,
    language: str,
    function_name: str,
    test_cases: list[dict],
    provider: str = "godbolt",
    api_key: str | None = None,
    custom_base_url: str | None = None,
    schema_cases: list[dict] | None = None,
    problem_id: str | None = None,
) -> dict[str, Any]:
    signature_cases = schema_cases if schema_cases else test_cases
    schema = infer_problem_schema(signature_cases, function_name)
    ignore_order = bool(problem_id and problem_id in UNORDERED_PROBLEM_IDS)

    if language == "java":
        full_source = wrap_java_code(code, schema)
    elif language == "cpp":
        full_source = wrap_cpp_code(code, schema)
    else:
        raise ValueError(f"Remote execution only supports Java and C++, not '{language}'.")

    packed_cases = []
    for tc in test_cases or []:
        inp = (tc or {}).get("input") or {}
        packed_cases.append([inp.get(pname) for pname, _ in schema["params"]])
    stdin_json = json.dumps(packed_cases, ensure_ascii=False)

    exec_out = _execute_wrapped_source(
        full_source=full_source,
        language=language,
        stdin_json=stdin_json,
        provider=provider,
        api_key=api_key,
        custom_base_url=custom_base_url,
    )
    if exec_out.get("compile_error"):
        return {"results": [], "error": f"Compile Error ({language.upper()}):\n{exec_out['compile_error']}"}

    stdout_txt = exec_out.get("stdout", "")
    stderr_txt = exec_out.get("stderr", "")
    st_desc = exec_out.get("status_desc", "Execution Failed")

    parsed_lines: list[dict[str, Any]] = []
    for line in stdout_txt.splitlines():
        marker_idx = line.find("__CP_CASE__")
        if marker_idx != -1:
            try:
                parsed_lines.append(json.loads(line[marker_idx + len("__CP_CASE__"):]))
            except Exception:
                pass

    if not parsed_lines:
        detail = stderr_txt.strip() or st_desc
        return {"results": [], "error": f"{st_desc}:\n{detail}"}

    results = []
    for idx, tc in enumerate(test_cases or []):
        case_out = parsed_lines[idx] if idx < len(parsed_lines) else None
        expected = tc.get("expected")
        if case_out is None:
            err_msg = stderr_txt.strip() or st_desc
            results.append({
                "label": tc.get("label", ""),
                "input": tc.get("input", {}),
                "output": None,
                "actual": None,
                "stdout": "",
                "error": err_msg,
                "expected": expected,
                "passed": False,
            })
        else:
            actual = case_out.get("actual")
            case_err = case_out.get("error")
            passed = _outputs_match(actual, expected, ignore_order=ignore_order) if not case_err else False
            results.append({
                "label": tc.get("label", ""),
                "input": tc.get("input", {}),
                "output": actual,
                "actual": actual,
                "stdout": case_out.get("stdout", ""),
                "error": case_err,
                "expected": expected,
                "passed": passed,
            })
    return {"results": results}


_CLIKE_CTRL_RE = re.compile(r"^\s*(if|else\s+if|else|for|while|switch|try|catch|do)\b")
_CLIKE_TYPE_PREFIX = (
    r"(?:const\s+|final\s+|static\s+)*"
    r"(?:unsigned\s+long\s+long(?:\s+int)?|long\s+long(?:\s+int)?|unsigned\s+long|unsigned\s+int|"
    r"long\s+double|long|int|double|float|boolean|bool|char|short|byte|size_t|auto|"
    r"StringBuilder|StringBuffer|String|string|"
    r"vector<[^>]+>|List<[^>]+>|ArrayList<[^>]+>|LinkedList<[^>]+>|"
    r"Map<[^>]+>|HashMap<[^>]+>|Set<[^>]+>|HashSet<[^>]+>|"
    r"Deque<[^>]+>|ArrayDeque<[^>]+>|PriorityQueue<[^>]+>|"
    r"unordered_map<[^>]+>|unordered_set<[^>]+>|map<[^>]+>|set<[^>]+>|"
    r"stack<[^>]+>|queue<[^>]+>|deque<[^>]+>|pair<[^>]+>|ListNode|TreeNode|Node)"
    r"(?:\s*\*+|\s*&+)?"
)
_CLIKE_DECL_HEADER_RE = re.compile(rf"^\s*{_CLIKE_TYPE_PREFIX}\s+(.+?);?$")
_CLIKE_FOR_DECL_RE = re.compile(rf"\bfor\s*\(\s*{_CLIKE_TYPE_PREFIX}\s+([^;)]+)")


def _extract_clike_decl_vars(line: str, is_for: bool = False) -> list[str]:
    """Extract all declared variable identifiers from single, multi-var, or for-init statements."""
    text = (line or "").strip()
    if is_for:
        fm = _CLIKE_FOR_DECL_RE.search(text)
        if not fm:
            return []
        clause = fm.group(1).split(":")[0]
    else:
        dm = _CLIKE_DECL_HEADER_RE.match(text)
        if not dm:
            return []
        clause = dm.group(1)

    names: list[str] = []
    depth = 0
    token = ""
    expecting = True
    for ch in clause:
        if ch in "([{<":
            if ch == "(" and expecting and token and depth == 0:
                # Constructor / function prototype like `int twoSum(...)` or `vector<int> ans(n, 0)`
                if token not in names:
                    names.append(token)
                token = ""
                expecting = False
            depth += 1
        elif ch in ")]}>":
            depth = max(0, depth - 1)
        elif depth == 0 and ch == ",":
            if expecting and token and token not in names:
                names.append(token)
            token = ""
            expecting = True
        elif depth == 0 and expecting:
            if ch.isalnum() or ch == "_":
                token += ch
            elif ch in "*&":
                continue
            elif token:
                if token not in names:
                    names.append(token)
                token = ""
                expecting = False
    if expecting and token and token not in names:
        names.append(token)
    return [n for n in names if re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", n)]


def _split_clike_if_return(trimmed: str) -> tuple[str, str] | None:
    if not re.match(r"^if\s*\(", trimmed) or not trimmed.endswith(";"):
        return None
    open_idx = trimmed.find("(")
    depth = 0
    in_quote = ""
    prev_ch = ""
    for idx in range(open_idx, len(trimmed)):
        ch = trimmed[idx]
        if in_quote:
            if ch == in_quote and prev_ch != "\\":
                in_quote = ""
            prev_ch = ch
            continue
        if ch in ('"', "'"):
            in_quote = ch
            prev_ch = ch
            continue
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                cond = trimmed[open_idx + 1 : idx]
                rest = trimmed[idx + 1 :].strip()
                if re.match(r"^return(?:\s+[\s\S]*)?;$", rest):
                    return cond, rest
                return None
        prev_ch = ch
    return None


def _serialize_trace_val(val: Any, depth: int = 0) -> dict[str, Any]:
    if depth > 8:
        return {"type": "primitive", "value": "<max_depth>"}
    if val is None or isinstance(val, (bool, int, float, str)):
        return {"type": "primitive", "value": val}
    if isinstance(val, list):
        return {"type": "array", "values": [_serialize_trace_val(v, depth + 1) for v in val[:120]]}
    if isinstance(val, dict):
        return {
            "type": "hashmap",
            "entries": [
                {"key": _serialize_trace_val(k, depth + 1), "value": _serialize_trace_val(v, depth + 1)}
                for k, v in list(val.items())[:40]
            ],
        }
    return {"type": "primitive", "value": str(val)}


def _serialize_trace_vars(raw_vars: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    return {str(k): _serialize_trace_val(v) for k, v in (raw_vars or {}).items()}


def _format_trace_diff(prev_raw: dict[str, Any], cur_raw: dict[str, Any], code_line: str) -> str:
    changes: list[str] = []
    for k, v in (cur_raw or {}).items():
        if k.startswith("__"):
            continue
        if k not in prev_raw:
            changes.append(f"{k} = {json.dumps(v)}")
        elif prev_raw[k] != v:
            changes.append(f"{k}: {json.dumps(prev_raw[k])} → {json.dumps(v)}")
    if changes:
        return ", ".join(changes[:4])
    st = (code_line or "").strip()
    if st.startswith(("if ", "if(", "else if")):
        return f"Check condition: {st.rstrip('{').strip()}"
    if st.startswith(("for ", "for(", "while ", "while(")):
        return f"Next iteration ({st.rstrip('{').strip()})"
    if st.startswith("return"):
        return f"Evaluating {st}"
    return f"Run: {st}" if st else "Step executed"


def _instrument_clike_method(user_code: str, language: str, function_name: str, param_names: list[str]) -> str:
    """Safely inject line trace probes inside explicit block statements of the target method."""
    lines = (user_code or "").splitlines()
    fn_re = re.compile(rf"\b{re.escape(function_name)}\s*\([^)]*\)\s*(?:\{{|$)")
    await_body = False
    in_fn = False
    fn_depth = 0
    seen_vars: list[tuple[str, int]] = [(p, 1) for p in param_names]
    pending_braceless_vars = False
    out_lines: list[str] = []

    def _active_names(cur_depth: int) -> list[str]:
        names: list[str] = []
        for vn, vd in seen_vars:
            if vd <= cur_depth and vn not in names:
                names.append(vn)
        return names[:12]

    def _emit_call(line_no: int, code_text: str, vars_snapshot: list[str]) -> str:
        safe_code = json.dumps(code_text.strip()[:120])
        if language == "java":
            pairs = ", ".join(f'"{v}", {v}' for v in vars_snapshot)
            return f"Main.traceEmit({line_no}, {safe_code}{', ' + pairs if pairs else ''});"
        pairs = ", ".join(f'{{"{v}", __cp_rt::trace_json({v})}}' for v in vars_snapshot)
        return f"__cp_rt::trace_emit({line_no}, {safe_code}, {{{pairs}}});"

    prev_stripped = ""
    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not in_fn and (await_body or fn_re.search(stripped)):
            open_b = stripped.count("{")
            close_b = stripped.count("}")
            out_lines.append(line)
            if open_b > close_b:
                in_fn = True
                await_body = False
                fn_depth = open_b - close_b
                out_lines.append(_emit_call(idx, stripped, _active_names(fn_depth)))
            else:
                await_body = True
            if stripped:
                prev_stripped = stripped
            continue

        if in_fn:
            open_b = stripped.count("{")
            close_b = stripped.count("}")
            next_depth = fn_depth + open_b - close_b
            braceless_parent = bool(
                _CLIKE_CTRL_RE.match(prev_stripped) and not prev_stripped.endswith("{") and not prev_stripped.endswith(";")
            )
            skip_stmt = (
                not stripped
                or stripped.startswith("//")
                or stripped.startswith("/*")
                or stripped.startswith("*")
                or stripped.startswith("#")
                or braceless_parent
            )

            if next_depth < fn_depth:
                seen_vars = [(vn, vd) for vn, vd in seen_vars if vd <= next_depth]

            if pending_braceless_vars and not braceless_parent:
                seen_vars = [(vn, vd) for vn, vd in seen_vars if vd <= next_depth]
                pending_braceless_vars = False

            is_braceless_for = bool(
                re.match(r"^\s*for\s*\(", stripped) and not stripped.endswith("{") and not stripped.endswith(";")
            )
            for vname in _extract_clike_decl_vars(stripped, is_for=True):
                if next_depth >= 1 and all(vn != vname for vn, _ in seen_vars):
                    seen_vars.append((vname, next_depth + 1 if is_braceless_for else next_depth))
            if is_braceless_for:
                pending_braceless_vars = True

            if "(" not in stripped.split("=")[0]:
                for vname in _extract_clike_decl_vars(stripped, is_for=False):
                    if (
                        next_depth >= 1
                        and all(vn != vname for vn, _ in seen_vars)
                        and vname not in ("main", "Solution", function_name)
                    ):
                        seen_vars.append((vname, next_depth))

            if not skip_stmt and fn_depth >= 1 and next_depth >= 1:
                if_ret = _split_clike_if_return(stripped)
                if if_ret:
                    cond, ret_stmt = if_ret
                    out_lines.append(
                        f"if ({cond}) {{ {_emit_call(idx, stripped, _active_names(fn_depth))} {ret_stmt} }}"
                    )
                elif stripped.startswith("return ") or stripped == "return;":
                    out_lines.append(_emit_call(idx, stripped, _active_names(fn_depth)))
                    out_lines.append(line)
                elif stripped.endswith(";") and not _CLIKE_CTRL_RE.match(stripped):
                    out_lines.append(line)
                    out_lines.append(_emit_call(idx, stripped, _active_names(next_depth)))
                elif stripped.endswith("{") and re.match(r"^(for|while)\s*\(", stripped):
                    out_lines.append(line)
                    out_lines.append(_emit_call(idx, stripped, _active_names(next_depth)))
                else:
                    out_lines.append(line)
            else:
                out_lines.append(line)

            fn_depth = next_depth
            if fn_depth <= 0:
                in_fn = False
        else:
            out_lines.append(line)
        if stripped:
            prev_stripped = stripped

    return "\n".join(out_lines)


def trace_remote_code(
    code: str,
    language: str,
    function_name: str,
    func_args: dict,
    test_cases: list[dict] | None = None,
    provider: str = "godbolt",
    api_key: str | None = None,
    custom_base_url: str | None = None,
) -> dict[str, Any]:
    """Execute one test case in Java/C++ and collect line-by-line variable trace steps."""
    one_case = [{"input": func_args or {}, "expected": None, "label": "Trace"}]
    schema_cases = test_cases if test_cases else one_case
    schema = infer_problem_schema(schema_cases, function_name)
    param_names = [pname for pname, _ in schema["params"]]
    packed = [[(func_args or {}).get(pname) for pname in param_names]]
    stdin_json = json.dumps(packed, ensure_ascii=False)

    instrumented = _instrument_clike_method(code, language, function_name, param_names)
    full_inst = wrap_java_code(instrumented, schema) if language == "java" else wrap_cpp_code(instrumented, schema)
    exec_out = _execute_wrapped_source(
        full_source=full_inst,
        language=language,
        stdin_json=stdin_json,
        provider=provider,
        api_key=api_key,
        custom_base_url=custom_base_url,
    )

    used_fallback = False
    if exec_out.get("compile_error"):
        used_fallback = True
        full_plain = wrap_java_code(code, schema) if language == "java" else wrap_cpp_code(code, schema)
        exec_out = _execute_wrapped_source(
            full_source=full_plain,
            language=language,
            stdin_json=stdin_json,
            provider=provider,
            api_key=api_key,
            custom_base_url=custom_base_url,
        )
        if exec_out.get("compile_error"):
            return {
                "steps": [],
                "final_output": None,
                "stdout": "",
                "error": f"Compile Error ({language.upper()}):\n{exec_out['compile_error']}",
            }

    stdout_txt = exec_out.get("stdout", "")
    stderr_txt = exec_out.get("stderr", "")
    final_output = None
    case_stdout = ""
    case_err = None
    for line in stdout_txt.splitlines():
        idx = line.find("__CP_CASE__")
        if idx != -1:
            try:
                parsed = json.loads(line[idx + len("__CP_CASE__"):])
                final_output = parsed.get("actual")
                case_stdout = parsed.get("stdout", "")
                case_err = parsed.get("error")
            except Exception:
                pass

    prev_raw = dict(func_args or {})
    init_summary = ", ".join(f"{k} = {json.dumps(v)}" for k, v in prev_raw.items()) or "initial arguments"
    steps: list[dict[str, Any]] = [
        {
            "step_number": 0,
            "line_number": 1,
            "code_line": f"{function_name}({', '.join(param_names)})",
            "variables": _serialize_trace_vars(prev_raw),
            "step_explanation": f"Call `{function_name}` with {init_summary}",
            "event": "call",
        }
    ]
    step_no = 1
    remaining_err: list[str] = []
    for err_line in stderr_txt.splitlines():
        t_idx = err_line.find("__CP_TRACE__")
        if t_idx != -1:
            try:
                ev = json.loads(err_line[t_idx + len("__CP_TRACE__"):])
                cur_raw = ev.get("vars") or {}
                code_txt = str(ev.get("code") or "")
                steps.append({
                    "step_number": step_no,
                    "line_number": int(ev.get("line") or 1),
                    "code_line": code_txt,
                    "variables": _serialize_trace_vars(cur_raw),
                    "step_explanation": _format_trace_diff(prev_raw, cur_raw, code_txt),
                    "event": "line",
                })
                prev_raw = cur_raw
                step_no += 1
            except Exception:
                pass
        elif err_line.strip():
            remaining_err.append(err_line)

    if case_err:
        steps.append({
            "step_number": step_no,
            "line_number": steps[-1]["line_number"],
            "code_line": str(case_err)[:120],
            "variables": steps[-1]["variables"] or {},
            "step_explanation": f"Error: {case_err}",
            "event": "exception",
        })
    else:
        last_vars = dict(steps[-1]["variables"] or {})
        last_vars["__return__"] = _serialize_trace_val(final_output)
        steps.append({
            "step_number": step_no,
            "line_number": steps[-1]["line_number"],
            "code_line": f"return {json.dumps(final_output)}",
            "variables": last_vars,
            "step_explanation": (
                f"Returned {json.dumps(final_output)} ({language.upper()} summary)"
                if used_fallback
                else f"Returned {json.dumps(final_output)}"
            ),
            "event": "return",
        })

    combined_err = case_err or ("\n".join(remaining_err).strip() if not steps else None)
    return {
        "steps": steps,
        "final_output": final_output,
        "stdout": case_stdout,
        "error": combined_err,
    }
