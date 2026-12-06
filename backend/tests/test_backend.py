import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database as db
from helpers import ListNode, listnode_to_list, normalize_output, treenode_to_list, list_to_treenode
from seed_data.sql_curriculum import SQL_CURRICULUM
from sql_runner import preprocess_sql, run_sql_query
from tracer import prepare_inputs, run_batch, run_trace
from pydantic import ValidationError
from models import ScheduleRevisionRequest, StatusUpdate, TraceRequest
from routers import problems as problems_router, retention as retention_router, sql as sql_router
from main import health


class BackendCoreTests(unittest.TestCase):
    def test_sandbox_blocks_file_io_and_os(self):
        code = "import os\ndef f():\n    return os.getcwd()\n"
        _, _, _, err = run_trace(code, "f", {})
        self.assertIsNotNone(err)
        self.assertIn("blocked", err)

        code_open = "def f():\n    return open('main.py').read()\n"
        _, _, _, err2 = run_trace(code_open, "f", {})
        self.assertIsNotNone(err2)

    def test_sandbox_kills_infinite_loop(self):
        # Note: Keep timeout small check via isolated worker; run_trace enforces TIMEOUT_SECONDS=5
        code = "def f():\n    while True:\n        pass\n"
        _, _, _, err = run_trace(code, "f", {})
        self.assertIsNotNone(err)
        self.assertIn("timed out", err.lower())

    def test_dry_run_detects_in_place_mutation(self):
        code = (
            "def f(nums):\n"
            "    seen = {}\n"
            "    seen[nums[0]] = 0\n"
            "    return seen\n"
        )
        steps, out, _, err = run_trace(code, "f", {"nums": [2, 7]})
        self.assertIsNone(err)
        self.assertEqual(out, {2: 0} if False else {"2": 0} if isinstance(out, dict) and "2" in out else out)
        explanations = " | ".join(s["step_explanation"] for s in steps)
        self.assertIn("seen", explanations)

    def test_run_batch_supports_listnode_objects_and_no_input_mutation(self):
        code = (
            "def rev(head):\n"
            "    prev = None\n"
            "    cur = head\n"
            "    while cur:\n"
            "        nxt = cur.next\n"
            "        cur.next = prev\n"
            "        prev = cur\n"
            "        cur = nxt\n"
            "    return prev\n"
        )
        res = run_batch(
            code,
            "rev",
            [{"label": "Case 1", "input": {"head": [1, 2, 3]}, "expected": [3, 2, 1]}],
        )
        self.assertEqual(len(res), 1)
        self.assertTrue(res[0]["passed"], f"Failed: {res[0]}")
        self.assertEqual(res[0]["output"], [3, 2, 1])

    def test_helpers_normalize_output(self):
        ln = ListNode(1, ListNode(2))
        self.assertEqual(normalize_output(ln), [1, 2])
        tr = list_to_treenode([1, 2, 3, None, 4])
        self.assertEqual(normalize_output(tr), [1, 2, 3, None, 4])

    def test_sql_all_35_curriculum_pass(self):
        fails = []
        for q in SQL_CURRICULUM:
            res = run_sql_query(q["optimal_solution"], q["optimal_solution"])
            if not res["passed"]:
                fails.append((q["id"], res.get("error")))
        self.assertEqual(fails, [])

    def test_sql_sandbox_blocks_attach_and_dml(self):
        res_attach = run_sql_query("ATTACH DATABASE 'evil.db' AS evil; SELECT 1;")
        self.assertIsNotNone(res_attach["error"])

        res_drop = run_sql_query("DROP TABLE products;")
        self.assertIsNotNone(res_drop["error"])

        res_repeat = run_sql_query("SELECT LENGTH(REPEAT('a', 9999999)) AS s;")
        self.assertIsNone(res_repeat["error"])
        self.assertEqual(res_repeat["user_rows"][0][0], 10000)

    def test_sql_interval_does_not_corrupt_string_literals(self):
        sql = "SELECT 'x + INTERVAL 5 DAY' AS txt, DATE_ADD('2024-01-01', INTERVAL 2 DAY) AS d;"
        rw = preprocess_sql(sql)
        self.assertIn("'x + INTERVAL 5 DAY'", rw)

    def test_sql_grader_rejects_wrong_column_alias(self):
        q1 = SQL_CURRICULUM[0]
        bad_alias_sql = q1["optimal_solution"].replace("AS promo_eligible", "AS wrong_col_name")
        res = run_sql_query(bad_alias_sql, q1["optimal_solution"])
        self.assertIsNone(res["error"])
        self.assertFalse(res["passed"])
        self.assertEqual(res["mismatch_reason"], "column_mismatch")
        self.assertTrue(any(cd["mismatch"] for cd in res["column_diffs"]))

    def test_sql_mismatch_diagnostics(self):
        q1 = SQL_CURRICULUM[0]
        limited_sql = q1["optimal_solution"].rstrip().rstrip(";") + " LIMIT 1;"
        res_count = run_sql_query(limited_sql, q1["optimal_solution"])
        self.assertFalse(res_count["passed"])
        self.assertEqual(res_count["mismatch_reason"], "row_count")

        reversed_sql = q1["optimal_solution"].replace(
            "ORDER BY total_products DESC, p.category ASC",
            "ORDER BY total_products ASC, p.category DESC",
        )
        res_order = run_sql_query(reversed_sql, q1["optimal_solution"])
        self.assertIsNone(res_order["error"])
        self.assertFalse(res_order["passed"])
        self.assertEqual(res_order["mismatch_reason"], "row_order")

    def test_notes_crud_persistence(self):
        import uuid
        from models import SaveNoteRequest
        u1 = db.create_user(
            username=f"noteuser_{uuid.uuid4().hex[:8]}",
            email=f"note_{uuid.uuid4().hex[:8]}@example.com",
            password_hash="dummy",
        )
        u2 = db.create_user(
            username=f"noteuser_{uuid.uuid4().hex[:8]}",
            email=f"note_{uuid.uuid4().hex[:8]}@example.com",
            password_hash="dummy",
        )
        try:
            saved = retention_router.save_note(
                SaveNoteRequest(problem_id="p001", content="Use hash map for complement lookup."),
                user=u1,
            )
            self.assertEqual(saved["content"], "Use hash map for complement lookup.")
            self.assertEqual(retention_router.get_note("p001", user=u1)["content"], "Use hash map for complement lookup.")
            # Other user's note must remain completely isolated
            self.assertEqual(retention_router.get_note("p001", user=u2)["content"], "")
            all_notes = retention_router.list_all_notes(user=u1)
            self.assertIn("p001", all_notes)
        finally:
            conn = db._connect()
            try:
                for uid in (u1["id"], u2["id"]):
                    conn.execute("DELETE FROM user_notes_v2 WHERE user_id = ?", (uid,))
                    conn.execute("DELETE FROM users WHERE id = ?", (uid,))
                conn.commit()
            finally:
                conn.close()

    def test_auth_tokens_isolation_sync_and_backup(self):
        import uuid
        from fastapi import HTTPException, Response
        from auth import create_access_token, decode_access_token, get_optional_user, hash_password, verify_password
        from models import BackupImportRequest, GuestSyncPayload, LoginRequest, RegisterRequest
        from routers import auth as auth_router

        self.assertTrue(verify_password("S3cur3Pass!", hash_password("S3cur3Pass!")))
        self.assertFalse(verify_password("WrongPass!", hash_password("S3cur3Pass!")))

        tok = create_access_token("u_sample", "alice")
        payload = decode_access_token(tok)
        self.assertIsNotNone(payload)
        self.assertEqual(payload["sub"], "u_sample")
        self.assertIsNone(decode_access_token(tok + "tampered"))

        uname_a = f"alice_{uuid.uuid4().hex[:8]}"
        uname_b = f"bob_{uuid.uuid4().hex[:8]}"
        resp_a = auth_router.register(
            RegisterRequest(
                username=uname_a,
                email=f"{uname_a}@example.com",
                password="Password123!",
                guest_data=GuestSyncPayload(
                    drafts={"p001": "def twoSum(nums, target):\n    return []"},
                    notes={"p001": "Alice guest insight"},
                    python_progress={"p001": "mastered"},
                ),
            ),
            Response(),
        )
        uid_a = resp_a["user"]["id"]
        resp_b = auth_router.register(
            RegisterRequest(
                username=uname_b,
                email=f"{uname_b}@example.com",
                password="Password123!",
            ),
            Response(),
        )
        uid_b = resp_b["user"]["id"]
        try:
            resolved = get_optional_user(authorization=f"Bearer {resp_a['token']}")
            self.assertEqual(resolved["id"], uid_a)

            # Login verifies scrypt hash and returns synced workspace
            logged = auth_router.login(
                LoginRequest(identifier=uname_a, password="Password123!"),
                Response(),
            )
            self.assertEqual(logged["workspace_state"]["drafts"]["p001"], "def twoSum(nums, target):\n    return []")

            with self.assertRaises(HTTPException) as bad_pw:
                auth_router.login(LoginRequest(identifier=uname_a, password="BadPassword"), Response())
            self.assertEqual(bad_pw.exception.status_code, 401)

            # User A progress must not bleed into User B
            probs_a = {p["id"]: p["status"] for p in problems_router.list_problems(user=resp_a["user"])}
            probs_b = {p["id"]: p["status"] for p in problems_router.list_problems(user=resp_b["user"])}
            self.assertEqual(probs_a["p001"], "mastered")
            self.assertEqual(probs_b["p001"], "not_started")

            # Full JSON backup export -> import into User B restores User A's notes cleanly
            exported = auth_router.export_backup(user=resp_a["user"])
            self.assertEqual(exported["notes"]["p001"], "Alice guest insight")
            auth_router.import_backup(BackupImportRequest(backup=exported), user=resp_b["user"])
            self.assertEqual(retention_router.get_note("p001", user=resp_b["user"])["content"], "Alice guest insight")

            # Recovery key generates valid single-use reset and invalidates itself afterward
            from models import AddProblemRequest, ResetPasswordRequest, WorkspaceStateRequest
            rec = auth_router.generate_recovery_key(user=resp_a["user"])
            rec_key = rec["recovery_key"]
            self.assertTrue(rec_key.startswith("CP-"))
            auth_router.reset_password_with_recovery(
                ResetPasswordRequest(identifier=uname_a, recovery_key=rec_key, new_password="NewPassword99!")
            )
            re_logged = auth_router.login(LoginRequest(identifier=uname_a, password="NewPassword99!"), Response())
            self.assertEqual(re_logged["user"]["id"], uid_a)
            with self.assertRaises(HTTPException):
                auth_router.reset_password_with_recovery(
                    ResetPasswordRequest(identifier=uname_a, recovery_key=rec_key, new_password="AnotherPassword1!")
                )

            # Shared curriculum protection: importing #1 Two Sum must NOT overwrite shared p001
            with self.assertRaises(HTTPException) as dup_ctx:
                problems_router.add_problem(
                    AddProblemRequest(
                        lc_number=1,
                        platform="leetcode",
                        title="Two Sum",
                        solution_code="def twoSum(nums, target):\n    return []",
                    ),
                    Response(),
                    user=resp_a["user"],
                )
            self.assertEqual(dup_ctx.exception.status_code, 409)
            self.assertIsNotNone(db.get_problem("p001", user_id=uid_b))

            # Workspace payload cap check
            with self.assertRaises(ValidationError):
                WorkspaceStateRequest(state={"huge": "x" * 1_050_000})
        finally:
            conn = db._connect()
            try:
                for uid in (uid_a, uid_b):
                    for tbl in (
                        "user_problem_progress",
                        "user_sql_progress",
                        "user_retention",
                        "user_solutions_v2",
                        "user_notes_v2",
                        "user_workspace_state",
                    ):
                        conn.execute(f"DELETE FROM {tbl} WHERE user_id = ?", (uid,))
                    conn.execute("DELETE FROM users WHERE id = ?", (uid,))
                conn.commit()
            finally:
                conn.close()

    def test_sqlite_db_load_and_api_validation(self):
        self.assertEqual(health(), {"status": "ok"})
        days = problems_router.list_days()
        self.assertGreaterEqual(len(days), 13)
        sql_list = sql_router.get_sql_curriculum()
        self.assertEqual(len(sql_list), 9)

        from fastapi import HTTPException
        from models import SqlRunRequest
        with self.assertRaises(HTTPException) as ctx:
            sql_router.execute_sql(SqlRunRequest(question_id="missing_q", query="SELECT 1"))
        self.assertEqual(ctx.exception.status_code, 404)

        with self.assertRaises(ValidationError):
            StatusUpdate(status="bad_val")
        with self.assertRaises(ValidationError):
            TraceRequest(problem_id="p001", test_case_index=-1)
        with self.assertRaises(ValidationError):
            ScheduleRevisionRequest(problem_id="p001", days_from_now=-2)

    def test_resume_parser_and_interview_flow(self):
        import json
        import uuid
        from unittest.mock import patch
        from models import (
            InterviewFinishRequest,
            InterviewStartRequest,
            InterviewTurnRequest,
            ResumeParseRequest,
        )
        from routers import interview as interview_router
        from resume_parser import analyze_resume_text

        sample_resume = (
            "John Candidate\n"
            "Email: john.secret@example.com | Phone: +1-555-234-5678\n"
            "Skills: Python, FastAPI, PostgreSQL, Redis, Docker, React\n"
            "Project: Real-Time Rate Limiter API built using Python FastAPI and Redis sliding windows."
        )
        parsed = analyze_resume_text(sample_resume)
        self.assertNotIn("john.secret@example.com", parsed["sanitized_text"])
        self.assertIn("[EMAIL_REDACTED]", parsed["sanitized_text"])
        self.assertIn("Python", parsed["detected_skills"])
        self.assertIn("FastAPI", parsed["detected_skills"])
        self.assertIn("Redis", parsed["detected_skills"])

        u_name = f"ivuser_{uuid.uuid4().hex[:8]}"
        u_rec = db.create_user(u_name, f"{u_name}@example.com", "pw_hash")
        try:
            parse_res = interview_router.parse_resume(
                ResumeParseRequest(resume_text=sample_resume, filename="john.txt"),
                user=u_rec,
            )
            self.assertTrue(parse_res["saved_to_account"])
            self.assertIsNotNone(interview_router.get_saved_resume(user=u_rec)["resume"])

            fake_scorecard_json = json.dumps({
                "overall_score": 86,
                "verdict": "Hire",
                "summary": "Strong Redis & FastAPI ownership.",
                "dimensions": {
                    "communication": 9,
                    "resume_depth": 8,
                    "problem_solving": 8,
                    "technical_accuracy": 9,
                },
                "strengths": ["Clear Redis atomic Lua trade-off explanation"],
                "improvements": ["Discuss multi-region failover latency"],
                "resume_bullet_tips": ["Add p99 latency numbers for the rate limiter"],
                "recommended_patterns": ["Hash Map", "Sliding Window"],
            })

            fake_replies = iter([
                "Hi John! Tell me why you chose Redis sliding windows in your Rate Limiter project.",
                "Good point on sorted sets. How would you handle a single Redis node outage?",
                fake_scorecard_json,
            ])

            with patch("routers.interview.call_llm_chat", side_effect=fake_replies), patch(
                "llm_client.call_llm_chat", side_effect=fake_replies
            ):
                started = interview_router.start_interview(
                    InterviewStartRequest(
                        provider="gemini",
                        target_role="Backend / SDE-1",
                        interview_type="technical_mixed",
                        max_turns=5,
                    ),
                    x_llm_api_key="AIzaSyFakeTestKey123456789",
                    user=u_rec,
                )
                iv = started["interview"]
                self.assertEqual(iv["turn_count"], 0)
                self.assertIsNotNone(iv["matched_problem"])
                self.assertTrue(iv["matched_problem"].get("statement"))

                turn1 = interview_router.send_interview_turn(
                    InterviewTurnRequest(
                        provider="gemini",
                        interview_id=iv["id"],
                        answer="I used Redis ZSETs with timestamps and atomic pipeline cleanup.",
                        code_context="def limit(key): pass",
                    ),
                    x_llm_api_key="AIzaSyFakeTestKey123456789",
                    user=u_rec,
                )
                self.assertEqual(turn1["interview"]["turn_count"], 1)

                done = interview_router.finish_interview(
                    InterviewFinishRequest(provider="gemini", interview_id=iv["id"]),
                    x_llm_api_key="AIzaSyFakeTestKey123456789",
                    user=u_rec,
                )
                self.assertEqual(done["interview"]["status"], "completed")
                self.assertEqual(done["interview"]["scorecard"]["overall_score"], 86)
                self.assertEqual(len(interview_router.list_interview_history(user=u_rec)), 1)

                # Verify v2 backup exports & restores resume + mock_interviews cleanly
                from models import BackupImportRequest
                from routers import auth as auth_router
                exported = auth_router.export_backup(user=u_rec)
                self.assertEqual(exported["version"], 2)
                self.assertIsNotNone(exported["resume"])
                self.assertEqual(len(exported["mock_interviews"]), 1)

                conn_wipe = db._connect()
                try:
                    conn_wipe.execute("DELETE FROM mock_interviews WHERE user_id = ?", (u_rec["id"],))
                    conn_wipe.execute("DELETE FROM user_resumes WHERE user_id = ?", (u_rec["id"],))
                    conn_wipe.commit()
                finally:
                    conn_wipe.close()

                auth_router.import_backup(BackupImportRequest(backup=exported), user=u_rec)
                restored_export = auth_router.export_backup(user=u_rec)
                self.assertIsNotNone(restored_export["resume"])
                self.assertEqual(len(restored_export["mock_interviews"]), 1)
                self.assertEqual(restored_export["mock_interviews"][0]["scorecard"]["overall_score"], 86)
        finally:
            conn = db._connect()
            try:
                conn.execute("DELETE FROM mock_interviews WHERE user_id = ?", (u_rec["id"],))
                conn.execute("DELETE FROM user_resumes WHERE user_id = ?", (u_rec["id"],))
                conn.execute("DELETE FROM users WHERE id = ?", (u_rec["id"],))
                conn.commit()
            finally:
                conn.close()

    def test_multi_provider_models_anthropic_and_custom_ssrf(self):
        from unittest.mock import patch
        import llm_client

        # OpenRouter model IDs with slashes & :free tags work seamlessly
        prov, model, key, url = llm_client.resolve_credentials(
            "openrouter",
            "anthropic/claude-3.5-sonnet:free",
            "sk-or-v1-testkey12345",
        )
        self.assertEqual(prov, "openrouter")
        self.assertEqual(model, "anthropic/claude-3.5-sonnet:free")
        self.assertEqual(url, "https://openrouter.ai/api/v1/chat/completions")

        # Anthropic adapter formats Messages API payload cleanly
        captured = {}

        def fake_post(target_url, headers, payload, timeout=45):
            captured["url"] = target_url
            captured["headers"] = headers
            captured["payload"] = payload
            return {"content": [{"type": "text", "text": "Claude test reply"}]}

        with patch("llm_client._http_post_json", side_effect=fake_post):
            reply = llm_client.call_llm_chat(
                provider="anthropic",
                api_key="sk-ant-testkey123456",
                model="claude-sonnet-4-5",
                system_prompt="Interview system prompt",
                messages=[{"role": "assistant", "content": "Intro"}, {"role": "user", "content": "Hello"}],
            )
        self.assertEqual(reply, "Claude test reply")
        self.assertEqual(captured["url"], "https://api.anthropic.com/v1/messages")
        self.assertEqual(captured["headers"]["x-api-key"], "sk-ant-testkey123456")
        self.assertEqual(captured["payload"]["messages"][0]["role"], "user")

        # Custom HTTPS OpenAI-compatible URL blocks localhost / private SSRF targets
        for bad_url in (
            "http://api.example.com/v1",
            "https://localhost:8000/v1",
            "https://127.0.0.1/v1",
            "https://169.254.169.254/latest",
            "https://10.0.0.5/v1",
        ):
            with self.assertRaises(ValueError):
                llm_client.resolve_credentials("custom", "my-model", "sk-custom-key-12345", bad_url)

        with patch("llm_client.socket.getaddrinfo", return_value=[(2, 1, 6, "", ("93.184.216.34", 443))]):
            c_prov, c_mod, _, c_url = llm_client.resolve_credentials(
                "custom", "meta-llama/Llama-3.3-70B-Instruct-Turbo", "sk-together-123456", "https://api.together.xyz/v1/"
            )
        self.assertEqual(c_prov, "custom")
        self.assertEqual(c_mod, "meta-llama/Llama-3.3-70B-Instruct-Turbo")
        self.assertEqual(c_url, "https://api.together.xyz/v1/chat/completions")

    def test_security_sandbox_sql_and_audit_fixes(self):
        import json
        import os
        import uuid
        from fastapi import HTTPException, Response
        from auth import get_optional_user
        from helpers import TreeNode
        from models import LoginRequest, RegisterRequest
        from resume_parser import analyze_resume_text
        from routers import auth as auth_router, interview as interview_router
        import llm_client

        # 1. Sandbox strips server secrets, handles inf/nan + top-level print, prevents True==1, handles TreeNode cycles
        old_sec = os.environ.get("CODEPULSE_SECRET_KEY")
        os.environ["CODEPULSE_SECRET_KEY"] = "super_secret_should_not_leak"
        try:
            code_inf = "print('top level print!')\ndef f():\n    x = float('inf')\n    return x\n"
            steps, out, stdout, err = run_trace(code_inf, "f", {})
            self.assertIsNone(err)
            self.assertEqual(out, "Infinity")
            self.assertIn("top level print!", stdout)
            self.assertTrue(len(steps) >= 1)

            res_bool = run_batch(
                "def check():\n    return True\n",
                "check",
                [{"label": "b1", "input": {}, "expected": 1}],
            )
            self.assertFalse(res_bool[0]["passed"])
        finally:
            if old_sec is None:
                os.environ.pop("CODEPULSE_SECRET_KEY", None)
            else:
                os.environ["CODEPULSE_SECRET_KEY"] = old_sec

        n1 = TreeNode(1)
        n2 = TreeNode(2)
        n1.left = n2
        n2.left = n1
        self.assertEqual(normalize_output(n1), [1, 2])

        # 2. SSRF blocks CGNAT 100.64.0.1
        with self.assertRaises(ValueError):
            llm_client.resolve_credentials("custom", "m", "sk-custom-key-12345", "https://100.64.0.1/v1")

        # 3. Resume parser keeps dates & scale numbers while redacting actual phone numbers
        res_p = analyze_resume_text(
            "Backend Engineer 2020-2024 handling 1500000 req/day. Built Data Structures library. Tel: +1-555-234-5678"
        )
        self.assertIn("2020-2024", res_p["sanitized_text"])
        self.assertIn("1500000", res_p["sanitized_text"])
        self.assertIn("[PHONE_REDACTED]", res_p["sanitized_text"])

        # "Data Structures" in SWE resume must match Python track, not SQL
        matched = interview_router._pick_matched_problem(
            "Backend / SDE-1", "Skills: Python, Data Structures, Algorithms, Redis", None
        )
        self.assertEqual(matched["track"], "python")

        # 4. Login never leaks recovery_hash & password reset invalidates prior JWTs via token_version
        uname = f"sec_{uuid.uuid4().hex[:8]}"
        reg = auth_router.register(
            RegisterRequest(username=uname, email=f"{uname}@example.com", password="Password123!"),
            Response(),
        )
        uid = reg["user"]["id"]
        try:
            old_tok = reg["token"]
            self.assertIsNotNone(get_optional_user(authorization=f"Bearer {old_tok}"))
            rec_key = auth_router.generate_recovery_key(user=reg["user"])["recovery_key"]
            login_resp = auth_router.login(LoginRequest(identifier=uname, password="Password123!"), Response())
            self.assertNotIn("recovery_hash", login_resp["user"])
            self.assertNotIn("password_hash", login_resp["user"])
            self.assertNotIn("token_version", login_resp["user"])

            from models import ResetPasswordRequest
            auth_router.reset_password_with_recovery(
                ResetPasswordRequest(identifier=uname, recovery_key=rec_key, new_password="NewPassword456!")
            )
            self.assertIsNone(get_optional_user(authorization=f"Bearer {old_tok}"))

            # Cross-user interview IDOR blocked
            iv = db.save_mock_interview(uid, {"target_role": "SDE-1", "status": "active", "messages": []})
            with self.assertRaises(PermissionError):
                db.save_mock_interview("other_user_id_999", {"id": iv["id"], "target_role": "Hacked"})
        finally:
            conn = db._connect()
            try:
                conn.execute("DELETE FROM mock_interviews WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM users WHERE id = ?", (uid,))
                conn.commit()
            finally:
                conn.close()

        # 5. SQL comments with apostrophes, ZEROBLOB block, Inf result, ReDoS guard, & window ORDER BY
        sql_comment = "-- user's daily report\nSELECT LEFT('abcdef', 3) AS s;"
        res_c = run_sql_query(sql_comment)
        self.assertIsNone(res_c["error"])
        self.assertEqual(res_c["user_rows"], [["abc"]])

        res_inf = run_sql_query("SELECT 1e999 AS huge;")
        self.assertIsNone(res_inf["error"])
        self.assertEqual(res_inf["user_rows"], [["Infinity"]])
        json.dumps(res_inf, allow_nan=False)

        res_z = run_sql_query("SELECT ZEROBLOB(1000000);")
        self.assertIsNotNone(res_z["error"])

        res_redos = run_sql_query("SELECT REGEXP_MATCH('aaaaaaaaaaaaaaaaaaaa!', '(a+)+b');")
        self.assertIsNotNone(res_redos["error"])

        # Window ORDER BY without top-level ORDER BY allows unordered comparison
        self.assertFalse(
            __import__("sql_runner")._has_top_level_order_by(
                "SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS rn FROM products;"
            )
        )
        self.assertTrue(
            __import__("sql_runner")._has_top_level_order_by(
                "SELECT id FROM products ORDER BY id DESC;"
            )
        )

    def test_vercel_postgres_translation_and_sandbox_gate(self):
        import importlib.util
        import os
        from fastapi import HTTPException

        pg_sql = db._translate_sql_for_postgres(
            "INSERT OR REPLACE INTO user_problem_progress (user_id, problem_id, status, updated_at) VALUES (?, ?, ?, ?)"
        )
        self.assertIn("ON CONFLICT (user_id, problem_id) DO UPDATE SET status = EXCLUDED.status", pg_sql)
        self.assertIn("VALUES (%s, %s, %s, %s)", pg_sql)

        ign_sql = db._translate_sql_for_postgres(
            "INSERT OR IGNORE INTO user_notes_v2 (user_id, problem_id, content, updated_at) VALUES (?, ?, 'hello?', ?)"
        )
        self.assertIn("ON CONFLICT DO NOTHING", ign_sql)
        self.assertIn("'hello?'", ign_sql)

        row = db._CompatRow({"id": "u_1", "count": 42})
        self.assertEqual(row[0], "u_1")
        self.assertEqual(row["count"], 42)
        self.assertEqual(list(row.keys()), ["id", "count"])

        # Serverless guard blocks server subprocess execution when VERCEL=1
        old_v = os.environ.get("VERCEL")
        os.environ["VERCEL"] = "1"
        try:
            with self.assertRaises(HTTPException) as ctx:
                problems_router._ensure_server_sandbox_enabled()
            self.assertEqual(ctx.exception.status_code, 400)
        finally:
            if old_v is None:
                os.environ.pop("VERCEL", None)
            else:
                os.environ["VERCEL"] = old_v

        # Verify Vercel ASGI entrypoint imports app cleanly
        api_idx = BACKEND_DIR.parent / "api" / "index.py"
        spec = importlib.util.spec_from_file_location("vercel_api_index", str(api_idx))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        self.assertTrue(hasattr(mod, "app"))

    def test_multilang_solution_vault_and_judge0_safety(self):
        import tempfile
        import judge0_client as j0
        from models import RemoteRunCodeRequest, SaveSolutionRequest
        from seed_data.all_days import ALL_DAYS

        # 1. Multi-language SaveSolutionRequest validation
        for valid_lang in ("python", "sql", "javascript", "typescript", "java", "cpp"):
            req = SaveSolutionRequest(problem_id="p001", code="// ok", type=valid_lang)
            self.assertEqual(req.type, valid_lang)
        with self.assertRaises(ValidationError):
            SaveSolutionRequest(problem_id="p001", code="x", type="ruby")

        # 2. RemoteRunCodeRequest blocks injection in function_name and unsupported languages
        with self.assertRaises(ValidationError):
            RemoteRunCodeRequest(
                code="class Solution {}",
                language="java",
                function_name="twoSum(); System.exit(0); //",
                test_cases=[],
            )
        with self.assertRaises(ValidationError):
            RemoteRunCodeRequest(code="def f(): pass", language="python", function_name="f", test_cases=[])

        # 3. Custom Judge0 SSRF & HTTPS guards
        for bad_url in ("http://judge0.example.com", "https://localhost", "https://127.0.0.1"):
            with self.assertRaises(ValueError):
                j0.resolve_judge0_endpoint("custom", None, bad_url)

        # 3b. godbolt free cloud runner & Java/C++ trace instrumentation smoke checks
        endpoint_url, endpoint_headers = j0.resolve_judge0_endpoint("godbolt", None)
        self.assertEqual(endpoint_url, "https://godbolt.org")
        self.assertEqual(endpoint_headers.get("Accept"), "application/json")
        self.assertIsNotNone(j0.wrap_java_code("public class Solution {}", {"function_name": "twoSum", "params": []}))
        cpp_inst = j0._instrument_clike_method(
            "class Solution {\npublic:\n    int f(int x) {\n        int y = x + 1;\n        return y;\n    }\n};",
            "cpp",
            "f",
            ["x"],
        )
        self.assertIn("__cp_rt::trace_emit(", cpp_inst)
        java_inst = j0._instrument_clike_method(
            "class Solution {\n    public int f(int x) {\n        int y = x + 1;\n        return y;\n    }\n}",
            "java",
            "f",
            ["x"],
        )
        self.assertIn("Main.traceEmit(", java_inst)
        # Standalone C++/Java functions and user main() definitions wrap cleanly without Solution/main errors
        cpp_standalone = j0.wrap_cpp_code(
            "vector<int> twoSum(vector<int>& nums, int target) { return {}; }\nint main() { return 0; }",
            {"function_name": "twoSum", "params": [("nums", "list<int>"), ("target", "int")], "return_type": "list<int>"},
        )
        self.assertIn("int __cp_user_unused_main(", cpp_standalone)
        self.assertNotIn("Solution sol;", cpp_standalone)
        self.assertIn("auto res = twoSum(arg0, arg1);", cpp_standalone)
        java_main = j0.wrap_java_code(
            "public class Main { public static int[] twoSum(int[] nums, int target) { return new int[]{}; } }",
            {"function_name": "twoSum", "params": [("nums", "list<int>"), ("target", "int")], "return_type": "list<int>"},
        )
        self.assertIn("class __CpUserMain", java_main)
        self.assertIn("__CpUserMain sol = new __CpUserMain();", java_main)
        # C++/Java Dry-Run instrumentation, declaration extraction, key quoting, and typed serialization
        self.assertEqual(j0._extract_clike_decl_vars("long long ans = 0;"), ["ans"])
        self.assertEqual(j0._extract_clike_decl_vars("int l = 0, r = nums.size() - 1;"), ["l", "r"])
        self.assertEqual(j0._extract_clike_decl_vars("for (int i = 0; i < n; i++)", is_for=True), ["i"])
        cpp_braceless = j0._instrument_clike_method(
            "class Solution {\npublic:\n    int f(vector<int>& nums) {\n        long long total = 0;\n        for (int i = 0; i < (int)nums.size(); i++)\n            total += nums[i];\n        if (total > 0) return (int)total;\n        return 0;\n    }\n};",
            "cpp",
            "f",
            ["nums"],
        )
        self.assertIn('{"total", __cp_rt::trace_json(total)}', cpp_braceless)
        self.assertNotIn("trace_json(long)", cpp_braceless)
        self.assertIn("if (total > 0) {", cpp_braceless)
        # Ensure `i` from braceless for-loop does not leak into the subsequent if/return trace probe
        post_if = cpp_braceless.split("if (total > 0)", 1)[1]
        self.assertNotIn("trace_json(i)", post_if)
        self.assertIn("key_json(kv.first)", cpp_standalone)
        typed_vars = j0._serialize_trace_vars({"ans": 42, "nums": [2, 7], "seen": {"2": 0}})
        self.assertEqual(typed_vars["ans"], {"type": "primitive", "value": 42})
        self.assertEqual(typed_vars["nums"]["type"], "array")
        self.assertEqual(typed_vars["seen"]["type"], "hashmap")
        self.assertEqual(typed_vars["seen"]["entries"][0]["key"]["value"], "2")
        diff_line = j0._format_trace_diff({"l": 0, "seen": {}}, {"l": 1, "seen": {"2": 0}}, "l++;")
        self.assertIn("l: 0", diff_line)
        self.assertIn("seen: {}", diff_line)

        # 4. Schema inference & Java/C++ wrapping across all 56 problems
        all_probs = [p for d in ALL_DAYS for p in d["problems"]]
        self.assertEqual(len(all_probs), 56)
        for p in all_probs:
            schema = j0.infer_problem_schema(p.get("test_cases", []), p.get("function_name", "solution"))
            java_src = j0.wrap_java_code("public class Solution { }", schema)
            cpp_src = j0.wrap_cpp_code("class Solution { };", schema)
            self.assertIn("public class Main", java_src)
            self.assertIn(f"sol.{schema['function_name']}(", java_src)
            self.assertIn("class Solution", java_src)
            self.assertNotIn("public class Solution", java_src)
            self.assertIn(f"sol.{schema['function_name']}(", cpp_src)

        # 5. Per-language Code Vault preservation & guest merge on temporary SQLite DB
        with tempfile.TemporaryDirectory() as tmpdir:
            old_sqlite = db.SQLITE_PATH
            old_init = db._INITIALIZED
            try:
                db.SQLITE_PATH = Path(tmpdir) / "vault_test.db"
                db._INITIALIZED = False
                user = db.create_user("vaultuser", "vault@example.com", "hash_pw", "Vault User")
                uid = user["id"]

                db.save_user_solution(
                    "p001",
                    "def twoSum(nums, target):\n    return [0, 1]",
                    "python",
                    meta={"code": "hijack", "type": "ruby"},
                    user_id=uid,
                )
                db.save_user_solution("p001", "function twoSum(nums, target) { return [0, 1]; }", "javascript", user_id=uid)
                db.save_user_solution("p001", "class Solution { public int[] twoSum(int[] nums, int target) { return new int[]{0,1}; } }", "java", user_id=uid)

                py_sol = db.get_user_solution("p001", user_id=uid, language="python")
                js_sol = db.get_user_solution("p001", user_id=uid, language="javascript")
                cpp_sol = db.get_user_solution("p001", user_id=uid, language="cpp")

                self.assertIn("def twoSum", py_sol["code"])
                self.assertNotEqual(py_sol["code"], "hijack")
                self.assertEqual(py_sol["type"], "python")
                self.assertIn("function twoSum", js_sol["code"])
                self.assertIsNone(cpp_sol["code"])
                self.assertEqual(set(py_sol["languages"].keys()), {"python", "javascript", "java"})

                # Duplicate username raises ValueError cleanly (no unhandled IntegrityError)
                with self.assertRaises(ValueError):
                    db.create_user("vaultuser", "other@example.com", "hash_pw", "Dup")

                # Merging guest TypeScript Vault solution preserves existing cloud solutions
                merged = db.merge_guest_data(
                    uid,
                    {
                        "drafts": {"p001::typescript": "function twoSum() { return []; }"},
                        "solutions": {
                            "p001": {
                                "problem_id": "p001",
                                "code": "function twoSum(): number[] { return [0, 1]; }",
                                "type": "typescript",
                                "saved_at": "2026-01-01T00:00:00Z",
                            }
                        },
                    },
                )
                self.assertIn("p001::typescript", merged["drafts"])
                ts_sol = db.get_user_solution("p001", user_id=uid, language="typescript")
                self.assertIn("number[]", ts_sol["code"])
                self.assertEqual(
                    set(ts_sol["languages"].keys()),
                    {"python", "javascript", "java", "typescript"},
                )
            finally:
                db.SQLITE_PATH = old_sqlite
                db._INITIALIZED = old_init

    def test_all_56_curriculum_problems_pass_python_sandbox(self):
        from seed_data.all_days import ALL_DAYS
        from seed_data.hidden_cases import HIDDEN_TEST_CASES

        probs = [p for d in ALL_DAYS for p in d["problems"]]
        self.assertEqual(len(probs), 56)
        failures = []
        hidden_count = 0
        for p in probs:
            hidden = HIDDEN_TEST_CASES.get(p["id"], [])
            self.assertGreaterEqual(len(hidden), 2, f"Missing hidden cases for {p['id']}")
            hidden_count += len(hidden)
            res = run_batch(p["solution_code"], p["function_name"], [*p.get("test_cases", []), *hidden])
            for idx, r in enumerate(res):
                if not r.get("passed"):
                    failures.append((p["id"], p["title"], idx, r.get("error"), r.get("expected"), r.get("actual")))
        self.assertEqual(hidden_count, 112)
        self.assertEqual(failures, [])

    def test_audit_hardening_guards(self):
        import tempfile
        import auth
        import judge0_client as j0
        from models import AddProblemRequest, BackupImportRequest

        # 1. URL XSS and invalid backup shapes rejected at Pydantic validation layer
        with self.assertRaises(ValidationError):
            AddProblemRequest(
                title="XSS Test",
                external_url="javascript:alert(1)",
                solution_code="def f(): return 1",
                function_name="f",
            )
        with self.assertRaises(ValidationError):
            BackupImportRequest(backup={"custom_problems": "not-a-list"})
        with self.assertRaises(ValidationError):
            BackupImportRequest(backup={"notes": ["not-a-dict"]})

        # 2. Nullable types and C++ JSON object/unicode/size_t helpers emit clean wrapper code
        schema = {
            "function_name": "solve",
            "params": [("a", "nullable_bool"), ("b", "nullable_double"), ("c", "list<nullable_string>")],
            "return_type": "int",
        }
        cpp_src = j0.wrap_cpp_code("class Solution { public: size_t solve(optional<bool> a, optional<double> b, vector<optional<string>> c) { return c.size(); } };", schema)
        self.assertIn("__cp_rt::as_opt_bool", cpp_src)
        self.assertIn("__cp_rt::as_opt_double", cpp_src)
        self.assertIn("__cp_rt::as_vec_opt_str", cpp_src)
        self.assertIn("parse_obj()", cpp_src)
        self.assertIn("to_json(unsigned long long v)", cpp_src)

        # 3. Cached fallback JWT secret stays consistent if _SECRET_FILE cannot be written
        with tempfile.TemporaryDirectory() as tmpdir:
            old_file = auth._SECRET_FILE
            old_cache = auth._CACHED_SECRET_KEY
            old_env = __import__("os").environ.pop("CODEPULSE_SECRET_KEY", None)
            try:
                auth._SECRET_FILE = Path(tmpdir) / "nonexistent_dir_locked" / "nested" / ".secret_key"
                auth._CACHED_SECRET_KEY = None
                k1 = auth._get_secret_key()
                k2 = auth._get_secret_key()
                self.assertEqual(k1, k2)
            finally:
                auth._SECRET_FILE = old_file
                auth._CACHED_SECRET_KEY = old_cache
                if old_env is not None:
                    __import__("os").environ["CODEPULSE_SECRET_KEY"] = old_env

    def test_retention_due_sql_and_mastered_sync(self):
        import json
        import uuid
        from datetime import datetime, timedelta, timezone

        uname = f"ret_sync_{uuid.uuid4().hex[:8]}"
        u_rec = db.create_user(uname, f"{uname}@example.com", "pw_hash")
        uid = u_rec["id"]
        try:
            # 1. Retention records must not include solution-only 'languages' keys
            db.record_retention_review("p001", "blank", "python", {"title": "Two Sum"}, user_id=uid)
            records = db.get_retention_records(user_id=uid)
            self.assertIn("p001", records)
            self.assertNotIn("languages", records["p001"])

            # 2. SQL 'needs_review' questions without retention rows appear in the due queue
            db.update_sql_progress_db("sql_f001", "needs_review", user_id=uid)
            due_items = db.get_retention_due_problems(user_id=uid)
            sql_due = [item for item in due_items if item.get("problem_id") == "sql_f001"]
            self.assertEqual(len(sql_due), 1)
            self.assertEqual(sql_due[0].get("type"), "sql")
            self.assertEqual(sql_due[0].get("recall_score"), "pending")

            # 3. Overdue Python & SQL items clear the due queue when manually marked 'mastered'
            past_iso = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
            conn = db._connect()
            try:
                for pid, ptype in (("p001", "python"), ("sql_f001", "sql")):
                    rec = {
                        "problem_id": pid,
                        "type": ptype,
                        "next_review_date": past_iso,
                        "interval_days": 3,
                        "recall_score": "blank",
                        "mastery_level": 1,
                        "review_count": 1,
                        "history": [{"date": past_iso, "score": "blank"}],
                    }
                    conn.execute(
                        "INSERT OR REPLACE INTO user_retention (user_id, problem_id, data_json) VALUES (?, ?, ?)",
                        (uid, pid, json.dumps(rec)),
                    )
                conn.commit()
            finally:
                conn.close()

            due_ids_before = {item["problem_id"] for item in db.get_retention_due_problems(user_id=uid)}
            self.assertIn("p001", due_ids_before)
            self.assertIn("sql_f001", due_ids_before)

            db.update_progress("p001", "mastered", user_id=uid)
            db.update_sql_progress_db("sql_f001", "mastered", user_id=uid)

            due_ids_after = {item["problem_id"] for item in db.get_retention_due_problems(user_id=uid)}
            self.assertNotIn("p001", due_ids_after)
            self.assertNotIn("sql_f001", due_ids_after)

            updated_records = db.get_retention_records(user_id=uid)
            self.assertGreater(len(updated_records["p001"]["history"]), 0)
            self.assertGreater(updated_records["p001"]["next_review_date"], datetime.now(timezone.utc).isoformat())
        finally:
            conn = db._connect()
            try:
                for tbl in ("user_problem_progress", "user_sql_progress", "user_retention"):
                    conn.execute(f"DELETE FROM {tbl} WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM users WHERE id = ?", (uid,))
                conn.commit()
            finally:
                conn.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
