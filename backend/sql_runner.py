"""
backend/sql_runner.py — In-memory SQLite execution engine with multi-dialect UDFs & preprocessor
Supports all 9 core SQL function categories (Aggregate, Window, String, Math, Date/Time, Conditional, Casting, JSON/Array, Security/Metadata).
"""
from __future__ import annotations

import base64
import calendar
from datetime import date, datetime, timedelta, timezone
import hashlib
import json
import math
import random
import re
import sqlite3
import time
import uuid
from typing import Any

from sql_schema import SCHEMA_SQL, SEED_DATA_SQL


# ---------------------------------------------------------------------------
# Custom Aggregate Classes
# ---------------------------------------------------------------------------

class _ListAggAggregate:
    def __init__(self):
        self.items: list[str] = []

    def step(self, val: Any, sep: str = ","):
        if val is not None:
            self.items.append((str(val), sep if sep is not None else ","))

    def finalize(self):
        if not self.items:
            return None
        sep = self.items[0][1]
        return sep.join(v for v, _ in self.items)


class _JsonArrayAggregate:
    def __init__(self):
        self.items: list[Any] = []

    def step(self, val: Any):
        self.items.append(val)

    def finalize(self):
        return json.dumps(self.items)


class _NumericStatsAggregate:
    def __init__(self):
        self.vals: list[float] = []

    def step(self, val: Any):
        if val is not None:
            try:
                self.vals.append(float(val))
            except (TypeError, ValueError):
                pass


class _StdDevAggregate(_NumericStatsAggregate):
    def finalize(self):
        n = len(self.vals)
        if n < 2:
            return 0.0 if n == 1 else None
        mean = sum(self.vals) / n
        var = sum((x - mean) ** 2 for x in self.vals) / (n - 1)
        return round(math.sqrt(var), 4)


class _VarianceAggregate(_NumericStatsAggregate):
    def finalize(self):
        n = len(self.vals)
        if n < 2:
            return 0.0 if n == 1 else None
        mean = sum(self.vals) / n
        var = sum((x - mean) ** 2 for x in self.vals) / (n - 1)
        return round(var, 4)


class _MedianAggregate(_NumericStatsAggregate):
    def finalize(self):
        n = len(self.vals)
        if n == 0:
            return None
        s = sorted(self.vals)
        mid = n // 2
        if n % 2 == 1:
            return round(s[mid], 4)
        return round((s[mid - 1] + s[mid]) / 2.0, 4)


class _PercentileContAggregate:
    def __init__(self):
        self.vals: list[float] = []
        self.p: float = 0.5

    def step(self, val: Any, p: Any = 0.5):
        if p is not None:
            self.p = max(0.0, min(1.0, float(p)))
        if val is not None:
            try:
                self.vals.append(float(val))
            except (TypeError, ValueError):
                pass

    def finalize(self):
        n = len(self.vals)
        if n == 0:
            return None
        if n == 1:
            return round(self.vals[0], 4)
        s = sorted(self.vals)
        pos = self.p * (n - 1)
        lo = int(math.floor(pos))
        hi = int(math.ceil(pos))
        if lo == hi:
            return round(s[lo], 4)
        frac = pos - lo
        return round(s[lo] + frac * (s[hi] - s[lo]), 4)


class _PercentileDiscAggregate:
    def __init__(self):
        self.vals: list[float] = []
        self.p: float = 0.5

    def step(self, val: Any, p: Any = 0.5):
        if p is not None:
            self.p = max(0.0, min(1.0, float(p)))
        if val is not None:
            try:
                self.vals.append(float(val))
            except (TypeError, ValueError):
                pass

    def finalize(self):
        n = len(self.vals)
        if n == 0:
            return None
        s = sorted(self.vals)
        if self.p == 0:
            return round(s[0], 4)
        idx = max(0, min(n - 1, int(math.ceil(self.p * n)) - 1))
        return round(s[idx], 4)


# ---------------------------------------------------------------------------
# Date/Time & Parsing Helpers
# ---------------------------------------------------------------------------

def _parse_dt(val: Any) -> datetime | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val
    if isinstance(val, date):
        return datetime(val.year, val.month, val.day)
    s = str(val).strip()
    if not s:
        return None
    for fmt in (
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M:%S.%f",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d",
        "%Y/%m/%d",
        "%d-%m-%Y",
        "%m/%d/%Y",
        "%H:%M:%S",
    ):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return None


def _add_months(dt: datetime, months: int) -> datetime:
    month_idx = dt.month - 1 + months
    year = dt.year + month_idx // 12
    month = month_idx % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return dt.replace(year=year, month=month, day=min(dt.day, last_day))


