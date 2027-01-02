"""
Stage 3 Server-Recorded Attempts, Interview Integrity & Cross-Account Reports.

Owns:
  - `POST /api/attempts/start` (training/guided start/resume + single-attempt interview start with server deadline)
  - `GET /api/attempts/mine` (candidate personal history for 2.6 + per-task statuses for 2.1 + skill averages)
  - `GET /api/attempts/:id` (full attempt & evaluation detail with RBAC/IDOR + 1:N siblingAttempts for 4.3)
  - `PATCH /api/attempts/:id/draft` (debounced IDE autosave + monotonic UI telemetry)
  - `POST /api/attempts/:id/hints` (server-side tiered L1-L3 hints; strictly 403 in interview mode)
  - `POST /api/attempts/:id/comprehension-start` (transitions to 'comprehension', locking /api/ai/chat with 409)
  - `POST /api/attempts/:id/submit` (server-authoritative grading via grader.py + atomic DB persistence)
  - Server-side hooks for `/api/workspace/run-tests` (test_runs_used / test_run_limit) and `/api/ai/chat` (attempt_messages / token accounting / Q&A chat lock)

Pure Python stdlib over `backend.db` (SQLite locally, Turso Hrana HTTP v2 on Render).
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any

from backend.accounts import get_membership, normalize_email
from backend.db import Database, new_id, slugify_metric_key, utc_now
from backend.grader import HINT_LEVEL_PENALTIES, HINT_MAX_TOTAL_PENALTY, grade_attempt_with_llm
from tasks.registry import (
    get_task_payload,
    get_task_starter_code,
    list_runnable_tasks,
    normalize_task_id,
    run_task_tests,
)

# Explicit justified operational constants:
MAX_DRAFT_CODE_CHARS = 250_000      # Prevents oversized DB blob writes (>250 KB Python file)
MAX_LOG_ENTRIES = 200               # Caps IDE event log array stored per attempt
MAX_CHAT_TEXT_CHARS = 32_000        # Caps stored chat message text length per turn
MAX_QA_ANSWER_CHARS = 8_000         # Caps stored comprehension Q&A answer text


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        clean = str(ts).strip()
        if clean.endswith("Z"):
            clean = clean[:-1] + "+00:00"
        dt = datetime.fromisoformat(clean)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _remaining_seconds(deadline_at: str | None) -> int | None:
    dt = _parse_iso(deadline_at)
    if dt is None:
        return None
    diff = int((dt - datetime.now(timezone.utc)).total_seconds())
    return max(0, diff)


def _is_deadline_expired(deadline_at: str | None) -> bool:
    dt = _parse_iso(deadline_at)
    if dt is None:
        return False
    return datetime.now(timezone.utc) > dt


def _safe_json_loads(raw: Any, default: Any) -> Any:
    if raw is None:
        return default
    if isinstance(raw, (dict, list)):
        return raw
    try:
        parsed = json.loads(str(raw))
        return parsed if isinstance(parsed, type(default)) else default
    except Exception:
        return default


def _task_meta_map() -> dict[str, dict[str, Any]]:
    return {t["id"]: t for t in list_runnable_tasks()}


def _load_attempt_messages(db: Database, attempt_id: str) -> list[dict[str, Any]]:
    rows = db.fetchall(
        "SELECT * FROM attempt_messages WHERE attempt_id = ? ORDER BY seq ASC",
        (attempt_id,),
    )
    out: list[dict[str, Any]] = []
    for r in rows:
        created = str(r.get("created_at") or "")
        hhmm = created[11:16] if len(created) >= 16 else ""
        tok_in_row = int(r.get("tokens_in") or 0)
        tok_out_row = int(r.get("tokens_out") or 0)
        src_str = str(r.get("source") or "")
        src_low = src_str.lower()
        is_failed_ai = bool(
            r["role"] != "user"
            and tok_in_row == 0
            and tok_out_row == 0
            and ("offline" in src_low or "error" in src_low or "сбой" in src_low or "no-charge" in src_low or "не вернула текст" in str(r.get("text") or "").lower())
        )
        item: dict[str, Any] = {
            "id": r["id"],
            "seq": int(r["seq"]),
            "role": r["role"],
            "mode": r.get("agent_mode") or "approve",
            "text": r.get("text") or "",
            "time": hhmm,
            "source": src_str,
            "gated": bool(r.get("gated")),
            "failed": is_failed_ai,
            "billable": not is_failed_ai,
            "tokensIn": tok_in_row,
            "tokensOut": tok_out_row,
            "createdAt": created,
        }
        if r.get("code") is not None:
            item["code"] = r["code"]
        if r.get("prev_code") is not None:
            item["prevCode"] = r["prev_code"]
        if r.get("snippet") is not None:
            item["snippet"] = r["snippet"]
        if r.get("tool_status"):
            item["toolStatus"] = r["tool_status"]
        pd = _safe_json_loads(r.get("pending_decisions_json"), [])
        if pd:
            item["pendingDecisions"] = pd
        at = _safe_json_loads(r.get("agent_tools_json"), [])
        if at:
            item["agentTools"] = at
        out.append(item)
    return out


def _load_attempt_hints(db: Database, attempt_id: str) -> list[dict[str, Any]]:
    rows = db.fetchall(
        "SELECT * FROM attempt_hints WHERE attempt_id = ? ORDER BY unlocked_at ASC",
        (attempt_id,),
    )
    return [
        {
            "id": r["hint_id"],
            "level": int(r["level"]),
            "title": r.get("title") or "",
            "penalty": int(r.get("penalty") or 0),
            "unlockedAt": r.get("unlocked_at"),
        }
        for r in rows
    ]


def _serialize_attempt_summary(
    att: dict[str, Any],
    inv: dict[str, Any] | None = None,
    tmap: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    tmap = tmap if tmap is not None else _task_meta_map()
    tid = att["task_id"]
    tmeta = tmap.get(tid) or {}
    rem = _remaining_seconds(att.get("deadline_at"))
    return {
        "id": att["id"],
        "userId": att["user_id"],
        "teamId": att.get("team_id"),
        "candidateId": att.get("candidate_id"),
        "invitationId": att.get("invitation_id"),
        "taskId": tid,
        "taskTitle": tmeta.get("title") or tid,
        "taskTrack": tmeta.get("track") or "",
        "taskDifficulty": tmeta.get("difficulty") or "",
        "mode": att.get("mode") or "training",
        "status": att.get("status") or "in_progress",
        "agentMode": att.get("agent_mode") or "approve",
        "startedAt": att.get("started_at"),
        "deadlineAt": att.get("deadline_at"),
        "remainingSeconds": rem,
        "expired": bool(att.get("deadline_at") and rem == 0 and att.get("status") == "in_progress"),
        "submittedAt": att.get("submitted_at"),
        "gradedAt": att.get("graded_at"),
        "autoSubmitted": bool(att.get("auto_submitted")),
        "testRunsUsed": int(att.get("test_runs_used") or 0),
        "testRunLimit": inv.get("test_run_limit") if inv else None,
        "aiAllowed": bool(inv.get("ai_allowed", 1)) if inv else True,
        "timeLimitMin": int(inv.get("time_limit_min") or 180) if inv else None,
        "tokens": {
            "input": int(att.get("tokens_input") or 0),
            "output": int(att.get("tokens_output") or 0),
            "total": int(att.get("tokens_input") or 0) + int(att.get("tokens_output") or 0),
        },
        "hintsCount": int(att.get("hints_count") or 0),
        "hintPenalty": int(att.get("hint_penalty") or 0),
        "verifiedBeforeInsert": bool(att.get("verified_before_insert")),
        "manualReviewed": bool(att.get("manual_reviewed")),
        "diffsReviewedCount": int(att.get("diffs_reviewed_count") or 0),
        "editedManually": bool(att.get("edited_manually")),
        "score": att.get("score"),
        "skillPct": att.get("skill_pct"),
        "testPct": att.get("test_pct"),
        "testsPassed": att.get("tests_passed"),
        "testsTotal": att.get("tests_total"),
        "verdictShort": att.get("verdict_short") or "",
        "createdAt": att.get("created_at"),
        "updatedAt": att.get("updated_at"),
    }


def _hydrate_active_attempt(db: Database, att: dict[str, Any], inv: dict[str, Any] | None = None) -> dict[str, Any]:
    blob = db.fetchone("SELECT * FROM attempt_blobs WHERE attempt_id = ?", (att["id"],)) or {}
    starter = get_task_starter_code(att["task_id"])
    cur_code = blob.get("current_code")
    if cur_code is None or cur_code == "":
        cur_code = starter
    return {
        "attempt": _serialize_attempt_summary(att, inv),
        "blob": {
            "starterCode": starter,
            "currentCode": cur_code,
            "finalCode": blob.get("final_code") or "",
            "log": _safe_json_loads(blob.get("log_json"), []),
            "lastTestResult": _safe_json_loads(blob.get("last_test_result_json"), {}) or None,
            "lastTestCodeHash": blob.get("last_test_code_hash") or "",
            "comprehensionAnswers": _safe_json_loads(blob.get("comprehension_answers_json"), []),
        },
        "messages": _load_attempt_messages(db, att["id"]),
        "hints": _load_attempt_hints(db, att["id"]),
        "taskPayload": get_task_payload(att["task_id"]),
    }


# =============================================================================
# 1. Start / Resume Attempt (`POST /api/attempts/start`)
# =============================================================================

def start_or_resume_attempt(
    db: Database, user_row: dict[str, Any], body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    now = utc_now()
    inv_id = str(body.get("invitationId") or "").strip()

    if inv_id:
        inv = db.fetchone(
            """
            SELECT i.*, c.id AS cand_id, c.email AS cand_email, c.user_id AS cand_user_id,
                   t.name AS team_name
            FROM invitations i
            JOIN candidates c ON c.id = i.candidate_id
            JOIN teams t ON t.id = i.team_id
            WHERE i.id = ?
            """,
            (inv_id,),
        )
        if not inv:
            return 404, {"ok": False, "error": "Приглашение не найдено."}

        user_email = normalize_email(user_row["email"])
        cand_email = normalize_email(inv.get("cand_email") or "")
        cand_uid = inv.get("cand_user_id")
        if cand_uid and cand_uid != user_row["id"]:
            return 403, {"ok": False, "error": "Это приглашение принадлежит другому аккаунту."}
        if not cand_uid and cand_email and cand_email != user_email:
            return 403, {"ok": False, "error": "Это приглашение выдано на другую почту."}

        if inv.get("expires_at") and inv["expires_at"] < now and inv["status"] in ("invited", "accepted"):
            db.execute("UPDATE invitations SET status = 'expired', updated_at = ? WHERE id = ?", (now, inv_id))
            return 410, {"ok": False, "error": "Срок действия приглашения истёк."}

        if inv["status"] in ("submitted", "accepted_hire", "rejected", "expired"):
            return 409, {"ok": False, "error": "Это собеседование уже завершено."}

        existing = db.fetchone("SELECT * FROM attempts WHERE invitation_id = ?", (inv_id,))
        if existing:
            if existing["user_id"] != user_row["id"]:
                return 403, {"ok": False, "error": "Попытка привязана к другому аккаунту."}
            if existing["status"] in ("submitted", "graded", "expired"):
                return 409, {"ok": False, "error": "Собеседование уже сдано."}
            payload = _hydrate_active_attempt(db, existing, inv)
            return 200, {"ok": True, "resumed": True, **payload}

        task_id = normalize_task_id(inv["task_id"])
        starter = get_task_starter_code(task_id)
        time_limit = max(15, min(480, int(inv.get("time_limit_min") or 180)))
        deadline_at = (datetime.now(timezone.utc) + timedelta(minutes=time_limit)).strftime("%Y-%m-%dT%H:%M:%SZ")
        att_id = new_id("att")
        agent_mode = str(body.get("agentMode") or "approve").strip()
        if agent_mode not in ("manual", "approve", "auto"):
            agent_mode = "approve"

        stmts: list[tuple[str, tuple[Any, ...]]] = []
        if not cand_uid:
            stmts.append((
                "UPDATE candidates SET user_id = ?, updated_at = ? WHERE id = ?",
                (user_row["id"], now, inv["cand_id"]),
            ))
        stmts.append((
            """
            INSERT INTO attempts
              (id, user_id, team_id, candidate_id, invitation_id, task_id, mode, status,
               agent_mode, started_at, deadline_at, recording_consent_at, rules_acknowledged_at,
               created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'interview', 'in_progress', ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                att_id,
                user_row["id"],
                inv["team_id"],
                inv["candidate_id"],
                inv_id,
                task_id,
                agent_mode,
                now,
                deadline_at,
                now,
                now,
                now,
                now,
            ),
        ))
        stmts.append((
            """
            INSERT INTO attempt_blobs
              (attempt_id, current_code, final_code, log_json, last_test_result_json,
               last_test_code_hash, comprehension_answers_json, updated_at)
            VALUES (?, ?, '', '[]', NULL, '', '[]', ?)
            """,
            (att_id, starter, now),
        ))
        stmts.append((
            """
            UPDATE invitations
            SET status = 'solving',
                accepted_at = COALESCE(accepted_at, ?),
                started_at = COALESCE(started_at, ?),
                deadline_at = COALESCE(deadline_at, ?),
                updated_at = ?
            WHERE id = ?
            """,
            (now, now, deadline_at, now, inv_id),
        ))
        db.batch(stmts)

        att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (att_id,))
        inv_fresh = db.fetchone("SELECT * FROM invitations WHERE id = ?", (inv_id,))
        payload = _hydrate_active_attempt(db, att, inv_fresh)
        return 201, {"ok": True, "resumed": False, **payload}

    # --- Training / Guided Mode ---
    task_id = normalize_task_id(body.get("taskId"))
    mode = str(body.get("mode") or "training").strip().lower()
    if mode not in ("training", "guided"):
        mode = "training"
    force_new = bool(body.get("forceNew"))

    if force_new:
        # Clean up any abandoned in-progress training drafts for this task so 2.6 never shows ghost duplicates
        db.execute(
            "DELETE FROM attempts WHERE user_id = ? AND task_id = ? AND mode = ? AND status = 'in_progress'",
            (user_row["id"], task_id, mode),
        )
    else:
        existing = db.fetchone(
            """
            SELECT * FROM attempts
            WHERE user_id = ? AND task_id = ? AND mode = ? AND status = 'in_progress'
            ORDER BY created_at DESC LIMIT 1
            """,
            (user_row["id"], task_id, mode),
        )
        if existing:
            payload = _hydrate_active_attempt(db, existing, None)
            return 200, {"ok": True, "resumed": True, **payload}

    starter = get_task_starter_code(task_id)
    att_id = new_id("att")
    agent_mode = str(body.get("agentMode") or "approve").strip()
    if agent_mode not in ("manual", "approve", "auto"):
        agent_mode = "approve"

    db.batch([
        (
            """
            INSERT INTO attempts
              (id, user_id, team_id, candidate_id, invitation_id, task_id, mode, status,
               agent_mode, started_at, created_at, updated_at)
            VALUES (?, ?, NULL, NULL, NULL, ?, ?, 'in_progress', ?, ?, ?, ?)
            """,
            (att_id, user_row["id"], task_id, mode, agent_mode, now, now, now),
        ),
        (
            """
            INSERT INTO attempt_blobs
              (attempt_id, current_code, final_code, log_json, last_test_result_json,
               last_test_code_hash, comprehension_answers_json, updated_at)
            VALUES (?, ?, '', '[]', NULL, '', '[]', ?)
            """,
            (att_id, starter, now),
        ),
    ])
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (att_id,))
    payload = _hydrate_active_attempt(db, att, None)
    return 201, {"ok": True, "resumed": False, **payload}


