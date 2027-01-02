"""
Dual-transport SQLite / Turso (libSQL Hrana HTTP v2) database layer.
Pure Python stdlib — zero third-party pip dependencies.

Transport selection:
  - When TURSO_DATABASE_URL + TURSO_AUTH_TOKEN are set -> TursoHttpAdapter
    (POST https://<db>-<org>.turso.io/v2/pipeline over persistent HTTPS Keep-Alive).
  - Otherwise -> LocalSqliteAdapter (stdlib sqlite3 with WAL, FK, busy_timeout,
    thread-local connections, and write RLock).

Both adapters expose the exact same SQLite SQL dialect (`?` placeholders) and return
plain `dict[str, Any]` rows.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import http.client
import json
import os
import secrets
import sqlite3
import ssl
import threading
import time
import urllib.parse
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence

from tasks.registry import RECOMMENDED_METRIC_PROFILES

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = BASE_DIR / "data" / "app.db"

# Explicit justified operational constants:
SQLITE_BUSY_TIMEOUT_MS = 5000       # 5s lock wait under ThreadingHTTPServer concurrency
TURSO_HTTP_TIMEOUT_SEC = 15.0       # Covers Render <-> Turso TLS cold RTT without hanging requests
SCRYPT_N = 16384                    # OWASP-compliant interactive work factor (~30ms on Python 3.12)
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32


def utc_now() -> str:
    """ISO-8601 UTC timestamp string (lexicographically sortable in SQLite)."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def new_id(prefix: str = "") -> str:
    raw = uuid.uuid4().hex
    return f"{prefix}_{raw}" if prefix else raw


def hash_password(password: str) -> str:
    """Hash a password with stdlib hashlib.scrypt + 16-byte random salt."""
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.urlsafe_b64encode(salt).decode("ascii")
    dk_b64 = base64.urlsafe_b64encode(dk).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${dk_b64}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    """Constant-time verification of scrypt password hash."""
    if not password or not stored_hash:
        return False
    try:
        parts = stored_hash.split("$")
        if len(parts) != 6 or parts[0] != "scrypt":
            return False
        n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
        salt = base64.urlsafe_b64decode(parts[4].encode("ascii"))
        expected = base64.urlsafe_b64decode(parts[5].encode("ascii"))
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=n,
            r=r,
            p=p,
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def slugify_metric_key(name: str) -> str:
    """Canonical stable slug for metric names (maps known Russian metrics + fallback)."""
    known = {
        "Постановка запроса": "prompt_clarity",
        "Проверка ответа ИИ": "ai_verification",
        "Итерации и правки": "iteration_discipline",
        "Понимание решения": "solution_understanding",
        "Эффективность": "efficiency",
        "Потребление токенов": "token_economy",
        "Работа с данными": "data_engineering",
        "Дизайн эксперимента и статистика": "experiment_design",
        "Граничные случаи": "edge_cases",
        "Диагностика инцидента": "incident_diagnosis",
        "Безопасность кода": "code_security",
        "Обработка ошибок": "error_handling",
        "Качество кода": "code_quality",
    }
    clean = str(name or "").strip()
    if clean in known:
        return known[clean]
    digest = hashlib.sha256(clean.lower().encode("utf-8")).hexdigest()[:10]
    return f"m_{digest}"


# =============================================================================
# SQLite / Turso Normalized Production Schema (15 tables)
# =============================================================================

