"""
Comprehensive Stage 0 + Stage 1 verification suite:
  1. Stage 0 P0 security: subprocess env scrubbing across all 6 task runners + AST wallet fix
  2. Dual DB layer: Local SQLite (15 tables, FK, system presets, demo 1:N seed) + Turso Hrana v2 HTTP mock
  3. End-to-end HTTP tests: closed registration (platform code + interview code + max_uses),
     login, logout, profile + password session_version revocation, 2-role teams (team_lead/member),
     admin-only /api/ai/config & /api/admin/invite-codes, demo showcase reset.
"""

from __future__ import annotations

import http.client
import json
import os
import sqlite3
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

_REPO_ROOT = str(Path(__file__).resolve().parents[1])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from backend import auth as auth_mod
from backend.code_analyzer import analyze_code_quality
from backend.db import (
    TursoHttpAdapter,
    create_database,
    hash_password,
    normalize_turso_http_url,
    set_db,
    verify_password,
)
from backend.server import AppHandler
from tasks.registry import list_runnable_tasks, run_task_tests


class _MockTursoHandler(BaseHTTPRequestHandler):
    """Minimal in-memory Hrana v2 /v2/pipeline HTTP server backed by sqlite3 for protocol testing."""

    mem_conn: sqlite3.Connection | None = None
    expected_token = "test-turso-token-xyz"
    requests_seen: list[dict] = []

    def log_message(self, fmt, *args):
        pass

    def do_POST(self):
        if self.path != "/v2/pipeline":
            self.send_response(404)
            self.end_headers()
            return
        if self.headers.get("Authorization") != f"Bearer {self.expected_token}":
            self.send_response(401)
            self.end_headers()
            self.wfile.write(b'{"error":"unauthorized"}')
            return
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length).decode("utf-8"))
        self.requests_seen.append(body)

        conn = self.__class__.mem_conn
        assert conn is not None

        def _decode_arg(a):
            t = a.get("type")
            if t == "null":
                return None
            if t == "integer":
                return int(a["value"])
            if t == "float":
                return float(a["value"])
            return a.get("value")

        def _encode_cell(v):
            if v is None:
                return {"type": "null"}
            if isinstance(v, int):
                return {"type": "integer", "value": str(v)}
            if isinstance(v, float):
                return {"type": "float", "value": v}
            return {"type": "text", "value": str(v)}

        def _exec_stmt(stmt):
            sql = stmt["sql"]
            args = [_decode_arg(a) for a in (stmt.get("args") or [])]
            cur = conn.execute(sql, args)
            cols = [{"name": d[0]} for d in (cur.description or [])]
            rows = [[_encode_cell(v) for v in r] for r in cur.fetchall()] if cur.description else []
            return {
                "cols": cols,
                "rows": rows,
                "affected_row_count": cur.rowcount if cur.rowcount >= 0 else 0,
                "last_insert_rowid": cur.lastrowid,
            }

        results = []
        for req in body.get("requests") or []:
            rtype = req.get("type")
            if rtype == "execute":
                res = _exec_stmt(req["stmt"])
                conn.commit()
                results.append({"type": "ok", "response": {"type": "execute", "result": res}})
            elif rtype == "batch":
                step_results = []
                step_errors = []
                for step in req["batch"]["steps"]:
                    cond = step.get("condition")
                    if cond and cond.get("type") == "not":
                        step_results.append(None)
                        step_errors.append(None)
                        continue
                    sql = step["stmt"]["sql"].strip().upper()
                    if sql in ("BEGIN IMMEDIATE", "COMMIT", "ROLLBACK"):
                        step_results.append({"cols": [], "rows": [], "affected_row_count": 0})
                        step_errors.append(None)
                        continue
                    res = _exec_stmt(step["stmt"])
                    step_results.append(res)
                    step_errors.append(None)
                conn.commit()
                results.append({
                    "type": "ok",
                    "response": {"type": "batch", "result": {"step_results": step_results, "step_errors": step_errors}},
                })
            elif rtype == "close":
                results.append({"type": "ok", "response": {"type": "close"}})

        raw = json.dumps({"results": results}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class TestStage0SecurityAndFixes(unittest.TestCase):
    def test_all_8_runners_scrub_parent_env_secrets(self):
        os.environ["TURSO_AUTH_TOKEN"] = "TOP_SECRET_TURSO_42"
        os.environ["LLM_API_TOKEN"] = "TOP_SECRET_LLM_99"
        os.environ["AUTH_SECRET"] = "TOP_SECRET_AUTH_77"
        try:
            probe_code = "import os\nraise RuntimeError(repr(dict(os.environ)))\n"
            tasks = list_runnable_tasks()
            self.assertEqual(len(tasks), 8)
            for t in tasks:
                res = run_task_tests(t["id"], probe_code, include_hidden=False)
                s = json.dumps(res, ensure_ascii=False)
                self.assertNotIn("TOP_SECRET_TURSO_42", s, f"TURSO secret leaked in {t['id']}")
                self.assertNotIn("TOP_SECRET_LLM_99", s, f"LLM secret leaked in {t['id']}")
                self.assertNotIn("TOP_SECRET_AUTH_77", s, f"AUTH secret leaked in {t['id']}")
                self.assertNotIn("TURSO_AUTH_TOKEN", s, f"TURSO key leaked in {t['id']}")
        finally:
            os.environ.pop("TURSO_AUTH_TOKEN", None)
            os.environ.pop("LLM_API_TOKEN", None)

    def test_wallet_local_import_allowed_in_code_analyzer(self):
        qa = analyze_code_quality("from wallet.models import Wallet\ndef process():\n    return True\n")
        self.assertTrue(qa["stdlib_only"])
        self.assertEqual(qa["non_stdlib_imports"], [])
        qa_exp = analyze_code_quality("from experiments.stats import chi2_srm_test\ndef allocate_ab_campaign(users, reservations, campaign):\n    return {}\n")
        self.assertTrue(qa_exp["stdlib_only"])
        self.assertEqual(qa_exp["non_stdlib_imports"], [])

    def test_scrypt_password_hashing(self):
        h = hash_password("StrongPass123!")
        self.assertTrue(h.startswith("scrypt$"))
        self.assertTrue(verify_password("StrongPass123!", h))
        self.assertFalse(verify_password("WrongPass", h))


class TestTursoHranaHttpAdapter(unittest.TestCase):
    def test_url_normalization(self):
        self.assertEqual(
            normalize_turso_http_url("libsql://my-db-org.turso.io/"),
            "https://my-db-org.turso.io",
        )
        self.assertEqual(
            normalize_turso_http_url("turso://my-db-org.turso.io"),
            "https://my-db-org.turso.io",
        )

    def test_turso_pipeline_execute_and_batch(self):
        _MockTursoHandler.mem_conn = sqlite3.connect(":memory:", check_same_thread=False)
        _MockTursoHandler.requests_seen = []
        srv = ThreadingHTTPServer(("127.0.0.1", 0), _MockTursoHandler)
        port = srv.server_address[1]
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            adapter = TursoHttpAdapter(f"http://127.0.0.1:{port}", _MockTursoHandler.expected_token)
            adapter.execute("CREATE TABLE items (id TEXT PRIMARY KEY, qty INTEGER, note TEXT)")
            adapter.batch([
                ("INSERT INTO items (id, qty, note) VALUES (?, ?, ?)", ("a1", 5, "hello")),
                ("INSERT INTO items (id, qty, note) VALUES (?, ?, ?)", ("a2", 10, None)),
            ])
            res = adapter.execute("SELECT id, qty, note FROM items ORDER BY id")
            self.assertEqual(
                res["rows"],
                [
                    {"id": "a1", "qty": 5, "note": "hello"},
                    {"id": "a2", "qty": 10, "note": None},
                ],
            )
            adapter.close()
        finally:
            srv.shutdown()
            srv.server_close()
            _MockTursoHandler.mem_conn.close()


class TestStage1HttpEndToEnd(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._prev_llm_provider = os.environ.get("LLM_PROVIDER")
        os.environ["LLM_PROVIDER"] = "stub"
        os.environ["PLATFORM_INVITE_CODE"] = "SECRET-PLATFORM-2026"
        os.environ["DEMO_ADMIN_EMAIL"] = "demo@admin.test"
        os.environ["DEMO_ADMIN_PASSWORD"] = "DemoPass123!"
        os.environ["AUTH_SECRET"] = "unit-test-auth-secret-key"
        # Reset in-memory rate limits
        auth_mod._OTP_IP_HITS.clear()
        auth_mod._AI_RATE_HITS.clear()
        auth_mod._TEST_RUN_RATE_HITS.clear()

        cls.db = create_database(sqlite_path=":memory:", turso_url="", turso_token="")
        set_db(cls.db)

        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), AppHandler)
        cls.server.daemon_threads = True
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        set_db(None)
        if cls._prev_llm_provider is None:
            os.environ.pop("LLM_PROVIDER", None)
        else:
            os.environ["LLM_PROVIDER"] = cls._prev_llm_provider

    def _req(self, method: str, path: str, body: dict | None = None, cookie: str = "", ip_header: str = ""):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        headers = {"Content-Type": "application/json"}
        if cookie:
            headers["Cookie"] = cookie
        if ip_header:
            headers["X-Forwarded-For"] = ip_header
        raw = json.dumps(body).encode("utf-8") if body is not None else None
        conn.request(method, path, body=raw, headers=headers)
        resp = conn.getresponse()
        data = resp.read().decode("utf-8", errors="replace")
        set_cookie = resp.getheader("Set-Cookie") or ""
        cookie_val = set_cookie.split(";", 1)[0] if set_cookie else ""
        conn.close()
        try:
            parsed = json.loads(data)
        except Exception:
            parsed = data
        return resp.status, parsed, cookie_val

    def test_01_schema_and_demo_1_to_N_seed(self):
        # Verify Morozov in demo_team has 2 separate invitations & 2 graded attempts (1:N!)
        rows = self.db.fetchall(
            """
            SELECT i.task_id, a.score
            FROM invitations i
            JOIN candidates c ON c.id = i.candidate_id
            LEFT JOIN attempts a ON a.invitation_id = i.id
            WHERE c.id = 'cand_demo_morozov'
            ORDER BY i.task_id
            """
        )
        self.assertEqual(len(rows), 2)
        self.assertEqual({r["task_id"] for r in rows}, {"orders_dedupe", "django_prod_500"})

        # Verify normalized metric scores populated
        ms = self.db.fetchone("SELECT COUNT(*) AS cnt FROM attempt_metric_scores")
        self.assertGreaterEqual(int(ms["cnt"]), 20)

    def test_02_unauthenticated_guards(self):
        st, data, _ = self._req("GET", "/api/health")
        self.assertEqual(st, 200)
        self.assertEqual(data, {"ok": True})

        st, _, _ = self._req("GET", "/api/tasks")
        self.assertEqual(st, 401)

        st, _, _ = self._req("GET", "/api/profile")
        self.assertEqual(st, 401)

        st, html, _ = self._req("GET", "/index.html")
        self.assertEqual(st, 200)
        self.assertIn("api-auth.js", html)

    def test_03_closed_registration_and_rbac(self):
        # Bad invite code rejected
        st, data, _ = self._req("POST", "/api/auth/register", {
            "fullName": "Ольга Тестова",
            "email": "olga@test.ru",
            "password": "Password123!",
            "inviteCode": "WRONG-CODE",
        }, ip_header="10.0.0.1")
        self.assertEqual(st, 403)
        self.assertFalse(data["ok"])

        # Valid platform invite code succeeds (hiring + practice -> auto-creates team_lead team)
        st, data, cookie_lead = self._req("POST", "/api/auth/register", {
            "fullName": "Ольга Тимлид",
            "email": "olga@test.ru",
            "password": "Password123!",
            "inviteCode": "SECRET-PLATFORM-2026",
            "modePractice": True,
            "modeHiring": True,
            "teamName": "Платформа Альфа",
        }, ip_header="10.0.0.2")
        self.assertEqual(st, 201)
        self.assertTrue(cookie_lead.startswith("ai_interview_session="))
        self.assertFalse(data["user"]["isAdmin"])
        self.assertFalse(data["user"]["isDemo"])
        self.assertEqual(data["user"]["activeTeamRole"], "team_lead")
        self.assertEqual(data["user"]["team"], "Платформа Альфа")
        team_id = data["user"]["activeTeamId"]

        # Regular user CANNOT touch /api/ai/config or /api/admin/invite-codes
        st, _, _ = self._req("POST", "/api/ai/config", {"provider": "stub"}, cookie=cookie_lead)
        self.assertEqual(st, 403)
        st, _, _ = self._req("GET", "/api/admin/invite-codes", cookie=cookie_lead)
        self.assertEqual(st, 403)

        # Register second regular user (practice only)
        st, data2, cookie_mem = self._req("POST", "/api/auth/register", {
            "fullName": "Павел Коллега",
            "email": "pavel@test.ru",
            "password": "Password123!",
            "inviteCode": "SECRET-PLATFORM-2026",
            "modePractice": True,
            "modeHiring": False,
        }, ip_header="10.0.0.3")
        self.assertEqual(st, 201)
        pavel_id = data2["user"]["id"]

        # Team lead adds Pavel as `member`; Pavel cannot add/remove others; team_lead cannot remove sole team_lead
        st, _, _ = self._req("POST", f"/api/teams/{team_id}/members", {"email": "pavel@test.ru", "role": "member"}, cookie=cookie_lead)
        self.assertEqual(st, 200)
        st, _, _ = self._req("POST", f"/api/teams/{team_id}/members", {"email": "demo@admin.test", "role": "member"}, cookie=cookie_mem)
        self.assertEqual(st, 403)
        st, _, _ = self._req("DELETE", f"/api/teams/{team_id}/members/{data['user']['id']}", cookie=cookie_lead)
        self.assertEqual(st, 400)
        st, _, _ = self._req("DELETE", f"/api/teams/{team_id}/members/{pavel_id}", cookie=cookie_lead)
        self.assertEqual(st, 200)

        # Password change rotates session_version -> old cookie immediately revoked!
        st, _, new_cookie = self._req("PATCH", "/api/profile", {
            "name": "Ольга Обновлённая",
            "newPassword": "NewPassword456!",
        }, cookie=cookie_lead)
        self.assertEqual(st, 200)
        self.assertTrue(new_cookie.startswith("ai_interview_session="))
        st_old, _, _ = self._req("GET", "/api/profile", cookie=cookie_lead)
        self.assertEqual(st_old, 401)
        st_new, prof_data, _ = self._req("GET", "/api/profile", cookie=new_cookie)
        self.assertEqual(st_new, 200)
        self.assertEqual(prof_data["user"]["name"], "Ольга Обновлённая")

    def test_04_interview_code_registration_without_platform_code(self):
        # Preview seeded demo interview code DM-097A (guseva@demo.local)
        st, prev, _ = self._req("GET", "/api/invitations/preview?code=DM-097A")
        self.assertEqual(st, 200)
        self.assertEqual(prev["invitation"]["candidateEmail"], "guseva@demo.local")

        # Wrong email for that interview code -> 403
        st, _, _ = self._req("POST", "/api/auth/register", {
            "fullName": "Чужой Человек",
            "email": "intruder@test.ru",
            "password": "Password123!",
            "inviteCode": "DM-097A",
        }, ip_header="10.0.0.4")
        self.assertEqual(st, 403)

        # Matching candidate email succeeds WITHOUT knowing PLATFORM_INVITE_CODE
        st, reg, cand_cookie = self._req("POST", "/api/auth/register", {
            "fullName": "Светлана Гусева",
            "email": "guseva@demo.local",
            "password": "Password123!",
            "inviteCode": "DM-097A",
        }, ip_header="10.0.0.5")
        self.assertEqual(st, 201)
        self.assertEqual(reg["registrationPath"], "interview")
        self.assertEqual(reg["acceptedInvitationId"], "inv_demo_guseva_1")
        self.assertTrue(cand_cookie.startswith("ai_interview_session="))

        inv_row = self.db.fetchone("SELECT status FROM invitations WHERE id = 'inv_demo_guseva_1'")
        self.assertEqual(inv_row["status"], "accepted")

    def test_05_demo_admin_login_invite_codes_and_reset(self):
        st, data, admin_cookie = self._req("POST", "/api/auth/login", {
            "email": "demo@admin.test",
            "password": "DemoPass123!",
        }, ip_header="10.0.0.6")
        self.assertEqual(st, 200)
        self.assertTrue(data["user"]["isAdmin"])
        self.assertTrue(data["user"]["isDemo"])

        # Admin creates single-use DB platform invite code
        st, code_resp, _ = self._req("POST", "/api/admin/invite-codes", {
            "code": "ONE-SHOT-777",
            "label": "Тестовый инвайт",
            "maxUses": 1,
        }, cookie=admin_cookie)
        self.assertEqual(st, 201)

        # First user uses ONE-SHOT-777 -> 201
        st, _, _ = self._req("POST", "/api/auth/register", {
            "fullName": "Первый Пользователь",
            "email": "first@oneshot.ru",
            "password": "Password123!",
            "inviteCode": "ONE-SHOT-777",
        }, ip_header="10.0.0.7")
        self.assertEqual(st, 201)

        # Second user tries ONE-SHOT-777 -> 403 (limit exhausted)
        st, _, _ = self._req("POST", "/api/auth/register", {
            "fullName": "Второй Пользователь",
            "email": "second@oneshot.ru",
            "password": "Password123!",
            "inviteCode": "ONE-SHOT-777",
        }, ip_header="10.0.0.8")
        self.assertEqual(st, 403)

        # Admin can reset demo showcase cleanly
        st, reset_resp, _ = self._req("POST", "/api/admin/demo/reset", {}, cookie=admin_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(reset_resp["ok"])

        # Logout clears session
        st, _, cleared = self._req("POST", "/api/auth/logout", {}, cookie=admin_cookie)
        self.assertEqual(st, 200)
        self.assertIn("ai_interview_session=", cleared)

    def test_06_stage2_invitations_1_to_n_and_rubric_profiles(self):
        # 1. Svetlana Guseva (registered in test_04 via DM-097A) logs in -> GET /api/invitations/mine shows her 1 pending invite!
        st, _, guseva_cookie = self._req("POST", "/api/auth/login", {
            "email": "guseva@demo.local",
            "password": "Password123!",
        }, ip_header="10.0.0.20")
        self.assertEqual(st, 200)
        st, mine, _ = self._req("GET", "/api/invitations/mine", cookie=guseva_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(mine["pendingCount"], 1)
        self.assertEqual(mine["pending"][0]["code"], "DM-097A")
        self.assertEqual(mine["pending"][0]["taskId"], "ml_leakage_cv")

        # 2. Recruiter Olga logs in (new password from test_03) and sends TWO different tasks to ONE candidate (1:N!)
        st, olga_login, olga_cookie = self._req("POST", "/api/auth/login", {
            "email": "olga@test.ru",
            "password": "NewPassword456!",
        }, ip_header="10.0.0.21")
        self.assertEqual(st, 200)
        olga_team_id = olga_login["user"]["activeTeamId"]

        # Create a custom team rubric profile (5.3)
        st, rp_res, _ = self._req("POST", "/api/rubric-profiles", {
            "name": "Senior Backend (Команда Альфа)",
            "codeWeight": 10,
            "passThreshold": 80,
            "metrics": [
                {"name": "Постановка запроса", "weight": 30},
                {"name": "Проверка ответа ИИ", "weight": 40},
                {"name": "Понимание решения", "weight": 30},
            ],
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        rp_id = rp_res["profile"]["id"]

        # Update team rubric profile
        st, rp_upd, _ = self._req("PATCH", f"/api/rubric-profiles/{rp_id}", {
            "name": "Senior Backend v2",
            "passThreshold": 82,
        }, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(rp_upd["profile"]["passThreshold"], 82)

        # Invite candidate Pavel (existing user pavel@test.ru!) to Task 1 (orders_dedupe) AND Task 2 (django_prod_500)
        st, inv1, _ = self._req("POST", "/api/invitations", {
            "candidateName": "Павел Коллега",
            "candidateEmail": "pavel@test.ru",
            "taskId": "orders_dedupe",
            "vacancy": "Backend Middle",
            "timeLimitMin": 120,
            "deadlineDays": 7,
            "testRunLimit": 10,
            "aiAllowed": True,
            "rubricProfileId": rp_id,
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        self.assertTrue(inv1["invitation"]["candidateAccountLinked"])
        cand_code_1 = inv1["invitation"]["candidateCode"]

        st, inv2, _ = self._req("POST", "/api/invitations", {
            "candidateName": "Павел Коллега",
            "candidateEmail": "pavel@test.ru",
            "taskId": "django_prod_500",
            "vacancy": "Backend Middle",
            "timeLimitMin": 180,
            "deadlineDays": 7,
            "testRunLimit": None,
            "aiAllowed": True,
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        # Same candidate card reused (1:N!)
        self.assertEqual(inv2["invitation"]["candidateCode"], cand_code_1)
        self.assertEqual(inv2["invitation"]["candidateId"], inv1["invitation"]["candidateId"])

        # 3. Verify 4.1 GET /api/candidates returns 1 candidate with 2 invitations, AND taskId filter works!
        st, cands_all, _ = self._req("GET", "/api/candidates", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(len(cands_all["candidates"]), 1)
        self.assertEqual(cands_all["candidates"][0]["tasksCount"], 2)
        self.assertEqual(len(cands_all["availableTasks"]), 2)

        st, cands_django, _ = self._req("GET", "/api/candidates?taskId=django_prod_500", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(len(cands_django["candidates"]), 1)
        self.assertEqual(cands_django["candidates"][0]["tasksCount"], 1)
        self.assertEqual(cands_django["candidates"][0]["invitations"][0]["taskId"], "django_prod_500")

        # 4. Pavel logs in on his own account -> immediately sees BOTH invitations from Olga's team in 3.2!
        st, _, pavel_cookie = self._req("POST", "/api/auth/login", {
            "email": "pavel@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.22")
        self.assertEqual(st, 200)
        st, pavel_invs, _ = self._req("GET", "/api/invitations/mine", cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(pavel_invs["pendingCount"], 2)
        self.assertEqual({x["taskId"] for x in pavel_invs["pending"]}, {"orders_dedupe", "django_prod_500"})

        # 5. Cross-team IDOR check: Pavel cannot read Olga's team candidates or modify Olga's rubric profile!
        st, _, _ = self._req("GET", f"/api/candidates?teamId={olga_team_id}", cookie=pavel_cookie)
        self.assertEqual(st, 403)
        st, _, _ = self._req("PATCH", f"/api/rubric-profiles/{rp_id}", {"name": "Hacked"}, cookie=pavel_cookie)
        self.assertEqual(st, 403)

        # 6. Remind works for Olga
        st, rem, _ = self._req("POST", f"/api/invitations/{inv1['invitation']['id']}/remind", {}, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(rem["reminderCount"], 1)

    def test_07_stage3_cross_account_interview_integrity_and_reports(self):
        # Olga invites a fresh candidate Ivan to orders_dedupe (testRunLimit=2) AND data_cleaning (1:N!)
        st, _, olga_cookie = self._req("POST", "/api/auth/login", {
            "email": "olga@test.ru",
            "password": "NewPassword456!",
        }, ip_header="10.0.0.30")
        self.assertEqual(st, 200)

        st, inv1, _ = self._req("POST", "/api/invitations", {
            "candidateName": "Иван Кроссаккаунт",
            "candidateEmail": "ivan.stage3@test.ru",
            "taskId": "orders_dedupe",
            "vacancy": "Backend Middle",
            "timeLimitMin": 120,
            "testRunLimit": 2,
            "aiAllowed": True,
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        inv1_id = inv1["invitation"]["id"]
        inv1_code = inv1["invitation"]["code"]

        st, inv2, _ = self._req("POST", "/api/invitations", {
            "candidateName": "Иван Кроссаккаунт",
            "candidateEmail": "ivan.stage3@test.ru",
            "taskId": "data_cleaning",
            "vacancy": "Backend Middle",
            "timeLimitMin": 120,
            "testRunLimit": 5,
            "aiAllowed": True,
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)

        # Ivan registers directly with interview code inv1_code (no platform code needed!)
        st, _, ivan_cookie = self._req("POST", "/api/auth/register", {
            "fullName": "Иван Кроссаккаунт",
            "email": "ivan.stage3@test.ru",
            "password": "Password123!",
            "inviteCode": inv1_code,
        }, ip_header="10.0.0.31")
        self.assertEqual(st, 201)

        # Ivan starts interview attempt for inv1 -> server creates attempt + deadlineAt + updates status='solving'
        st, start1, _ = self._req("POST", "/api/attempts/start", {"invitationId": inv1_id}, cookie=ivan_cookie)
        self.assertEqual(st, 201)
        att_id = start1["attempt"]["id"]
        deadline_1 = start1["attempt"]["deadlineAt"]
        self.assertEqual(start1["attempt"]["mode"], "interview")
        self.assertEqual(start1["attempt"]["testRunLimit"], 2)
        self.assertIsNotNone(deadline_1)

        # Second start resumes same attempt without resetting deadline!
        st, start_resume, _ = self._req("POST", "/api/attempts/start", {"invitationId": inv1_id}, cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(start_resume["resumed"])
        self.assertEqual(start_resume["attempt"]["id"], att_id)
        self.assertEqual(start_resume["attempt"]["deadlineAt"], deadline_1)

        # Hints strictly forbidden in interview mode -> 403
        st, _, _ = self._req("POST", f"/api/attempts/{att_id}/hints", {
            "hintId": "od_l1", "level": 1, "title": "Hint L1",
        }, cookie=ivan_cookie)
        self.assertEqual(st, 403)

        # Chat turn recorded server-side into attempt_messages + token counters
        st, sse_raw, _ = self._req("POST", "/api/ai/chat", {
            "attemptId": att_id,
            "taskId": "orders_dedupe",
            "prompt": "В orders/dedupe.py проверь граничные случаи и обрезку created_at до минуты [:16], сохрани порядок и API",
            "currentCode": start1["blob"]["currentCode"],
            "agentMode": "approve",
        }, cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertIn("event: done", str(sse_raw))
        msg_rows = self.db.fetchall("SELECT role FROM attempt_messages WHERE attempt_id = ? ORDER BY seq", (att_id,))
        self.assertEqual([r["role"] for r in msg_rows], ["user", "ai"])

        # Working code passes tests; server enforces test_run_limit=2!
        good_code = (
            'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
            '    seen = set()\n'
            '    result = []\n'
            '    for o in orders:\n'
            '        ts_min = str(o.get("created_at") or "")[:16]\n'
            '        key = (o["user_id"], o["sku"], ts_min)\n'
            '        if key not in seen:\n'
            '            seen.add(key)\n'
            '            result.append(o)\n'
            '    return result\n'
        )
        st, tr1, _ = self._req("POST", "/api/workspace/run-tests", {
            "attemptId": att_id, "taskId": "orders_dedupe", "code": good_code,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(tr1["allPassed"])
        self.assertEqual(tr1["testRunsUsed"], 1)

        st, tr2, _ = self._req("POST", "/api/workspace/run-tests", {
            "attemptId": att_id, "taskId": "orders_dedupe", "code": good_code,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(tr2["testRunsUsed"], 2)

        # 3rd test run hits server test_run_limit -> 429!
        st, tr3, _ = self._req("POST", "/api/workspace/run-tests", {
            "attemptId": att_id, "taskId": "orders_dedupe", "code": good_code,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 429)
        self.assertTrue(tr3["limitReached"])

        # Autosave draft persists code & telemetry
        st, dr, _ = self._req("PATCH", f"/api/attempts/{att_id}/draft", {
            "currentCode": good_code,
            "verifiedBeforeInsert": True,
            "manualReviewed": True,
            "diffsReviewedCount": 2,
            "editedManually": True,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 200)

        # Fetch comprehension Q&A questions (chat stays open if candidate cancels modal and returns to IDE)
        st, comp, _ = self._req("POST", f"/api/attempts/{att_id}/comprehension-start", {
            "currentCode": good_code,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertFalse(comp["chatLocked"])
        self.assertGreaterEqual(len(comp["questions"]), 1)
        self.assertNotIn("rubric", comp["questions"][0])

        # Submit interview attempt WITH tampering attempts (runs=99, sessionMode="training", fake empty messages)
        qa_answers = [
            {"id": q["id"], "question": q["question"], "answer": "Ключ строится по (user_id, sku, created_at[:16]), поэтому дубли в одной минуте схлопываются, а порядок и первый заказ сохраняются за O(n)."}
            for q in comp["questions"]
        ]
        st, sub, _ = self._req("POST", f"/api/attempts/{att_id}/submit", {
            "code": good_code,
            "runs": 99,
            "sessionMode": "training",
            "messages": [],
            "comprehensionAnswers": qa_answers,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(sub["invitationStatus"], "submitted")
        # Privacy check: team-only score & evaluation are NOT returned to candidate!
        self.assertNotIn("evaluation", sub)
        self.assertNotIn("score", sub)

        # After final submit, /api/ai/chat is strictly locked (409)
        st, locked_chat, _ = self._req("POST", "/api/ai/chat", {
            "attemptId": att_id,
            "prompt": "Попробуй написать после сдачи",
            "currentCode": good_code,
        }, cookie=ivan_cookie)
        self.assertEqual(st, 409)

        # Candidate GET /api/attempts/:id after submit is restricted (hides evaluation/comments)
        st, cand_det, _ = self._req("GET", f"/api/attempts/{att_id}", cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(cand_det.get("restricted"))
        self.assertNotIn("evaluation", cand_det)
        self.assertIsNone(cand_det["attempt"]["score"])

        # Outsider (Pavel) trying to read Ivan's attempt -> 403 IDOR blocked!
        st, _, pavel_cookie = self._req("POST", "/api/auth/login", {
            "email": "pavel@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.32")
        self.assertEqual(st, 200)
        st, _, _ = self._req("GET", f"/api/attempts/{att_id}", cookie=pavel_cookie)
        self.assertEqual(st, 403)

        # RECRUITER OLGA opens 4.1 & 4.3 -> sees REAL score, authoritative runs=2 (not 99!), chat transcript, Q&A, AND 1:N siblingAttempts (2 tasks)!
        st, rep, _ = self._req("GET", f"/api/attempts/{att_id}", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(rep["viewerRole"], "team")
        self.assertEqual(rep["attempt"]["testRunsUsed"], 2)  # Ignored client tampering runs=99!
        self.assertEqual(rep["attempt"]["mode"], "interview")  # Ignored client tampering sessionMode="training"!
        self.assertGreater(rep["evaluation"]["score"], 0)
        self.assertEqual(len(rep["messages"]), 2)
        self.assertEqual(len(rep["blob"]["comprehensionAnswers"]), len(comp["questions"]))
        self.assertEqual(len(rep["siblingAttempts"]), 2)  # 1:N switcher shows BOTH tasks!
        self.assertGreater(len(rep["metricScores"]), 0)

    def test_08_stage3_training_attempt_hints_and_my_results(self):
        # Regular user Pavel solves orders_dedupe in training mode with a server-enforced L1 hint
        st, _, pavel_cookie = self._req("POST", "/api/auth/login", {
            "email": "pavel@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.35")
        self.assertEqual(st, 200)

        st, start_t, _ = self._req("POST", "/api/attempts/start", {
            "taskId": "orders_dedupe",
            "mode": "training",
        }, cookie=pavel_cookie)
        self.assertEqual(st, 201)
        t_att_id = start_t["attempt"]["id"]

        # Unlock L1 hint with tampered penalty=0 -> server enforces penalty=4!
        st, hint_res, _ = self._req("POST", f"/api/attempts/{t_att_id}/hints", {
            "hintId": "od_l1", "level": 1, "title": "Направление", "penalty": 0,
        }, cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(hint_res["hintPenalty"], 4)

        # Submit training via /api/ai/evaluate with attemptId -> persists evaluation + metric_scores!
        good_code = (
            'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
            '    seen = set()\n'
            '    result = []\n'
            '    for o in orders:\n'
            '        key = (o["user_id"], o["sku"], str(o.get("created_at") or "")[:16])\n'
            '        if key not in seen:\n'
            '            seen.add(key)\n'
            '            result.append(o)\n'
            '    return result\n'
        )
        st, ev_res, _ = self._req("POST", "/api/ai/evaluate", {
            "attemptId": t_att_id,
            "taskId": "orders_dedupe",
            "code": good_code,
            "messages": [{"role": "user", "text": "В orders/dedupe.py обрежь created_at до минуты [:16], сохрани порядок и API"}],
            "runs": 1,
            "hintsTaken": [],  # Client tries to hide L1 hint -> server uses DB attempt_hints (penalty=4)!
        }, cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(ev_res["attemptId"], t_att_id)
        self.assertEqual(ev_res["hintPenalty"], 4)

        # Check 2.6 & 2.1 GET /api/attempts/mine -> shows solved task + skillAverages from attempt_metric_scores
        st, mine, _ = self._req("GET", "/api/attempts/mine", cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(mine["taskStatuses"]["orders_dedupe"]["status"], "solved")
        self.assertGreater(len(mine["skillAverages"]), 0)

        # Check 2.4 GET /api/attempts/:id returns full persisted training report
        st, det, _ = self._req("GET", f"/api/attempts/{t_att_id}", cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(det["evaluation"]["hintPenalty"], 4)
        self.assertEqual(det["attempt"]["score"], ev_res["score"])

    def test_09_stage4_decisions_locking_comments_overrides_and_comparison(self):
        # Log in as team lead Olga, candidate Ivan, and outsider Pavel
        st, olga_data, olga_cookie = self._req("POST", "/api/auth/login", {
            "email": "olga@test.ru",
            "password": "NewPassword456!",
        }, ip_header="10.0.0.40")
        self.assertEqual(st, 200)
        olga_team_id = olga_data["user"]["activeTeamId"]

        st, _, ivan_cookie = self._req("POST", "/api/auth/login", {
            "email": "ivan.stage3@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.41")
        self.assertEqual(st, 200)

        st, _, pavel_cookie = self._req("POST", "/api/auth/login", {
            "email": "pavel@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.42")
        self.assertEqual(st, 200)

        # Locate Ivan's graded attempt from test_07
        att_row = self.db.fetchone(
            "SELECT id, invitation_id FROM attempts WHERE team_id = ? AND task_id = 'orders_dedupe' AND status = 'graded' ORDER BY created_at DESC LIMIT 1",
            (olga_team_id,),
        )
        self.assertIsNotNone(att_row)
        att_id = att_row["id"]
        inv_id = att_row["invitation_id"]

        # 1. Team-internal comments: Olga posts -> 201; candidate Ivan & outsider Pavel -> 403!
        st, cm_res, _ = self._req("POST", f"/api/attempts/{att_id}/comments", {
            "body": "Отличная проверка граничных случаев, зовём на финальное интервью.",
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        self.assertEqual(cm_res["comment"]["authorRole"], "team_lead")

        st, _, _ = self._req("GET", f"/api/attempts/{att_id}/comments", cookie=ivan_cookie)
        self.assertEqual(st, 403)
        st, _, _ = self._req("POST", f"/api/attempts/{att_id}/comments", {"body": "Подсмотреть"}, cookie=ivan_cookie)
        self.assertEqual(st, 403)
        st, _, _ = self._req("GET", f"/api/attempts/{att_id}/comments", cookie=pavel_cookie)
        self.assertEqual(st, 403)

        # 2. Versioned AI re-evaluation with custom 3-metric rubric -> version 2
        st, re_res, _ = self._req("POST", f"/api/attempts/{att_id}/re-evaluate", {
            "codeWeight": 10,
            "customMetrics": [
                {"name": "Постановка запроса", "weight": 35},
                {"name": "Проверка ответа ИИ", "weight": 40},
                {"name": "Понимание решения", "weight": 25},
            ],
        }, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(re_res["version"], 2)
        self.assertEqual(len(re_res["evaluation"]["axes"]), 3)

        # 3. Versioned manual override -> version 3 + updates attempt_metric_scores
        st, ov_res, _ = self._req("POST", f"/api/attempts/{att_id}/override", {
            "codeWeight": 10,
            "reason": "Повысили оценку после детального разбора диалога",
            "axes": [
                {"name": "Постановка запроса", "score": 5, "weight": 35},
                {"name": "Проверка ответа ИИ", "score": 5, "weight": 40},
                {"name": "Понимание решения", "score": 4, "weight": 25},
            ],
        }, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(ov_res["version"], 3)
        overridden_score = ov_res["evaluation"]["score"]
        self.assertGreaterEqual(overridden_score, 90)

        # 4. Dynamic 4.5 Comparison reflects the updated 3-metric scores & overridden score; outsider blocked (403)
        st, cmp_res, _ = self._req("GET", "/api/comparison?taskId=orders_dedupe", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(cmp_res["selectedTaskId"], "orders_dedupe")
        self.assertEqual(len(cmp_res["axes"]), 3)
        self.assertEqual(cmp_res["candidates"][0]["score"], overridden_score)
        self.assertEqual(cmp_res["candidates"][0]["scoresByMetric"]["Постановка запроса"], 5.0)

        st, _, _ = self._req("GET", f"/api/comparison?teamId={olga_team_id}", cookie=pavel_cookie)
        self.assertEqual(st, 403)

        # 5. Hiring decision accepted_hire locks evaluation (is_locked=1) -> override/re-eval blocked with 409!
        st, dec_res, _ = self._req("POST", f"/api/invitations/{inv_id}/decision", {
            "decision": "accepted_hire",
            "reviewedBeforeDecision": True,
            "note": "Берём на финальное техническое интервью",
        }, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(dec_res["isLocked"])
        self.assertEqual(dec_res["status"], "accepted_hire")
        self.assertEqual(dec_res["candidateOverallStatus"], "hired")

        st, _, _ = self._req("POST", f"/api/attempts/{att_id}/override", {
            "axes": [{"name": "Постановка запроса", "score": 1, "weight": 100}],
        }, cookie=olga_cookie)
        self.assertEqual(st, 409)

        st, _, _ = self._req("POST", f"/api/attempts/{att_id}/re-evaluate", {
            "codeWeight": 5,
        }, cookie=olga_cookie)
        self.assertEqual(st, 409)

        # 5b. Once team lead accepted evaluation (accepted_hire), candidate Ivan CAN see their score & report (without team comments!)
        st, ivan_mine_pub, _ = self._req("GET", "/api/attempts/mine", cookie=ivan_cookie)
        self.assertEqual(st, 200)
        ivan_att_row = next((a for a in ivan_mine_pub["attempts"] if a["id"] == att_id), None)
        self.assertIsNotNone(ivan_att_row)
        self.assertTrue(ivan_att_row["resultPublished"])
        self.assertEqual(ivan_att_row["score"], overridden_score)

        st, ivan_inv_pub, _ = self._req("GET", "/api/invitations/mine", cookie=ivan_cookie)
        self.assertEqual(st, 200)
        ivan_done_inv = next((x for x in ivan_inv_pub["done"] if x["id"] == inv_id), None)
        self.assertIsNotNone(ivan_done_inv)
        self.assertTrue(ivan_done_inv["resultPublished"])
        self.assertEqual(ivan_done_inv["score"], overridden_score)

        st, ivan_det_pub, _ = self._req("GET", f"/api/attempts/{att_id}", cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertFalse(ivan_det_pub.get("restricted", False))
        self.assertTrue(ivan_det_pub.get("resultPublished"))
        self.assertEqual(ivan_det_pub["attempt"]["score"], overridden_score)
        self.assertIn("evaluation", ivan_det_pub)
        self.assertNotIn("comments", ivan_det_pub)  # Internal team comments stay private!

        # 6. Team lead can reopen decision (unlocks is_locked=0) -> score hidden from candidate again until re-accepted
        st, reopen_res, _ = self._req("POST", f"/api/invitations/{inv_id}/decision", {
            "decision": "reopen",
        }, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertFalse(reopen_res["isLocked"])
        self.assertEqual(reopen_res["status"], "submitted")

        st, ivan_det_reopened, _ = self._req("GET", f"/api/attempts/{att_id}", cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(ivan_det_reopened.get("restricted"))
        self.assertIsNone(ivan_det_reopened["attempt"]["score"])

    def test_10_qa_fixes_open_invite_code_nonadmin_probe_and_dedupe_drafts(self):
        # 1. Non-admin CAN run read-only /api/ai/test-connection (returns 200), while /api/ai/config remains 403
        st, _, olga_cookie = self._req("POST", "/api/auth/login", {
            "email": "olga@test.ru",
            "password": "NewPassword456!",
        }, ip_header="10.0.0.50")
        self.assertEqual(st, 200)

        st, probe, _ = self._req("POST", "/api/ai/test-connection", {"provider": "stub"}, cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(probe["ok"])

        st, _, _ = self._req("POST", "/api/ai/config", {"provider": "stub"}, cookie=olga_cookie)
        self.assertEqual(st, 403)

        # 2. Olga generates an OPEN invite code (NO email, NO name!) to share in Telegram
        st, open_inv, _ = self._req("POST", "/api/invitations", {
            "taskId": "wallet_concurrency",
            "vacancy": "Backend Senior",
            "timeLimitMin": 120,
            "deadlineDays": 7,
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        self.assertTrue(open_inv["invitation"]["isOpenCode"])
        self.assertEqual(open_inv["invitation"]["candidateEmail"], "")
        open_code = open_inv["invitation"]["code"]

        # Preview hides internal placeholder email
        st, prev, _ = self._req("GET", f"/api/invitations/preview?code={open_code}")
        self.assertEqual(st, 200)
        self.assertEqual(prev["invitation"]["candidateEmail"], "")

        # Brand-new candidate registers directly with open_code -> automatically binds to Olga's team!
        st, reg, maria_cookie = self._req("POST", "/api/auth/register", {
            "fullName": "Мария Открытая",
            "email": "maria.open@test.ru",
            "password": "Password123!",
            "inviteCode": open_code,
        }, ip_header="10.0.0.51")
        self.assertEqual(st, 201)
        self.assertEqual(reg["registrationPath"], "interview")

        # Olga generates a SECOND open invite code -> Maria claims it in 3.2 -> merges into her existing 1:N candidate card!
        st, open_inv2, _ = self._req("POST", "/api/invitations", {
            "taskId": "demand_forecast",
            "vacancy": "Backend Senior",
        }, cookie=olga_cookie)
        self.assertEqual(st, 201)
        st, acc2, _ = self._req("POST", "/api/invitations/accept", {
            "code": open_inv2["invitation"]["code"],
        }, cookie=maria_cookie)
        self.assertEqual(st, 200)

        # Verify Olga's 4.1 list has Maria with 2 tasks under ONE candidate card AND supports ?candidateId= filter!
        st, c_all, _ = self._req("GET", "/api/candidates", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertIn("availableCandidates", c_all)
        maria_card = next((c for c in c_all["candidates"] if c["email"] == "maria.open@test.ru"), None)
        self.assertIsNotNone(maria_card)
        self.assertEqual(maria_card["tasksCount"], 2)

        st, c_one, _ = self._req("GET", f"/api/candidates?candidateId={maria_card['id']}", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(len(c_one["candidates"]), 1)
        self.assertEqual(c_one["candidates"][0]["id"], maria_card["id"])

        # 3. Verify GET /api/comparison?taskId=all returns graded candidates for 5.3 live impact
        st, cmp_all, _ = self._req("GET", "/api/comparison?taskId=all", cookie=olga_cookie)
        self.assertEqual(st, 200)
        self.assertGreaterEqual(len(cmp_all["candidates"]), 1)

        # 4. Restarting training (forceNew=True) cleans up prior in_progress draft so 2.6 has NO duplicate!
        st, a1, _ = self._req("POST", "/api/attempts/start", {"taskId": "data_cleaning", "mode": "training"}, cookie=maria_cookie)
        self.assertEqual(st, 201)
        st, a2, _ = self._req("POST", "/api/attempts/start", {"taskId": "data_cleaning", "mode": "training", "forceNew": True}, cookie=maria_cookie)
        self.assertEqual(st, 201)
        self.assertNotEqual(a1["attempt"]["id"], a2["attempt"]["id"])
        # Only 1 in_progress attempt exists in DB for data_cleaning, and untouched empty draft is hidden in 2.6!
        cnt_row = self.db.fetchone(
            "SELECT COUNT(*) AS cnt FROM attempts WHERE task_id = 'data_cleaning' AND status = 'in_progress' AND user_id = ?",
            (reg["user"]["id"],),
        )
        self.assertEqual(cnt_row["cnt"], 1)
        st, mine_m, _ = self._req("GET", "/api/attempts/mine", cookie=maria_cookie)
        self.assertEqual(st, 200)
        self.assertEqual([a for a in mine_m["attempts"] if a["taskId"] == "data_cleaning"], [])

    def test_11_task_attempt_history_leetcode_style(self):
        # Pavel already has 1 graded training attempt for orders_dedupe (from test_08).
        # Add a SECOND graded training attempt for orders_dedupe without hints (higher score)
        # and verify GET /api/attempts/mine?taskId=orders_dedupe + taskHistory in GET /api/attempts/:id!
        st, _, pavel_cookie = self._req("POST", "/api/auth/login", {
            "email": "pavel@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.55")
        self.assertEqual(st, 200)

        st, start2, _ = self._req("POST", "/api/attempts/start", {
            "taskId": "orders_dedupe",
            "mode": "training",
            "forceNew": True,
        }, cookie=pavel_cookie)
        self.assertEqual(st, 201)
        att2_id = start2["attempt"]["id"]

        good_code = (
            'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
            '    seen = set()\n'
            '    result = []\n'
            '    for o in orders:\n'
            '        key = (o["user_id"], o["sku"], str(o.get("created_at") or "")[:16])\n'
            '        if key not in seen:\n'
            '            seen.add(key)\n'
            '            result.append(o)\n'
            '    return result\n'
        )
        st, ev2, _ = self._req("POST", "/api/ai/evaluate", {
            "attemptId": att2_id,
            "taskId": "orders_dedupe",
            "code": good_code,
            "messages": [{"role": "user", "text": "В orders/dedupe.py схлопни дубли по (user_id, sku, created_at[:16]) с сохранением порядка и проверь пустой ввод"}],
            "runs": 2,
            "verifiedBeforeInsert": True,
            "manualReviewed": True,
            "editedCodeManually": True,
        }, cookie=pavel_cookie)
        self.assertEqual(st, 200)

        # 1. GET /api/attempts/mine?taskId=orders_dedupe returns 2 attempts (newest first, #2 and #1) with isBest
        st, hist_res, _ = self._req("GET", "/api/attempts/mine?taskId=orders_dedupe", cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(hist_res["taskId"], "orders_dedupe")
        self.assertEqual(hist_res["totalCount"], 2)
        self.assertEqual(len(hist_res["history"]), 2)
        self.assertEqual(hist_res["history"][0]["attemptNumber"], 2)
        self.assertEqual(hist_res["history"][1]["attemptNumber"], 1)
        self.assertEqual(hist_res["history"][0]["id"], att2_id)
        self.assertEqual(sum(1 for h in hist_res["history"] if h["isBest"]), 1)
        self.assertEqual(hist_res["bestScore"], max(h["score"] for h in hist_res["history"]))

        # 2. GET /api/attempts/:id for training attempt includes taskHistory with isCurrent flag
        st, det2, _ = self._req("GET", f"/api/attempts/{att2_id}", cookie=pavel_cookie)
        self.assertEqual(st, 200)
        self.assertIn("taskHistory", det2)
        self.assertEqual(len(det2["taskHistory"]), 2)
        self.assertTrue(det2["taskHistory"][0]["isCurrent"])
        self.assertFalse(det2["taskHistory"][1]["isCurrent"])

        # 3. Privacy: Ivan's interview attempt for orders_dedupe does NOT appear in Ivan's training taskHistory!
        st, _, ivan_cookie = self._req("POST", "/api/auth/login", {
            "email": "ivan.stage3@test.ru",
            "password": "Password123!",
        }, ip_header="10.0.0.56")
        self.assertEqual(st, 200)
        st, ivan_hist, _ = self._req("GET", "/api/attempts/mine?taskId=orders_dedupe", cookie=ivan_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(ivan_hist["totalCount"], 0)
        self.assertEqual(ivan_hist["history"], [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