# =============================================================================
# 2. Autosave Draft & Telemetry (`PATCH /api/attempts/:id/draft`)
# =============================================================================

def save_attempt_draft(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    if att["user_id"] != user_row["id"]:
        return 403, {"ok": False, "error": "Нет доступа к этой попытке."}
    if att["status"] in ("submitted", "graded", "expired"):
        return 409, {"ok": False, "error": "Попытка уже завершена и недоступна для редактирования."}

    now = utc_now()
    stmts: list[tuple[str, tuple[Any, ...]]] = []

    if "currentCode" in body and isinstance(body.get("currentCode"), str):
        code = body["currentCode"][:MAX_DRAFT_CODE_CHARS]
        stmts.append((
            "UPDATE attempt_blobs SET current_code = ?, updated_at = ? WHERE attempt_id = ?",
            (code, now, attempt_id),
        ))

    if "log" in body and isinstance(body.get("log"), list):
        trimmed_log = body["log"][-MAX_LOG_ENTRIES:]
        stmts.append((
            "UPDATE attempt_blobs SET log_json = ?, updated_at = ? WHERE attempt_id = ?",
            (json.dumps(trimmed_log, ensure_ascii=False), now, attempt_id),
        ))

    agent_mode = str(body.get("agentMode") or att.get("agent_mode") or "approve").strip()
    if agent_mode not in ("manual", "approve", "auto"):
        agent_mode = att.get("agent_mode") or "approve"

    # Monotonic telemetry updates (cannot reset verified/edited flags backwards)
    vbi = 1 if (att.get("verified_before_insert") or body.get("verifiedBeforeInsert")) else 0
    mrev = 1 if (att.get("manual_reviewed") or body.get("manualReviewed")) else 0
    eman = 1 if (att.get("edited_manually") or body.get("editedManually")) else 0
    try:
        diffs_cnt = max(int(att.get("diffs_reviewed_count") or 0), int(body.get("diffsReviewedCount") or 0))
    except Exception:
        diffs_cnt = int(att.get("diffs_reviewed_count") or 0)

    stmts.append((
        """
        UPDATE attempts
        SET agent_mode = ?, verified_before_insert = ?, manual_reviewed = ?,
            diffs_reviewed_count = ?, edited_manually = ?, updated_at = ?
        WHERE id = ?
        """,
        (agent_mode, vbi, mrev, diffs_cnt, eman, now, attempt_id),
    ))
    db.batch(stmts)
    return 200, {"ok": True, "updatedAt": now}


# =============================================================================
# 3. Server-Recorded Test Execution Hook (`/api/workspace/run-tests`)
# =============================================================================

def record_attempt_test_run(
    db: Database, user_row: dict[str, Any], attempt_id: str, code: str
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    if att["user_id"] != user_row["id"]:
        return 403, {"ok": False, "error": "Нет доступа к этой попытке."}
    if att["status"] not in ("in_progress", "comprehension"):
        return 409, {"ok": False, "error": "Запуск тестов недоступен после завершения попытки."}

    inv = None
    if att.get("invitation_id"):
        inv = db.fetchone("SELECT * FROM invitations WHERE id = ?", (att["invitation_id"],))
    if att["mode"] == "interview" and _is_deadline_expired(att.get("deadline_at")):
        return 409, {"ok": False, "expired": True, "error": "Время на выполнение задачи вышло. Сдайте решение."}

    run_limit = inv.get("test_run_limit") if inv else None
    used = int(att.get("test_runs_used") or 0)
    if run_limit is not None and used >= int(run_limit):
        return 429, {
            "ok": False,
            "limitReached": True,
            "testRunsUsed": used,
            "testRunLimit": int(run_limit),
            "error": f"Лимит запусков проверочных тестов исчерпан ({used}/{run_limit}).",
        }

    clean_code = str(code or "")[:MAX_DRAFT_CODE_CHARS]
    res = run_task_tests(att["task_id"], clean_code, include_hidden=False)
    now = utc_now()
    code_hash = hashlib.sha256(clean_code.encode("utf-8")).hexdigest()[:32]
    new_used = used + 1

    db.batch([
        (
            "UPDATE attempts SET test_runs_used = ?, updated_at = ? WHERE id = ?",
            (new_used, now, attempt_id),
        ),
        (
            """
            UPDATE attempt_blobs
            SET current_code = ?, last_test_result_json = ?, last_test_code_hash = ?, updated_at = ?
            WHERE attempt_id = ?
            """,
            (clean_code, json.dumps(res, ensure_ascii=False), code_hash, now, attempt_id),
        ),
    ])
    enriched = dict(res)
    enriched["attemptId"] = attempt_id
    enriched["testRunsUsed"] = new_used
    enriched["testRunLimit"] = int(run_limit) if run_limit is not None else None
    return 200, enriched


# =============================================================================
# 4. Server-Recorded AI Chat Hooks (`/api/ai/chat`)
# =============================================================================

def prepare_attempt_chat(
    db: Database, user_row: dict[str, Any], attempt_id: str
) -> tuple[int, dict[str, Any] | None, str | None]:
    """
    Validate attempt integrity BEFORE streaming an AI chat response.
    Returns (http_status, context_dict_or_None, error_message_or_None).
    """
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, None, "Попытка не найдена."
    if att["user_id"] != user_row["id"]:
        return 403, None, "Нет доступа к этой попытке."
    if att["status"] not in ("in_progress", "comprehension"):
        return 409, None, "Попытка уже завершена — отправка сообщений недоступна."
    if att["mode"] == "interview" and _is_deadline_expired(att.get("deadline_at")):
        return 409, None, "Время собеседования истекло — отправка новых запросов недоступна."

    inv = None
    if att.get("invitation_id"):
        inv = db.fetchone("SELECT * FROM invitations WHERE id = ?", (att["invitation_id"],))
        if inv and not int(inv.get("ai_allowed", 1)):
            return 403, None, "ИИ-помощник отключён для этого приглашения."

    db_history = _load_attempt_messages(db, attempt_id)
    return 200, {"attempt": att, "invitation": inv, "history": db_history}, None


def record_attempt_chat_turn(
    db: Database,
    attempt_id: str,
    *,
    prompt: str,
    agent_mode: str,
    current_code: str,
    res: dict[str, Any],
) -> dict[str, int]:
    """Atomically append user + ai turn to attempt_messages and update attempt token totals."""
    now = utc_now()

    usage = res.get("usage") if isinstance(res.get("usage"), dict) else {}
    src_raw = str(res.get("source") or "")
    is_non_billable = bool(
        res.get("failed")
        or res.get("billable") is False
        or "offline" in src_raw.lower()
    )
    if is_non_billable:
        tok_in = 0
        tok_out = 0
        if "no-charge" not in src_raw.lower() and "offline" not in src_raw.lower():
            src_raw = f"{src_raw} (no-charge)".strip()
    else:
        tok_in = max(0, int(usage.get("input") or 0))
        tok_out = max(0, int(usage.get("output") or 0))
        if tok_in == 0 and tok_out == 0:
            # Honest fallback estimation only for billable turns when upstream didn't return usage
            tok_in = 520 + int(len(prompt) * 1.4) + (280 if agent_mode == "auto" else 0)
            tok_out = 180 + int((len(str(res.get("text") or "")) + len(str(res.get("code") or ""))) * 0.45)

    clean_mode = agent_mode if agent_mode in ("manual", "approve", "auto") else "approve"
    ai_text = str(res.get("text") or "")[:MAX_CHAT_TEXT_CHARS]
    ai_code = str(res["code"])[:MAX_DRAFT_CODE_CHARS] if res.get("code") is not None else None
    ai_snippet = str(res["snippet"])[:MAX_CHAT_TEXT_CHARS] if res.get("snippet") is not None else None
    prev_code = str(current_code or "")[:MAX_DRAFT_CODE_CHARS] if ai_code is not None else None
    pending_dec = res.get("pendingDecisions") if isinstance(res.get("pendingDecisions"), list) else None

    # Compute seq atomically inside the DB batch to avoid UNIQUE(attempt_id, seq) collisions
    # and do NOT overwrite attempt_blobs.current_code with pre-stream code (autosave owns current_code).
    stmts: list[tuple[str, tuple[Any, ...]]] = [
        (
            """
            INSERT INTO attempt_messages
              (id, attempt_id, seq, role, agent_mode, text, source, tokens_in, tokens_out, created_at)
            VALUES (
              ?, ?,
              (SELECT COALESCE(MAX(seq), 0) + 1 FROM attempt_messages WHERE attempt_id = ?),
              'user', ?, ?, 'user', 0, 0, ?
            )
            """,
            (new_id("msg"), attempt_id, attempt_id, clean_mode, str(prompt or "")[:MAX_CHAT_TEXT_CHARS], now),
        ),
        (
            """
            INSERT INTO attempt_messages
              (id, attempt_id, seq, role, agent_mode, text, code, prev_code, snippet,
               gated, pending_decisions_json, source, tokens_in, tokens_out, created_at)
            VALUES (
              ?, ?,
              (SELECT COALESCE(MAX(seq), 0) + 1 FROM attempt_messages WHERE attempt_id = ?),
              'ai', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
            """,
            (
                new_id("msg"),
                attempt_id,
                attempt_id,
                clean_mode,
                ai_text,
                ai_code,
                prev_code,
                ai_snippet,
                1 if res.get("gated") else 0,
                json.dumps(pending_dec, ensure_ascii=False) if pending_dec else None,
                str(src_raw)[:120],
                tok_in,
                tok_out,
                now,
            ),
        ),
        (
            """
            UPDATE attempts
            SET tokens_input = tokens_input + ?,
                tokens_output = tokens_output + ?,
                agent_mode = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (tok_in, tok_out, clean_mode, now, attempt_id),
        ),
    ]
    db.batch(stmts)
    return {"input": tok_in, "output": tok_out, "total": tok_in + tok_out}


# =============================================================================
# 5. Tiered Hints (`POST /api/attempts/:id/hints`) — Strictly 403 in Interview
# =============================================================================

def unlock_attempt_hint(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    if att["user_id"] != user_row["id"]:
        return 403, {"ok": False, "error": "Нет доступа к этой попытке."}
    if att["mode"] == "interview":
        return 403, {"ok": False, "error": "Подсказки строго отключены в режиме собеседования."}
    if att["status"] != "in_progress":
        return 409, {"ok": False, "error": "Попытка уже завершена."}

    hint_id = str(body.get("hintId") or body.get("id") or "").strip()[:80]
    if not hint_id:
        return 400, {"ok": False, "error": "Не указан идентификатор подсказки."}
    try:
        level = int(body.get("level") or 1)
    except Exception:
        level = 1
    if level not in (1, 2, 3):
        return 400, {"ok": False, "error": "Уровень подсказки должен быть 1, 2 или 3."}

    # Server-authoritative penalty from grader.py (ignores any client-supplied penalty)
    penalty = int(HINT_LEVEL_PENALTIES.get(level, 4))
    title = str(body.get("title") or f"Подсказка L{level}").strip()[:140]
    now = utc_now()

    existing = db.fetchone(
        "SELECT id FROM attempt_hints WHERE attempt_id = ? AND hint_id = ?",
        (attempt_id, hint_id),
    )
    if not existing:
        db.execute(
            """
            INSERT INTO attempt_hints (id, attempt_id, hint_id, level, title, penalty, unlocked_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (new_id("ah"), attempt_id, hint_id, level, title, penalty, now),
        )

    hints = _load_attempt_hints(db, attempt_id)
    total_pen = min(HINT_MAX_TOTAL_PENALTY, sum(int(h["penalty"]) for h in hints))
    db.execute(
        "UPDATE attempts SET hints_count = ?, hint_penalty = ?, updated_at = ? WHERE id = ?",
        (len(hints), total_pen, now, attempt_id),
    )
    return 200, {
        "ok": True,
        "hints": hints,
        "hintsCount": len(hints),
        "hintPenalty": total_pen,
    }


# =============================================================================
# 6. Start Comprehension Q&A (`POST /api/attempts/:id/comprehension-start`)
# =============================================================================

def start_attempt_comprehension(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    if att["user_id"] != user_row["id"]:
        return 403, {"ok": False, "error": "Нет доступа к этой попытке."}
    if att["status"] in ("submitted", "graded", "expired"):
        return 409, {"ok": False, "error": "Попытка уже сдана."}

    now = utc_now()
    stmts: list[tuple[str, tuple[Any, ...]]] = []
    if isinstance(body.get("currentCode"), str):
        stmts.append((
            "UPDATE attempt_blobs SET current_code = ?, updated_at = ? WHERE attempt_id = ?",
            (body["currentCode"][:MAX_DRAFT_CODE_CHARS], now, attempt_id),
        ))
    if isinstance(body.get("log"), list):
        stmts.append((
            "UPDATE attempt_blobs SET log_json = ?, updated_at = ? WHERE attempt_id = ?",
            (json.dumps(body["log"][-MAX_LOG_ENTRIES:], ensure_ascii=False), now, attempt_id),
        ))
    stmts.append((
        "UPDATE attempts SET updated_at = ? WHERE id = ?",
        (now, attempt_id),
    ))
    db.batch(stmts)

    tp = get_task_payload(att["task_id"])
    blob = db.fetchone("SELECT * FROM attempt_blobs WHERE attempt_id = ?", (attempt_id,)) or {}
    last_t = _safe_json_loads(blob.get("last_test_result_json"), {}) or None

    return 200, {
        "ok": True,
        "attemptId": attempt_id,
        "status": att["status"],
        "taskId": att["task_id"],
        "taskTitle": tp.get("title") or att["task_id"],
        "chatLocked": False,
        "questions": tp.get("comprehensionQuestions") or [],
        "lastTestResult": last_t,
    }


# =============================================================================
# 7. Submit & Grade Attempt (`POST /api/attempts/:id/submit`)
# =============================================================================

def _normalize_comprehension_answers(raw_answers: Any, task_id: str) -> list[dict[str, str]]:
    tp = get_task_payload(task_id)
    public_qs = tp.get("comprehensionQuestions") or []
    q_by_id = {q["id"]: q["question"] for q in public_qs}
    out: list[dict[str, str]] = []
    if not isinstance(raw_answers, list):
        return out
    for idx, item in enumerate(raw_answers):
        if isinstance(item, dict):
            qid = str(item.get("id") or (public_qs[idx]["id"] if idx < len(public_qs) else f"q{idx + 1}")).strip()
            qtxt = str(q_by_id.get(qid) or item.get("question") or "").strip()
            ans = str(item.get("answer") or item.get("text") or "").strip()[:MAX_QA_ANSWER_CHARS]
            out.append({"id": qid, "question": qtxt, "answer": ans})
        elif isinstance(item, str) and idx < len(public_qs):
            out.append({
                "id": public_qs[idx]["id"],
                "question": public_qs[idx]["question"],
                "answer": item.strip()[:MAX_QA_ANSWER_CHARS],
            })
    return out


def submit_and_grade_attempt(
    db: Database,
    user_row: dict[str, Any],
    attempt_id: str,
    body: dict[str, Any],
    ai_cfg: dict[str, Any],
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    if att["user_id"] != user_row["id"]:
        return 403, {"ok": False, "error": "Нет доступа к этой попытке."}

    is_interview = att["mode"] == "interview"

    # Idempotency guard: if already graded, return existing result (no re-grading exploit)
    if att["status"] == "graded" and att.get("active_evaluation_id"):
        if is_interview:
            return 200, {
                "ok": True,
                "alreadySubmitted": True,
                "attemptId": attempt_id,
                "mode": "interview",
                "status": "graded",
                "submittedAt": att.get("submitted_at"),
                "invitationStatus": "submitted",
            }
        ev_row = db.fetchone("SELECT * FROM attempt_evaluations WHERE id = ?", (att["active_evaluation_id"],))
        ev_json = _safe_json_loads(ev_row.get("evaluation_json") if ev_row else None, {})
        return 200, {"ok": True, "alreadySubmitted": True, "attemptId": attempt_id, "evaluation": ev_json}

    # Atomic claim to prevent concurrent double-submit running duplicate LLM grading
    prev_status = att["status"]
    claim_now = utc_now()
    claim_res = db.execute(
        """
        UPDATE attempts
        SET status = 'submitted',
            submitted_at = COALESCE(submitted_at, ?),
            updated_at = ?
        WHERE id = ? AND status IN ('in_progress', 'comprehension')
        """,
        (claim_now, claim_now, attempt_id),
    )
    if int((claim_res or {}).get("rowcount") or 0) == 0:
        return 409, {"ok": False, "error": "Оценка этой попытки уже выполняется. Подождите пару секунд."}

    try:
        return _complete_attempt_grading(db, user_row, att, attempt_id, body, ai_cfg)
    except Exception:
        try:
            db.execute(
                "UPDATE attempts SET status = ?, updated_at = ? WHERE id = ? AND status = 'submitted'",
                (prev_status, utc_now(), attempt_id),
            )
        except Exception:
            pass
        raise


def _complete_attempt_grading(
    db: Database,
    user_row: dict[str, Any],
    att: dict[str, Any],
    attempt_id: str,
    body: dict[str, Any],
    ai_cfg: dict[str, Any],
) -> tuple[int, dict[str, Any]]:
    is_interview = att["mode"] == "interview"
    blob = db.fetchone("SELECT * FROM attempt_blobs WHERE attempt_id = ?", (attempt_id,)) or {}
    inv = db.fetchone("SELECT * FROM invitations WHERE id = ?", (att["invitation_id"],)) if att.get("invitation_id") else None

    task_id = att["task_id"]
    tp = get_task_payload(task_id)
    final_code = (
        body["code"][:MAX_DRAFT_CODE_CHARS]
        if isinstance(body.get("code"), str) and body.get("code")
        else (blob.get("current_code") or get_task_starter_code(task_id))
    )

    # Server-authoritative messages, runs, tokens, hints & rubric!
    db_messages = _load_attempt_messages(db, attempt_id)
    if is_interview:
        auth_messages = db_messages
        auth_runs = int(att.get("test_runs_used") or 0)
        auth_tok_in = int(att.get("tokens_input") or 0)
        auth_tok_out = int(att.get("tokens_output") or 0)
        auth_hints: list[dict[str, Any]] = []
    else:
        auth_messages = db_messages if db_messages else (body.get("messages") if isinstance(body.get("messages"), list) else [])
        auth_runs = max(int(att.get("test_runs_used") or 0), int(body.get("runs") or 0))
        b_tok = body.get("tokens") if isinstance(body.get("tokens"), dict) else {}
        auth_tok_in = max(int(att.get("tokens_input") or 0), int(b_tok.get("input") or 0))
        auth_tok_out = max(int(att.get("tokens_output") or 0), int(b_tok.get("output") or 0))
        db_hints = _load_attempt_hints(db, attempt_id)
        auth_hints = db_hints if db_hints else (body.get("hintsTaken") if isinstance(body.get("hintsTaken"), list) else [])

    # Frozen rubric snapshot for interviews; optional custom rubric for training
    rubric_snap: dict[str, Any] = {}
    if is_interview and inv:
        rubric_snap = _safe_json_loads(inv.get("rubric_snapshot_json"), {})
    else:
        cm = body.get("customMetrics") if isinstance(body.get("customMetrics"), list) else None
        if cm:
            rubric_snap["metrics"] = cm
        if isinstance(body.get("codeWeight"), (int, float)):
            rubric_snap["codeWeight"] = int(round(float(body["codeWeight"])))
        if isinstance(body.get("codePenaltyMax"), (int, float)):
            rubric_snap["codePenaltyMax"] = int(round(float(body["codePenaltyMax"])))

    comp_answers = _normalize_comprehension_answers(body.get("comprehensionAnswers"), task_id)
    if not comp_answers:
        comp_answers = _safe_json_loads(blob.get("comprehension_answers_json"), [])

    log_items = (
        body["log"][-MAX_LOG_ENTRIES:]
        if isinstance(body.get("log"), list) and body.get("log")
        else _safe_json_loads(blob.get("log_json"), [])
    )

    vbi = bool(att.get("verified_before_insert") or body.get("verifiedBeforeInsert"))
    mrev = bool(att.get("manual_reviewed") or body.get("manualReviewed"))
    eman = bool(att.get("edited_manually") or body.get("editedCodeManually") or body.get("editedManually"))
    diffs_cnt = max(int(att.get("diffs_reviewed_count") or 0), int(body.get("diffsReviewed") or body.get("diffsReviewedCount") or 0))
    if mrev and diffs_cnt == 0:
        diffs_cnt = 1

    eval_input: dict[str, Any] = {
        "taskId": task_id,
        "taskProfile": tp.get("taskProfile") or "debug_existing",
        "sessionMode": "interview" if is_interview else "training",
        "code": final_code,
        "messages": auth_messages,
        "log": log_items,
        "runs": auth_runs,
        "tokens": {"input": auth_tok_in, "output": auth_tok_out, "total": auth_tok_in + auth_tok_out},
        "hintsTaken": auth_hints,
        "agentMode": att.get("agent_mode") or body.get("agentMode") or "approve",
        "verifiedBeforeInsert": vbi,
        "manualReviewed": mrev,
        "diffsReviewed": diffs_cnt,
        "editedCodeManually": eman,
        "manualEdits": 1 if eman else 0,
        "comprehensionAnswers": comp_answers,
    }
    if isinstance(rubric_snap.get("metrics"), list) and rubric_snap["metrics"]:
        eval_input["customMetrics"] = rubric_snap["metrics"]
    if isinstance(rubric_snap.get("codeWeight"), (int, float)):
        eval_input["codeWeight"] = int(rubric_snap["codeWeight"])
    if isinstance(rubric_snap.get("codePenaltyMax"), (int, float)):
        eval_input["codePenaltyMax"] = int(rubric_snap["codePenaltyMax"])

    # Run real Hybrid Grader (runs visible + hidden tests inside tasks/sandbox.py)
    eval_res = grade_attempt_with_llm(eval_input, ai_cfg)
    now = utc_now()
    eval_id = new_id("ev")
    auto_submitted = 1 if (body.get("autoSubmitted") or (is_interview and _is_deadline_expired(att.get("deadline_at")))) else 0

    axes = eval_res.get("axes") if isinstance(eval_res.get("axes"), list) else []
    stored_rubric_snap = {
        "codeWeight": int(eval_res.get("codeWeight") if eval_res.get("codeWeight") is not None else 5),
        "codePenaltyMax": int(eval_res.get("codePenaltyMax") or 0),
        "passThreshold": int(rubric_snap.get("passThreshold") or 75),
        "metrics": [
            {"key": slugify_metric_key(a.get("name", "")), "name": a.get("name", ""), "weight": int(a.get("weight") or 0)}
            for a in axes
        ],
    }

    score = int(eval_res.get("score") or 0)
    skill_pct = int(eval_res.get("skillPct") or 0)
    test_pct = int(eval_res.get("testPct") if eval_res.get("testPct") is not None else 100)
    tests_passed = int(eval_res.get("testsPassed") or 0)
    tests_total = int(eval_res.get("testsTotal") or 0)
    verdict = str(eval_res.get("verdict") or "")
    meta = str(eval_res.get("meta") or "")
    test_result_obj = eval_res.get("testResult")

    stmts: list[tuple[str, tuple[Any, ...]]] = [
        (
            """
            UPDATE attempt_blobs
            SET current_code = ?, final_code = ?, log_json = ?,
                last_test_result_json = COALESCE(?, last_test_result_json),
                comprehension_answers_json = ?, updated_at = ?
            WHERE attempt_id = ?
            """,
            (
                final_code,
                final_code,
                json.dumps(log_items, ensure_ascii=False),
                json.dumps(test_result_obj, ensure_ascii=False) if test_result_obj is not None else None,
                json.dumps(comp_answers, ensure_ascii=False),
                now,
                attempt_id,
            ),
        ),
        (
            "UPDATE attempt_evaluations SET is_active = 0 WHERE attempt_id = ?",
            (attempt_id,),
        ),
        (
            "UPDATE attempt_metric_scores SET is_active = 0 WHERE attempt_id = ?",
            (attempt_id,),
        ),
        (
            """
            INSERT INTO attempt_evaluations
              (id, attempt_id, version, is_active, is_locked, source_type, grader_source,
               rubric_snapshot_json, score, skill_pct, test_pct, code_weight, code_pts,
               code_penalty, hint_penalty, verdict, meta, evaluation_json, override_reason,
               created_by_user_id, created_at)
            VALUES (?, ?, 1, 1, 0, 'initial', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
            """,
            (
                eval_id,
                attempt_id,
                str(eval_res.get("graderSource") or "")[:140],
                json.dumps(stored_rubric_snap, ensure_ascii=False),
                score,
                skill_pct,
                test_pct,
                int(eval_res.get("codeWeight") if eval_res.get("codeWeight") is not None else 5),
                int(eval_res.get("codePts") or 0),
                int(eval_res.get("codePenalty") or 0),
                int(eval_res.get("hintPenalty") or 0),
                verdict,
                meta,
                json.dumps(eval_res, ensure_ascii=False),
                user_row["id"],
                now,
            ),
        ),
        (
            """
            UPDATE attempts
            SET status = 'graded',
                submitted_at = COALESCE(submitted_at, ?),
                graded_at = ?,
                auto_submitted = ?,
                test_runs_used = ?,
                tokens_input = ?,
                tokens_output = ?,
                hints_count = ?,
                hint_penalty = ?,
                verified_before_insert = ?,
                manual_reviewed = ?,
                diffs_reviewed_count = ?,
                edited_manually = ?,
                active_evaluation_id = ?,
                score = ?,
                skill_pct = ?,
                test_pct = ?,
                tests_passed = ?,
                tests_total = ?,
                verdict_short = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                now,
                now,
                auto_submitted,
                auth_runs,
                auth_tok_in,
                auth_tok_out,
                len(auth_hints),
                int(eval_res.get("hintPenalty") or 0),
                1 if vbi else 0,
                1 if mrev else 0,
                diffs_cnt,
                1 if eman else 0,
                eval_id,
                score,
                skill_pct,
                test_pct,
                tests_passed,
                tests_total,
                verdict[:220],
                now,
                attempt_id,
            ),
        ),
    ]

    for ax in axes:
        ax_name = str(ax.get("name") or "").strip()
        if not ax_name:
            continue
        stmts.append((
            """
            INSERT INTO attempt_metric_scores
              (id, evaluation_id, attempt_id, user_id, team_id, candidate_id, task_id,
               mode, metric_key, metric_name, score, raw_score, weight, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                new_id("ms"),
                eval_id,
                attempt_id,
                att["user_id"],
                att.get("team_id"),
                att.get("candidate_id"),
                task_id,
                att["mode"],
                slugify_metric_key(ax_name),
                ax_name,
                float(ax.get("score") or 0),
                float(ax.get("rawScore") if ax.get("rawScore") is not None else (ax.get("score") or 0)),
                int(ax.get("weight") or 0),
                now,
            ),
        ))

    if inv:
        stmts.append((
            "UPDATE invitations SET status = 'submitted', updated_at = ? WHERE id = ?",
            (now, inv["id"]),
        ))
        stmts.append((
            "UPDATE candidates SET updated_at = ? WHERE id = ?",
            (now, inv["candidate_id"]),
        ))

    db.batch(stmts)

    if is_interview:
        # Privacy: candidate never receives team-only evaluation/score on interview submit
        return 200, {
            "ok": True,
            "attemptId": attempt_id,
            "mode": "interview",
            "status": "graded",
            "submittedAt": now,
            "invitationId": inv["id"] if inv else None,
            "invitationStatus": "submitted",
            "teamName": (db.fetchone("SELECT name FROM teams WHERE id = ?", (att["team_id"],)) or {}).get("name", "") if att.get("team_id") else "",
            "taskId": task_id,
            "taskTitle": tp.get("title") or task_id,
        }

    out_eval = dict(eval_res)
    out_eval["attemptId"] = attempt_id
    out_eval["evaluationId"] = eval_id
    return 200, {
        "ok": True,
        "attemptId": attempt_id,
        "evaluationId": eval_id,
        "mode": att["mode"],
        "status": "graded",
        "evaluation": out_eval,
    }


# =============================================================================
# 8. List My Attempts (`GET /api/attempts/mine`) — Powers 2.6, 2.1 & Task History
# =============================================================================

def _load_user_task_history(
    db: Database,
    user_id: str,
    task_id: str,
    *,
    current_attempt_id: str | None = None,
    tmap: dict[str, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """
    Return all graded personal (training/guided) attempts by `user_id` for `task_id`
    (LeetCode-style submission history). Strictly excludes interview attempts to preserve
    team-only interview score privacy and anti-cheating boundaries.
    """
    tid = normalize_task_id(task_id)
    tmap = tmap if tmap is not None else _task_meta_map()
    tmeta = tmap.get(tid) or {}
    rows = db.fetchall(
        """
        SELECT
            id, task_id, mode, status, score, skill_pct, test_pct,
            tests_passed, tests_total, tokens_input, tokens_output,
            test_runs_used, hints_count, hint_penalty, verdict_short,
            submitted_at, created_at
        FROM attempts
        WHERE user_id = ?
          AND task_id = ?
          AND mode != 'interview'
          AND status = 'graded'
        ORDER BY COALESCE(submitted_at, created_at) ASC, created_at ASC
        """,
        (user_id, tid),
    )
    if not rows:
        return []

    best_score: int | None = None
    best_idx = -1
    for idx, r in enumerate(rows):
        sc = r.get("score")
        if sc is not None:
            sc_int = int(sc)
            if best_score is None or sc_int >= best_score:
                best_score = sc_int
                best_idx = idx

    items: list[dict[str, Any]] = []
    for idx, r in enumerate(rows):
        tok_in = int(r.get("tokens_input") or 0)
        tok_out = int(r.get("tokens_output") or 0)
        items.append({
            "id": r["id"],
            "attemptNumber": idx + 1,
            "taskId": tid,
            "taskTitle": tmeta.get("title") or tid,
            "mode": r.get("mode") or "training",
            "status": r.get("status") or "graded",
            "score": r.get("score"),
            "skillPct": r.get("skill_pct"),
            "testPct": r.get("test_pct"),
            "testsPassed": r.get("tests_passed"),
            "testsTotal": r.get("tests_total"),
            "tokensInput": tok_in,
            "tokensOutput": tok_out,
            "tokensTotal": tok_in + tok_out,
            "testRunsUsed": int(r.get("test_runs_used") or 0),
            "hintsCount": int(r.get("hints_count") or 0),
            "hintPenalty": int(r.get("hint_penalty") or 0),
            "verdictShort": r.get("verdict_short") or "",
            "submittedAt": r.get("submitted_at"),
            "createdAt": r.get("created_at"),
            "isBest": idx == best_idx,
            "isCurrent": bool(current_attempt_id and r["id"] == current_attempt_id),
        })
    items.reverse()  # Newest first for UI display (attemptNumber stays chronological 1..N)
    return items


def list_my_attempts(
    db: Database,
    user_row: dict[str, Any],
    *,
    task_id: str | None = None,
) -> tuple[int, dict[str, Any]]:
    uid = user_row["id"]
    tmap = _task_meta_map()

    if task_id and str(task_id).strip():
        tid = normalize_task_id(task_id)
        tmeta = tmap.get(tid) or {}
        history = _load_user_task_history(db, uid, tid, tmap=tmap)
        scores = [int(h["score"]) for h in history if h.get("score") is not None]
        return 200, {
            "ok": True,
            "taskId": tid,
            "taskTitle": tmeta.get("title") or tid,
            "history": history,
            "totalCount": len(history),
            "bestScore": max(scores) if scores else None,
        }

    rows = db.fetchall(
        """
        SELECT
            a.*,
            i.status AS inv_status,
            i.vacancy AS inv_vacancy,
            t.name AS team_name,
            c.user_id AS cand_user_id,
            c.email AS cand_email
        FROM attempts a
        LEFT JOIN invitations i ON i.id = a.invitation_id
        LEFT JOIN teams t ON t.id = a.team_id
        LEFT JOIN candidates c ON c.id = a.candidate_id
        WHERE a.user_id = ?
          AND (a.mode != 'interview' OR c.id IS NULL OR c.user_id = ? OR LOWER(c.email) = LOWER(?))
        ORDER BY a.created_at DESC
        """,
        (uid, uid, user_row["email"]),
    )
    attempts_out: list[dict[str, Any]] = []
    task_statuses: dict[str, dict[str, Any]] = {}
    graded_training_tasks = {r["task_id"] for r in rows if r["mode"] != "interview" and r["status"] == "graded"}
    seen_in_progress_tasks: set[str] = set()

    for r in rows:
        tid = r["task_id"]
        tmeta = tmap.get(tid) or {}
        is_int = r["mode"] == "interview"
        inv_st = r.get("inv_status") or ""
        if not is_int and r["status"] == "in_progress":
            # Hide untouched empty training drafts (0 runs & 0 tokens) and duplicate/superseded drafts
            has_activity = int(r.get("test_runs_used") or 0) > 0 or int(r.get("tokens_input") or 0) > 0 or int(r.get("tokens_output") or 0) > 0
            if not has_activity or tid in seen_in_progress_tasks or tid in graded_training_tasks:
                continue
            seen_in_progress_tasks.add(tid)
        if is_int:
            is_published = inv_st == "accepted_hire"
            pill = (
                "Принято командой" if is_published
                else "Рассмотрено" if inv_st == "rejected"
                else "В процессе" if r["status"] in ("in_progress", "comprehension")
                else "На проверке у команды"
            )
            attempts_out.append({
                "id": r["id"],
                "taskId": tid,
                "taskTitle": tmeta.get("title") or tid,
                "mode": "interview",
                "status": r["status"],
                "invitationId": r.get("invitation_id"),
                "invitationStatus": inv_st,
                "teamName": r.get("team_name") or "Команда",
                "vacancy": r.get("inv_vacancy") or "",
                "pill": pill,
                "resultPublished": is_published,
                "score": r.get("score") if is_published else None,
                "testsPassed": r.get("tests_passed") if is_published else None,
                "testsTotal": r.get("tests_total") if is_published else None,
                "verdictShort": (r.get("verdict_short") or "") if is_published else "",
                "createdAt": r.get("created_at"),
                "submittedAt": r.get("submitted_at"),
            })
        else:
            tok_in = int(r.get("tokens_input") or 0)
            tok_out = int(r.get("tokens_output") or 0)
            attempts_out.append({
                "id": r["id"],
                "taskId": tid,
                "taskTitle": tmeta.get("title") or tid,
                "mode": r["mode"],
                "status": r["status"],
                "score": r.get("score"),
                "testsPassed": r.get("tests_passed"),
                "testsTotal": r.get("tests_total"),
                "tokensTotal": tok_in + tok_out,
                "testRunsUsed": int(r.get("test_runs_used") or 0),
                "hintsCount": int(r.get("hints_count") or 0),
                "verdictShort": r.get("verdict_short") or "",
                "createdAt": r.get("created_at"),
                "submittedAt": r.get("submitted_at"),
            })
            # Update per-task catalog status (2.1)
            prev = task_statuses.get(tid)
            if r["status"] == "graded":
                sc = r.get("score")
                if not prev or prev["status"] != "solved" or (sc is not None and (prev.get("bestScore") is None or sc > prev["bestScore"])):
                    task_statuses[tid] = {
                        "status": "solved",
                        "bestScore": sc,
                        "latestAttemptId": r["id"],
                    }
            elif not prev:
                task_statuses[tid] = {
                    "status": "in_progress",
                    "bestScore": None,
                    "latestAttemptId": r["id"],
                }

    # Aggregated personal skill bars from training attempts (`attempt_metric_scores`)
    ms_rows = db.fetchall(
        """
        SELECT metric_key, metric_name, AVG(score) AS avg_score, COUNT(*) AS cnt
        FROM attempt_metric_scores
        WHERE user_id = ? AND mode != 'interview' AND is_active = 1
        GROUP BY metric_key, metric_name
        ORDER BY cnt DESC, avg_score DESC
        LIMIT 8
        """,
        (uid,),
    )
    skill_averages = [
        {
            "key": r["metric_key"],
            "name": r["metric_name"],
            "val": round(float(r["avg_score"] or 0), 1),
            "max": 5,
            "count": int(r["cnt"] or 0),
            "low": float(r["avg_score"] or 0) < 3.0,
        }
        for r in ms_rows
    ]

    return 200, {
        "ok": True,
        "attempts": attempts_out,
        "taskStatuses": task_statuses,
        "skillAverages": skill_averages,
    }


# =============================================================================
# 9. Full Attempt Detail (`GET /api/attempts/:id`) — Powers 2.4 & 4.3 (with 1:N switcher)
# =============================================================================

def get_attempt_detail(
    db: Database, user_row: dict[str, Any], attempt_id: str
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}

    uid = user_row["id"]
    is_owner = att["user_id"] == uid
    is_team_reviewer = False
    team_role = None

    if att.get("team_id"):
        mem = get_membership(db, att["team_id"], uid)
        if mem:
            is_team_reviewer = True
            team_role = mem["role"]
        elif user_row.get("is_admin"):
            is_team_reviewer = True
            team_role = "team_lead"

    if not is_owner and not is_team_reviewer:
        return 403, {"ok": False, "error": "Нет доступа к этой попытке."}

    inv = db.fetchone("SELECT * FROM invitations WHERE id = ?", (att["invitation_id"],)) if att.get("invitation_id") else None
    tmap = _task_meta_map()

    # Candidate viewing their own submitted/graded interview:
    # Hide evaluation until team lead explicitly accepts the evaluation (`accepted_hire`).
    # Once `accepted_hire`, candidate sees their own evaluation/code (NEVER internal team comments!).
    is_published_interview_for_candidate = bool(
        att["mode"] == "interview" and is_owner and not is_team_reviewer and inv and inv.get("status") == "accepted_hire"
    )
    if att["mode"] == "interview" and is_owner and not is_team_reviewer and not is_published_interview_for_candidate:
        if att["status"] in ("in_progress", "comprehension"):
            hydrated = _hydrate_active_attempt(db, att, inv)
            return 200, {"ok": True, "viewerRole": "candidate", **hydrated}
        team_row = db.fetchone("SELECT name FROM teams WHERE id = ?", (att["team_id"],)) if att.get("team_id") else None
        return 200, {
            "ok": True,
            "viewerRole": "candidate",
            "restricted": True,
            "attempt": {
                **_serialize_attempt_summary(att, inv, tmap),
                "score": None,
                "skillPct": None,
                "testPct": None,
                "verdictShort": "",
            },
            "teamName": (team_row or {}).get("name") or "Команда",
            "invitationStatus": inv["status"] if inv else "submitted",
        }

    # Full detail view (owner of training attempt OR team reviewer of candidate attempt)
    blob = db.fetchone("SELECT * FROM attempt_blobs WHERE attempt_id = ?", (attempt_id,)) or {}
    starter = get_task_starter_code(att["task_id"])
    tp = get_task_payload(att["task_id"])
    messages = _load_attempt_messages(db, attempt_id)
    hints = _load_attempt_hints(db, attempt_id)

    eval_row = None
    if att.get("active_evaluation_id"):
        eval_row = db.fetchone("SELECT * FROM attempt_evaluations WHERE id = ?", (att["active_evaluation_id"],))
    if not eval_row:
        eval_row = db.fetchone(
            "SELECT * FROM attempt_evaluations WHERE attempt_id = ? AND is_active = 1 ORDER BY version DESC LIMIT 1",
            (attempt_id,),
        )

    evaluation = None
    if eval_row:
        evaluation = _safe_json_loads(eval_row.get("evaluation_json"), {})
        evaluation["evaluationId"] = eval_row["id"]
        evaluation["version"] = int(eval_row.get("version") or 1)
        evaluation["isLocked"] = bool(eval_row.get("is_locked"))
        evaluation["sourceType"] = eval_row.get("source_type") or "initial"
        evaluation["overrideReason"] = eval_row.get("override_reason") or ""
        evaluation["createdAt"] = eval_row.get("created_at")

    ms_rows = db.fetchall(
        "SELECT metric_key, metric_name, score, raw_score, weight FROM attempt_metric_scores WHERE attempt_id = ? AND is_active = 1",
        (attempt_id,),
    )
    metric_scores = [
        {
            "key": r["metric_key"],
            "name": r["metric_name"],
            "score": float(r["score"]),
            "rawScore": float(r["raw_score"]) if r.get("raw_score") is not None else float(r["score"]),
            "weight": int(r["weight"]),
        }
        for r in ms_rows
    ]

    result: dict[str, Any] = {
        "ok": True,
        "viewerRole": "team" if is_team_reviewer else ("candidate" if is_published_interview_for_candidate else "owner"),
        "resultPublished": is_published_interview_for_candidate,
        "teamRole": team_role,
        "attempt": _serialize_attempt_summary(att, inv, tmap),
        "taskMeta": {
            "id": att["task_id"],
            "title": tp.get("title") or att["task_id"],
            "file": tp.get("file") or "solution.py",
            "track": tp.get("track") or "",
            "difficulty": tp.get("difficulty") or "",
            "taskProfile": tp.get("taskProfile") or "debug_existing",
        },
        "blob": {
            "starterCode": starter,
            "currentCode": blob.get("current_code") or starter,
            "finalCode": blob.get("final_code") or blob.get("current_code") or starter,
            "log": _safe_json_loads(blob.get("log_json"), []),
            "lastTestResult": _safe_json_loads(blob.get("last_test_result_json"), {}) or None,
            "comprehensionAnswers": _safe_json_loads(blob.get("comprehension_answers_json"), []),
        },
        "messages": messages,
        "hints": hints,
        "evaluation": evaluation,
        "metricScores": metric_scores,
    }

    if is_published_interview_for_candidate:
        team_row = db.fetchone("SELECT name FROM teams WHERE id = ?", (att["team_id"],)) if att.get("team_id") else None
        result["teamName"] = (team_row or {}).get("name") or "Команда"
        result["invitationStatus"] = inv["status"] if inv else "accepted_hire"

    if is_owner and att.get("mode") != "interview":
        result["taskHistory"] = _load_user_task_history(
            db, uid, att["task_id"], current_attempt_id=attempt_id, tmap=tmap
        )

    if is_team_reviewer:
        cand = db.fetchone("SELECT * FROM candidates WHERE id = ?", (att["candidate_id"],)) if att.get("candidate_id") else None
        team_row = db.fetchone("SELECT id, name FROM teams WHERE id = ?", (att["team_id"],)) if att.get("team_id") else None
        if cand:
            result["candidate"] = {
                "id": cand["id"],
                "candidateCode": cand["candidate_code"],
                "fullName": cand["full_name"],
                "email": cand["email"],
                "track": cand.get("track") or "",
                "level": cand.get("level") or "",
                "primaryVacancy": cand.get("primary_vacancy") or "",
                "overallStatus": cand.get("overall_status") or "active",
            }
            # 1:N Candidate Task Switcher — all invitations/attempts of this candidate in this team!
            sib_rows = db.fetchall(
                """
                SELECT
                    i.id AS invitation_id,
                    i.task_id,
                    i.invite_code,
                    i.vacancy,
                    i.status AS inv_status,
                    i.created_at AS inv_created_at,
                    a.id AS attempt_id,
                    a.status AS attempt_status,
                    a.score AS attempt_score,
                    a.submitted_at AS attempt_submitted_at
                FROM invitations i
                LEFT JOIN attempts a ON a.invitation_id = i.id
                WHERE i.candidate_id = ? AND i.team_id = ?
                ORDER BY i.created_at ASC
                """,
                (cand["id"], att["team_id"]),
            )
            result["siblingAttempts"] = [
                {
                    "invitationId": s["invitation_id"],
                    "attemptId": s.get("attempt_id"),
                    "taskId": s["task_id"],
                    "taskTitle": (tmap.get(s["task_id"]) or {}).get("title") or s["task_id"],
                    "code": s["invite_code"],
                    "vacancy": s.get("vacancy") or "",
                    "invitationStatus": s["inv_status"],
                    "attemptStatus": s.get("attempt_status"),
                    "score": s.get("attempt_score"),
                    "submittedAt": s.get("attempt_submitted_at"),
                    "isCurrent": s.get("attempt_id") == attempt_id,
                }
                for s in sib_rows
            ]
        if inv:
            result["invitation"] = {
                "id": inv["id"],
                "code": inv["invite_code"],
                "vacancy": inv.get("vacancy") or "",
                "status": inv["status"],
                "timeLimitMin": int(inv.get("time_limit_min") or 180),
                "testRunLimit": inv.get("test_run_limit"),
                "aiAllowed": bool(inv.get("ai_allowed", 1)),
                "reviewedBeforeDecision": bool(inv.get("reviewed_before_decision")),
                "decisionAt": inv.get("decision_at"),
                "decisionNote": inv.get("decision_note") or "",
                "rubric": _safe_json_loads(inv.get("rubric_snapshot_json"), {}),
                "teamName": (team_row or {}).get("name") or "",
            }
        comm_rows = db.fetchall(
            """
            SELECT c.id, c.body, c.created_at, u.full_name AS author_name,
                   COALESCE(tm.role, 'member') AS author_role
            FROM attempt_comments c
            LEFT JOIN users u ON u.id = c.author_user_id
            LEFT JOIN team_memberships tm ON tm.team_id = c.team_id AND tm.user_id = c.author_user_id
            WHERE c.attempt_id = ?
            ORDER BY c.created_at ASC
            """,
            (attempt_id,),
        )
        result["comments"] = [
            {
                "id": r["id"],
                "body": r["body"],
                "authorName": r.get("author_name") or "Участник команды",
                "authorRole": r.get("author_role") or "member",
                "createdAt": r.get("created_at"),
            }
            for r in comm_rows
        ]

    return 200, result