def _format_dt_str(dt: datetime, had_time: bool = True) -> str:
    if not had_time and dt.hour == 0 and dt.minute == 0 and dt.second == 0:
        return dt.strftime("%Y-%m-%d")
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def _sql_date_part(part: Any, val: Any) -> int | None:
    dt = _parse_dt(val)
    if dt is None or part is None:
        return None
    p = str(part).strip().lower().strip("'\"")
    if p in ("year", "yyyy", "yy"):
        return dt.year
    if p in ("month", "mm", "m"):
        return dt.month
    if p in ("day", "dd", "d"):
        return dt.day
    if p in ("hour", "hh"):
        return dt.hour
    if p in ("minute", "mi", "n"):
        return dt.minute
    if p in ("second", "ss", "s"):
        return dt.second
    if p in ("dayofweek", "dow", "weekday", "dw"):
        # ISO / MySQL friendly 1=Sunday..7=Saturday (standard DAYOFWEEK)
        return ((dt.weekday() + 1) % 7) + 1
    if p in ("dayofyear", "doy", "dy"):
        return dt.timetuple().tm_yday
    if p in ("week", "wk", "ww"):
        return int(dt.strftime("%W"))
    if p in ("quarter", "qq", "q"):
        return ((dt.month - 1) // 3) + 1
    return None


def _sql_date_add(dt_val: Any, amount: Any, unit: Any = "day") -> str | None:
    dt = _parse_dt(dt_val)
    if dt is None or amount is None:
        return None
    n = int(amount)
    u = str(unit or "day").strip().lower().rstrip("s")
    had_time = ":" in str(dt_val)
    if u in ("day", "dd", "d"):
        res = dt + timedelta(days=n)
    elif u in ("week", "wk", "ww"):
        res = dt + timedelta(weeks=n)
    elif u in ("month", "mm", "m"):
        res = _add_months(dt, n)
    elif u in ("quarter", "qq", "q"):
        res = _add_months(dt, n * 3)
    elif u in ("year", "yyyy", "yy"):
        res = _add_months(dt, n * 12)
    elif u in ("hour", "hh"):
        res = dt + timedelta(hours=n)
        had_time = True
    elif u in ("minute", "mi"):
        res = dt + timedelta(minutes=n)
        had_time = True
    elif u in ("second", "ss"):
        res = dt + timedelta(seconds=n)
        had_time = True
    else:
        res = dt + timedelta(days=n)
    return _format_dt_str(res, had_time=had_time)


def _sql_date_diff(*args) -> int | None:
    # Supports both DATEDIFF(d1, d2) -> (d1 - d2).days AND DATEDIFF(unit, d1, d2) / DATE_DIFF(unit, d1, d2)
    if len(args) == 2:
        dt1, dt2 = _parse_dt(args[0]), _parse_dt(args[1])
        if dt1 is None or dt2 is None:
            return None
        return (dt1.date() - dt2.date()).days
    if len(args) == 3:
        unit = str(args[0] or "day").strip().lower().rstrip("s")
        dt1, dt2 = _parse_dt(args[1]), _parse_dt(args[2])
        if dt1 is None or dt2 is None:
            return None
        # Note: MSSQL/MySQL TIMESTAMPDIFF(unit, start, end) => end - start if start < end,
        # while BigQuery DATE_DIFF(end, start, part). Here make positive diff clear: abs or end-start?
        # Wait: standard TIMESTAMPDIFF(unit, d1, d2) = d2 - d1; SQL Server DATEDIFF(unit, start, end) = end - start.
        delta = dt2 - dt1
        if unit in ("second", "ss"):
            return int(delta.total_seconds())
        if unit in ("minute", "mi"):
            return int(delta.total_seconds() // 60)
        if unit in ("hour", "hh"):
            return int(delta.total_seconds() // 3600)
        if unit in ("day", "dd", "d"):
            return (dt2.date() - dt1.date()).days
        if unit in ("month", "mm"):
            return (dt2.year - dt1.year) * 12 + (dt2.month - dt1.month)
        if unit in ("year", "yyyy", "yy"):
            return dt2.year - dt1.year
        return (dt2.date() - dt1.date()).days
    return None


def _sql_age(dt1_val: Any, dt2_val: Any = None, session_now: str = "") -> str | None:
    dt1 = _parse_dt(dt1_val)
    if dt1 is None:
        return None
    if dt2_val is None:
        dt2 = _parse_dt(session_now) or datetime.now(timezone.utc)
        older, newer = dt1, dt2
    else:
        dt2 = _parse_dt(dt2_val)
        if dt2 is None:
            return None
        older, newer = dt2, dt1
    years = newer.year - older.year
    months = newer.month - older.month
    days = newer.day - older.day
    if days < 0:
        months -= 1
        prev_month = newer.month - 1 or 12
        prev_year = newer.year if newer.month > 1 else newer.year - 1
        days += calendar.monthrange(prev_year, prev_month)[1]
    if months < 0:
        years -= 1
        months += 12
    return f"{years} years {months} mons {days} days"


def _sql_date_trunc(unit: Any, val: Any) -> str | None:
    dt = _parse_dt(val)
    if dt is None or unit is None:
        return None
    u = str(unit).strip().lower().rstrip("s")
    if u == "year":
        return dt.strftime("%Y-01-01")
    if u == "quarter":
        q_month = ((dt.month - 1) // 3) * 3 + 1
        return f"{dt.year:04d}-{q_month:02d}-01"
    if u == "month":
        return dt.strftime("%Y-%m-01")
    if u == "week":
        monday = dt - timedelta(days=dt.weekday())
        return monday.strftime("%Y-%m-%d")
    if u == "day":
        return dt.strftime("%Y-%m-%d")
    if u == "hour":
        return dt.strftime("%Y-%m-%d %H:00:00")
    if u == "minute":
        return dt.strftime("%Y-%m-%d %H:%M:00")
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def _sql_fmt_to_strptime(fmt: str) -> str:
    # Supports common MySQL (%Y) and PostgreSQL/Oracle (YYYY-MM-DD) patterns
    if "%" in fmt:
        return fmt
    mapping = [
        ("YYYY", "%Y"),
        ("YY", "%y"),
        ("MM", "%m"),
        ("Mon", "%b"),
        ("MONTH", "%B"),
        ("DD", "%d"),
        ("HH24", "%H"),
        ("HH", "%H"),
        ("MI", "%M"),
        ("SS", "%S"),
    ]
    res = fmt
    for k, v in mapping:
        res = res.replace(k, v)
    return res


def _sql_safe_cast(val: Any, target_type: str) -> Any:
    if val is None:
        return None
    t = (target_type or "").strip().upper()
    s = str(val).strip()
    try:
        if any(k in t for k in ("INT", "BIGINT", "SMALLINT", "NUMBER")):
            if "FLOAT" in t or "REAL" in t or "DEC" in t or "NUM" in t:
                return float(s.replace("$", "").replace(",", ""))
            return int(float(s.replace("$", "").replace(",", "")))
        if any(k in t for k in ("REAL", "FLOAT", "DOUBLE", "DECIMAL", "NUMERIC")):
            return float(s.replace("$", "").replace(",", ""))
        if any(k in t for k in ("CHAR", "TEXT", "VARCHAR", "STRING")):
            return str(val)
        if "DATE" in t and "TIME" not in t:
            dt = _parse_dt(s)
            return dt.strftime("%Y-%m-%d") if dt else None
        if "TIME" in t:
            dt = _parse_dt(s)
            return dt.strftime("%Y-%m-%d %H:%M:%S") if dt else None
        if "BOOL" in t:
            if s.lower() in ("true", "1", "yes", "t"):
                return 1
            if s.lower() in ("false", "0", "no", "f"):
                return 0
            return None
        return val
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Custom Function Registration on Connection
# ---------------------------------------------------------------------------

def register_custom_functions(conn: sqlite3.Connection, session_now: str) -> None:
    """Register all cross-dialect SQL functions from all 9 curriculum categories."""

    # 1. Aggregate Functions
    conn.create_aggregate("LISTAGG", 2, _ListAggAggregate)
    conn.create_aggregate("ARRAY_AGG", 1, _JsonArrayAggregate)
    conn.create_aggregate("JSON_AGG", 1, _JsonArrayAggregate)
    conn.create_aggregate("STDDEV", 1, _StdDevAggregate)
    conn.create_aggregate("STDEV", 1, _StdDevAggregate)
    conn.create_aggregate("VARIANCE", 1, _VarianceAggregate)
    conn.create_aggregate("VAR", 1, _VarianceAggregate)
    conn.create_aggregate("MEDIAN", 1, _MedianAggregate)
    conn.create_aggregate("PERCENTILE_CONT_CALC", 2, _PercentileContAggregate)
    conn.create_aggregate("PERCENTILE_DISC_CALC", 2, _PercentileDiscAggregate)

    # 3. String Functions
    conn.create_function("UCASE", 1, lambda s: str(s).upper() if s is not None else None)
    conn.create_function("LCASE", 1, lambda s: str(s).lower() if s is not None else None)
    conn.create_function("INITCAP", 1, lambda s: str(s).title() if s is not None else None)
    def _safe_int(x: Any, default: int | None = None) -> int | None:
        if x is None:
            return default
        try:
            return int(x)
        except (TypeError, ValueError):
            return default

    def _safe_float(x: Any) -> float | None:
        if x is None:
            return None
        try:
            return float(x)
        except (TypeError, ValueError):
            return None

    conn.create_function(
        "LPAD",
        2,
        lambda s, n: str(s).rjust(min(10000, max(0, _safe_int(n, 0) or 0)), " ") if (s is not None and _safe_int(n) is not None) else None,
    )
    conn.create_function(
        "LPAD",
        3,
        lambda s, n, p: str(s).rjust(min(10000, max(0, _safe_int(n, 0) or 0)), str(p or " ")[0]) if (s is not None and _safe_int(n) is not None) else None,
    )
    conn.create_function(
        "RPAD",
        2,
        lambda s, n: str(s).ljust(min(10000, max(0, _safe_int(n, 0) or 0)), " ") if (s is not None and _safe_int(n) is not None) else None,
    )
    conn.create_function(
        "RPAD",
        3,
        lambda s, n, p: str(s).ljust(min(10000, max(0, _safe_int(n, 0) or 0)), str(p or " ")[0]) if (s is not None and _safe_int(n) is not None) else None,
    )
    conn.create_function(
        "STR_LEFT",
        2,
        lambda s, n: str(s)[:max(0, _safe_int(n, 0) or 0)] if (s is not None and _safe_int(n) is not None) else None,
    )
    conn.create_function(
        "STR_RIGHT",
        2,
        lambda s, n: (str(s)[-_safe_int(n, 0):] if (_safe_int(n, 0) or 0) > 0 else "") if (s is not None and _safe_int(n) is not None) else None,
    )

    def _split_part(s: Any, delim: Any, idx: Any) -> str | None:
        if s is None or delim is None or idx is None:
            return None
        parts = str(s).split(str(delim))
        pos = int(idx)
        if 1 <= pos <= len(parts):
            return parts[pos - 1]
        if pos < 0 and abs(pos) <= len(parts):
            return parts[pos]
        return ""

    conn.create_function("SPLIT_PART", 3, _split_part)
    conn.create_function("LEN", 1, lambda s: len(str(s)) if s is not None else None)
    conn.create_function("CHAR_LENGTH", 1, lambda s: len(str(s)) if s is not None else None)
    conn.create_function("STRPOS", 2, lambda s, sub: (str(s).find(str(sub)) + 1) if (s is not None and sub is not None) else None)
    conn.create_function("CHARINDEX", 2, lambda sub, s: (str(s).find(str(sub)) + 1) if (s is not None and sub is not None) else None)
    def _charindex3(sub: Any, s: Any, start: Any) -> int | None:
        st = _safe_int(start)
        if s is None or sub is None or st is None:
            return None
        return str(s).find(str(sub), max(0, st - 1)) + 1

    conn.create_function("CHARINDEX", 3, _charindex3)

    def _compile_user_regex(pat: Any) -> re.Pattern[str]:
        p_str = str(pat)[:120]
        if re.search(r"\([^)]*[+*][^)]*\)[+*?{]", p_str):
            raise ValueError("Unsafe nested quantifier regex pattern is blocked.")
        try:
            return re.compile(p_str)
        except re.error as err:
            raise ValueError(f"Invalid regular expression: {err}")

    def _safe_regex_replace(s: Any, pat: Any, repl: Any) -> str | None:
        if s is None or pat is None or repl is None:
            return None
        rx = _compile_user_regex(pat)
        return rx.sub(str(repl)[:2000], str(s)[:20000])

    def _safe_regex_match(s: Any, pat: Any) -> int:
        if s is None or pat is None:
            return 0
        rx = _compile_user_regex(pat)
        return 1 if rx.search(str(s)[:20000]) else 0

    conn.create_function("REGEXP_REPLACE", 3, _safe_regex_replace)
    conn.create_function("REGEXP_MATCH", 2, _safe_regex_match)

    def _regexp_substr(s: Any, pat: Any) -> str | None:
        if s is None or pat is None:
            return None
        rx = _compile_user_regex(pat)
        m = rx.search(str(s)[:20000])
        return m.group(0) if m else None

    conn.create_function("REGEXP_SUBSTR", 2, _regexp_substr)
    conn.create_function("REVERSE", 1, lambda s: str(s)[::-1] if s is not None else None)
    conn.create_function("REPEAT", 2, lambda s, n: str(s) * min(10000, max(0, _safe_int(n, 0) or 0)) if (s is not None and _safe_int(n) is not None) else None)
    conn.create_function("REPLICATE", 2, lambda s, n: str(s) * min(10000, max(0, _safe_int(n, 0) or 0)) if (s is not None and _safe_int(n) is not None) else None)

    def _translate(s: Any, frm: Any, to: Any) -> str | None:
        if s is None or frm is None or to is None:
            return None
        f_s, t_s = str(frm), str(to)
        table = {}
        for i, ch in enumerate(f_s):
            table[ord(ch)] = t_s[i] if i < len(t_s) else None
        return str(s).translate(table)

    conn.create_function("TRANSLATE", 3, _translate)
    conn.create_function("ASCII", 1, lambda s: ord(str(s)[0]) if (s is not None and len(str(s)) > 0) else None)
    def _safe_chr(n: Any) -> str | None:
        iv = _safe_int(n)
        if iv is None or not (0 <= iv <= 0x10FFFF):
            return None
        return chr(iv)

    conn.create_function("CHR", 1, _safe_chr)

    # 4. Numeric & Mathematical Functions
    def _truncate(x: Any, d: Any = 0) -> float | None:
        xv = _safe_float(x)
        dv = _safe_int(d, 0)
        if xv is None or dv is None or not math.isfinite(xv):
            return None
        try:
            factor = 10.0 ** max(-20, min(20, dv))
            return math.trunc(xv * factor) / factor
        except (OverflowError, ZeroDivisionError):
            return None

    def _safe_cbrt(x: Any) -> float | None:
        xv = _safe_float(x)
        return math.copysign(abs(xv) ** (1 / 3), xv) if xv is not None else None

    def _safe_div(a: Any, b: Any) -> int | None:
        fa, fb = _safe_float(a), _safe_float(b)
        if fa is None or fb is None or fb == 0:
            return None
        return int(fa // fb)

    def _safe_extremum(fn, *args) -> Any:
        vals = [a for a in args if a is not None]
        if not vals:
            return None
        try:
            return fn(vals)
        except TypeError:
            return fn(vals, key=str)

    conn.create_function("TRUNCATE", 1, lambda x: _truncate(x, 0))
    conn.create_function("TRUNCATE", 2, _truncate)
    conn.create_function("CBRT", 1, _safe_cbrt)
    conn.create_function("DIV", 2, _safe_div)
    conn.create_function("RAND", 0, lambda: round(random.random(), 6))
    conn.create_function("RAND", 1, lambda seed: round(random.Random(_safe_int(seed, 0)).random(), 6))
    conn.create_function("GREATEST", -1, lambda *args: _safe_extremum(max, *args))
    conn.create_function("LEAST", -1, lambda *args: _safe_extremum(min, *args))

    # 5. Date & Time Functions
    conn.create_function("NOW", 0, lambda: session_now)
    conn.create_function("GETDATE", 0, lambda: session_now)
    conn.create_function("DATE_PART", 2, _sql_date_part)
    conn.create_function("YEAR", 1, lambda v: _sql_date_part("year", v))
    conn.create_function("MONTH", 1, lambda v: _sql_date_part("month", v))
    conn.create_function("DAY", 1, lambda v: _sql_date_part("day", v))
    conn.create_function("HOUR", 1, lambda v: _sql_date_part("hour", v))
    conn.create_function("MINUTE", 1, lambda v: _sql_date_part("minute", v))
    conn.create_function("SECOND", 1, lambda v: _sql_date_part("second", v))
    conn.create_function("DAYOFWEEK", 1, lambda v: _sql_date_part("dayofweek", v))
    conn.create_function("DAYOFYEAR", 1, lambda v: _sql_date_part("dayofyear", v))
    conn.create_function("WEEK", 1, lambda v: _sql_date_part("week", v))
    conn.create_function("QUARTER", 1, lambda v: _sql_date_part("quarter", v))

    conn.create_function("DATEADD", 3, lambda u, n, d: _sql_date_add(d, n, u))
    conn.create_function("DATE_ADD", 2, lambda d, n: _sql_date_add(d, n, "day"))
    conn.create_function("DATE_ADD", 3, lambda d, n, u: _sql_date_add(d, n, u))
    conn.create_function("DATE_SUB", 2, lambda d, n: _sql_date_add(d, -int(n), "day") if n is not None else None)
    conn.create_function("DATE_SUB", 3, lambda d, n, u: _sql_date_add(d, -int(n), u) if n is not None else None)
    conn.create_function("TIMESTAMPADD", 3, lambda u, n, d: _sql_date_add(d, n, u))
    conn.create_function("DATEDIFF", -1, _sql_date_diff)
    conn.create_function("DATE_DIFF", -1, _sql_date_diff)
    conn.create_function("TIMESTAMPDIFF", 3, lambda u, d1, d2: _sql_date_diff(u, d1, d2))
    conn.create_function("AGE", 1, lambda d1: _sql_age(d1, None, session_now))
    conn.create_function("AGE", 2, lambda d1, d2: _sql_age(d1, d2, session_now))
    def _safe_makedate(y: Any, doy: Any) -> str | None:
        yi, di = _safe_int(y), _safe_int(doy)
        if yi is None or di is None or not (1 <= yi <= 9999):
            return None
        try:
            return (datetime(yi, 1, 1) + timedelta(days=di - 1)).strftime("%Y-%m-%d")
        except (ValueError, OverflowError):
            return None

    def _safe_maketime(h: Any, m: Any, s: Any) -> str | None:
        hi, mi, si = _safe_int(h), _safe_int(m), _safe_int(s)
        if hi is None or mi is None or si is None:
            return None
        return f"{hi:02d}:{mi:02d}:{si:02d}"

    def _safe_strptime(s: Any, fmt: Any, out_fmt: str) -> str | None:
        if s is None or fmt is None:
            return None
        try:
            return datetime.strptime(str(s).strip(), _sql_fmt_to_strptime(str(fmt))).strftime(out_fmt)
        except ValueError:
            return None

    conn.create_function("DATE_TRUNC", 2, _sql_date_trunc)
    conn.create_function("MAKEDATE", 2, _safe_makedate)
    conn.create_function("MAKETIME", 3, _safe_maketime)
    conn.create_function(
        "LAST_DAY",
        1,
        lambda v: (lambda dt: f"{dt.year:04d}-{dt.month:02d}-{calendar.monthrange(dt.year, dt.month)[1]:02d}")(_parse_dt(v))
        if _parse_dt(v)
        else None,
    )
    conn.create_function(
        "EOMONTH",
        1,
        lambda v: (lambda dt: f"{dt.year:04d}-{dt.month:02d}-{calendar.monthrange(dt.year, dt.month)[1]:02d}")(_parse_dt(v))
        if _parse_dt(v)
        else None,
    )
    conn.create_function(
        "EOMONTH",
        2,
        lambda v, off: (lambda dt: (lambda shifted: f"{shifted.year:04d}-{shifted.month:02d}-{calendar.monthrange(shifted.year, shifted.month)[1]:02d}")(_add_months(dt, _safe_int(off, 0) or 0)))(_parse_dt(v))
        if (_parse_dt(v) and _safe_int(off) is not None)
        else None,
    )
    conn.create_function("TO_DATE", 2, lambda s, fmt: _safe_strptime(s, fmt, "%Y-%m-%d"))
    conn.create_function("STR_TO_DATE", 2, lambda s, fmt: _safe_strptime(s, fmt, "%Y-%m-%d %H:%M:%S"))
    conn.create_function("TO_TIMESTAMP", 2, lambda s, fmt: _safe_strptime(s, fmt, "%Y-%m-%d %H:%M:%S"))
    conn.create_function(
        "DATE_FORMAT",
        2,
        lambda v, fmt: _parse_dt(v).strftime(_sql_fmt_to_strptime(str(fmt))) if (_parse_dt(v) and fmt is not None) else None,
    )

    # 6. Conditional & NULL-Handling (plus DECODE handling both Oracle conditional & Security Base64/Hex decode)
    # ISNULL is handled in preprocessor (LEFT/RIGHT/IF/ISNULL avoid SQLite reserved syntax)
    conn.create_function("NVL", 2, lambda a, b: b if a is None else a)
    conn.create_function("NVL2", 3, lambda a, b, c: c if a is None else b)
    conn.create_function("ZEROIFNULL", 1, lambda x: 0 if x is None else x)
    conn.create_function("NULLIFZERO", 1, lambda x: None if x == 0 else x)

    def _decode_dual(*args) -> Any:
        if len(args) == 2 and isinstance(args[1], str) and args[1].lower() in ("base64", "hex"):
            raw, fmt = args
            if raw is None:
                return None
            if fmt.lower() == "base64":
                try:
                    return base64.b64decode(str(raw).encode("utf-8"), validate=True).decode("utf-8", errors="replace")
                except Exception:
                    return None
            if fmt.lower() == "hex":
                try:
                    return bytes.fromhex(str(raw)).decode("utf-8", errors="replace")
                except ValueError:
                    return None
        # Oracle DECODE(expr, k1, v1, ..., [default])
        if len(args) < 3:
            return None
        expr = args[0]
        i = 1
        while i + 1 < len(args):
            if expr == args[i]:
                return args[i + 1]
            i += 2
        return args[-1] if len(args) % 2 == 0 else None

    conn.create_function("DECODE", -1, _decode_dual)

    # 7. Type Conversion & Formatting
    conn.create_function("SAFE_CAST", 2, _sql_safe_cast)
    conn.create_function(
        "CONVERT",
        2,
        lambda a, b: _sql_safe_cast(b, str(a)) if any(k in str(a).upper() for k in ("INT", "CHAR", "TEXT", "FLOAT", "REAL", "DATE", "DEC")) else _sql_safe_cast(a, str(b)),
    )
    conn.create_function(
        "TRY_CONVERT",
        2,
        lambda a, b: _sql_safe_cast(b, str(a)) if any(k in str(a).upper() for k in ("INT", "CHAR", "TEXT", "FLOAT", "REAL", "DATE", "DEC")) else _sql_safe_cast(a, str(b)),
    )

    def _to_char(val: Any, fmt: Any = None) -> str | None:
        if val is None:
            return None
        if fmt is None:
            return str(val)
        f = str(fmt)
        dt = _parse_dt(val)
        if dt and any(tok in f for tok in ("YYYY", "MM", "DD", "Mon", "%")):
            return dt.strftime(_sql_fmt_to_strptime(f))
        try:
            num = float(val)
            decimals = len(f.split(".")[1]) if "." in f else 0
            formatted = f"{num:,.{decimals}f}" if "," in f else f"{num:.{decimals}f}"
            return f"${formatted}" if "$" in f else formatted
        except Exception:
            return str(val)

    conn.create_function("TO_CHAR", 1, lambda v: _to_char(v, None))
    conn.create_function("TO_CHAR", 2, _to_char)

    def _to_number(val: Any, fmt: Any = None) -> float | None:
        if val is None:
            return None
        s = re.sub(r"[$€£,\s]", "", str(val))
        try:
            return float(s)
        except ValueError:
            return None

    conn.create_function("TO_NUMBER", 1, lambda v: _to_number(v, None))
    conn.create_function("TO_NUMBER", 2, _to_number)
    conn.create_function("SQL_PARSE", 2, lambda v, t: _sql_safe_cast(v, str(t)))
    conn.create_function("SQL_TRY_PARSE", 2, lambda v, t: _sql_safe_cast(v, str(t)))

    # 8. JSON & Array Functions
    conn.create_function("TO_JSON", 1, lambda v: json.dumps(v) if v is not None else "null")
    conn.create_function(
        "JSON_BUILD_OBJECT",
        -1,
        lambda *args: json.dumps({str(args[i]): args[i + 1] for i in range(0, len(args) - 1, 2)}),
    )

    def _json_path_get(doc: Any, path: str) -> tuple[bool, Any]:
        if doc is None or not path:
            return False, None
        try:
            data = json.loads(doc) if isinstance(doc, str) else doc
        except Exception:
            return False, None
        clean = str(path).lstrip("$")
        if not clean:
            return True, data
        curr = data
        for seg in re.findall(r"\.([a-zA-Z0-9_]+)|\[(\d+)\]", clean):
            key, idx = seg
            if key:
                if isinstance(curr, dict) and key in curr:
                    curr = curr[key]
                else:
                    return False, None
            elif idx:
                i = int(idx)
                if isinstance(curr, list) and 0 <= i < len(curr):
                    curr = curr[i]
                else:
                    return False, None
        return True, curr

    def _json_value(doc: Any, path: Any) -> Any:
        ok, val = _json_path_get(doc, str(path))
        if not ok or isinstance(val, (dict, list)):
            return None
        return val

    def _json_query(doc: Any, path: Any) -> str | None:
        ok, val = _json_path_get(doc, str(path))
        if not ok or not isinstance(val, (dict, list)):
            return None
        return json.dumps(val)

    conn.create_function("JSON_VALUE", 2, _json_value)
    conn.create_function("JSON_QUERY", 2, _json_query)
    conn.create_function("JSON_EXISTS", 2, lambda d, p: 1 if _json_path_get(d, str(p))[0] else 0)

    def _json_merge(d1: Any, d2: Any) -> str | None:
        try:
            o1 = json.loads(d1) if isinstance(d1, str) else (d1 or {})
            o2 = json.loads(d2) if isinstance(d2, str) else (d2 or {})
            if isinstance(o1, dict) and isinstance(o2, dict):
                merged = {**o1, **o2}
                return json.dumps(merged)
            return json.dumps(o2)
        except Exception:
            return None

    conn.create_function("JSON_MERGE", 2, _json_merge)

    def _array_len(arr: Any, dim: Any = 1) -> int | None:
        if arr is None:
            return None
        try:
            parsed = json.loads(arr) if isinstance(arr, str) else arr
            return len(parsed) if isinstance(parsed, list) else None
        except Exception:
            return None

    def _array_append(arr: Any, elem: Any) -> str | None:
        try:
            parsed = json.loads(arr) if isinstance(arr, str) else list(arr or [])
            if isinstance(parsed, list):
                parsed.append(elem)
                return json.dumps(parsed)
        except Exception:
            pass
        return None

    def _array_remove(arr: Any, elem: Any) -> str | None:
        try:
            parsed = json.loads(arr) if isinstance(arr, str) else list(arr or [])
            if isinstance(parsed, list):
                return json.dumps([x for x in parsed if x != elem])
        except Exception:
            pass
        return None

    def _array_contains(arr: Any, elem: Any) -> int:
        try:
            parsed = json.loads(arr) if isinstance(arr, str) else list(arr or [])
            return 1 if isinstance(parsed, list) and elem in parsed else 0
        except Exception:
            return 0

    conn.create_function("ARRAY_LENGTH", 1, lambda a: _array_len(a, 1))
    conn.create_function("ARRAY_LENGTH", 2, _array_len)
    conn.create_function("ARRAY_APPEND", 2, _array_append)
    conn.create_function("ARRAY_REMOVE", 2, _array_remove)
    conn.create_function("ARRAY_CONTAINS", 2, _array_contains)

    # 9. System, Metadata & Security Functions
    conn.create_function("CURRENT_USER", 0, lambda: "oa_forge_student@localhost")
    conn.create_function("SESSION_USER", 0, lambda: "oa_forge_session")
    conn.create_function("SYSTEM_USER", 0, lambda: "system_admin")
    conn.create_function("DATABASE", 0, lambda: "CodePulse_PracticeDB")
    conn.create_function("CURRENT_DATABASE", 0, lambda: "CodePulse_PracticeDB")
    conn.create_function("SCHEMA", 0, lambda: "public")
    conn.create_function("CURRENT_SCHEMA", 0, lambda: "public")
    conn.create_function("VERSION", 0, lambda: f"CodePulse SQL Engine (SQLite {sqlite3.sqlite_version})")
    conn.create_function("UUID", 0, lambda: str(uuid.uuid4()))
    conn.create_function("NEWID", 0, lambda: str(uuid.uuid4()).upper())
    conn.create_function("GEN_RANDOM_UUID", 0, lambda: str(uuid.uuid4()))
    conn.create_function("MD5", 1, lambda s: hashlib.md5(str(s).encode("utf-8")).hexdigest() if s is not None else None)
    conn.create_function("SHA1", 1, lambda s: hashlib.sha1(str(s).encode("utf-8")).hexdigest() if s is not None else None)
    conn.create_function("SHA256", 1, lambda s: hashlib.sha256(str(s).encode("utf-8")).hexdigest() if s is not None else None)

    def _sha2(s: Any, bits: Any = 256) -> str | None:
        if s is None:
            return None
        b = str(s).encode("utf-8")
        if int(bits or 256) == 512:
            return hashlib.sha512(b).hexdigest()
        return hashlib.sha256(b).hexdigest()

    conn.create_function("SHA2", 2, _sha2)

    def _encode(s: Any, fmt: Any) -> str | None:
        if s is None:
            return None
        f = str(fmt or "base64").lower()
        b = str(s).encode("utf-8")
        if f == "base64":
            return base64.b64encode(b).decode("utf-8")
        if f == "hex":
            return b.hex()
        return str(s)

    conn.create_function("ENCODE", 2, _encode)

    def _hashbytes(algo: Any, s: Any) -> str | None:
        if s is None or algo is None:
            return None
        a = str(algo).upper().replace("-", "").replace("_", "")
        b = str(s).encode("utf-8")
        if a == "MD5":
            return hashlib.md5(b).hexdigest().upper()
        if a == "SHA1":
            return hashlib.sha1(b).hexdigest().upper()
        if a in ("SHA2256", "SHA256"):
            return hashlib.sha256(b).hexdigest().upper()
        if a in ("SHA2512", "SHA512"):
            return hashlib.sha512(b).hexdigest().upper()
        return hashlib.sha256(b).hexdigest().upper()

    conn.create_function("HASHBYTES", 2, _hashbytes)


# ---------------------------------------------------------------------------
# Quote & Paren-Aware SQL Dialect Preprocessor
# ---------------------------------------------------------------------------

def _split_top_level_keyword(inner: str, keyword: str) -> tuple[str, str] | None:
    """Split `inner` on a top-level keyword (outside quotes & nested parens)."""
    i = 0
    n = len(inner)
    depth = 0
    kw_len = len(keyword)
    while i < n:
        ch = inner[i]
        if ch == "'":
            i += 1
            while i < n:
                if inner[i] == "'":
                    if i + 1 < n and inner[i + 1] == "'":
                        i += 2
                    else:
                        i += 1
                        break
                else:
                    i += 1
            continue
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif depth == 0 and inner[i:i + kw_len].upper() == keyword.upper():
            before_ok = i == 0 or not (inner[i - 1].isalnum() or inner[i - 1] == "_")
            after_ok = (i + kw_len >= n) or not (inner[i + kw_len].isalnum() or inner[i + kw_len] == "_")
            if before_ok and after_ok:
                return inner[:i].strip(), inner[i + kw_len:].strip()
        i += 1
    return None


def _rewrite_func_calls(sql: str, func_name: str, transformer) -> str:
    """Find `func_name(<balanced_args>)` outside string literals and transform its args."""
    out: list[str] = []
    i = 0
    n = len(sql)
    target_upper = func_name.upper()
    tlen = len(target_upper)

    while i < n:
        ch = sql[i]
        if ch == "'":
            start = i
            i += 1
            while i < n:
                if sql[i] == "'":
                    if i + 1 < n and sql[i + 1] == "'":
                        i += 2
                    else:
                        i += 1
                        break
                else:
                    i += 1
            out.append(sql[start:i])
            continue

        if (
            sql[i:i + tlen].upper() == target_upper
            and (i == 0 or not (sql[i - 1].isalnum() or sql[i - 1] == "_"))
        ):
            j = i + tlen
            while j < n and sql[j].isspace():
                j += 1
            if j < n and sql[j] == "(":
                depth = 1
                k = j + 1
                while k < n and depth > 0:
                    if sql[k] == "'":
                        k += 1
                        while k < n:
                            if sql[k] == "'":
                                if k + 1 < n and sql[k + 1] == "'":
                                    k += 2
                                else:
                                    k += 1
                                    break
                            else:
                                k += 1
                        continue
                    if sql[k] == "(":
                        depth += 1
                    elif sql[k] == ")":
                        depth -= 1
                    k += 1
                inner = sql[j + 1:k - 1]
                # Recursively transform inner first
                inner_transformed = _rewrite_func_calls(inner, func_name, transformer)
                out.append(transformer(inner_transformed))
                i = k
                continue

        out.append(ch)
        i += 1
    return "".join(out)


def _find_matching_paren(sql: str, open_idx: int) -> int:
    """Return index of matching ')' for '(' at open_idx, respecting single-quoted strings."""
    if open_idx < 0 or open_idx >= len(sql) or sql[open_idx] != "(":
        return -1
    depth = 1
    k = open_idx + 1
    n = len(sql)
    while k < n and depth > 0:
        if sql[k] == "'":
            k += 1
            while k < n:
                if sql[k] == "'":
                    if k + 1 < n and sql[k + 1] == "'":
                        k += 2
                    else:
                        k += 1
                        break
                else:
                    k += 1
            continue
        if sql[k] == "(":
            depth += 1
        elif sql[k] == ")":
            depth -= 1
            if depth == 0:
                return k
        k += 1
    return -1


def _transform_outside_quotes(sql: str, fn) -> str:
    tokens = re.split(r"('(?:''|[^'])*')", sql)
    for i in range(0, len(tokens), 2):
        tokens[i] = fn(tokens[i])
    return "".join(tokens)


def _strip_sql_comments(sql_txt: str) -> str:
    """Strip `-- ...` and `/* ... */` comments outside single-quoted literals cleanly."""
    out: list[str] = []
    i = 0
    n = len(sql_txt)
    while i < n:
        ch = sql_txt[i]
        if ch == "'":
            start = i
            i += 1
            while i < n:
                if sql_txt[i] == "'":
                    if i + 1 < n and sql_txt[i + 1] == "'":
                        i += 2
                    else:
                        i += 1
                        break
                else:
                    i += 1
            out.append(sql_txt[start:i])
            continue
        if ch == "-" and i + 1 < n and sql_txt[i + 1] == "-":
            i += 2
            while i < n and sql_txt[i] != "\n":
                i += 1
            out.append(" ")
            continue
        if ch == "/" and i + 1 < n and sql_txt[i + 1] == "*":
            i += 2
            while i + 1 < n and not (sql_txt[i] == "*" and sql_txt[i + 1] == "/"):
                i += 1
            i = min(n, i + 2)
            out.append(" ")
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def preprocess_sql(sql: str) -> str:
    sql = _strip_sql_comments(sql or "")
    # 1. Special syntax function rewrites (quote & nested-paren safe)
    def _extract_xform(inner: str) -> str:
        split = _split_top_level_keyword(inner, "FROM")
        if split:
            part, expr = split
            part_clean = part.strip().strip("'\"")
            return f"DATE_PART('{part_clean}', {expr})"
        return f"DATE_PART({inner})"

    def _position_xform(inner: str) -> str:
        split = _split_top_level_keyword(inner, "IN")
        if split:
            sub, expr = split
            return f"INSTR({expr}, {sub})"
        return f"INSTR({inner})"

    def _as_type_xform(target_fn: str):
        def _inner(inner: str) -> str:
            split = _split_top_level_keyword(inner, "AS")
            if split:
                expr, t = split
                t_clean = t.strip().strip("'\"")
                return f"{target_fn}({expr}, '{t_clean}')"
            return f"{target_fn}({inner})"
        return _inner

    def _convert_xform(target_fn: str):
        def _inner(inner: str) -> str:
            # Split top-level comma
            parts = _split_top_level_keyword(inner, ",")
            if not parts:
                # manual comma split outside quotes/parens
                depth = 0
                i = 0
                n = len(inner)
                comma_idx = -1
                while i < n:
                    ch = inner[i]
                    if ch == "'":
                        i += 1
                        while i < n:
                            if inner[i] == "'":
                                if i + 1 < n and inner[i + 1] == "'":
                                    i += 2
                                else:
                                    i += 1
                                    break
                            else:
                                i += 1
                        continue
                    if ch == "(":
                        depth += 1
                    elif ch == ")":
                        depth -= 1
                    elif ch == "," and depth == 0:
                        comma_idx = i
                        break
                    i += 1
                if comma_idx != -1:
                    a = inner[:comma_idx].strip()
                    b = inner[comma_idx + 1:].strip()
                    type_words = ("INT", "INTEGER", "BIGINT", "REAL", "FLOAT", "DECIMAL", "NUMERIC", "CHAR", "VARCHAR", "TEXT", "STRING", "DATE", "DATETIME", "BOOL", "BOOLEAN")
                    if a.upper().split("(")[0].strip() in type_words and not a.startswith("'"):
                        a = f"'{a}'"
                    if b.upper().split("(")[0].strip() in type_words and not b.startswith("'"):
                        b = f"'{b}'"
                    return f"{target_fn}({a}, {b})"
            return f"{target_fn}({inner})"
        return _inner

    res = sql
    res = _rewrite_func_calls(res, "EXTRACT", _extract_xform)
    res = _rewrite_func_calls(res, "POSITION", _position_xform)
    res = _rewrite_func_calls(res, "TRY_CAST", _as_type_xform("SAFE_CAST"))
    res = _rewrite_func_calls(res, "TRY_PARSE", _as_type_xform("SQL_TRY_PARSE"))
    res = _rewrite_func_calls(res, "PARSE", _as_type_xform("SQL_PARSE"))
    res = _rewrite_func_calls(res, "TRY_CONVERT", _convert_xform("TRY_CONVERT"))
    res = _rewrite_func_calls(res, "CONVERT", _convert_xform("CONVERT"))

    def _rewrite_percentile(sql_txt: str, fn_name: str, target_agg: str) -> str:
        pat = re.compile(rf"\b{fn_name}\s*\(", re.IGNORECASE)
        out_parts: list[str] = []
        pos = 0
        while pos < len(sql_txt):
            m = pat.search(sql_txt, pos)
            if not m:
                out_parts.append(sql_txt[pos:])
                break
            out_parts.append(sql_txt[pos:m.start()])
            p_open = m.end() - 1
            p_close = _find_matching_paren(sql_txt, p_open)
            if p_close == -1:
                out_parts.append(sql_txt[m.start():])
                break
            pct_arg = sql_txt[p_open + 1:p_close].strip()
            wg = re.match(r"\s*WITHIN\s+GROUP\s*\(\s*ORDER\s+BY\s+", sql_txt[p_close + 1:], re.IGNORECASE)
            if not wg:
                out_parts.append(sql_txt[m.start():p_close + 1])
                pos = p_close + 1
                continue
            wg_open = p_close + 1 + sql_txt[p_close + 1:].find("(")
            wg_close = _find_matching_paren(sql_txt, wg_open)
            if wg_close == -1:
                out_parts.append(sql_txt[m.start():])
                break
            col_arg = sql_txt[p_close + 1 + wg.end():wg_close].strip()
            out_parts.append(f"{target_agg}({col_arg}, {pct_arg})")
            pos = wg_close + 1
        return "".join(out_parts)

    res = _rewrite_percentile(res, "PERCENTILE_CONT", "PERCENTILE_CONT_CALC")
    res = _rewrite_percentile(res, "PERCENTILE_DISC", "PERCENTILE_DISC_CALC")

    # Quote-safe INTERVAL rewrite (skips quoted string literals)
    def _rewrite_intervals(sql_txt: str) -> str:
        parts = _split_by_quotes(sql_txt)
        out_parts: list[str] = []
        idx = 0
        while idx < len(parts):
            seg, is_q = parts[idx]
            if is_q:
                # Check for `'date' +/- INTERVAL N unit` where literal precedes operator outside quotes
                if idx + 1 < len(parts) and not parts[idx + 1][1]:
                    nxt = parts[idx + 1][0]
                    iv = re.match(r"^\s*([+\-])\s*INTERVAL\s+(-?\d+)\s+([A-Za-z]+)", nxt, re.IGNORECASE)
                    if iv:
                        op_fn = "DATE_ADD" if iv.group(1) == "+" else "DATE_SUB"
                        out_parts.append(f"{op_fn}({seg}, {iv.group(2)}, '{iv.group(3)}')")
                        parts[idx + 1] = (nxt[iv.end():], False)
                        idx += 1
                        continue
                out_parts.append(seg)
            else:
                seg = re.sub(
                    r",\s*INTERVAL\s+(-?\d+)\s+([A-Za-z]+)\s*\)",
                    r", \1, '\2')",
                    seg,
                    flags=re.IGNORECASE,
                )
                seg = re.sub(
                    r"([A-Za-z_][A-Za-z0-9_.]*(?:\s*\([^()]*\))?)\s*\+\s*INTERVAL\s+(-?\d+)\s+([A-Za-z]+)",
                    r"DATE_ADD(\1, \2, '\3')",
                    seg,
                    flags=re.IGNORECASE,
                )
                seg = re.sub(
                    r"([A-Za-z_][A-Za-z0-9_.]*(?:\s*\([^()]*\))?)\s*-\s*INTERVAL\s+(-?\d+)\s+([A-Za-z]+)",
                    r"DATE_SUB(\1, \2, '\3')",
                    seg,
                    flags=re.IGNORECASE,
                )
                out_parts.append(seg)
            idx += 1
        return "".join(out_parts)

    res = _rewrite_intervals(res)

    # 2. Safe token & keyword rewrites outside single-quoted literals
    def _rewrite_segment(seg: str) -> str:
        # LEFT( / RIGHT( / IF( / ISNULL( avoid SQLite reserved keywords
        seg = re.sub(r"\bLEFT\s*\(", "STR_LEFT(", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bRIGHT\s*\(", "STR_RIGHT(", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bIF\s*\(", "IIF(", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bISNULL\s*\(", "IFNULL(", seg, flags=re.IGNORECASE)
        # Table-valued UNNEST(x) / JSON_ARRAY_ELEMENTS(x) -> json_each(x)
        seg = re.sub(r"\b(?:UNNEST|JSON_ARRAY_ELEMENTS)\s*\(", "json_each(", seg, flags=re.IGNORECASE)
        # Zero-arg keywords without parentheses
        seg = re.sub(r"\bCURRENT_USER\b(?!\s*\()", "CURRENT_USER()", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bSESSION_USER\b(?!\s*\()", "SESSION_USER()", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bSYSTEM_USER\b(?!\s*\()", "SYSTEM_USER()", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bSYSDATE\b(?!\s*\()", "NOW()", seg, flags=re.IGNORECASE)
        seg = re.sub(r"\bLOCALTIME\b(?!\s*\()", "NOW()", seg, flags=re.IGNORECASE)
        return seg

    res = _transform_outside_quotes(res, _rewrite_segment)
    return res


def _readonly_sql_authorizer(action: int, arg1: str | None, arg2: str | None, dbname: str | None, source: str | None) -> int:
    """Permit strictly read-only SELECT queries; block ATTACH, DDL, DML, unsafe PRAGMAs, and ZEROBLOB."""
    if action == sqlite3.SQLITE_FUNCTION and (arg2 or "").lower() in ("zeroblob", "randomblob", "load_extension"):
        return sqlite3.SQLITE_DENY
    allowed = {
        sqlite3.SQLITE_SELECT,
        sqlite3.SQLITE_READ,
        sqlite3.SQLITE_FUNCTION,
    }
    if hasattr(sqlite3, "SQLITE_RECURSIVE"):
        allowed.add(sqlite3.SQLITE_RECURSIVE)
    return sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY


# ---------------------------------------------------------------------------
# Public Database & Query Execution API
# ---------------------------------------------------------------------------

def get_initialized_db(session_now: str | None = None, readonly_sandbox: bool = False) -> sqlite3.Connection:
    """Create a fresh in-memory SQLite connection with OmniStore data, UDFs, and optional read-only lock."""
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    now_str = session_now or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    register_custom_functions(conn, now_str)
    cursor = conn.cursor()
    cursor.executescript(SCHEMA_SQL)
    cursor.executescript(SEED_DATA_SQL)
    conn.commit()
    if readonly_sandbox:
        deadline = time.monotonic() + 2.5
        conn.set_progress_handler(lambda: 1 if time.monotonic() > deadline else 0, 50_000)
        conn.execute("PRAGMA query_only = ON;")
        conn.set_authorizer(_readonly_sql_authorizer)
    return conn


def get_sample_tables() -> dict[str, dict[str, Any]]:
    """Return schema column names and sample rows for each table in OmniStore."""
    conn = get_initialized_db()
    cursor = conn.cursor()
    table_names = [
        "customers",
        "products",
        "orders",
        "order_items",
        "deliveries",
        "employees",
        "departments",
        "product_specs",
        "security_audit_logs",
    ]
    result = {}

    for tbl in table_names:
        cursor.execute(f"PRAGMA table_info({tbl})")
        columns = [row[1] for row in cursor.fetchall()]

        cursor.execute(f"SELECT * FROM {tbl} LIMIT 6")
        rows = [list(row) for row in cursor.fetchall()]

        cursor.execute(f"SELECT COUNT(*) FROM {tbl}")
        total_count = cursor.fetchone()[0]

        result[tbl] = {
            "columns": columns,
            "rows": rows,
            "total_rows": total_count,
        }
    conn.close()
    return result


def _split_by_quotes(sql_txt: str) -> list[tuple[str, bool]]:
    parts: list[tuple[str, bool]] = []
    cur: list[str] = []
    in_q = False
    i = 0
    while i < len(sql_txt):
        ch = sql_txt[i]
        if ch == "'":
            if in_q and i + 1 < len(sql_txt) and sql_txt[i + 1] == "'":
                cur.append("''")
                i += 2
                continue
            if in_q:
                cur.append("'")
                parts.append(("".join(cur), True))
                cur = []
                in_q = False
            else:
                if cur:
                    parts.append(("".join(cur), False))
                    cur = []
                cur.append("'")
                in_q = True
        else:
            cur.append(ch)
        i += 1
    if cur:
        parts.append(("".join(cur), in_q))
    return parts


def _json_safe_sql_cell(v: Any) -> Any:
    if isinstance(v, float):
        if math.isfinite(v):
            return v
        if math.isnan(v):
            return "NaN"
        return "Infinity" if v > 0 else "-Infinity"
    if isinstance(v, (bytes, bytearray)):
        return f"<blob {len(v)}B>"
    return v


def _sanitize_sql_rows(rows: list[list[Any]]) -> list[list[Any]]:
    return [[_json_safe_sql_cell(c) for c in row] for row in rows]


def _has_top_level_order_by(sql_txt: str) -> bool:
    """Ignore ORDER BY inside window OVER (...) clauses when checking outer ordering requirement."""
    cleaned = _strip_sql_comments(sql_txt or "")
    cleaned = _transform_outside_quotes(
        cleaned,
        lambda s: re.sub(r"\bOVER\s*\([^()]*\)", " ", s, flags=re.IGNORECASE),
    )
    return _split_top_level_keyword(cleaned, "ORDER") is not None and bool(
        re.search(r"\bORDER\s+BY\b", cleaned, re.IGNORECASE)
    )


def _normalize_cell(v: Any) -> Any:
    if isinstance(v, bool):
        return int(v)
    if isinstance(v, float):
        return round(v, 4) if math.isfinite(v) else _json_safe_sql_cell(v)
    if isinstance(v, int):
        return round(float(v), 4)
    return _json_safe_sql_cell(v)


def _rows_equal(rows_a: list[list[Any]], rows_b: list[list[Any]]) -> bool:
    if len(rows_a) != len(rows_b):
        return False
    for ra, rb in zip(rows_a, rows_b):
        if len(ra) != len(rb):
            return False
        for va, vb in zip(ra, rb):
            if _normalize_cell(va) != _normalize_cell(vb):
                return False
    return True


def run_sql_query(query: str, expected_query: str | None = None) -> dict[str, Any]:
    """
    Safely execute a read-only user query against an isolated OmniStore DB in memory.
    Compares ordered/unordered rows accurately on a separate reference connection.
    """
    session_now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    conn = get_initialized_db(session_now=session_now, readonly_sandbox=True)
    cursor = conn.cursor()

    start_time = time.time()
    user_columns: list[str] = []
    user_rows: list[list[Any]] = []
    error = None
    passed = False
    expected_columns: list[str] = []
    expected_rows: list[list[Any]] = []

    try:
        rewritten = preprocess_sql(query)
        cursor.execute(rewritten)
        if cursor.description:
            user_columns = [desc[0] for desc in cursor.description]
            user_rows = _sanitize_sql_rows([list(r) for r in cursor.fetchmany(1000)])
    except Exception as exc:
        error = str(exc)
    finally:
        conn.close()

    exec_time_ms = round((time.time() - start_time) * 1000, 2)

    mismatch_reason: str | None = None
    column_diffs: list[dict[str, Any]] = []

    if expected_query and not error:
        exp_conn = get_initialized_db(session_now=session_now, readonly_sandbox=True)
        try:
            exp_cur = exp_conn.cursor()
            rewritten_exp = preprocess_sql(expected_query)
            exp_cur.execute(rewritten_exp)
            if exp_cur.description:
                expected_columns = [desc[0] for desc in exp_cur.description]
                expected_rows = _sanitize_sql_rows([list(r) for r in exp_cur.fetchmany(1000)])

                max_cols = max(len(user_columns), len(expected_columns))
                cols_match = (
                    len(user_columns) == len(expected_columns)
                    and [c.lower() for c in user_columns] == [c.lower() for c in expected_columns]
                )
                for idx in range(max_cols):
                    u_col = user_columns[idx] if idx < len(user_columns) else None
                    e_col = expected_columns[idx] if idx < len(expected_columns) else None
                    column_diffs.append({
                        "index": idx,
                        "user_col": u_col,
                        "expected_col": e_col,
                        "mismatch": (u_col or "").lower() != (e_col or "").lower(),
                    })

                has_order_by = _has_top_level_order_by(expected_query)
                norm_user = sorted(tuple(str(_normalize_cell(v)) for v in r) for r in user_rows)
                norm_exp = sorted(tuple(str(_normalize_cell(v)) for v in r) for r in expected_rows)

                if cols_match:
                    if _rows_equal(user_rows, expected_rows):
                        passed = True
                    elif not has_order_by and len(user_rows) == len(expected_rows) and norm_user == norm_exp:
                        passed = True
                    elif len(user_rows) != len(expected_rows):
                        mismatch_reason = "row_count"
                    elif has_order_by and norm_user == norm_exp:
                        mismatch_reason = "row_order"
                    else:
                        mismatch_reason = "cell_diff"
                else:
                    mismatch_reason = "column_mismatch"
        except Exception as exp_exc:
            error = f"Reference grader error: {exp_exc}"
        finally:
            exp_conn.close()

    return {
        "passed": passed,
        "user_columns": user_columns,
        "user_rows": user_rows,
        "expected_columns": expected_columns,
        "expected_rows": expected_rows,
        "execution_time_ms": exec_time_ms,
        "error": error,
        "mismatch_reason": mismatch_reason,
        "column_diffs": column_diffs,
    }
