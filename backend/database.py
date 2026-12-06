"""
database.py – Thread-safe dual-engine persistence layer (PostgreSQL via DATABASE_URL /
POSTGRES_URL for Vercel serverless & cloud scale, or SQLite locally) with multi-user
isolation, workspace sync, backup export/import, and seamless legacy migration.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

DB_PATH = Path(__file__).parent / "questions_db.json"
_ENV_DB_PATH = os.environ.get("CODEPULSE_DB_PATH", "").strip()
SQLITE_PATH = Path(_ENV_DB_PATH) if _ENV_DB_PATH else (Path(__file__).parent / "codepulse.db")

_RAW_PG_URL = (
    os.environ.get("DATABASE_URL")
    or os.environ.get("POSTGRES_URL")
    or os.environ.get("SUPABASE_DB_URL")
    or ""
).strip()
if _RAW_PG_URL.startswith("postgres://"):
    _RAW_PG_URL = "postgresql://" + _RAW_PG_URL[len("postgres://"):]
PG_DATABASE_URL = _RAW_PG_URL
_USE_POSTGRES = bool(PG_DATABASE_URL)

_DB_LOCK = threading.RLock()
_INITIALIZED = False

_TABLE_PRIMARY_KEYS: dict[str, list[str]] = {
    "users": ["id"],
    "days": ["id"],
    "problems": ["id"],
    "retention": ["problem_id"],
    "user_solutions": ["problem_id"],
    "sql_progress": ["question_id"],
    "user_notes": ["problem_id"],
    "user_problem_progress": ["user_id", "problem_id"],
    "user_sql_progress": ["user_id", "question_id"],
    "user_retention": ["user_id", "problem_id"],
    "user_solutions_v2": ["user_id", "problem_id"],
    "user_notes_v2": ["user_id", "problem_id"],
    "user_workspace_state": ["user_id"],
    "user_resumes": ["user_id"],
    "mock_interviews": ["id"],
}

_INSERT_OR_REPLACE_RE = re.compile(
    r"^\s*INSERT\s+OR\s+REPLACE\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)\s*;?\s*$",
    re.IGNORECASE | re.DOTALL,
)
_INSERT_OR_IGNORE_RE = re.compile(
    r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\s+(.+?);?\s*$",
    re.IGNORECASE | re.DOTALL,
)


class _CompatRow(dict):
    """Dictionary row that also supports integer indexing (`row[0]`) like sqlite3.Row."""

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, int):
            return list(self.values())[key]
        return super().__getitem__(key)


def _replace_qmarks_outside_quotes(sql: str, escape_pct: bool = False) -> str:
    out: list[str] = []
    i = 0
    n = len(sql)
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
            seg = sql[start:i]
            out.append(seg.replace("%", "%%") if escape_pct else seg)
            continue
        if ch == "?":
            out.append("%s")
        elif ch == "%" and escape_pct:
            out.append("%%")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _translate_sql_for_postgres(sql: str, has_params: bool = True) -> str:
    stripped = (sql or "").strip()
    m_rep = _INSERT_OR_REPLACE_RE.match(stripped)
    if m_rep:
        tbl = m_rep.group(1)
        cols_raw = m_rep.group(2)
        vals_raw = m_rep.group(3)
        cols = [c.strip() for c in cols_raw.split(",") if c.strip()]
        pk_cols = _TABLE_PRIMARY_KEYS.get(tbl, [cols[0]])
        non_pk = [c for c in cols if c not in pk_cols]
        conflict_target = ", ".join(pk_cols)
        if non_pk:
            updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in non_pk)
            stripped = f"INSERT INTO {tbl} ({cols_raw}) VALUES ({vals_raw}) ON CONFLICT ({conflict_target}) DO UPDATE SET {updates}"
        else:
            stripped = f"INSERT INTO {tbl} ({cols_raw}) VALUES ({vals_raw}) ON CONFLICT ({conflict_target}) DO NOTHING"
    else:
        m_ign = _INSERT_OR_IGNORE_RE.match(stripped)
        if m_ign:
            stripped = f"INSERT INTO {m_ign.group(1).strip()} ON CONFLICT DO NOTHING"
    return _replace_qmarks_outside_quotes(stripped, escape_pct=has_params)


class _DummyCursor:
    def fetchone(self):
        return None

    def fetchall(self):
        return []


class _PgCursorWrapper:
    def __init__(self, cur):
        self._cur = cur

    def fetchone(self):
        row = self._cur.fetchone()
        return _CompatRow(row) if isinstance(row, dict) else row

    def fetchall(self):
        return [_CompatRow(r) if isinstance(r, dict) else r for r in self._cur.fetchall()]


class _PgConnectionWrapper:
    """Thin psycopg3 wrapper offering the exact sqlite3 Connection API used in database.py."""

    def __init__(self, conn):
        self._conn = conn

    def execute(self, sql: str, params: tuple | list = ()):
        norm = sql.strip()
        if norm.upper().startswith("PRAGMA"):
            return _DummyCursor()
        has_p = bool(params)
        pg_sql = _translate_sql_for_postgres(sql, has_params=has_p)
        cur = self._conn.execute(pg_sql, tuple(params) if has_p else None)
        return _PgCursorWrapper(cur)

    def executemany(self, sql: str, param_seq: list[tuple]):
        if not param_seq:
            return
        pg_sql = _translate_sql_for_postgres(sql, has_params=True)
        with self._conn.cursor() as cur:
            cur.executemany(pg_sql, param_seq)

    def executescript(self, script: str):
        for stmt in script.split(";"):
            if stmt.strip():
                self.execute(stmt)

    def commit(self):
        self._conn.commit()

    def close(self):
        self._conn.close()

DAY_TOPICS = {
    "day1": "Arrays & Hashing",
    "day2": "Two Pointers & Strings",
    "day3": "Sliding Window & Prefix Sum",
    "day4": "Intervals & Sorting",
    "day5": "Binary Search",
    "day6": "Stack & Monotonic Stack",
    "day7": "Linked Lists",
    "day8": "Heaps & Priority Queues",
    "day9": "Binary Trees & BST",
    "day10": "Graphs on Grids",
    "day11": "Graphs & Dynamic Programming",
    "day12": "Tries & Union Find",
    "day13": "Bit Manipulation, Math & Greedy",
}


def _connect() -> Any:
    if _USE_POSTGRES:
        import psycopg
        from psycopg.rows import dict_row

        pg_conn = psycopg.connect(
            PG_DATABASE_URL,
            row_factory=dict_row,
            connect_timeout=15,
            prepare_threshold=None,
        )
        return _PgConnectionWrapper(pg_conn)

    SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(SQLITE_PATH), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _create_tables(conn: Any) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            username_lower TEXT UNIQUE NOT NULL,
            email TEXT NOT NULL,
            email_lower TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL,
            recovery_hash TEXT NOT NULL DEFAULT '',
            token_version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS days (
            id TEXT PRIMARY KEY,
            day_number INTEGER NOT NULL,
            phase INTEGER NOT NULL,
            topic TEXT,
            pattern_focus TEXT NOT NULL DEFAULT '',
            learn_goal TEXT NOT NULL DEFAULT '',
            data_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS problems (
            id TEXT PRIMARY KEY,
            day_id TEXT NOT NULL,
            platform TEXT NOT NULL DEFAULT 'leetcode',
            platform_ref TEXT NOT NULL DEFAULT '',
            lc_number INTEGER NOT NULL DEFAULT 0,
            title TEXT NOT NULL,
            difficulty TEXT NOT NULL DEFAULT 'Medium',
            pattern TEXT NOT NULL DEFAULT 'General',
            tier TEXT NOT NULL DEFAULT 'custom',
            status TEXT NOT NULL DEFAULT 'not_started',
            owner_id TEXT NOT NULL DEFAULT '',
            data_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_problems_day_id ON problems(day_id);

        CREATE TABLE IF NOT EXISTS retention (
            problem_id TEXT PRIMARY KEY,
            data_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_solutions (
            problem_id TEXT PRIMARY KEY,
            data_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sql_progress (
            question_id TEXT PRIMARY KEY,
            status TEXT NOT NULL DEFAULT 'not_started'
        );

        CREATE TABLE IF NOT EXISTS user_notes (
            problem_id TEXT PRIMARY KEY,
            content TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_problem_progress (
            user_id TEXT NOT NULL,
            problem_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'not_started',
            updated_at TEXT NOT NULL,
            PRIMARY KEY (user_id, problem_id)
        );

        CREATE TABLE IF NOT EXISTS user_sql_progress (
            user_id TEXT NOT NULL,
            question_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'not_started',
            updated_at TEXT NOT NULL,
            PRIMARY KEY (user_id, question_id)
        );

        CREATE TABLE IF NOT EXISTS user_retention (
            user_id TEXT NOT NULL,
            problem_id TEXT NOT NULL,
            data_json TEXT NOT NULL,
            PRIMARY KEY (user_id, problem_id)
        );

        CREATE TABLE IF NOT EXISTS user_solutions_v2 (
            user_id TEXT NOT NULL,
            problem_id TEXT NOT NULL,
            data_json TEXT NOT NULL,
            PRIMARY KEY (user_id, problem_id)
        );

        CREATE TABLE IF NOT EXISTS user_notes_v2 (
            user_id TEXT NOT NULL,
            problem_id TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL,
            PRIMARY KEY (user_id, problem_id)
        );

        CREATE TABLE IF NOT EXISTS user_workspace_state (
            user_id TEXT PRIMARY KEY,
            state_json TEXT NOT NULL DEFAULT '{}',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_resumes (
            user_id TEXT PRIMARY KEY,
            data_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS mock_interviews (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            target_role TEXT NOT NULL,
            interview_type TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'active',
            data_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_mock_interviews_user ON mock_interviews(user_id);
        """
    )
    if _USE_POSTGRES:
        conn.execute("ALTER TABLE problems ADD COLUMN IF NOT EXISTS owner_id TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_hash TEXT NOT NULL DEFAULT ''")
        conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1")
    else:
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(problems)").fetchall()}
        if "owner_id" not in cols:
            conn.execute("ALTER TABLE problems ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''")
        user_cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
        if "recovery_hash" not in user_cols:
            conn.execute("ALTER TABLE users ADD COLUMN recovery_hash TEXT NOT NULL DEFAULT ''")
        if "token_version" not in user_cols:
            conn.execute("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1")


