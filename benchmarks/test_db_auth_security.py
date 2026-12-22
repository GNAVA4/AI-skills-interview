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
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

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
    def test_all_6_runners_scrub_parent_env_secrets(self):
        os.environ["TURSO_AUTH_TOKEN"] = "TOP_SECRET_TURSO_42"
        os.environ["LLM_API_TOKEN"] = "TOP_SECRET_LLM_99"
        os.environ["AUTH_SECRET"] = "TOP_SECRET_AUTH_77"
        try:
            probe_code = "import os\nraise RuntimeError(repr(dict(os.environ)))\n"
            tasks = list_runnable_tasks()
            self.assertEqual(len(tasks), 6)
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