SCHEMA_STATEMENTS: tuple[str, ...] = (
    # 1. Users & Preferences
    """
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        is_admin INTEGER NOT NULL DEFAULT 0,
        is_demo INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        session_version INTEGER NOT NULL DEFAULT 1,
        mode_practice INTEGER NOT NULL DEFAULT 1,
        mode_hiring INTEGER NOT NULL DEFAULT 0,
        default_track TEXT NOT NULL DEFAULT 'Бэкенд',
        notify_result INTEGER NOT NULL DEFAULT 1,
        notify_deadline INTEGER NOT NULL DEFAULT 1,
        ui_preferences_json TEXT NOT NULL DEFAULT '{}',
        terms_accepted_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)",

    # 2. Platform Invite Codes (closed registration gate)
    """
    CREATE TABLE IF NOT EXISTS platform_invite_codes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL DEFAULT '',
        max_uses INTEGER,
        used_count INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        expires_at TEXT,
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
    )
    """,

    # 3. Persistent Auth Tokens (Email OTP / Password Reset — survives Render sleep)
    """
    CREATE TABLE IF NOT EXISTS auth_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        email TEXT NOT NULL COLLATE NOCASE,
        purpose TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_auth_tokens_email_purpose ON auth_tokens(email, purpose)",

    # 4. Teams (Workspaces)
    """
    CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,

    # 5. Team Memberships (2 roles per user decision: 'team_lead' | 'member')
    """
    CREATE TABLE IF NOT EXISTS team_memberships (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('team_lead', 'member')),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
        joined_at TEXT NOT NULL,
        UNIQUE(team_id, user_id)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_team_memberships_user ON team_memberships(user_id)",

    # 6. Team & System Metric Rubric Profiles (5.3 Constructor, 4.2 Invite Wizard)
    """
    CREATE TABLE IF NOT EXISTS rubric_profiles (
        id TEXT PRIMARY KEY,
        team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        slug TEXT,
        is_system INTEGER NOT NULL DEFAULT 0,
        task_id TEXT,
        code_weight INTEGER NOT NULL DEFAULT 5,
        code_penalty_max INTEGER NOT NULL DEFAULT 0,
        pass_threshold INTEGER NOT NULL DEFAULT 75,
        metrics_json TEXT NOT NULL,
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_rubric_profiles_team ON rubric_profiles(team_id)",

    # 7. Candidates (Team-scoped CRM card solving 1:N Candidate <-> Tasks)
    """
    CREATE TABLE IF NOT EXISTS candidates (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        candidate_code TEXT NOT NULL,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        email TEXT NOT NULL COLLATE NOCASE,
        full_name TEXT NOT NULL,
        track TEXT NOT NULL DEFAULT 'Бэкенд',
        level TEXT NOT NULL DEFAULT 'middle',
        primary_vacancy TEXT NOT NULL DEFAULT '',
        overall_status TEXT NOT NULL DEFAULT 'active'
            CHECK (overall_status IN ('active', 'hired', 'rejected', 'archived')),
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(team_id, email),
        UNIQUE(team_id, candidate_code)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_candidates_team ON candidates(team_id, updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_candidates_user ON candidates(user_id)",

    # 8. Invitations (1:N per Candidate — one invitation = one assigned task)
    """
    CREATE TABLE IF NOT EXISTS invitations (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
        task_id TEXT NOT NULL,
        invite_code TEXT NOT NULL UNIQUE,
        vacancy TEXT NOT NULL DEFAULT '',
        time_limit_min INTEGER NOT NULL DEFAULT 180,
        test_run_limit INTEGER,
        ai_allowed INTEGER NOT NULL DEFAULT 1,
        rubric_profile_id TEXT REFERENCES rubric_profiles(id) ON DELETE SET NULL,
        rubric_snapshot_json TEXT NOT NULL,
        email_note TEXT NOT NULL DEFAULT '',
        invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'invited'
            CHECK (status IN ('invited', 'accepted', 'solving', 'submitted', 'accepted_hire', 'rejected', 'expired')),
        expires_at TEXT,
        accepted_at TEXT,
        started_at TEXT,
        deadline_at TEXT,
        last_reminded_at TEXT,
        reminder_count INTEGER NOT NULL DEFAULT 0,
        reviewed_before_decision INTEGER NOT NULL DEFAULT 0,
        decision_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        decision_at TEXT,
        decision_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_invitations_team_task ON invitations(team_id, task_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_invitations_candidate ON invitations(candidate_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_invitations_code ON invitations(invite_code)",

    # 9. Attempts (Lean summary row — fast list queries over Turso HTTPS)
    """
    CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        candidate_id TEXT REFERENCES candidates(id) ON DELETE SET NULL,
        invitation_id TEXT UNIQUE REFERENCES invitations(id) ON DELETE SET NULL,
        task_id TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'training' CHECK (mode IN ('training', 'guided', 'interview')),
        status TEXT NOT NULL DEFAULT 'in_progress'
            CHECK (status IN ('in_progress', 'comprehension', 'submitted', 'graded', 'expired')),
        agent_mode TEXT NOT NULL DEFAULT 'approve',
        started_at TEXT NOT NULL,
        deadline_at TEXT,
        submitted_at TEXT,
        graded_at TEXT,
        auto_submitted INTEGER NOT NULL DEFAULT 0,
        test_runs_used INTEGER NOT NULL DEFAULT 0,
        tokens_input INTEGER NOT NULL DEFAULT 0,
        tokens_output INTEGER NOT NULL DEFAULT 0,
        hints_count INTEGER NOT NULL DEFAULT 0,
        hint_penalty INTEGER NOT NULL DEFAULT 0,
        verified_before_insert INTEGER NOT NULL DEFAULT 0,
        manual_reviewed INTEGER NOT NULL DEFAULT 0,
        diffs_reviewed_count INTEGER NOT NULL DEFAULT 0,
        edited_manually INTEGER NOT NULL DEFAULT 0,
        recording_consent_at TEXT,
        rules_acknowledged_at TEXT,
        active_evaluation_id TEXT,
        score INTEGER,
        skill_pct INTEGER,
        test_pct INTEGER,
        tests_passed INTEGER,
        tests_total INTEGER,
        verdict_short TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_attempts_team_task ON attempts(team_id, task_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_attempts_candidate ON attempts(candidate_id, created_at DESC)",

    # 10. Attempt Blobs (1:1 heavy payloads loaded only on IDE resume / detail view)
    """
    CREATE TABLE IF NOT EXISTS attempt_blobs (
        attempt_id TEXT PRIMARY KEY REFERENCES attempts(id) ON DELETE CASCADE,
        current_code TEXT NOT NULL DEFAULT '',
        final_code TEXT NOT NULL DEFAULT '',
        log_json TEXT NOT NULL DEFAULT '[]',
        last_test_result_json TEXT,
        last_test_code_hash TEXT NOT NULL DEFAULT '',
        comprehension_answers_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
    )
    """,

    # 11. Attempt Messages (1:N authoritative server-recorded chat turns)
    """
    CREATE TABLE IF NOT EXISTS attempt_messages (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'ai', 'tool')),
        agent_mode TEXT NOT NULL DEFAULT 'approve',
        text TEXT NOT NULL DEFAULT '',
        code TEXT,
        prev_code TEXT,
        snippet TEXT,
        gated INTEGER NOT NULL DEFAULT 0,
        pending_decisions_json TEXT,
        agent_tools_json TEXT,
        tool_status TEXT,
        source TEXT NOT NULL DEFAULT '',
        tokens_in INTEGER NOT NULL DEFAULT 0,
        tokens_out INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE(attempt_id, seq)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_attempt_messages_attempt ON attempt_messages(attempt_id, seq)",

    # 12. Attempt Hints (1:N server-recorded L1-L3 hints — training only)
    """
    CREATE TABLE IF NOT EXISTS attempt_hints (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
        hint_id TEXT NOT NULL,
        level INTEGER NOT NULL CHECK (level IN (1, 2, 3)),
        title TEXT NOT NULL DEFAULT '',
        penalty INTEGER NOT NULL DEFAULT 0,
        unlocked_at TEXT NOT NULL,
        UNIQUE(attempt_id, hint_id)
    )
    """,

    # 13. Attempt Evaluations (1:N versioned grades: initial / ai_recalc / manual_override)
    """
    CREATE TABLE IF NOT EXISTS attempt_evaluations (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
        version INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        is_locked INTEGER NOT NULL DEFAULT 0,
        source_type TEXT NOT NULL DEFAULT 'initial'
            CHECK (source_type IN ('initial', 'ai_recalc', 'manual_override')),
        grader_source TEXT NOT NULL DEFAULT '',
        rubric_snapshot_json TEXT NOT NULL,
        score INTEGER NOT NULL,
        skill_pct INTEGER NOT NULL,
        test_pct INTEGER NOT NULL,
        code_weight INTEGER NOT NULL DEFAULT 5,
        code_pts INTEGER NOT NULL DEFAULT 0,
        code_penalty INTEGER NOT NULL DEFAULT 0,
        hint_penalty INTEGER NOT NULL DEFAULT 0,
        verdict TEXT NOT NULL DEFAULT '',
        meta TEXT NOT NULL DEFAULT '',
        evaluation_json TEXT NOT NULL,
        override_reason TEXT NOT NULL DEFAULT '',
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_attempt_evals_attempt ON attempt_evaluations(attempt_id, is_active)",

    # 14. Attempt Metric Scores (1:N normalized per-metric rows for fast SQL analytics)
    """
    CREATE TABLE IF NOT EXISTS attempt_metric_scores (
        id TEXT PRIMARY KEY,
        evaluation_id TEXT NOT NULL REFERENCES attempt_evaluations(id) ON DELETE CASCADE,
        attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        candidate_id TEXT REFERENCES candidates(id) ON DELETE SET NULL,
        task_id TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'training',
        metric_key TEXT NOT NULL,
        metric_name TEXT NOT NULL,
        score REAL NOT NULL,
        raw_score REAL,
        weight INTEGER NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_metric_scores_team_task ON attempt_metric_scores(team_id, task_id, is_active)",
    "CREATE INDEX IF NOT EXISTS idx_metric_scores_candidate ON attempt_metric_scores(candidate_id, is_active)",
    "CREATE INDEX IF NOT EXISTS idx_metric_scores_user ON attempt_metric_scores(user_id, is_active)",

    # 15. Attempt Comments (1:N team-internal discussion on candidate report 4.3)
    """
    CREATE TABLE IF NOT EXISTS attempt_comments (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_attempt_comments_attempt ON attempt_comments(attempt_id, created_at)",
    """
    CREATE TABLE IF NOT EXISTS team_tasks (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        base_task_id TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        track TEXT NOT NULL DEFAULT 'Бэкенд',
        difficulty TEXT NOT NULL DEFAULT 'Средняя',
        time_limit_label TEXT NOT NULL DEFAULT '2 часа',
        runs_limit_label TEXT NOT NULL DEFAULT '10',
        condition_text TEXT NOT NULL DEFAULT '',
        reference_file TEXT NOT NULL DEFAULT '',
        reference_code TEXT NOT NULL DEFAULT '',
        steps_json TEXT NOT NULL DEFAULT '[]',
        tests_json TEXT NOT NULL DEFAULT '[]',
        rubric_profile_id TEXT REFERENCES rubric_profiles(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
        created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_team_tasks_team ON team_tasks(team_id, updated_at DESC)",
)


# =============================================================================
# Local SQLite Adapter (stdlib sqlite3)
# =============================================================================

class LocalSqliteAdapter:
    backend_name = "sqlite"

    def __init__(self, db_path: str | Path | None = None):
        raw = str(db_path if db_path is not None else os.environ.get("SQLITE_DB_PATH") or DEFAULT_SQLITE_PATH)
        self.db_path = raw
        self._is_memory = raw == ":memory:"
        self._write_lock = threading.RLock()
        self._local = threading.local()
        self._shared_mem_conn: sqlite3.Connection | None = None
        if not self._is_memory:
            Path(raw).parent.mkdir(parents=True, exist_ok=True)

    def _configure_conn(self, conn: sqlite3.Connection) -> sqlite3.Connection:
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute(f"PRAGMA busy_timeout = {SQLITE_BUSY_TIMEOUT_MS}")
        if not self._is_memory:
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute("PRAGMA synchronous = NORMAL")
        return conn

    def _get_conn(self) -> sqlite3.Connection:
        if self._is_memory:
            with self._write_lock:
                if self._shared_mem_conn is None:
                    conn = sqlite3.connect(":memory:", check_same_thread=False)
                    self._shared_mem_conn = self._configure_conn(conn)
                return self._shared_mem_conn
        conn = getattr(self._local, "conn", None)
        if conn is None:
            conn = sqlite3.connect(self.db_path, timeout=SQLITE_BUSY_TIMEOUT_MS / 1000.0)
            self._local.conn = self._configure_conn(conn)
        return conn

    def execute(self, sql: str, params: Sequence[Any] = ()) -> dict[str, Any]:
        is_write = not sql.lstrip().upper().startswith(("SELECT", "PRAGMA", "WITH"))
        lock = self._write_lock if (is_write or self._is_memory) else None
        if lock:
            lock.acquire()
        try:
            conn = self._get_conn()
            cur = conn.execute(sql, tuple(params))
            rows = [dict(r) for r in cur.fetchall()] if cur.description else []
            if is_write:
                conn.commit()
            return {
                "rows": rows,
                "rowcount": cur.rowcount,
                "lastrowid": cur.lastrowid,
            }
        except Exception:
            if is_write:
                try:
                    self._get_conn().rollback()
                except Exception:
                    pass
            raise
        finally:
            if lock:
                lock.release()

    def batch(self, statements: Sequence[tuple[str, Sequence[Any]]]) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        with self._write_lock:
            conn = self._get_conn()
            try:
                conn.execute("BEGIN IMMEDIATE")
                for sql, params in statements:
                    cur = conn.execute(sql, tuple(params))
                    rows = [dict(r) for r in cur.fetchall()] if cur.description else []
                    results.append({"rows": rows, "rowcount": cur.rowcount, "lastrowid": cur.lastrowid})
                conn.commit()
            except Exception:
                try:
                    conn.rollback()
                except Exception:
                    pass
                raise
        return results

    def close(self):
        if self._shared_mem_conn is not None:
            try:
                self._shared_mem_conn.close()
            except Exception:
                pass
            self._shared_mem_conn = None
        conn = getattr(self._local, "conn", None)
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass
            self._local.conn = None


# =============================================================================
# Turso Hrana HTTP v2 Adapter (stdlib http.client Keep-Alive, zero pip deps)
# =============================================================================

def _encode_hrana_arg(val: Any) -> dict[str, Any]:
    if val is None:
        return {"type": "null"}
    if isinstance(val, bool):
        return {"type": "integer", "value": "1" if val else "0"}
    if isinstance(val, int):
        return {"type": "integer", "value": str(val)}
    if isinstance(val, float):
        return {"type": "float", "value": val}
    if isinstance(val, (bytes, bytearray)):
        return {"type": "blob", "base64": base64.b64encode(bytes(val)).decode("ascii")}
    return {"type": "text", "value": str(val)}


def _decode_hrana_cell(cell: dict[str, Any]) -> Any:
    ctype = cell.get("type")
    if ctype == "null" or ctype is None:
        return None
    if ctype == "integer":
        return int(cell["value"])
    if ctype == "float":
        return float(cell["value"])
    if ctype == "blob":
        return base64.b64decode(cell.get("base64", ""))
    return cell.get("value")


def _parse_hrana_result(res_obj: dict[str, Any]) -> dict[str, Any]:
    cols = [c.get("name") or f"col_{i}" for i, c in enumerate(res_obj.get("cols") or [])]
    rows: list[dict[str, Any]] = []
    for raw_row in res_obj.get("rows") or []:
        rows.append({col: _decode_hrana_cell(cell) for col, cell in zip(cols, raw_row)})
    return {
        "rows": rows,
        "rowcount": int(res_obj.get("affected_row_count") or 0),
        "lastrowid": res_obj.get("last_insert_rowid"),
    }


def normalize_turso_http_url(url: str) -> str:
    clean = str(url or "").strip().rstrip("/")
    if clean.startswith("libsql://"):
        clean = "https://" + clean[len("libsql://"):]
    elif clean.startswith("turso://"):
        clean = "https://" + clean[len("turso://"):]
    elif clean and not clean.startswith(("http://", "https://")):
        clean = "https://" + clean
    return clean


class TursoHttpError(RuntimeError):
    pass


class TursoHttpAdapter:
    backend_name = "turso"

    def __init__(self, database_url: str, auth_token: str, timeout_sec: float = TURSO_HTTP_TIMEOUT_SEC):
        http_url = normalize_turso_http_url(database_url)
        parsed = urllib.parse.urlparse(http_url)
        if not parsed.hostname:
            raise ValueError("Invalid TURSO_DATABASE_URL")
        self.scheme = parsed.scheme or "https"
        self.host = parsed.hostname
        self.port = parsed.port or (443 if self.scheme == "https" else 80)
        base_path = parsed.path.rstrip("/")
        self.pipeline_path = f"{base_path}/v2/pipeline"
        self.auth_token = auth_token.strip()
        self.timeout_sec = timeout_sec
        self._ssl_ctx = ssl.create_default_context()
        self._local = threading.local()

    def _get_http_conn(self) -> http.client.HTTPConnection:
        conn = getattr(self._local, "conn", None)
        if conn is None:
            if self.scheme == "https":
                conn = http.client.HTTPSConnection(
                    self.host, self.port, timeout=self.timeout_sec, context=self._ssl_ctx
                )
            else:
                conn = http.client.HTTPConnection(self.host, self.port, timeout=self.timeout_sec)
            self._local.conn = conn
        return conn

    def _reset_http_conn(self):
        conn = getattr(self._local, "conn", None)
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass
            self._local.conn = None

    def _post_pipeline(self, requests_list: list[dict[str, Any]]) -> dict[str, Any]:
        body = json.dumps({"requests": requests_list}, ensure_ascii=False).encode("utf-8")
        headers = {
            "Authorization": f"Bearer {self.auth_token}",
            "Content-Type": "application/json",
            "Connection": "keep-alive",
            "User-Agent": "ai-skills-interview/1.0",
        }
        last_err: Exception | None = None
        for attempt in range(2):
            conn = self._get_http_conn()
            try:
                conn.request("POST", self.pipeline_path, body=body, headers=headers)
                resp = conn.getresponse()
                raw = resp.read().decode("utf-8", errors="replace")
                if resp.status < 200 or resp.status >= 300:
                    raise TursoHttpError(f"Turso HTTP {resp.status}: {raw[:300]}")
                return json.loads(raw)
            except (http.client.HTTPException, ConnectionError, OSError) as e:
                last_err = e
                self._reset_http_conn()
                if attempt == 0:
                    continue
                raise TursoHttpError(f"Turso connection error: {e}") from e
        raise TursoHttpError(f"Turso request failed: {last_err}")

    def execute(self, sql: str, params: Sequence[Any] = ()) -> dict[str, Any]:
        payload = self._post_pipeline([
            {
                "type": "execute",
                "stmt": {
                    "sql": sql,
                    "args": [_encode_hrana_arg(p) for p in params],
                },
            },
            {"type": "close"},
        ])
        res = (payload.get("results") or [None])[0]
        if not res or res.get("type") != "ok":
            err = (res or {}).get("error", {})
            raise TursoHttpError(f"Turso SQL error: {err.get('message') or res}")
        return _parse_hrana_result(res["response"]["result"])

    def batch(self, statements: Sequence[tuple[str, Sequence[Any]]]) -> list[dict[str, Any]]:
        if not statements:
            return []
        # Atomic transaction via Hrana v2 batch with conditional rollback on any step error
        steps: list[dict[str, Any]] = [{"stmt": {"sql": "BEGIN IMMEDIATE", "args": []}}]
        for idx, (sql, params) in enumerate(statements, start=1):
            steps.append({
                "condition": {"type": "ok", "step": idx - 1},
                "stmt": {"sql": sql, "args": [_encode_hrana_arg(p) for p in params]},
            })
        last_user_idx = len(statements)
        steps.append({
            "condition": {"type": "ok", "step": last_user_idx},
            "stmt": {"sql": "COMMIT", "args": []},
        })
        steps.append({
            "condition": {"type": "not", "cond": {"type": "ok", "step": last_user_idx}},
            "stmt": {"sql": "ROLLBACK", "args": []},
        })

        payload = self._post_pipeline([
            {"type": "batch", "batch": {"steps": steps}},
            {"type": "close"},
        ])
        res = (payload.get("results") or [None])[0]
        if not res or res.get("type") != "ok":
            err = (res or {}).get("error", {})
            raise TursoHttpError(f"Turso batch error: {err.get('message') or res}")
        batch_res = res["response"]["result"]
        step_errors = batch_res.get("step_errors") or []
        for i, serr in enumerate(step_errors):
            if serr is not None:
                raise TursoHttpError(f"Turso batch step {i} failed: {serr.get('message') or serr}")
        step_results = batch_res.get("step_results") or []
        parsed: list[dict[str, Any]] = []
        for sr in step_results[1 : 1 + len(statements)]:
            parsed.append(_parse_hrana_result(sr or {}))
        return parsed

    def close(self):
        self._reset_http_conn()


# =============================================================================
# High-Level DB Facade & Seeding
# =============================================================================

class Database:
    def __init__(self, adapter: LocalSqliteAdapter | TursoHttpAdapter):
        self.adapter = adapter
        self._init_lock = threading.Lock()
        self._initialized = False

    @property
    def backend_name(self) -> str:
        return self.adapter.backend_name

    def execute(self, sql: str, params: Sequence[Any] = ()) -> dict[str, Any]:
        return self.adapter.execute(sql, params)

    def fetchone(self, sql: str, params: Sequence[Any] = ()) -> dict[str, Any] | None:
        rows = self.adapter.execute(sql, params)["rows"]
        return rows[0] if rows else None

    def fetchall(self, sql: str, params: Sequence[Any] = ()) -> list[dict[str, Any]]:
        return self.adapter.execute(sql, params)["rows"]

    def batch(self, statements: Sequence[tuple[str, Sequence[Any]]]) -> list[dict[str, Any]]:
        return self.adapter.batch(statements)

    def close(self):
        self.adapter.close()

    def init_schema(self):
        with self._init_lock:
            if self._initialized:
                return
            if self.adapter.backend_name == "turso":
                # Run schema creation in a single Turso pipeline (fast startup!)
                stmts = [(sql, ()) for sql in SCHEMA_STATEMENTS]
                self.adapter.batch(stmts)
            else:
                for sql in SCHEMA_STATEMENTS:
                    self.adapter.execute(sql)
            self._seed_system_presets()
            self._seed_demo_admin_if_configured()
            self._initialized = True

    def _seed_system_presets(self):
        now = utc_now()
        preset_labels = {
            "core_6": "Базовый профиль (6 метрик)",
            "backend_incident": "Бэкенд-инциденты и безопасность",
            "ml_data": "Данные и ML",
            "ab_analytics": "A/B-эксперименты и статистика",
        }
        for slug, metrics in RECOMMENDED_METRIC_PROFILES.items():
            pid = f"preset_{slug}"
            exists = self.fetchone("SELECT id FROM rubric_profiles WHERE id = ?", (pid,))
            if exists:
                continue
            enriched = [
                {"key": slugify_metric_key(m["name"]), "name": m["name"], "weight": int(m["weight"])}
                for m in metrics
            ]
            self.execute(
                """
                INSERT INTO rubric_profiles
                  (id, team_id, name, slug, is_system, task_id, code_weight, code_penalty_max,
                   pass_threshold, metrics_json, created_by_user_id, created_at, updated_at)
                VALUES (?, NULL, ?, ?, 1, NULL, 5, 0, 75, ?, NULL, ?, ?)
                """,
                (pid, preset_labels.get(slug, slug), slug, json.dumps(enriched, ensure_ascii=False), now, now),
            )

    def _seed_demo_admin_if_configured(self):
        """
        Seed dedicated admin/demo showcase account when configured.
        - On Render (`RENDER` env set): ONLY seeds if DEMO_ADMIN_EMAIL + DEMO_ADMIN_PASSWORD are set.
        - Locally (non-Render, non-Turso): defaults to demo@local.dev / demo1234 if unset for frictionless dev.
        """
        is_cloud = bool(os.environ.get("RENDER") or os.environ.get("TURSO_DATABASE_URL"))
        demo_email = os.environ.get("DEMO_ADMIN_EMAIL", "").strip().lower()
        demo_pass = os.environ.get("DEMO_ADMIN_PASSWORD", "").strip()
        if not demo_email and not is_cloud:
            demo_email = "demo@local.dev"
            demo_pass = demo_pass or "demo1234"
        if not demo_email or not demo_pass:
            return
        self.ensure_demo_showcase(demo_email, demo_pass)

    def ensure_demo_showcase(self, demo_email: str, demo_password: str, reset: bool = False) -> dict[str, Any]:
        """Create or refresh isolated Admin-Demo showcase account, team, 1:N candidates, and reports."""
        now = utc_now()
        email = demo_email.strip().lower()
        existing = self.fetchone("SELECT * FROM users WHERE email = ?", (email,))
        if existing:
            demo_user_id = existing["id"]
            self.execute(
                "UPDATE users SET is_admin = 1, is_demo = 1, mode_practice = 1, mode_hiring = 1, updated_at = ? WHERE id = ?",
                (now, demo_user_id),
            )
        else:
            demo_user_id = "usr_demo_admin"
            self.execute(
                """
                INSERT INTO users
                  (id, email, full_name, password_hash, is_admin, is_demo, is_active, session_version,
                   mode_practice, mode_hiring, default_track, notify_result, notify_deadline,
                   ui_preferences_json, terms_accepted_at, created_at, updated_at)
                VALUES (?, ?, 'Алексей Волков (Демо)', ?, 1, 1, 1, 1, 1, 1, 'Бэкенд', 1, 1, '{}', ?, ?, ?)
                """,
                (demo_user_id, email, hash_password(demo_password), now, now, now),
            )

        demo_team_id = "team_demo_showcase"
        if reset:
            # Delete demo attempts first so ON DELETE SET NULL on teams doesn't orphan att_demo_* rows
            self.execute("DELETE FROM attempts WHERE team_id = ? OR id LIKE 'att_demo_%'", (demo_team_id,))
            self.execute("DELETE FROM teams WHERE id = ?", (demo_team_id,))

        team = self.fetchone("SELECT id FROM teams WHERE id = ?", (demo_team_id,))
        if not team:
            self.execute(
                """
                INSERT INTO teams (id, name, slug, is_demo, created_by_user_id, created_at, updated_at)
                VALUES (?, 'Команда «Заказы» (Демо)', 'demo-orders', 1, ?, ?, ?)
                """,
                (demo_team_id, demo_user_id, now, now),
            )
            self.execute(
                """
                INSERT OR IGNORE INTO team_memberships (id, team_id, user_id, role, status, joined_at)
                VALUES ('tm_demo_lead', ?, ?, 'team_lead', 'active', ?)
                """,
                (demo_team_id, demo_user_id, now),
            )
            self._populate_demo_team_data(demo_team_id, demo_user_id, now)
        else:
            self.execute(
                """
                INSERT OR IGNORE INTO team_memberships (id, team_id, user_id, role, status, joined_at)
                VALUES ('tm_demo_lead', ?, ?, 'team_lead', 'active', ?)
                """,
                (demo_team_id, demo_user_id, now),
            )

        return {"user_id": demo_user_id, "team_id": demo_team_id, "email": email}

    def _populate_demo_team_data(self, team_id: str, lead_id: str, now: str):
        """Populate isolated presentation data (including 1:N candidate with 2 tasks)."""
        demo_rubric_id = "rp_demo_backend_mid"
        backend_metrics = [
            {"key": slugify_metric_key(m["name"]), "name": m["name"], "weight": int(m["weight"])}
            for m in RECOMMENDED_METRIC_PROFILES["core_6"]
        ]
        rubric_snap = json.dumps(
            {"codeWeight": 5, "codePenaltyMax": 0, "passThreshold": 75, "metrics": backend_metrics},
            ensure_ascii=False,
        )
        self.execute(
            """
            INSERT OR IGNORE INTO rubric_profiles
              (id, team_id, name, slug, is_system, task_id, code_weight, code_penalty_max,
               pass_threshold, metrics_json, created_by_user_id, created_at, updated_at)
            VALUES (?, ?, 'Бэкенд-разработчик, middle', 'demo_backend_mid', 0, NULL, 5, 0, 75, ?, ?, ?, ?)
            """,
            (demo_rubric_id, team_id, json.dumps(backend_metrics, ensure_ascii=False), lead_id, now, now),
        )

        # Demo candidates (Morozov has 2 tasks to demonstrate 1:N!)
        demo_candidates = [
            ("cand_demo_morozov", "K-102", "morozov@demo.local", "Алексей Морозов", "Бэкенд", "middle", "Бэкенд-разработчик, middle"),
            ("cand_demo_larin", "K-099", "larin@demo.local", "Денис Ларин", "Данные и ML", "middle", "Аналитик данных, middle"),
            ("cand_demo_orlova", "K-096", "orlova@demo.local", "Полина Орлова", "Бэкенд", "senior", "Senior Backend Engineer"),
            ("cand_demo_nikitin", "K-098", "nikitin@demo.local", "Егор Никитин", "Бэкенд", "middle", "Бэкенд-разработчик, middle"),
            ("cand_demo_guseva", "K-097", "guseva@demo.local", "Светлана Гусева", "Данные и ML", "junior", "Junior ML Engineer"),
        ]
        for cid, code, mail, name, track, level, vac in demo_candidates:
            self.execute(
                """
                INSERT OR IGNORE INTO candidates
                  (id, team_id, candidate_code, user_id, email, full_name, track, level,
                   primary_vacancy, overall_status, created_by_user_id, created_at, updated_at)
                VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
                """,
                (cid, team_id, code, mail, name, track, level, vac, lead_id, now, now),
            )

        # Invitations (Morozov gets TWO tasks: orders_dedupe [submitted] + django_prod_500 [submitted])
        demo_invites = [
            ("inv_demo_morozov_1", "cand_demo_morozov", "orders_dedupe", "DM-102A", "Бэкенд-разработчик, middle", "submitted"),
            ("inv_demo_morozov_2", "cand_demo_morozov", "django_prod_500", "DM-102B", "Бэкенд-разработчик, middle", "submitted"),
            ("inv_demo_larin_1", "cand_demo_larin", "data_cleaning", "DM-099A", "Аналитик данных, middle", "accepted_hire"),
            ("inv_demo_orlova_1", "cand_demo_orlova", "wallet_concurrency", "DM-096A", "Senior Backend Engineer", "accepted_hire"),
            ("inv_demo_nikitin_1", "cand_demo_nikitin", "orders_dedupe", "DM-098A", "Бэкенд-разработчик, middle", "solving"),
            ("inv_demo_guseva_1", "cand_demo_guseva", "ml_leakage_cv", "DM-097A", "Junior ML Engineer", "invited"),
        ]
        for inv_id, cid, tid, code, vac, st in demo_invites:
            self.execute(
                """
                INSERT OR IGNORE INTO invitations
                  (id, team_id, candidate_id, task_id, invite_code, vacancy, time_limit_min,
                   test_run_limit, ai_allowed, rubric_profile_id, rubric_snapshot_json,
                   email_note, invited_by_user_id, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 180, 10, 1, ?, ?, '', ?, ?, ?, ?)
                """,
                (inv_id, team_id, cid, tid, code, vac, demo_rubric_id, rubric_snap, lead_id, st, now, now),
            )

        # Graded attempts + normalized metric scores for showcase
        demo_attempts = [
            (
                "att_demo_morozov_1", "cand_demo_morozov", "inv_demo_morozov_1", "orders_dedupe", 78, 77, 100, 12, 12,
                "Хорошая постановка задачи и проверка тестами; зона роста — более явный анализ граничных случаев до вставки кода.",
                [("Постановка запроса", 4, 20), ("Проверка ответа ИИ", 4, 25), ("Итерации и правки", 4, 20), ("Понимание решения", 4, 15), ("Эффективность", 4, 10), ("Потребление токенов", 3, 10)],
                0,
            ),
            (
                "att_demo_morozov_2", "cand_demo_morozov", "inv_demo_morozov_2", "django_prod_500", 86, 85, 100, 13, 13,
                "Уверенно диагностировал дрейф схемы по логам и устранил SQL-инъекцию параметризацией.",
                [("Постановка запроса", 4, 15), ("Диагностика инцидента", 5, 20), ("Проверка ответа ИИ", 4, 20), ("Безопасность кода", 5, 15), ("Обработка ошибок", 4, 10), ("Понимание решения", 4, 15), ("Эффективность", 4, 5)],
                0,
            ),
            (
                "att_demo_larin_1", "cand_demo_larin", "inv_demo_larin_1", "data_cleaning", 92, 92, 100, 13, 13,
                "Сильный системный подход к очистке данных, чистый пайплайн и уверенные ответы на контрольные вопросы.",
                [("Постановка запроса", 5, 20), ("Проверка ответа ИИ", 5, 25), ("Работа с данными", 5, 15), ("Граничные случаи", 4, 10), ("Понимание решения", 5, 15), ("Итерации и правки", 4, 10), ("Эффективность", 4, 5)],
                1,
            ),
            (
                "att_demo_orlova_1", "cand_demo_orlova", "inv_demo_orlova_1", "wallet_concurrency", 84, 83, 100, 12, 12,
                "Корректно выстроила порядок блокировок и идемпотентность, но сделала лишнюю итерацию на Decimal-округлении.",
                [("Постановка запроса", 4, 15), ("Диагностика инцидента", 4, 20), ("Проверка ответа ИИ", 4, 20), ("Безопасность кода", 5, 15), ("Обработка ошибок", 4, 10), ("Понимание решения", 4, 15), ("Эффективность", 4, 5)],
                1,
            ),
        ]
        for att_id, cid, inv_id, tid, score, spct, tpct, tp, tt, verdict, axes_list, locked in demo_attempts:
            eval_id = f"ev_{att_id}"
            axes_json = [
                {"name": n, "score": s, "rawScore": s, "max": 5, "weight": w, "why": verdict, "todo": "", "criteria": []}
                for n, s, w in axes_list
            ]
            eval_payload = {
                "mode": "interview",
                "taskId": tid,
                "score": score,
                "skillPct": spct,
                "testPct": tpct,
                "codeWeight": 5,
                "codePenaltyMax": 0,
                "codePts": round(tpct * 0.05),
                "codePenalty": 0,
                "hintPenalty": 0,
                "maxScore": 100,
                "testsPassed": tp,
                "testsTotal": tt,
                "verdict": verdict,
                "graderSource": "demo-seed",
                "axes": axes_json,
                "tokens": {"input": 2400, "output": 1100, "total": 3500},
            }
            self.execute(
                """
                INSERT OR IGNORE INTO attempts
                  (id, user_id, team_id, candidate_id, invitation_id, task_id, mode, status,
                   agent_mode, started_at, submitted_at, graded_at, test_runs_used,
                   tokens_input, tokens_output, active_evaluation_id, score, skill_pct, test_pct,
                   tests_passed, tests_total, verdict_short, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 'interview', 'graded', 'approve', ?, ?, ?, 4,
                        2400, 1100, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (att_id, lead_id, team_id, cid, inv_id, tid, now, now, now, eval_id, score, spct, tpct, tp, tt, verdict[:180], now, now),
            )
            self.execute(
                """
                INSERT OR IGNORE INTO attempt_blobs
                  (attempt_id, current_code, final_code, log_json, last_test_result_json, comprehension_answers_json, updated_at)
                VALUES (?, '', '', '[]', NULL, '[]', ?)
                """,
                (att_id, now),
            )
            self.execute(
                """
                INSERT OR IGNORE INTO attempt_evaluations
                  (id, attempt_id, version, is_active, is_locked, source_type, grader_source,
                   rubric_snapshot_json, score, skill_pct, test_pct, code_weight, code_pts,
                   code_penalty, hint_penalty, verdict, meta, evaluation_json, created_by_user_id, created_at)
                VALUES (?, ?, 1, 1, ?, 'initial', 'demo-seed', ?, ?, ?, ?, 5, ?, 0, 0, ?, 'Демо-попытка', ?, ?, ?)
                """,
                (eval_id, att_id, locked, rubric_snap, score, spct, tpct, round(tpct * 0.05), verdict, json.dumps(eval_payload, ensure_ascii=False), lead_id, now),
            )
            for idx, (m_name, m_score, m_weight) in enumerate(axes_list):
                self.execute(
                    """
                    INSERT OR IGNORE INTO attempt_metric_scores
                      (id, evaluation_id, attempt_id, user_id, team_id, candidate_id, task_id,
                       mode, metric_key, metric_name, score, raw_score, weight, is_active, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'interview', ?, ?, ?, ?, ?, 1, ?)
                    """,
                    (
                        f"ms_{att_id}_{idx}",
                        eval_id,
                        att_id,
                        lead_id,
                        team_id,
                        cid,
                        tid,
                        slugify_metric_key(m_name),
                        m_name,
                        float(m_score),
                        float(m_score),
                        int(m_weight),
                        now,
                    ),
                )


# =============================================================================
# Singleton Management
# =============================================================================

_DB_LOCK = threading.Lock()
_DB_INSTANCE: Database | None = None


def create_database(
    *,
    sqlite_path: str | Path | None = None,
    turso_url: str | None = None,
    turso_token: str | None = None,
) -> Database:
    t_url = (turso_url if turso_url is not None else os.environ.get("TURSO_DATABASE_URL", "")).strip()
    t_tok = (turso_token if turso_token is not None else os.environ.get("TURSO_AUTH_TOKEN", "")).strip()
    if t_url and t_tok:
        adapter: LocalSqliteAdapter | TursoHttpAdapter = TursoHttpAdapter(t_url, t_tok)
    else:
        adapter = LocalSqliteAdapter(sqlite_path)
    db = Database(adapter)
    db.init_schema()
    return db


def get_db() -> Database:
    global _DB_INSTANCE
    with _DB_LOCK:
        if _DB_INSTANCE is None:
            _DB_INSTANCE = create_database()
        return _DB_INSTANCE


def set_db(db: Database | None):
    """Override singleton database (used in isolated unit/HTTP tests)."""
    global _DB_INSTANCE
    with _DB_LOCK:
        if _DB_INSTANCE is not None and _DB_INSTANCE is not db:
            try:
                _DB_INSTANCE.close()
            except Exception:
                pass
        _DB_INSTANCE = db