def _insert_days_and_problems(
    conn: sqlite3.Connection,
    days_list: list[dict[str, Any]],
    problems_list: list[dict[str, Any]],
    progress_map: dict[str, str] | None = None,
    owner_id: str = "",
) -> None:
    progress_map = progress_map or {}
    day_rows: list[tuple] = []
    for d in days_list:
        d_clean = dict(d)
        d_clean.pop("problems", None)
        day_rows.append((
            d_clean["id"],
            int(d_clean.get("day_number", 0)),
            int(d_clean.get("phase", 1)),
            d_clean.get("topic") or DAY_TOPICS.get(d_clean["id"], ""),
            d_clean.get("pattern_focus", ""),
            d_clean.get("learn_goal", ""),
            json.dumps(d_clean, ensure_ascii=False),
        ))
    if day_rows:
        conn.executemany(
            """
            INSERT OR REPLACE INTO days (id, day_number, phase, topic, pattern_focus, learn_goal, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            day_rows,
        )

    prob_rows: list[tuple] = []
    for p in problems_list:
        p_clean = dict(p)
        if not p_clean.get("id"):
            p_clean["id"] = str(uuid.uuid4())
        pid = p_clean["id"]
        status = progress_map.get(pid) or p_clean.get("status") or "not_started"
        p_clean["status"] = status
        p_owner = str(p_clean.pop("owner_id", owner_id) or owner_id)
        try:
            raw_lc = p_clean.get("lc_number")
            lc_num = int(raw_lc) if raw_lc not in (None, "") else 0
        except (TypeError, ValueError):
            lc_num = 0
        prob_rows.append((
            str(pid),
            str(p_clean.get("day_id") or "day1"),
            str(p_clean.get("platform") or "leetcode").lower(),
            str(p_clean.get("platform_ref") or ""),
            lc_num,
            str(p_clean.get("title") or "Untitled Problem"),
            str(p_clean.get("difficulty") or "Medium"),
            str(p_clean.get("pattern") or "General"),
            str(p_clean.get("tier") or "custom"),
            str(status or "not_started"),
            p_owner,
            json.dumps(p_clean, ensure_ascii=False),
        ))
    if prob_rows:
        conn.executemany(
            """
            INSERT OR REPLACE INTO problems
            (id, day_id, platform, platform_ref, lc_number, title, difficulty, pattern, tier, status, owner_id, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            prob_rows,
        )


def _ensure_initialized() -> None:
    global _INITIALIZED
    if _INITIALIZED:
        return
    with _DB_LOCK:
        if _INITIALIZED:
            return
        conn = _connect()
        try:
            if _USE_POSTGRES:
                conn.execute("SELECT pg_advisory_xact_lock(8842101)")
            else:
                conn.execute("PRAGMA journal_mode=WAL;")
                conn.execute("PRAGMA synchronous=NORMAL;")
            _create_tables(conn)
            cur = conn.execute("SELECT COUNT(*) FROM problems")
            existing_count = cur.fetchone()[0]
            if existing_count == 0:
                if not _USE_POSTGRES and DB_PATH.exists():
                    with open(DB_PATH, "r", encoding="utf-8") as f:
                        legacy = json.load(f)
                    days_list = legacy.get("days", [])
                    probs_list = legacy.get("problems", [])
                    prog_map = legacy.get("progress", {})
                    if days_list or probs_list:
                        _insert_days_and_problems(conn, days_list, probs_list, prog_map)
                    for pid, rec in (legacy.get("retention") or {}).items():
                        conn.execute(
                            "INSERT OR REPLACE INTO retention (problem_id, data_json) VALUES (?, ?)",
                            (pid, json.dumps(rec, ensure_ascii=False)),
                        )
                    for pid, rec in (legacy.get("user_solutions") or {}).items():
                        conn.execute(
                            "INSERT OR REPLACE INTO user_solutions (problem_id, data_json) VALUES (?, ?)",
                            (pid, json.dumps(rec, ensure_ascii=False)),
                        )
                    for qid, st in (legacy.get("sql_progress") or {}).items():
                        conn.execute(
                            "INSERT OR REPLACE INTO sql_progress (question_id, status) VALUES (?, ?)",
                            (qid, st),
                        )
                else:
                    from seed_data.all_days import ALL_DAYS
                    flat_days: list[dict] = []
                    flat_probs: list[dict] = []
                    for day in ALL_DAYS:
                        dc = dict(day)
                        ps = dc.pop("problems", [])
                        flat_days.append(dc)
                        flat_probs.extend(ps)
                    _insert_days_and_problems(conn, flat_days, flat_probs, {})
            else:
                # Idempotent patch for previously seeded built-in p008 test case typo (expected: 13 -> 8)
                p8_row = conn.execute(
                    "SELECT data_json FROM problems WHERE id = 'p008' AND owner_id = ''"
                ).fetchone()
                if p8_row:
                    try:
                        p8_data = json.loads(p8_row["data_json"])
                        tcs = p8_data.get("test_cases") or []
                        if len(tcs) > 1 and tcs[1].get("expected") == 13 and tcs[1].get("input", {}).get("height") == [3, 1, 2, 4, 0, 1, 3, 2]:
                            tcs[1]["expected"] = 8
                            tcs[1]["label"] = "Two valleys"
                            p8_data["test_cases"] = tcs
                            conn.execute(
                                "UPDATE problems SET data_json = ? WHERE id = 'p008' AND owner_id = ''",
                                (json.dumps(p8_data, ensure_ascii=False),),
                            )
                    except Exception:
                        pass
            conn.commit()
            _INITIALIZED = True
        finally:
            conn.close()


def _enrich_problem(p: dict) -> dict:
    from seed_data.hidden_cases import HIDDEN_TEST_CASES

    p_copy = dict(p)
    p_copy["topic"] = DAY_TOPICS.get(p.get("day_id"), p.get("pattern", "Topic"))
    if "hidden_test_cases" not in p_copy:
        p_copy["hidden_test_cases"] = HIDDEN_TEST_CASES.get(p_copy.get("id", ""), [])
    platform = p_copy.get("platform") or "leetcode"
    p_copy["platform"] = platform
    if not p_copy.get("platform_ref"):
        if platform == "leetcode" and p_copy.get("lc_number"):
            p_copy["platform_ref"] = str(p_copy["lc_number"])
        else:
            p_copy["platform_ref"] = p_copy.get("id", "")
    if not p_copy.get("external_url"):
        if platform == "leetcode" and p_copy.get("title"):
            slug = "-".join(p_copy["title"].lower().replace("'", "").split())
            p_copy["external_url"] = f"https://leetcode.com/problems/{slug}/"
        elif platform == "hackerrank" and p_copy.get("platform_ref"):
            p_copy["external_url"] = f"https://www.hackerrank.com/challenges/{p_copy['platform_ref']}/problem"
        elif platform == "codeforces" and p_copy.get("platform_ref"):
            import re
            m = re.match(r"^(\d+)([A-Za-z]\w*)$", str(p_copy["platform_ref"]))
            if m:
                p_copy["external_url"] = f"https://codeforces.com/problemset/problem/{m.group(1)}/{m.group(2)}"
    return p_copy


# ---------------------------------------------------------------------------
# User Accounts & Migration
# ---------------------------------------------------------------------------

def _serialize_user_row(row: sqlite3.Row) -> dict[str, Any]:
    keys = row.keys()
    return {
        "id": row["id"],
        "username": row["username"],
        "email": row["email"],
        "display_name": row["display_name"] or row["username"],
        "has_recovery_key": bool(row["recovery_hash"]) if "recovery_hash" in keys else False,
        "created_at": row["created_at"],
    }


def _migrate_legacy_single_user_data(conn: sqlite3.Connection, target_user_id: str) -> None:
    """When the very first account is created on an existing local DB, claim prior local progress."""
    now_iso = datetime.now(timezone.utc).isoformat()
    prob_rows = conn.execute(
        "SELECT id, status, tier FROM problems WHERE owner_id = '' AND status != 'not_started'"
    ).fetchall()
    for r in prob_rows:
        conn.execute(
            """
            INSERT OR IGNORE INTO user_problem_progress (user_id, problem_id, status, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (target_user_id, r["id"], r["status"], now_iso),
        )
    # Claim custom problems created before multi-user accounts existed
    conn.execute(
        "UPDATE problems SET owner_id = ? WHERE owner_id = '' AND tier = 'custom'",
        (target_user_id,),
    )
    for r in conn.execute("SELECT question_id, status FROM sql_progress").fetchall():
        conn.execute(
            """
            INSERT OR IGNORE INTO user_sql_progress (user_id, question_id, status, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (target_user_id, r["question_id"], r["status"], now_iso),
        )
    for r in conn.execute("SELECT problem_id, data_json FROM retention").fetchall():
        conn.execute(
            """
            INSERT OR IGNORE INTO user_retention (user_id, problem_id, data_json)
            VALUES (?, ?, ?)
            """,
            (target_user_id, r["problem_id"], r["data_json"]),
        )
    for r in conn.execute("SELECT problem_id, data_json FROM user_solutions").fetchall():
        conn.execute(
            """
            INSERT OR IGNORE INTO user_solutions_v2 (user_id, problem_id, data_json)
            VALUES (?, ?, ?)
            """,
            (target_user_id, r["problem_id"], r["data_json"]),
        )
    for r in conn.execute("SELECT problem_id, content, updated_at FROM user_notes WHERE TRIM(content) != ''").fetchall():
        conn.execute(
            """
            INSERT OR IGNORE INTO user_notes_v2 (user_id, problem_id, content, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (target_user_id, r["problem_id"], r["content"], r["updated_at"]),
        )


def create_user(
    username: str,
    email: str,
    password_hash: str,
    display_name: str = "",
) -> dict[str, str]:
    _ensure_initialized()
    clean_username = username.strip()
    clean_email = email.strip()
    u_lower = clean_username.lower()
    e_lower = clean_email.lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    uid = f"u_{uuid.uuid4().hex[:16]}"

    with _DB_LOCK:
        conn = _connect()
        try:
            if conn.execute("SELECT 1 FROM users WHERE username_lower = ?", (u_lower,)).fetchone():
                raise ValueError("Username is already taken.")
            if conn.execute("SELECT 1 FROM users WHERE email_lower = ?", (e_lower,)).fetchone():
                raise ValueError("An account with this email already exists.")

            user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            try:
                conn.execute(
                    """
                    INSERT INTO users (id, username, username_lower, email, email_lower, display_name, password_hash, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (uid, clean_username, u_lower, clean_email, e_lower, display_name.strip() or clean_username, password_hash, now_iso),
                )
            except Exception as exc:
                err_low = str(exc).lower()
                if isinstance(exc, sqlite3.IntegrityError) or "unique" in err_low or "duplicate" in err_low:
                    raise ValueError("Username or email is already registered.")
                raise
            if user_count == 0:
                _migrate_legacy_single_user_data(conn, uid)
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            return _serialize_user_row(row)
        finally:
            conn.close()


def get_user_for_login(identifier: str) -> dict[str, Any] | None:
    _ensure_initialized()
    ident = identifier.strip().lower()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT * FROM users WHERE username_lower = ? OR email_lower = ?",
                (ident, ident),
            ).fetchone()
        finally:
            conn.close()
    if not row:
        return None
    user = _serialize_user_row(row)
    keys = row.keys()
    user["password_hash"] = row["password_hash"]
    user["recovery_hash"] = row["recovery_hash"] if "recovery_hash" in keys else ""
    user["token_version"] = int(row["token_version"]) if "token_version" in keys else 1
    return user


def get_user_by_id(user_id: str) -> dict[str, Any] | None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        finally:
            conn.close()
    return _serialize_user_row(row) if row else None


def get_user_token_version(user_id: str) -> int:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute("SELECT token_version FROM users WHERE id = ?", (user_id,)).fetchone()
        finally:
            conn.close()
    if not row:
        return -1
    return int(row["token_version"])


def update_user_password(user_id: str, new_password_hash: str) -> int:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?",
                (new_password_hash, user_id),
            )
            conn.commit()
            row = conn.execute("SELECT token_version FROM users WHERE id = ?", (user_id,)).fetchone()
            return int(row["token_version"]) if row else 1
        finally:
            conn.close()


def set_user_recovery_hash(user_id: str, recovery_hash: str) -> None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute("UPDATE users SET recovery_hash = ? WHERE id = ?", (recovery_hash, user_id))
            conn.commit()
        finally:
            conn.close()


def consume_recovery_and_set_password(user_id: str, new_password_hash: str) -> None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "UPDATE users SET password_hash = ?, recovery_hash = '', token_version = token_version + 1 WHERE id = ?",
                (new_password_hash, user_id),
            )
            conn.commit()
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# Workspace Sync & Full Backup
# ---------------------------------------------------------------------------

def get_workspace_state(user_id: str) -> dict[str, Any]:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT state_json, updated_at FROM user_workspace_state WHERE user_id = ?",
                (user_id,),
            ).fetchone()
        finally:
            conn.close()
    if not row:
        return {"state": {}, "updated_at": ""}
    return {"state": json.loads(row["state_json"]), "updated_at": row["updated_at"]}


def save_workspace_state(user_id: str, state: dict[str, Any]) -> dict[str, Any]:
    _ensure_initialized()
    now_iso = datetime.now(timezone.utc).isoformat()
    clean_state = dict(state or {})
    clean_state.pop("last_merge_conflicts", None)
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO user_workspace_state (user_id, state_json, updated_at) VALUES (?, ?, ?)",
                (user_id, json.dumps(clean_state, ensure_ascii=False), now_iso),
            )
            conn.commit()
        finally:
            conn.close()
    return {"state": clean_state, "updated_at": now_iso}


def merge_guest_data(user_id: str, guest_payload: dict[str, Any]) -> dict[str, Any]:
    """Merge non-empty guest browser state into authenticated user account without clobbering newer server state."""
    _ensure_initialized()
    now_iso = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT state_json FROM user_workspace_state WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            server_state = json.loads(row["state_json"]) if row else {}

            guest_drafts = guest_payload.get("drafts") or {}
            server_drafts = server_state.get("drafts") or {}
            skipped_draft_conflicts = sum(
                1
                for k, v in guest_drafts.items()
                if k in server_drafts and str(server_drafts[k] or "").strip() and str(v or "").strip() and str(v) != str(server_drafts[k])
            )

            merged_drafts = dict(server_drafts)
            for k, v in guest_drafts.items():
                if not str(merged_drafts.get(k) or "").strip() and str(v or "").strip():
                    merged_drafts[k] = v

            merged_cases = dict(guest_payload.get("custom_cases") or {})
            merged_cases.update(server_state.get("custom_cases") or {})

            merged_prefs = dict(guest_payload.get("editor_prefs") or {})
            merged_prefs.update(server_state.get("editor_prefs") or {})

            next_state = {
                "drafts": merged_drafts,
                "custom_cases": merged_cases,
                "editor_prefs": merged_prefs,
                "last_problem_id": server_state.get("last_problem_id") or guest_payload.get("last_problem_id"),
                "last_sql_id": server_state.get("last_sql_id") or guest_payload.get("last_sql_id"),
                "mode": server_state.get("mode") or guest_payload.get("mode") or "python",
            }
            conn.execute(
                "INSERT OR REPLACE INTO user_workspace_state (user_id, state_json, updated_at) VALUES (?, ?, ?)",
                (user_id, json.dumps(next_state, ensure_ascii=False), now_iso),
            )
            if skipped_draft_conflicts:
                next_state = dict(next_state)
                next_state["last_merge_conflicts"] = skipped_draft_conflicts

            for pid, st in (guest_payload.get("python_progress") or {}).items():
                if st in ("needs_review", "mastered"):
                    conn.execute(
                        """
                        INSERT INTO user_problem_progress (user_id, problem_id, status, updated_at)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(user_id, problem_id) DO UPDATE SET
                            status = CASE WHEN user_problem_progress.status = 'not_started' THEN excluded.status ELSE user_problem_progress.status END,
                            updated_at = excluded.updated_at
                        """,
                        (user_id, pid, st, now_iso),
                    )
            for qid, st in (guest_payload.get("sql_progress") or {}).items():
                if st in ("needs_review", "mastered"):
                    conn.execute(
                        """
                        INSERT INTO user_sql_progress (user_id, question_id, status, updated_at)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(user_id, question_id) DO UPDATE SET
                            status = CASE WHEN user_sql_progress.status = 'not_started' THEN excluded.status ELSE user_sql_progress.status END,
                            updated_at = excluded.updated_at
                        """,
                        (user_id, qid, st, now_iso),
                    )
            for pid, text in (guest_payload.get("notes") or {}).items():
                if isinstance(text, str) and text.strip():
                    conn.execute(
                        """
                        INSERT INTO user_notes_v2 (user_id, problem_id, content, updated_at)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(user_id, problem_id) DO UPDATE SET
                            content = CASE WHEN TRIM(user_notes_v2.content) = '' THEN excluded.content ELSE user_notes_v2.content END,
                            updated_at = excluded.updated_at
                        """,
                        (user_id, pid, text, now_iso),
                    )
            for pid, rec in (guest_payload.get("solutions") or {}).items():
                if isinstance(rec, dict) and (str(rec.get("code") or "").strip() or isinstance(rec.get("languages"), dict)):
                    existing_row = conn.execute(
                        "SELECT data_json FROM user_solutions_v2 WHERE user_id = ? AND problem_id = ?",
                        (user_id, pid),
                    ).fetchone()
                    guest_langs = _normalize_solution_languages(rec)
                    if not existing_row:
                        sol_copy = {
                            "problem_id": pid,
                            "code": str(rec.get("code") or ""),
                            "type": str(rec.get("type") or "python"),
                            "saved_at": str(rec.get("saved_at") or now_iso),
                            "languages": guest_langs,
                        }
                        conn.execute(
                            "INSERT OR REPLACE INTO user_solutions_v2 (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                            (user_id, pid, json.dumps(sol_copy, ensure_ascii=False)),
                        )
                    elif guest_langs:
                        srv_rec = json.loads(existing_row["data_json"])
                        srv_langs = _normalize_solution_languages(srv_rec) if isinstance(srv_rec, dict) else {}
                        added = False
                        for lkey, lentry in guest_langs.items():
                            if lkey not in srv_langs:
                                srv_langs[lkey] = lentry
                                added = True
                        if added:
                            srv_rec["languages"] = srv_langs
                            conn.execute(
                                "INSERT OR REPLACE INTO user_solutions_v2 (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                                (user_id, pid, json.dumps(srv_rec, ensure_ascii=False)),
                            )
            conn.commit()
            return next_state
        finally:
            conn.close()


def export_user_backup(user_id: str) -> dict[str, Any]:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            u_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            ws = conn.execute("SELECT state_json FROM user_workspace_state WHERE user_id = ?", (user_id,)).fetchone()
            py_prog = {
                r["problem_id"]: r["status"]
                for r in conn.execute(
                    "SELECT problem_id, status FROM user_problem_progress WHERE user_id = ?", (user_id,)
                ).fetchall()
            }
            sql_prog = {
                r["question_id"]: r["status"]
                for r in conn.execute(
                    "SELECT question_id, status FROM user_sql_progress WHERE user_id = ?", (user_id,)
                ).fetchall()
            }
            notes = {
                r["problem_id"]: r["content"]
                for r in conn.execute(
                    "SELECT problem_id, content FROM user_notes_v2 WHERE user_id = ?", (user_id,)
                ).fetchall()
                if r["content"]
            }
            solutions = {
                r["problem_id"]: json.loads(r["data_json"])
                for r in conn.execute(
                    "SELECT problem_id, data_json FROM user_solutions_v2 WHERE user_id = ?", (user_id,)
                ).fetchall()
            }
            retention = {
                r["problem_id"]: json.loads(r["data_json"])
                for r in conn.execute(
                    "SELECT problem_id, data_json FROM user_retention WHERE user_id = ?", (user_id,)
                ).fetchall()
            }
            custom_problems = [
                json.loads(r["data_json"])
                for r in conn.execute(
                    "SELECT data_json FROM problems WHERE owner_id = ?", (user_id,)
                ).fetchall()
            ]
            res_row = conn.execute("SELECT data_json FROM user_resumes WHERE user_id = ?", (user_id,)).fetchone()
            resume_rec = json.loads(res_row["data_json"]) if res_row else None
            interviews_list = [
                json.loads(r["data_json"])
                for r in conn.execute(
                    "SELECT data_json FROM mock_interviews WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100",
                    (user_id,),
                ).fetchall()
            ]
        finally:
            conn.close()

    return {
        "version": 2,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": _serialize_user_row(u_row) if u_row else {"id": user_id},
        "workspace_state": json.loads(ws["state_json"]) if ws else {},
        "python_progress": py_prog,
        "sql_progress": sql_prog,
        "notes": notes,
        "solutions": solutions,
        "retention": retention,
        "custom_problems": custom_problems,
        "resume": resume_rec,
        "mock_interviews": interviews_list,
    }


def import_user_backup(user_id: str, backup: dict[str, Any]) -> dict[str, int]:
    _ensure_initialized()
    now_iso = datetime.now(timezone.utc).isoformat()
    counts = {
        "progress": 0,
        "notes": 0,
        "solutions": 0,
        "retention": 0,
        "custom_problems": 0,
        "interviews": 0,
    }
    with _DB_LOCK:
        conn = _connect()
        try:
            id_remap: dict[str, str] = {}
            custom_probs = backup.get("custom_problems") or []
            if isinstance(custom_probs, list) and custom_probs:
                safe_customs = []
                for cp in custom_probs:
                    if not isinstance(cp, dict) or not cp.get("id"):
                        continue
                    old_pid = str(cp["id"])
                    cp_copy = dict(cp)
                    existing_owner_row = conn.execute(
                        "SELECT owner_id FROM problems WHERE id = ?",
                        (old_pid,),
                    ).fetchone()
                    if existing_owner_row and existing_owner_row["owner_id"] != user_id:
                        new_pid = f"imp_{user_id[:6]}_{uuid.uuid4().hex[:8]}"
                        cp_copy["id"] = new_pid
                        id_remap[old_pid] = new_pid
                    cp_copy["owner_id"] = user_id
                    safe_customs.append(cp_copy)
                if safe_customs:
                    _insert_days_and_problems(conn, [], safe_customs, {}, owner_id=user_id)
                counts["custom_problems"] = len(safe_customs)

            ws = backup.get("workspace_state")
            if isinstance(ws, dict):
                ws_copy = dict(ws)
                if id_remap:
                    if isinstance(ws_copy.get("drafts"), dict):
                        new_drafts = {}
                        for dkey, dval in ws_copy["drafts"].items():
                            base_id, sep, lang_suffix = str(dkey).partition("::")
                            mapped_key = f"{id_remap.get(base_id, base_id)}{sep}{lang_suffix}"
                            new_drafts[mapped_key] = dval
                        ws_copy["drafts"] = new_drafts
                    if isinstance(ws_copy.get("custom_cases"), dict):
                        ws_copy["custom_cases"] = {
                            id_remap.get(k, k): v for k, v in ws_copy["custom_cases"].items()
                        }
                    if ws_copy.get("last_problem_id") in id_remap:
                        ws_copy["last_problem_id"] = id_remap[ws_copy["last_problem_id"]]
                conn.execute(
                    "INSERT OR REPLACE INTO user_workspace_state (user_id, state_json, updated_at) VALUES (?, ?, ?)",
                    (user_id, json.dumps(ws_copy, ensure_ascii=False), now_iso),
                )
            for pid, st in (backup.get("python_progress") or {}).items():
                target_pid = id_remap.get(pid, pid)
                if st in ("not_started", "needs_review", "mastered"):
                    conn.execute(
                        "INSERT OR REPLACE INTO user_problem_progress (user_id, problem_id, status, updated_at) VALUES (?, ?, ?, ?)",
                        (user_id, target_pid, st, now_iso),
                    )
                    counts["progress"] += 1
            for qid, st in (backup.get("sql_progress") or {}).items():
                if st in ("not_started", "needs_review", "mastered"):
                    conn.execute(
                        "INSERT OR REPLACE INTO user_sql_progress (user_id, question_id, status, updated_at) VALUES (?, ?, ?, ?)",
                        (user_id, qid, st, now_iso),
                    )
                    counts["progress"] += 1
            for pid, content in (backup.get("notes") or {}).items():
                target_pid = id_remap.get(pid, pid)
                if isinstance(content, str):
                    conn.execute(
                        "INSERT OR REPLACE INTO user_notes_v2 (user_id, problem_id, content, updated_at) VALUES (?, ?, ?, ?)",
                        (user_id, target_pid, content, now_iso),
                    )
                    counts["notes"] += 1
            for pid, rec in (backup.get("solutions") or {}).items():
                target_pid = id_remap.get(pid, pid)
                if isinstance(rec, dict):
                    rec_copy = dict(rec)
                    rec_copy["problem_id"] = target_pid
                    conn.execute(
                        "INSERT OR REPLACE INTO user_solutions_v2 (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                        (user_id, target_pid, json.dumps(rec_copy, ensure_ascii=False)),
                    )
                    counts["solutions"] += 1
            for pid, rec in (backup.get("retention") or {}).items():
                target_pid = id_remap.get(pid, pid)
                if isinstance(rec, dict):
                    rec_copy = dict(rec)
                    rec_copy["problem_id"] = target_pid
                    conn.execute(
                        "INSERT OR REPLACE INTO user_retention (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                        (user_id, target_pid, json.dumps(rec_copy, ensure_ascii=False)),
                    )
                    counts["retention"] += 1
            resume_rec = backup.get("resume")
            if isinstance(resume_rec, dict) and resume_rec.get("sanitized_text"):
                conn.execute(
                    "INSERT OR REPLACE INTO user_resumes (user_id, data_json, updated_at) VALUES (?, ?, ?)",
                    (user_id, json.dumps(resume_rec, ensure_ascii=False), now_iso),
                )
            for iv in (backup.get("mock_interviews") or [])[:100]:
                if isinstance(iv, dict) and iv.get("id"):
                    iv_copy = dict(iv)
                    iv_id = str(iv_copy["id"])
                    existing_iv_owner = conn.execute(
                        "SELECT user_id FROM mock_interviews WHERE id = ?",
                        (iv_id,),
                    ).fetchone()
                    if existing_iv_owner and existing_iv_owner["user_id"] != user_id:
                        iv_id = f"iv_{user_id[:6]}_{uuid.uuid4().hex[:8]}"
                    iv_copy["id"] = iv_id
                    iv_copy["user_id"] = user_id
                    created_ts = str(iv_copy.get("created_at") or now_iso)
                    updated_ts = str(iv_copy.get("updated_at") or created_ts)
                    conn.execute(
                        """
                        INSERT OR REPLACE INTO mock_interviews
                        (id, user_id, target_role, interview_type, status, data_json, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            iv_id,
                            user_id,
                            str(iv_copy.get("target_role") or "Software Engineer"),
                            str(iv_copy.get("interview_type") or "resume_deep_dive"),
                            str(iv_copy.get("status") or "completed"),
                            json.dumps(iv_copy, ensure_ascii=False),
                            created_ts,
                            updated_ts,
                        ),
                    )
                    counts["interviews"] += 1
            conn.commit()
        finally:
            conn.close()
    return counts


# ---------------------------------------------------------------------------
# Days & Problems (Multi-User Scoped Progress + Private Custom Problems)
# ---------------------------------------------------------------------------

def _get_user_problem_progress_map(conn: sqlite3.Connection, user_id: str | None) -> dict[str, str]:
    if not user_id:
        return {}
    rows = conn.execute(
        "SELECT problem_id, status FROM user_problem_progress WHERE user_id = ?",
        (user_id,),
    ).fetchall()
    return {r["problem_id"]: r["status"] for r in rows}


def get_all_days(user_id: str | None = None) -> list[dict]:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            day_rows = conn.execute("SELECT data_json FROM days ORDER BY day_number ASC").fetchall()
            if user_id:
                prob_rows = conn.execute(
                    "SELECT id, day_id, data_json FROM problems WHERE owner_id = '' OR owner_id = ?",
                    (user_id,),
                ).fetchall()
            else:
                prob_rows = conn.execute(
                    "SELECT id, day_id, data_json FROM problems WHERE owner_id = ''"
                ).fetchall()
            prog_map = _get_user_problem_progress_map(conn, user_id)
        finally:
            conn.close()

    problems_by_day: dict[str, list[dict]] = {}
    for r in prob_rows:
        p = json.loads(r["data_json"])
        p["status"] = prog_map.get(r["id"], "not_started")
        problems_by_day.setdefault(r["day_id"], []).append(_enrich_problem(p))

    result = []
    for r in day_rows:
        d = json.loads(r["data_json"])
        d["topic"] = DAY_TOPICS.get(d["id"], d.get("pattern_focus", "Topic"))
        d["problems"] = problems_by_day.get(d["id"], [])
        result.append(d)
    return result


def get_day(day_id: str, user_id: str | None = None) -> dict | None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute("SELECT data_json FROM days WHERE id = ?", (day_id,)).fetchone()
            if not row:
                return None
            if user_id:
                prob_rows = conn.execute(
                    "SELECT id, data_json FROM problems WHERE day_id = ? AND (owner_id = '' OR owner_id = ?)",
                    (day_id, user_id),
                ).fetchall()
            else:
                prob_rows = conn.execute(
                    "SELECT id, data_json FROM problems WHERE day_id = ? AND owner_id = ''",
                    (day_id,),
                ).fetchall()
            prog_map = _get_user_problem_progress_map(conn, user_id)
        finally:
            conn.close()

    d = json.loads(row["data_json"])
    d["topic"] = DAY_TOPICS.get(d["id"], d.get("pattern_focus", "Topic"))
    probs = []
    for pr in prob_rows:
        p = json.loads(pr["data_json"])
        p["status"] = prog_map.get(pr["id"], "not_started")
        probs.append(_enrich_problem(p))
    d["problems"] = probs
    return d


def get_all_problems(user_id: str | None = None) -> list[dict]:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            if user_id:
                rows = conn.execute(
                    "SELECT id, owner_id, data_json FROM problems WHERE owner_id = '' OR owner_id = ?",
                    (user_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT id, owner_id, data_json FROM problems WHERE owner_id = ''"
                ).fetchall()
            prog_map = _get_user_problem_progress_map(conn, user_id)
        finally:
            conn.close()
    res = []
    for r in rows:
        p = json.loads(r["data_json"])
        p["status"] = prog_map.get(r["id"], "not_started")
        p["owner_id"] = r["owner_id"]
        res.append(_enrich_problem(p))
    return res


def get_problem(problem_id: str, user_id: str | None = None) -> dict | None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            if user_id:
                row = conn.execute(
                    "SELECT id, data_json FROM problems WHERE id = ? AND (owner_id = '' OR owner_id = ?)",
                    (problem_id, user_id),
                ).fetchone()
            else:
                row = conn.execute(
                    "SELECT id, data_json FROM problems WHERE id = ? AND owner_id = ''",
                    (problem_id,),
                ).fetchone()
            prog_map = _get_user_problem_progress_map(conn, user_id) if row else {}
        finally:
            conn.close()
    if not row:
        return None
    p = json.loads(row["data_json"])
    p["status"] = prog_map.get(row["id"], "not_started")
    return _enrich_problem(p)


def upsert_problem(problem: dict, user_id: str | None = None) -> dict:
    """Insert or replace a user-scoped problem atomically and auto-enroll in retention."""
    _ensure_initialized()
    p_clean = dict(problem)
    pid = p_clean["id"]
    owner = user_id or ""
    now_iso = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK:
        conn = _connect()
        try:
            existing_row = conn.execute("SELECT owner_id FROM problems WHERE id = ?", (pid,)).fetchone()
            if existing_row is not None:
                if existing_row["owner_id"] == "":
                    raise PermissionError("Built-in curriculum problems cannot be overwritten.")
                if existing_row["owner_id"] != owner:
                    raise PermissionError("Cannot modify another user's custom problem.")
            exists = existing_row is not None
            _insert_days_and_problems(conn, [], [p_clean], {pid: p_clean.get("status", "not_started")}, owner_id=owner)

            if user_id:
                conn.execute(
                    "INSERT OR REPLACE INTO user_problem_progress (user_id, problem_id, status, updated_at) VALUES (?, ?, ?, ?)",
                    (user_id, pid, p_clean.get("status", "not_started"), now_iso),
                )
                has_ret = (
                    conn.execute(
                        "SELECT 1 FROM user_retention WHERE user_id = ? AND problem_id = ?",
                        (user_id, pid),
                    ).fetchone()
                    is not None
                )
                if not exists or not has_ret:
                    now = datetime.now(timezone.utc)
                    next_review = now + timedelta(days=1)
                    rec = {
                        "problem_id": pid,
                        "type": "python",
                        "title": p_clean.get("title", ""),
                        "pattern": p_clean.get("pattern", ""),
                        "difficulty": p_clean.get("difficulty", "Medium"),
                        "lc_number": p_clean.get("lc_number", 0),
                        "topic": DAY_TOPICS.get(p_clean.get("day_id"), p_clean.get("pattern", "Topic")),
                        "last_reviewed": None,
                        "next_review_date": next_review.isoformat(),
                        "interval_days": 1,
                        "recall_score": "enrolled",
                        "mastery_level": 1,
                        "review_count": 0,
                        "history": [],
                    }
                    conn.execute(
                        "INSERT OR REPLACE INTO user_retention (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                        (user_id, pid, json.dumps(rec, ensure_ascii=False)),
                    )
            conn.commit()
        finally:
            conn.close()
    return _enrich_problem(p_clean)


def _advance_due_retention_on_mastered(conn, user_id: str, problem_id: str, now_dt: datetime) -> None:
    """Push currently-due spaced-repetition items forward when manually marked mastered."""
    row = conn.execute(
        "SELECT data_json FROM user_retention WHERE user_id = ? AND problem_id = ?",
        (user_id, problem_id),
    ).fetchone()
    if not row:
        return
    try:
        rec = json.loads(row["data_json"])
    except (TypeError, ValueError):
        return
    if not isinstance(rec, dict):
        return
    now_iso = now_dt.isoformat()
    if rec.get("next_review_date", "") <= now_iso:
        interval_days = max(int(rec.get("interval_days") or 7), 7)
        rec["interval_days"] = interval_days
        rec["next_review_date"] = (now_dt + timedelta(days=interval_days)).isoformat()
        conn.execute(
            "INSERT OR REPLACE INTO user_retention (user_id, problem_id, data_json) VALUES (?, ?, ?)",
            (user_id, problem_id, json.dumps(rec, ensure_ascii=False)),
        )


def update_progress(problem_id: str, status: str, user_id: str | None = None) -> dict:
    """Atomically update problem status for a specific user."""
    _ensure_initialized()
    if not user_id:
        raise PermissionError("Authentication required")
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT data_json FROM problems WHERE id = ? AND (owner_id = '' OR owner_id = ?)",
                (problem_id, user_id),
            ).fetchone()
            if not row:
                raise KeyError(f"Problem {problem_id!r} not found")
            p = json.loads(row["data_json"])
            p["status"] = status
            conn.execute(
                "INSERT OR REPLACE INTO user_problem_progress (user_id, problem_id, status, updated_at) VALUES (?, ?, ?, ?)",
                (user_id, problem_id, status, now_iso),
            )
            if status == "mastered":
                _advance_due_retention_on_mastered(conn, user_id, problem_id, now_dt)
            conn.commit()
        finally:
            conn.close()
    return _enrich_problem(p)


def initialize_db(days_data: list[dict], wipe: bool = False) -> dict[str, int]:
    """Seed missing shared days/problems safely without wiping user data unless wipe=True."""
    global _INITIALIZED
    with _DB_LOCK:
        conn = _connect()
        try:
            if _USE_POSTGRES:
                conn.execute("SELECT pg_advisory_xact_lock(8842101)")
            else:
                conn.execute("PRAGMA journal_mode=WAL;")
                conn.execute("PRAGMA synchronous=NORMAL;")
            _create_tables(conn)
            if wipe:
                conn.execute("DELETE FROM days")
                conn.execute("DELETE FROM problems WHERE owner_id = ''")
                conn.execute("DELETE FROM retention")
                conn.execute("DELETE FROM user_solutions")
                conn.execute("DELETE FROM sql_progress")

            existing_ids = {r[0] for r in conn.execute("SELECT id FROM problems").fetchall()}
            existing_days = {r[0] for r in conn.execute("SELECT id FROM days").fetchall()}
            added_days: list[dict] = []
            added_probs: list[dict] = []
            for day in days_data:
                dc = dict(day)
                probs = dc.pop("problems", [])
                if dc["id"] not in existing_days:
                    added_days.append(dc)
                for p in probs:
                    pid = p.get("id") or str(uuid.uuid4())
                    if pid not in existing_ids:
                        p_copy = dict(p)
                        p_copy["id"] = pid
                        added_probs.append(p_copy)
            _insert_days_and_problems(conn, added_days, added_probs)
            conn.commit()
            _INITIALIZED = True
            total_days = conn.execute("SELECT COUNT(*) FROM days").fetchone()[0]
            return {"days": total_days, "added_problems": len(added_probs)}
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# Spaced Repetition / Retention (User-Scoped)
# ---------------------------------------------------------------------------

INTERVAL_LADDER = [1, 3, 7, 14, 30]


def record_retention_review(
    problem_id: str,
    recall_score: str,
    problem_type: str = "python",
    meta: dict | None = None,
    user_id: str | None = None,
) -> dict:
    _ensure_initialized()
    if not user_id:
        raise PermissionError("Authentication required")
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT data_json FROM user_retention WHERE user_id = ? AND problem_id = ?",
                (user_id, problem_id),
            ).fetchone()
            existing = json.loads(row["data_json"]) if row else {}

            current_interval = existing.get("interval_days", 0)
            current_level = existing.get("mastery_level", 0)

            if recall_score == "blank":
                next_interval = 1
                mastery_level = 1
            elif recall_score == "hesitant":
                next_interval = 3 if current_interval >= 3 else 1
                mastery_level = max(1, min(3, current_level if current_level > 0 else 2))
            elif recall_score == "instant":
                if current_interval < 1:
                    next_interval = 1
                elif current_interval == 1:
                    next_interval = 3
                elif current_interval == 3:
                    next_interval = 7
                elif current_interval == 7:
                    next_interval = 14
                else:
                    next_interval = 30
                mastery_level = min(5, current_level + 1)
            else:
                next_interval = 1
                mastery_level = 1

            now = datetime.now(timezone.utc)
            next_review = now + timedelta(days=next_interval)
            history = existing.get("history", [])
            history.append({
                "timestamp": now.isoformat(),
                "score": recall_score,
                "interval_days": next_interval,
            })
            if len(history) > 10:
                history = history[-10:]

            record = {
                "problem_id": problem_id,
                "type": problem_type,
                "last_reviewed": now.isoformat(),
                "next_review_date": next_review.isoformat(),
                "interval_days": next_interval,
                "recall_score": recall_score,
                "mastery_level": mastery_level,
                "review_count": existing.get("review_count", 0) + 1,
                "history": history,
            }
            if meta:
                for k in ("title", "pattern", "difficulty", "lc_number", "phase", "topic"):
                    if k in meta and meta[k] is not None:
                        record[k] = meta[k]

            conn.execute(
                "INSERT OR REPLACE INTO user_retention (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                (user_id, problem_id, json.dumps(record, ensure_ascii=False)),
            )
            conn.commit()
            return record
        finally:
            conn.close()


def schedule_problem_revision(
    problem_id: str,
    days_from_now: int = 1,
    problem_type: str = "python",
    meta: dict | None = None,
    user_id: str | None = None,
) -> dict:
    _ensure_initialized()
    if not user_id:
        raise PermissionError("Authentication required")
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT data_json FROM user_retention WHERE user_id = ? AND problem_id = ?",
                (user_id, problem_id),
            ).fetchone()
            existing = json.loads(row["data_json"]) if row else {}

            now = datetime.now(timezone.utc)
            next_review = now + timedelta(days=max(1, days_from_now))
            record = {
                "problem_id": problem_id,
                "type": problem_type,
                "last_reviewed": existing.get("last_reviewed"),
                "next_review_date": next_review.isoformat(),
                "interval_days": max(1, days_from_now),
                "recall_score": "scheduled",
                "mastery_level": existing.get("mastery_level", 1),
                "review_count": existing.get("review_count", 0),
                "history": existing.get("history", []),
            }
            if meta:
                for k in ("title", "pattern", "difficulty", "lc_number", "phase", "topic"):
                    if k in meta and meta[k] is not None:
                        record[k] = meta[k]

            conn.execute(
                "INSERT OR REPLACE INTO user_retention (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                (user_id, problem_id, json.dumps(record, ensure_ascii=False)),
            )
            conn.commit()
            return record
        finally:
            conn.close()


def get_retention_records(user_id: str | None = None) -> dict[str, dict]:
    _ensure_initialized()
    if not user_id:
        return {}
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT problem_id, data_json FROM user_retention WHERE user_id = ?",
                (user_id,),
            ).fetchall()
        finally:
            conn.close()
    out: dict[str, dict] = {}
    for r in rows:
        rec = json.loads(r["data_json"])
        if isinstance(rec, dict):
            out[r["problem_id"]] = rec
    return out


def get_retention_due_problems(user_id: str | None = None) -> list[dict]:
    _ensure_initialized()
    if not user_id:
        return []
    retention_map = get_retention_records(user_id=user_id)
    now_iso = datetime.now(timezone.utc).isoformat()
    due_list: list[dict] = []
    seen_ids: set[str] = set()

    for pid, rec in retention_map.items():
        if rec.get("next_review_date", "") <= now_iso:
            due_list.append(rec)
            seen_ids.add(pid)

    with _DB_LOCK:
        conn = _connect()
        try:
            nr_rows = conn.execute(
                """
                SELECT p.id, p.data_json
                FROM user_problem_progress upp
                JOIN problems p ON p.id = upp.problem_id
                WHERE upp.user_id = ? AND upp.status = 'needs_review'
                  AND (p.owner_id = '' OR p.owner_id = ?)
                """,
                (user_id, user_id),
            ).fetchall()
            sql_nr_rows = conn.execute(
                """
                SELECT question_id
                FROM user_sql_progress
                WHERE user_id = ? AND status = 'needs_review'
                """,
                (user_id,),
            ).fetchall()
        finally:
            conn.close()

    for r in nr_rows:
        pid = r["id"]
        if pid not in seen_ids:
            p = json.loads(r["data_json"])
            due_list.append({
                "problem_id": pid,
                "type": "python",
                "title": p.get("title", ""),
                "pattern": p.get("pattern", ""),
                "difficulty": p.get("difficulty", "Medium"),
                "lc_number": p.get("lc_number", 0),
                "last_reviewed": None,
                "next_review_date": now_iso,
                "interval_days": 1,
                "recall_score": "pending",
                "mastery_level": 1,
                "review_count": 0,
            })
            seen_ids.add(pid)

    if sql_nr_rows:
        from seed_data.sql_curriculum import SQL_CURRICULUM

        sql_by_id = {q["id"]: q for q in SQL_CURRICULUM}
        for sr in sql_nr_rows:
            qid = sr["question_id"]
            if qid not in seen_ids:
                q = sql_by_id.get(qid, {})
                due_list.append({
                    "problem_id": qid,
                    "type": "sql",
                    "title": q.get("title", qid),
                    "pattern": q.get("pattern", "SQL Mastery"),
                    "difficulty": q.get("difficulty", "Medium"),
                    "phase": q.get("phase_name") or q.get("phase"),
                    "lc_number": 0,
                    "last_reviewed": None,
                    "next_review_date": now_iso,
                    "interval_days": 1,
                    "recall_score": "pending",
                    "mastery_level": 1,
                    "review_count": 0,
                })
                seen_ids.add(qid)

    return due_list


def get_retention_stats(user_id: str | None = None) -> dict:
    retention_map = get_retention_records(user_id=user_id)
    due_items = get_retention_due_problems(user_id=user_id)

    total_reviewed = len(retention_map)
    due_count = len(due_items)
    mastered_count = sum(1 for r in retention_map.values() if r.get("mastery_level", 0) >= 4)
    recent_scores = [r.get("recall_score") for r in retention_map.values()]
    high_recalls = sum(1 for s in recent_scores if s in ("instant", "hesitant"))
    retention_rate = round((high_recalls / total_reviewed * 100), 1) if total_reviewed > 0 else 100.0

    return {
        "total_reviewed": total_reviewed,
        "due_count": due_count,
        "mastered_count": mastered_count,
        "retention_rate": retention_rate,
        "records": retention_map,
    }


# ---------------------------------------------------------------------------
# Personal Code Vault (User-Scoped)
# ---------------------------------------------------------------------------

def _normalize_solution_languages(record: dict) -> dict[str, dict]:
    langs_map: dict[str, dict] = {}
    existing_langs = record.get("languages")
    if isinstance(existing_langs, dict):
        for lang_key, entry in existing_langs.items():
            if isinstance(entry, dict) and entry.get("code"):
                langs_map[str(lang_key)] = dict(entry)
    top_code = record.get("code")
    top_lang = str(record.get("type") or "python")
    if top_code and top_lang not in langs_map:
        langs_map[top_lang] = {
            "code": top_code,
            "type": top_lang,
            "saved_at": record.get("saved_at", ""),
            "character_count": record.get("character_count", len(top_code)),
            "lines_count": record.get("lines_count", len(top_code.split("\n"))),
        }
    return langs_map


def save_user_solution(
    problem_id: str,
    code: str,
    problem_type: str = "python",
    meta: dict | None = None,
    user_id: str | None = None,
) -> dict:
    _ensure_initialized()
    if not user_id:
        raise PermissionError("Authentication required")
    now_iso = datetime.now(timezone.utc).isoformat()
    lang_key = str(problem_type or "python")
    lang_entry = {
        "type": lang_key,
        "code": code,
        "saved_at": now_iso,
        "character_count": len(code),
        "lines_count": len(code.split("\n")),
    }
    if meta and isinstance(meta, dict):
        reserved = {"problem_id", "code", "type", "saved_at", "languages"}
        lang_entry.update({k: v for k, v in meta.items() if k not in reserved})

    with _DB_LOCK:
        conn = _connect()
        try:
            existing_row = conn.execute(
                "SELECT data_json FROM user_solutions_v2 WHERE user_id = ? AND problem_id = ?",
                (user_id, problem_id),
            ).fetchone()
            existing_rec = json.loads(existing_row["data_json"]) if existing_row else {}
            langs_map = _normalize_solution_languages(existing_rec) if isinstance(existing_rec, dict) else {}
            langs_map[lang_key] = lang_entry
            record = {
                "problem_id": problem_id,
                **lang_entry,
                "languages": langs_map,
            }
            conn.execute(
                "INSERT OR REPLACE INTO user_solutions_v2 (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                (user_id, problem_id, json.dumps(record, ensure_ascii=False)),
            )
            conn.commit()
        finally:
            conn.close()
    return record


def get_user_solution(problem_id: str, user_id: str | None = None, language: str | None = None) -> dict | None:
    _ensure_initialized()
    if not user_id:
        return None
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT data_json FROM user_solutions_v2 WHERE user_id = ? AND problem_id = ?",
                (user_id, problem_id),
            ).fetchone()
        finally:
            conn.close()
    if not row:
        return None
    rec = json.loads(row["data_json"])
    langs_map = _normalize_solution_languages(rec)
    rec["languages"] = langs_map
    if language:
        chosen = langs_map.get(language)
        if chosen:
            return {
                "problem_id": problem_id,
                **chosen,
                "languages": langs_map,
            }
        return {
            "problem_id": problem_id,
            "type": language,
            "code": None,
            "languages": langs_map,
        }
    return rec


def get_all_user_solutions(user_id: str | None = None) -> dict:
    _ensure_initialized()
    if not user_id:
        return {}
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT problem_id, data_json FROM user_solutions_v2 WHERE user_id = ?",
                (user_id,),
            ).fetchall()
        finally:
            conn.close()
    out: dict[str, dict] = {}
    for r in rows:
        rec = json.loads(r["data_json"])
        if isinstance(rec, dict):
            rec["languages"] = _normalize_solution_languages(rec)
            out[r["problem_id"]] = rec
    return out


# ---------------------------------------------------------------------------
# Persistent SQL Progress (User-Scoped)
# ---------------------------------------------------------------------------

def get_sql_progress_map(user_id: str | None = None) -> dict[str, str]:
    _ensure_initialized()
    if not user_id:
        return {}
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT question_id, status FROM user_sql_progress WHERE user_id = ?",
                (user_id,),
            ).fetchall()
        finally:
            conn.close()
    return {r["question_id"]: r["status"] for r in rows}


def update_sql_progress_db(question_id: str, status: str, user_id: str | None = None) -> dict[str, str]:
    _ensure_initialized()
    if not user_id:
        raise PermissionError("Authentication required")
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO user_sql_progress (user_id, question_id, status, updated_at) VALUES (?, ?, ?, ?)",
                (user_id, question_id, status, now_iso),
            )
            if status == "mastered":
                _advance_due_retention_on_mastered(conn, user_id, question_id, now_dt)
            conn.commit()
        finally:
            conn.close()
    return {"question_id": question_id, "status": status}


# ---------------------------------------------------------------------------
# Persistent User Notes ("Aha Moments", User-Scoped)
# ---------------------------------------------------------------------------

def save_user_note(problem_id: str, content: str, user_id: str | None = None) -> dict[str, str]:
    _ensure_initialized()
    if not user_id:
        raise PermissionError("Authentication required")
    now_iso = datetime.now(timezone.utc).isoformat()
    cleaned = content or ""
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO user_notes_v2 (user_id, problem_id, content, updated_at) VALUES (?, ?, ?, ?)",
                (user_id, problem_id, cleaned, now_iso),
            )
            conn.commit()
        finally:
            conn.close()
    return {"problem_id": problem_id, "content": cleaned, "updated_at": now_iso}


def get_user_note(problem_id: str, user_id: str | None = None) -> dict[str, str]:
    _ensure_initialized()
    if not user_id:
        return {"problem_id": problem_id, "content": "", "updated_at": ""}
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT problem_id, content, updated_at FROM user_notes_v2 WHERE user_id = ? AND problem_id = ?",
                (user_id, problem_id),
            ).fetchone()
        finally:
            conn.close()
    if not row:
        return {"problem_id": problem_id, "content": "", "updated_at": ""}
    return {
        "problem_id": row["problem_id"],
        "content": row["content"],
        "updated_at": row["updated_at"],
    }


def get_all_user_notes(user_id: str | None = None) -> dict[str, dict[str, str]]:
    _ensure_initialized()
    if not user_id:
        return {}
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT problem_id, content, updated_at FROM user_notes_v2 WHERE user_id = ?",
                (user_id,),
            ).fetchall()
        finally:
            conn.close()
    return {
        r["problem_id"]: {
            "problem_id": r["problem_id"],
            "content": r["content"],
            "updated_at": r["updated_at"],
        }
        for r in rows
        if r["content"]
    }


# ---------------------------------------------------------------------------
# AI Mock Interviews & User Resume Digest (User-Scoped)
# ---------------------------------------------------------------------------

def save_user_resume(user_id: str, resume_data: dict[str, Any]) -> dict[str, Any]:
    _ensure_initialized()
    now_iso = datetime.now(timezone.utc).isoformat()
    payload = dict(resume_data)
    payload["updated_at"] = now_iso
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO user_resumes (user_id, data_json, updated_at) VALUES (?, ?, ?)",
                (user_id, json.dumps(payload, ensure_ascii=False), now_iso),
            )
            conn.commit()
        finally:
            conn.close()
    return payload


def get_user_resume(user_id: str) -> dict[str, Any] | None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute("SELECT data_json FROM user_resumes WHERE user_id = ?", (user_id,)).fetchone()
        finally:
            conn.close()
    return json.loads(row["data_json"]) if row else None


def delete_user_resume(user_id: str) -> None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute("DELETE FROM user_resumes WHERE user_id = ?", (user_id,))
            conn.commit()
        finally:
            conn.close()


def save_mock_interview(user_id: str, interview: dict[str, Any]) -> dict[str, Any]:
    _ensure_initialized()
    now_iso = datetime.now(timezone.utc).isoformat()
    record = dict(interview)
    record.setdefault("id", f"iv_{uuid.uuid4().hex[:12]}")
    record["user_id"] = user_id
    record.setdefault("created_at", now_iso)
    record["updated_at"] = now_iso
    with _DB_LOCK:
        conn = _connect()
        try:
            existing_iv = conn.execute(
                "SELECT user_id FROM mock_interviews WHERE id = ?",
                (str(record["id"]),),
            ).fetchone()
            if existing_iv is not None and existing_iv["user_id"] != user_id:
                raise PermissionError("Cannot overwrite another user's mock interview session.")
            conn.execute(
                """
                INSERT OR REPLACE INTO mock_interviews
                (id, user_id, target_role, interview_type, status, data_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(record["id"]),
                    user_id,
                    str(record.get("target_role") or "Software Engineer"),
                    str(record.get("interview_type") or "resume_deep_dive"),
                    str(record.get("status") or "active"),
                    json.dumps(record, ensure_ascii=False),
                    str(record.get("created_at") or now_iso),
                    str(record.get("updated_at") or now_iso),
                ),
            )
            conn.commit()
        finally:
            conn.close()
    return record


def get_mock_interview(user_id: str, interview_id: str) -> dict[str, Any] | None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT data_json FROM mock_interviews WHERE id = ? AND user_id = ?",
                (interview_id, user_id),
            ).fetchone()
        finally:
            conn.close()
    return json.loads(row["data_json"]) if row else None


def list_mock_interviews(user_id: str, limit: int = 20) -> list[dict[str, Any]]:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT data_json FROM mock_interviews WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        finally:
            conn.close()
    return [json.loads(r["data_json"]) for r in rows]


def delete_mock_interview(user_id: str, interview_id: str) -> None:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "DELETE FROM mock_interviews WHERE id = ? AND user_id = ?",
                (interview_id, user_id),
            )
            conn.commit()
        finally:
            conn.close()


def is_mock_interview_owned_by_other(interview_id: str, user_id: str) -> bool:
    _ensure_initialized()
    with _DB_LOCK:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT user_id FROM mock_interviews WHERE id = ?",
                (str(interview_id),),
            ).fetchone()
            return row is not None and row["user_id"] != user_id
        finally:
            conn.close()
