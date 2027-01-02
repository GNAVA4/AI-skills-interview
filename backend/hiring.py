"""
Stage 2 Hiring & Assessment Service:
  - Team Rubric Profiles CRUD (`rubric_profiles`)
  - Candidate Invitations (`GET /api/invitations/mine`, `POST /api/invitations/accept`)
  - Recruiter 1:N Candidate CRM & Invitations (`POST /api/invitations`, `GET /api/candidates`, remind)

Pure Python stdlib over `backend.db` (SQLite locally, Turso Hrana HTTP v2 on Render).
"""

from __future__ import annotations

import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from backend.accounts import _slugify_team, get_membership, is_unclaimed_invite_email, list_user_teams, normalize_email
from backend.db import Database, new_id, slugify_metric_key, utc_now
from tasks.registry import RECOMMENDED_METRIC_PROFILES, list_runnable_tasks, normalize_task_id

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # Excludes ambiguous 0/O/1/I
_VALID_LEVELS = ("junior", "middle", "senior")
_VALID_TRACKS = ("Бэкенд", "Фронтенд", "Данные и ML", "Аналитика", "QA")


def _task_title_map() -> dict[str, dict[str, Any]]:
    return {t["id"]: t for t in list_runnable_tasks()}


def _generate_invite_code(db: Database) -> str:
    """Generate unique short human-friendly code like K7-4FQ."""
    for _ in range(20):
        part1 = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(2))
        part2 = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(3))
        code = f"{part1}-{part2}"
        if not db.fetchone("SELECT id FROM invitations WHERE invite_code = ?", (code,)):
            return code
    return f"IN-{secrets.token_hex(3).upper()}"


def _next_candidate_code(db: Database, team_id: str) -> str:
    rows = db.fetchall("SELECT candidate_code FROM candidates WHERE team_id = ?", (team_id,))
    max_num = 100
    for r in rows:
        m = re.search(r"(\d+)$", str(r.get("candidate_code") or ""))
        if m:
            max_num = max(max_num, int(m.group(1)))
    return f"K-{max_num + 1}"


def _resolve_team_for_user(
    db: Database, user_row: dict[str, Any], requested_team_id: str | None = None, auto_create: bool = False
) -> tuple[dict[str, Any] | None, str | None, int, str | None]:
    """
    Resolve active team + role for user.
    Returns (team_dict_or_None, role_or_None, http_status, error_or_None).
    """
    uid = user_row["id"]
    if requested_team_id:
        mem = get_membership(db, requested_team_id, uid)
        team = db.fetchone("SELECT * FROM teams WHERE id = ?", (requested_team_id,))
        if not team:
            return None, None, 404, "Команда не найдена."
        if mem:
            return team, mem["role"], 200, None
        if user_row.get("is_admin"):
            return team, "team_lead", 200, None
        return None, None, 403, "Нет доступа к этой команде."

    teams = list_user_teams(db, uid)
    if teams:
        t = db.fetchone("SELECT * FROM teams WHERE id = ?", (teams[0]["id"],))
        return t, teams[0]["role"], 200, None

    if auto_create:
        now = utc_now()
        t_name = f"Команда {str(user_row.get('full_name') or 'Найма').split()[0]}"
        tid = new_id("team")
        db.batch([
            (
                "INSERT INTO teams (id, name, slug, is_demo, created_by_user_id, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)",
                (tid, t_name, _slugify_team(t_name), uid, now, now),
            ),
            (
                "INSERT INTO team_memberships (id, team_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'team_lead', 'active', ?)",
                (new_id("tm"), tid, uid, now),
            ),
            ("UPDATE users SET mode_hiring = 1, updated_at = ? WHERE id = ?", (now, uid)),
        ])
        t = db.fetchone("SELECT * FROM teams WHERE id = ?", (tid,))
        return t, "team_lead", 200, None

    return None, None, 404, "У вас пока нет команды найма. Включите режим «Нанимать» в профиле."


def _normalize_metrics_list(raw_metrics: Any) -> tuple[list[dict[str, Any]] | None, str | None]:
    if not isinstance(raw_metrics, list) or not raw_metrics:
        return None, "Добавьте хотя бы одну метрику оценки."
    if len(raw_metrics) > 8:
        return None, "В профиле может быть не более 8 метрик."
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    total_w = 0
    for m in raw_metrics:
        if not isinstance(m, dict):
            continue
        name = str(m.get("name") or "").strip()
        if not name or name in seen:
            continue
        seen.add(name)
        try:
            weight = int(round(float(m.get("weight", 0))))
        except Exception:
            weight = 0
        if weight < 0 or weight > 100:
            return None, f"Некорректный вес метрики «{name}»."
        total_w += weight
        item: dict[str, Any] = {
            "key": str(m.get("key") or slugify_metric_key(name)),
            "name": name,
            "weight": weight,
        }
        desc = str(m.get("description") or "").strip()
        if desc:
            item["description"] = desc[:300]
        out.append(item)
    if not out:
        return None, "Список метрик пуст."
    if total_w != 100:
        return None, f"Сумма весов метрик должна быть 100% (сейчас {total_w}%)."
    return out, None


def _serialize_rubric_profile(row: dict[str, Any]) -> dict[str, Any]:
    try:
        metrics = json.loads(row.get("metrics_json") or "[]")
        if not isinstance(metrics, list):
            metrics = []
    except Exception:
        metrics = []
    return {
        "id": row["id"],
        "teamId": row.get("team_id"),
        "name": row["name"],
        "slug": row.get("slug") or "",
        "isSystem": bool(row.get("is_system")),
        "taskId": row.get("task_id"),
        "codeWeight": int(row.get("code_weight") if row.get("code_weight") is not None else 5),
        "codePenaltyMax": int(row.get("code_penalty_max") or 0),
        "passThreshold": int(row.get("pass_threshold") if row.get("pass_threshold") is not None else 75),
        "metrics": metrics,
        "createdAt": row.get("created_at"),
        "updatedAt": row.get("updated_at"),
    }


# =============================================================================
# Team Rubric Profiles (`5.3`, `4.2`)
# =============================================================================

def list_rubric_profiles(db: Database, user_row: dict[str, Any], team_id: str | None = None) -> tuple[int, dict[str, Any]]:
    team, role, status, err = _resolve_team_for_user(db, user_row, team_id, auto_create=False)
    if team_id and err:
        return status, {"ok": False, "error": err}

    if team:
        rows = db.fetchall(
            """
            SELECT * FROM rubric_profiles
            WHERE team_id = ? OR is_system = 1
            ORDER BY is_system ASC, updated_at DESC
            """,
            (team["id"],),
        )
    else:
        rows = db.fetchall(
            "SELECT * FROM rubric_profiles WHERE is_system = 1 ORDER BY id ASC"
        )
    return 200, {
        "ok": True,
        "teamId": team["id"] if team else None,
        "teamRole": role,
        "profiles": [_serialize_rubric_profile(r) for r in rows],
    }


def create_rubric_profile(db: Database, user_row: dict[str, Any], body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    team, _role, status, err = _resolve_team_for_user(db, user_row, body.get("teamId"), auto_create=True)
    if err or not team:
        return status, {"ok": False, "error": err or "Команда не найдена."}

    name = str(body.get("name") or "").strip()
    if len(name) < 2 or len(name) > 100:
        return 400, {"ok": False, "error": "Введите название профиля (от 2 до 100 символов)."}

    metrics, m_err = _normalize_metrics_list(body.get("metrics"))
    if m_err or not metrics:
        return 400, {"ok": False, "error": m_err or "Некорректные метрики."}

    code_weight = max(0, min(35, int(round(float(body.get("codeWeight", 5))))))
    pass_threshold = max(40, min(95, int(round(float(body.get("passThreshold", 75))))))
    task_id = str(body.get("taskId") or "").strip() or None

    now = utc_now()
    pid = new_id("rp")
    db.execute(
        """
        INSERT INTO rubric_profiles
          (id, team_id, name, slug, is_system, task_id, code_weight, code_penalty_max,
           pass_threshold, metrics_json, created_by_user_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?, 0, ?, ?, ?, ?, ?)
        """,
        (
            pid,
            team["id"],
            name,
            _slugify_team(name),
            task_id,
            code_weight,
            pass_threshold,
            json.dumps(metrics, ensure_ascii=False),
            user_row["id"],
            now,
            now,
        ),
    )
    row = db.fetchone("SELECT * FROM rubric_profiles WHERE id = ?", (pid,))
    return 201, {"ok": True, "profile": _serialize_rubric_profile(row)}


def update_rubric_profile(
    db: Database, user_row: dict[str, Any], profile_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    row = db.fetchone("SELECT * FROM rubric_profiles WHERE id = ?", (profile_id,))
    if not row:
        return 404, {"ok": False, "error": "Профиль оценки не найден."}
    if row.get("is_system"):
        return 403, {"ok": False, "error": "Системный пресет нельзя изменить — сохраните его как новый профиль команды."}

    mem = get_membership(db, row["team_id"], user_row["id"])
    if not mem and not user_row.get("is_admin"):
        return 403, {"ok": False, "error": "Нет доступа к этому профилю."}

    name = str(body.get("name") or row["name"]).strip()
    if len(name) < 2 or len(name) > 100:
        return 400, {"ok": False, "error": "Введите корректное название профиля."}

    if "metrics" in body:
        metrics, m_err = _normalize_metrics_list(body.get("metrics"))
        if m_err or not metrics:
            return 400, {"ok": False, "error": m_err or "Некорректные метрики."}
        metrics_json = json.dumps(metrics, ensure_ascii=False)
    else:
        metrics_json = row["metrics_json"]

    code_weight = max(0, min(35, int(round(float(body.get("codeWeight", row.get("code_weight", 5)))))))
    pass_threshold = max(40, min(95, int(round(float(body.get("passThreshold", row.get("pass_threshold", 75)))))))
    now = utc_now()

    db.execute(
        """
        UPDATE rubric_profiles
        SET name = ?, code_weight = ?, pass_threshold = ?, metrics_json = ?, updated_at = ?
        WHERE id = ?
        """,
        (name, code_weight, pass_threshold, metrics_json, now, profile_id),
    )
    updated = db.fetchone("SELECT * FROM rubric_profiles WHERE id = ?", (profile_id,))
    return 200, {"ok": True, "profile": _serialize_rubric_profile(updated)}


def delete_rubric_profile(db: Database, user_row: dict[str, Any], profile_id: str) -> tuple[int, dict[str, Any]]:
    row = db.fetchone("SELECT * FROM rubric_profiles WHERE id = ?", (profile_id,))
    if not row:
        return 404, {"ok": False, "error": "Профиль не найден."}
    if row.get("is_system"):
        return 403, {"ok": False, "error": "Системный пресет нельзя удалить."}
    mem = get_membership(db, row["team_id"], user_row["id"])
    if (not mem or mem["role"] != "team_lead") and not user_row.get("is_admin"):
        return 403, {"ok": False, "error": "Удалять профили команды может только тимлид."}
    db.execute("DELETE FROM rubric_profiles WHERE id = ?", (profile_id,))
    return 200, {"ok": True}


# =============================================================================
# Candidate Invitations (`3.2`, `3.4`)
# =============================================================================

def _serialize_my_invitation(row: dict[str, Any], task_map: dict[str, dict[str, Any]]) -> dict[str, Any]:
    tid = row["task_id"]
    tmeta = task_map.get(tid) or {}
    try:
        rubric = json.loads(row.get("rubric_snapshot_json") or "{}")
    except Exception:
        rubric = {}
    return {
        "id": row["id"],
        "code": row["invite_code"],
        "teamId": row["team_id"],
        "teamName": row.get("team_name") or "Команда",
        "inviterName": row.get("inviter_name") or "",
        "taskId": tid,
        "taskTitle": tmeta.get("title") or tid,
        "taskTrack": tmeta.get("track") or "",
        "taskDifficulty": tmeta.get("difficulty") or "",
        "vacancy": row.get("vacancy") or "",
        "timeLimitMin": int(row.get("time_limit_min") or 180),
        "testRunLimit": row.get("test_run_limit"),
        "aiAllowed": bool(row.get("ai_allowed")),
        "rubric": rubric,
        "note": row.get("email_note") or "",
        "status": row["status"],
        "expiresAt": row.get("expires_at"),
        "acceptedAt": row.get("accepted_at"),
        "startedAt": row.get("started_at"),
        "deadlineAt": row.get("deadline_at"),
        "createdAt": row.get("created_at"),
        "attemptId": row.get("attempt_id"),
        "attemptStatus": row.get("attempt_status"),
        "submittedAt": row.get("attempt_submitted_at"),
        "resultPublished": row["status"] == "accepted_hire",
        "score": row.get("attempt_score") if row["status"] == "accepted_hire" else None,
    }


def list_my_invitations(db: Database, user_row: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    rows = db.fetchall(
        """
        SELECT
            i.*,
            t.name AS team_name,
            u.full_name AS inviter_name,
            a.id AS attempt_id,
            a.status AS attempt_status,
            a.submitted_at AS attempt_submitted_at,
            a.score AS attempt_score
        FROM invitations i
        JOIN candidates c ON c.id = i.candidate_id
        JOIN teams t ON t.id = i.team_id
        LEFT JOIN users u ON u.id = i.invited_by_user_id
        LEFT JOIN attempts a ON a.invitation_id = i.id
        WHERE c.user_id = ? OR LOWER(c.email) = LOWER(?)
        ORDER BY i.created_at DESC
        """,
        (user_row["id"], user_row["email"]),
    )
    tmap = _task_title_map()
    all_items = [_serialize_my_invitation(r, tmap) for r in rows]
    pending = [x for x in all_items if x["status"] in ("invited", "accepted", "solving")]
    done = [x for x in all_items if x["status"] not in ("invited", "accepted", "solving")]
    return 200, {
        "ok": True,
        "pending": pending,
        "done": done,
        "pendingCount": len(pending),
        "doneCount": len(done),
    }


def accept_invitation_by_code(db: Database, user_row: dict[str, Any], raw_code: str) -> tuple[int, dict[str, Any]]:
    code = str(raw_code or "").strip()
    if not code:
        return 400, {"ok": False, "error": "Введите код приглашения."}

    row = db.fetchone(
        """
        SELECT i.*, c.id AS cand_id, c.email AS cand_email, c.user_id AS cand_user_id,
               t.name AS team_name, u.full_name AS inviter_name
        FROM invitations i
        JOIN candidates c ON c.id = i.candidate_id
        JOIN teams t ON t.id = i.team_id
        LEFT JOIN users u ON u.id = i.invited_by_user_id
        WHERE UPPER(i.invite_code) = UPPER(?)
        """,
        (code,),
    )
    if not row:
        return 404, {"ok": False, "error": "Код приглашения не найден."}

    now = utc_now()
    if row.get("expires_at") and row["expires_at"] < now:
        return 410, {"ok": False, "error": "Срок действия этого приглашения истёк."}
    if row["status"] in ("submitted", "accepted_hire", "rejected", "expired"):
        return 409, {"ok": False, "error": "Это приглашение уже завершено."}

    user_email = normalize_email(user_row["email"])
    cand_email = normalize_email(row.get("cand_email", ""))
    cand_uid = row.get("cand_user_id")
    is_open_invite = is_unclaimed_invite_email(cand_email)
    if cand_uid and cand_uid != user_row["id"]:
        return 403, {"ok": False, "error": "Это приглашение уже привязано к другому аккаунту."}
    if cand_email and not is_open_invite and cand_email != user_email:
        return 403, {"ok": False, "error": f"Этот код выдан для другой почты ({cand_email})."}

    stmts: list[tuple[str, tuple[Any, ...]]] = []
    if is_open_invite:
        # Claim open invite code: merge into existing (team_id, email) candidate card (1:N!) or bind placeholder card
        existing_card = db.fetchone(
            "SELECT id FROM candidates WHERE team_id = ? AND LOWER(email) = LOWER(?)",
            (row["team_id"], user_email),
        )
        if existing_card and existing_card["id"] != row["cand_id"]:
            stmts.append((
                "UPDATE invitations SET candidate_id = ?, updated_at = ? WHERE id = ?",
                (existing_card["id"], now, row["id"]),
            ))
            stmts.append((
                "UPDATE candidates SET user_id = ?, full_name = COALESCE(NULLIF(full_name, ''), ?), updated_at = ? WHERE id = ?",
                (user_row["id"], user_row.get("full_name") or user_email, now, existing_card["id"]),
            ))
            stmts.append((
                "DELETE FROM candidates WHERE id = ? AND NOT EXISTS (SELECT 1 FROM invitations WHERE candidate_id = ?)",
                (row["cand_id"], row["cand_id"]),
            ))
        else:
            stmts.append((
                """
                UPDATE candidates
                SET user_id = ?, email = ?,
                    full_name = CASE WHEN full_name LIKE 'Кандидат (%' OR full_name = '' THEN ? ELSE full_name END,
                    updated_at = ?
                WHERE id = ?
                """,
                (user_row["id"], user_email, user_row.get("full_name") or user_email, now, row["cand_id"]),
            ))
    elif not cand_uid:
        stmts.append(("UPDATE candidates SET user_id = ?, updated_at = ? WHERE id = ?", (user_row["id"], now, row["cand_id"])))
    if row["status"] == "invited":
        stmts.append((
            "UPDATE invitations SET status = 'accepted', accepted_at = COALESCE(accepted_at, ?), updated_at = ? WHERE id = ?",
            (now, now, row["id"]),
        ))
    if stmts:
        db.batch(stmts)

    refreshed = db.fetchone(
        """
        SELECT i.*, t.name AS team_name, u.full_name AS inviter_name,
               a.id AS attempt_id, a.status AS attempt_status,
               a.submitted_at AS attempt_submitted_at, a.score AS attempt_score
        FROM invitations i
        JOIN teams t ON t.id = i.team_id
        LEFT JOIN users u ON u.id = i.invited_by_user_id
        LEFT JOIN attempts a ON a.invitation_id = i.id
        WHERE i.id = ?
        """,
        (row["id"],),
    )
    return 200, {"ok": True, "invitation": _serialize_my_invitation(refreshed, _task_title_map())}


# =============================================================================
# Recruiter Side: Create Invitation (`4.2`) & 1:N Candidates List (`4.1`)
# =============================================================================

def _build_default_rubric_snapshot(task_id: str) -> dict[str, Any]:
    tmap = _task_title_map()
    tmeta = tmap.get(task_id) or {}
    prof_key = tmeta.get("metricProfile") or "core_6"
    metrics = RECOMMENDED_METRIC_PROFILES.get(prof_key, RECOMMENDED_METRIC_PROFILES["core_6"])
    return {
        "codeWeight": 5,
        "codePenaltyMax": 0,
        "passThreshold": 75,
        "metrics": [
            {"key": slugify_metric_key(m["name"]), "name": m["name"], "weight": int(m["weight"])}
            for m in metrics
        ],
    }


def create_invitation(db: Database, user_row: dict[str, Any], body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    team, _role, status, err = _resolve_team_for_user(db, user_row, body.get("teamId"), auto_create=True)
    if err or not team:
        return status, {"ok": False, "error": err or "Команда не найдена."}

    cand_name = str(body.get("candidateName") or body.get("name") or "").strip()
    cand_email_raw = normalize_email(body.get("candidateEmail") or body.get("email") or "")
    if cand_email_raw and not _EMAIL_RE.match(cand_email_raw):
        return 400, {"ok": False, "error": "Введите корректную почту кандидата или оставьте поле пустым для открытого кода."}

    raw_task_id = str(body.get("taskId") or "").strip()
    tmap = _task_title_map()
    if raw_task_id not in tmap:
        return 400, {"ok": False, "error": "Выберите одну из доступных запускаемых задач."}
    task_id = normalize_task_id(raw_task_id)
    tmeta = tmap[task_id]

    vacancy = str(body.get("vacancy") or "").strip()[:140]
    track = str(body.get("track") or tmeta.get("track") or "Бэкенд").strip()
    if track not in _VALID_TRACKS:
        track = tmeta.get("track") or "Бэкенд"
    level = str(body.get("level") or "middle").strip().lower()
    if level not in _VALID_LEVELS:
        level = "middle"

    try:
        time_limit_min = max(30, min(480, int(body.get("timeLimitMin", 180))))
    except Exception:
        time_limit_min = 180

    try:
        deadline_days = max(1, min(60, int(body.get("deadlineDays", 7))))
    except Exception:
        deadline_days = 7

    raw_run_limit = body.get("testRunLimit")
    if raw_run_limit in (None, "", 0, "unlimited"):
        test_run_limit = None
    else:
        try:
            test_run_limit = max(1, min(100, int(raw_run_limit)))
        except Exception:
            test_run_limit = 10

    ai_allowed = 1 if body.get("aiAllowed", True) else 0
    note = str(body.get("note") or "").strip()[:1000]

    # Resolve rubric snapshot (from explicit profile ID, custom rubric payload, or task default)
    rubric_profile_id = str(body.get("rubricProfileId") or "").strip() or None
    rubric_snap = _build_default_rubric_snapshot(task_id)
    if rubric_profile_id:
        rp = db.fetchone(
            "SELECT * FROM rubric_profiles WHERE id = ? AND (team_id = ? OR is_system = 1)",
            (rubric_profile_id, team["id"]),
        )
        if rp:
            srp = _serialize_rubric_profile(rp)
            rubric_snap = {
                "codeWeight": srp["codeWeight"],
                "codePenaltyMax": srp["codePenaltyMax"],
                "passThreshold": srp["passThreshold"],
                "metrics": srp["metrics"],
            }
        else:
            rubric_profile_id = None

    incoming_rubric = body.get("rubric")
    if isinstance(incoming_rubric, dict) and isinstance(incoming_rubric.get("metrics"), list) and incoming_rubric["metrics"]:
        norm_m, m_err = _normalize_metrics_list(incoming_rubric["metrics"])
        if not m_err and norm_m:
            try:
                raw_cw = incoming_rubric.get("codeWeight")
                cw_val = rubric_snap["codeWeight"] if raw_cw is None else int(round(float(raw_cw)))
                raw_pt = incoming_rubric.get("passThreshold")
                pt_val = rubric_snap["passThreshold"] if raw_pt is None else int(round(float(raw_pt)))
            except (TypeError, ValueError):
                return 400, {"ok": False, "error": "Некорректные числовые параметры рубрики."}
            rubric_snap = {
                "codeWeight": max(0, min(35, cw_val)),
                "codePenaltyMax": 0,
                "passThreshold": max(40, min(95, pt_val)),
                "metrics": norm_m,
            }

    now = utc_now()
    expires_at = (datetime.now(timezone.utc) + timedelta(days=deadline_days)).strftime("%Y-%m-%dT%H:%M:%SZ")

    inv_id = new_id("inv")
    invite_code = _generate_invite_code(db)
    is_open_code = not bool(cand_email_raw)
    cand_email = cand_email_raw if cand_email_raw else f"unclaimed+{inv_id}@invite.local"

    # 1:N Candidate Upsert by UNIQUE(team_id, email)
    existing_cand = (
        db.fetchone(
            "SELECT * FROM candidates WHERE team_id = ? AND LOWER(email) = LOWER(?)",
            (team["id"], cand_email),
        )
        if not is_open_code
        else None
    )
    linked_user = (
        db.fetchone("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (cand_email,))
        if not is_open_code
        else None
    )
    linked_uid = linked_user["id"] if linked_user else None

    stmts: list[tuple[str, tuple[Any, ...]]] = []

    if existing_cand:
        cand_id = existing_cand["id"]
        cand_code = existing_cand["candidate_code"]
        stmts.append((
            """
            UPDATE candidates
            SET full_name = COALESCE(NULLIF(?, ''), full_name),
                user_id = COALESCE(user_id, ?),
                primary_vacancy = CASE WHEN primary_vacancy = '' THEN ? ELSE primary_vacancy END,
                updated_at = ?
            WHERE id = ?
            """,
            (cand_name, linked_uid, vacancy, now, cand_id),
        ))
    else:
        cand_id = new_id("cand")
        cand_code = _next_candidate_code(db, team["id"])
        new_cand_name = cand_name or f"Кандидат ({invite_code})"
        stmts.append((
            """
            INSERT INTO candidates
              (id, team_id, candidate_code, user_id, email, full_name, track, level,
               primary_vacancy, overall_status, created_by_user_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
            """,
            (cand_id, team["id"], cand_code, linked_uid, cand_email, new_cand_name, track, level, vacancy, user_row["id"], now, now),
        ))

    stmts.append((
        """
        INSERT INTO invitations
          (id, team_id, candidate_id, task_id, invite_code, vacancy, time_limit_min,
           test_run_limit, ai_allowed, rubric_profile_id, rubric_snapshot_json, email_note,
           invited_by_user_id, status, expires_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'invited', ?, ?, ?)
        """,
        (
            inv_id,
            team["id"],
            cand_id,
            task_id,
            invite_code,
            vacancy,
            time_limit_min,
            test_run_limit,
            ai_allowed,
            rubric_profile_id,
            json.dumps(rubric_snap, ensure_ascii=False),
            note,
            user_row["id"],
            expires_at,
            now,
            now,
        ),
    ))
    db.batch(stmts)

    return 201, {
        "ok": True,
        "invitation": {
            "id": inv_id,
            "code": invite_code,
            "teamId": team["id"],
            "teamName": team["name"],
            "candidateId": cand_id,
            "candidateCode": cand_code,
            "candidateName": cand_name,
            "candidateEmail": "" if is_open_code else cand_email,
            "isOpenCode": is_open_code,
            "candidateAccountLinked": bool(linked_uid),
            "taskId": task_id,
            "taskTitle": tmeta["title"],
            "vacancy": vacancy,
            "timeLimitMin": time_limit_min,
            "testRunLimit": test_run_limit,
            "aiAllowed": bool(ai_allowed),
            "status": "invited",
            "expiresAt": expires_at,
            "createdAt": now,
        },
    }


def remind_invitation(db: Database, user_row: dict[str, Any], invitation_id: str) -> tuple[int, dict[str, Any]]:
    row = db.fetchone("SELECT * FROM invitations WHERE id = ?", (invitation_id,))
    if not row:
        return 404, {"ok": False, "error": "Приглашение не найдено."}
    mem = get_membership(db, row["team_id"], user_row["id"])
    if not mem and not user_row.get("is_admin"):
        return 403, {"ok": False, "error": "Нет доступа к этому приглашению."}
    now = utc_now()
    db.execute(
        "UPDATE invitations SET last_reminded_at = ?, reminder_count = reminder_count + 1, updated_at = ? WHERE id = ?",
        (now, now, invitation_id),
    )
    return 200, {"ok": True, "lastRemindedAt": now, "reminderCount": int(row.get("reminder_count") or 0) + 1}


def _inv_status_bucket(inv_status: str) -> str:
    if inv_status == "submitted":
        return "waiting"
    if inv_status == "accepted_hire":
        return "accepted"
    if inv_status == "solving":
        return "solving"
    if inv_status == "rejected":
        return "rejected"
    return "invited"


def list_team_candidates(
    db: Database,
    user_row: dict[str, Any],
    *,
    team_id: str | None = None,
    task_id: str | None = None,
    candidate_id: str | None = None,
    status_filter: str | None = None,
    q: str | None = None,
) -> tuple[int, dict[str, Any]]:
    """
    1:N Candidates list for team lead / team members:
      - Uses a single batched Turso/SQLite round-trip for candidates + invitations/attempts.
      - Supports filtering by `candidateId`, `taskId`, `status` bucket, and search query `q`.
    """
    team, role, st, err = _resolve_team_for_user(db, user_row, team_id, auto_create=False)
    if err or not team:
        if not team_id and st == 404:
            return 200, {
                "ok": True,
                "teamId": None,
                "teamName": "",
                "candidates": [],
                "availableTasks": [],
                "availableCandidates": [],
                "counts": {"all": 0, "waiting": 0, "solving": 0, "invited": 0, "accepted": 0},
            }
        return st, {"ok": False, "error": err or "Нет доступа."}

    batch_res = db.batch([
        (
            "SELECT * FROM candidates WHERE team_id = ? ORDER BY updated_at DESC, created_at DESC",
            (team["id"],),
        ),
        (
            """
            SELECT
                i.*,
                a.id AS attempt_id,
                a.status AS attempt_status,
                a.score AS attempt_score,
                a.tests_passed AS attempt_tests_passed,
                a.tests_total AS attempt_tests_total,
                a.submitted_at AS attempt_submitted_at
            FROM invitations i
            LEFT JOIN attempts a ON a.invitation_id = i.id
            WHERE i.team_id = ?
            ORDER BY i.created_at DESC
            """,
            (team["id"],),
        ),
    ])
    cand_rows = batch_res[0]["rows"]
    inv_rows = batch_res[1]["rows"]

    tmap = _task_title_map()
    task_counter: dict[str, int] = {}
    invs_by_cand: dict[str, list[dict[str, Any]]] = {}

    for r in inv_rows:
        tid = r["task_id"]
        task_counter[tid] = task_counter.get(tid, 0) + 1
        bucket = _inv_status_bucket(r["status"])
        invs_by_cand.setdefault(r["candidate_id"], []).append({
            "id": r["id"],
            "code": r["invite_code"],
            "taskId": tid,
            "taskTitle": (tmap.get(tid) or {}).get("title") or tid,
            "vacancy": r.get("vacancy") or "",
            "status": r["status"],
            "bucket": bucket,
            "timeLimitMin": int(r.get("time_limit_min") or 180),
            "aiAllowed": bool(r.get("ai_allowed")),
            "expiresAt": r.get("expires_at"),
            "lastRemindedAt": r.get("last_reminded_at"),
            "reminderCount": int(r.get("reminder_count") or 0),
            "createdAt": r.get("created_at"),
            "attemptId": r.get("attempt_id"),
            "attemptStatus": r.get("attempt_status"),
            "score": r.get("attempt_score"),
            "testsPassed": r.get("attempt_tests_passed"),
            "testsTotal": r.get("attempt_tests_total"),
            "submittedAt": r.get("attempt_submitted_at"),
        })

    available_tasks = [
        {"id": tid, "title": (tmap.get(tid) or {}).get("title") or tid, "count": cnt}
        for tid, cnt in sorted(task_counter.items(), key=lambda kv: (-kv[1], kv[0]))
    ]

    priority_order = {"waiting": 0, "solving": 1, "invited": 2, "accepted": 3, "rejected": 4}
    clean_task = str(task_id or "").strip()
    if clean_task == "all":
        clean_task = ""
    clean_cand = str(candidate_id or "").strip()
    if clean_cand == "all":
        clean_cand = ""
    clean_status = str(status_filter or "").strip()
    if clean_status == "all":
        clean_status = ""
    clean_q = str(q or "").strip().lower()

    available_candidates = [
        {
            "id": c["id"],
            "fullName": c["full_name"],
            "candidateCode": c["candidate_code"],
            "tasksCount": len(invs_by_cand.get(c["id"], [])),
        }
        for c in cand_rows
        if invs_by_cand.get(c["id"])
    ]

    all_for_task: list[dict[str, Any]] = []
    for c in cand_rows:
        if clean_cand and c["id"] != clean_cand:
            continue
        c_invs = invs_by_cand.get(c["id"], [])
        if clean_task:
            c_invs = [iv for iv in c_invs if iv["taskId"] == clean_task]
            if not c_invs:
                continue
        scores = [int(iv["score"]) for iv in c_invs if iv.get("score") is not None]
        avg_score = round(sum(scores) / len(scores)) if scores else None
        primary_bucket = (
            min((iv["bucket"] for iv in c_invs), key=lambda b: priority_order.get(b, 9))
            if c_invs
            else "invited"
        )
        display_email = "" if is_unclaimed_invite_email(c.get("email")) else c["email"]
        card = {
            "id": c["id"],
            "candidateCode": c["candidate_code"],
            "userId": c.get("user_id"),
            "fullName": c["full_name"],
            "email": display_email,
            "isOpenCode": is_unclaimed_invite_email(c.get("email")),
            "track": c.get("track") or "Бэкенд",
            "level": c.get("level") or "middle",
            "primaryVacancy": c.get("primary_vacancy") or (c_invs[0]["vacancy"] if c_invs else ""),
            "overallStatus": c.get("overall_status") or "active",
            "primaryStatus": primary_bucket,
            "tasksCount": len(c_invs),
            "completedCount": len(scores),
            "avgScore": avg_score,
            "invitations": c_invs,
            "updatedAt": c.get("updated_at"),
        }
        all_for_task.append(card)

    counts = {
        "all": len(all_for_task),
        "waiting": sum(1 for c in all_for_task if any(iv["bucket"] == "waiting" for iv in c["invitations"])),
        "solving": sum(1 for c in all_for_task if any(iv["bucket"] == "solving" for iv in c["invitations"])),
        "invited": sum(1 for c in all_for_task if any(iv["bucket"] == "invited" for iv in c["invitations"])),
        "accepted": sum(1 for c in all_for_task if any(iv["bucket"] == "accepted" for iv in c["invitations"])),
    }

    filtered: list[dict[str, Any]] = []
    for card in all_for_task:
        if clean_status:
            if not any(iv["bucket"] == clean_status for iv in card["invitations"]):
                continue
        if clean_q:
            hay = " ".join([
                card["fullName"],
                card["candidateCode"],
                card["email"],
                card["track"],
                card["primaryVacancy"],
                " ".join(iv["taskTitle"] + " " + iv["code"] for iv in card["invitations"]),
            ]).lower()
            if clean_q not in hay:
                continue
        filtered.append(card)

    return 200, {
        "ok": True,
        "teamId": team["id"],
        "teamName": team["name"],
        "teamRole": role,
        "isDemoTeam": bool(team.get("is_demo")),
        "candidates": filtered,
        "availableTasks": available_tasks,
        "availableCandidates": available_candidates,
        "counts": counts,
    }


# =============================================================================
# 6. Team Task Bank / Editor CRUD (`GET/POST/PATCH/DELETE /api/team-tasks`)
# =============================================================================

_MAX_TEAM_TASK_TITLE = 140
_MAX_TEAM_TASK_COND = 12000
_MAX_TEAM_TASK_CODE = 60000
_MAX_TEAM_TASK_ITEMS = 40
_VALID_DIFFICULTIES = ("Лёгкая", "Средняя", "Сложная")


def _serialize_team_task(row: dict[str, Any]) -> dict[str, Any]:
    try:
        steps = json.loads(row.get("steps_json") or "[]")
        if not isinstance(steps, list):
            steps = []
    except Exception:
        steps = []
    try:
        tests = json.loads(row.get("tests_json") or "[]")
        if not isinstance(tests, list):
            tests = []
    except Exception:
        tests = []
    return {
        "id": row["id"],
        "teamId": row["team_id"],
        "baseTaskId": row.get("base_task_id") or "",
        "title": row["title"],
        "track": row.get("track") or "Бэкенд",
        "difficulty": row.get("difficulty") or "Средняя",
        "timeLimitLabel": row.get("time_limit_label") or "2 часа",
        "runsLimitLabel": row.get("runs_limit_label") or "10",
        "conditionText": row.get("condition_text") or "",
        "referenceFile": row.get("reference_file") or "",
        "referenceCode": row.get("reference_code") or "",
        "steps": [str(s) for s in steps if str(s).strip()],
        "tests": [str(t) for t in tests if str(t).strip()],
        "rubricProfileId": row.get("rubric_profile_id") or "",
        "status": row.get("status") or "draft",
        "createdAt": row.get("created_at"),
        "updatedAt": row.get("updated_at"),
    }


def list_team_tasks(db: Database, user_row: dict[str, Any], team_id: str | None = None) -> tuple[int, dict[str, Any]]:
    team, role, status, err = _resolve_team_for_user(db, user_row, team_id, auto_create=False)
    if err and status != 404:
        return status, {"ok": False, "error": err}
    if not team:
        return 200, {"ok": True, "teamId": None, "teamRole": role, "tasks": []}
    rows = db.fetchall(
        "SELECT * FROM team_tasks WHERE team_id = ? ORDER BY updated_at DESC",
        (team["id"],),
    )
    return 200, {
        "ok": True,
        "teamId": team["id"],
        "teamRole": role,
        "tasks": [_serialize_team_task(r) for r in rows],
    }


def _normalize_team_task_payload(db: Database, team_id: str, body: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None]:
    title = str(body.get("title") or "").strip()
    if len(title) < 2 or len(title) > _MAX_TEAM_TASK_TITLE:
        return None, f"Введите название задачи (от 2 до {_MAX_TEAM_TASK_TITLE} символов)."
    track = str(body.get("track") or "Бэкенд").strip()
    if track not in _VALID_TRACKS:
        track = "Бэкенд"
    difficulty = str(body.get("difficulty") or "Средняя").strip()
    if difficulty not in _VALID_DIFFICULTIES:
        difficulty = "Средняя"
    time_lbl = str(body.get("timeLimitLabel") or "2 часа").strip()[:40] or "2 часа"
    runs_lbl = str(body.get("runsLimitLabel") or "10").strip()[:40] or "10"
    cond = str(body.get("conditionText") or "")[:_MAX_TEAM_TASK_COND]
    ref_file = str(body.get("referenceFile") or "").strip()[:160]
    ref_code = str(body.get("referenceCode") or "")[:_MAX_TEAM_TASK_CODE]
    base_task_id = str(body.get("baseTaskId") or "").strip()[:80]
    raw_steps = body.get("steps") if isinstance(body.get("steps"), list) else []
    raw_tests = body.get("tests") if isinstance(body.get("tests"), list) else []
    steps = [str(s).strip()[:400] for s in raw_steps if str(s).strip()][:_MAX_TEAM_TASK_ITEMS]
    tests = [str(t).strip()[:400] for t in raw_tests if str(t).strip()][:_MAX_TEAM_TASK_ITEMS]
    status_val = "published" if str(body.get("status") or "").strip().lower() == "published" else "draft"

    rp_id = str(body.get("rubricProfileId") or "").strip() or None
    if rp_id:
        rp_row = db.fetchone(
            "SELECT id FROM rubric_profiles WHERE id = ? AND (is_system = 1 OR team_id = ?)",
            (rp_id, team_id),
        )
        if not rp_row:
            rp_id = None

    return {
        "base_task_id": base_task_id,
        "title": title,
        "track": track,
        "difficulty": difficulty,
        "time_limit_label": time_lbl,
        "runs_limit_label": runs_lbl,
        "condition_text": cond,
        "reference_file": ref_file,
        "reference_code": ref_code,
        "steps_json": json.dumps(steps, ensure_ascii=False),
        "tests_json": json.dumps(tests, ensure_ascii=False),
        "rubric_profile_id": rp_id,
        "status": status_val,
    }, None


def upsert_team_task(
    db: Database, user_row: dict[str, Any], body: dict[str, Any], task_id: str | None = None
) -> tuple[int, dict[str, Any]]:
    team, _role, status, err = _resolve_team_for_user(db, user_row, body.get("teamId"), auto_create=True)
    if err or not team:
        return status, {"ok": False, "error": err or "Команда не найдена."}

    norm, norm_err = _normalize_team_task_payload(db, team["id"], body)
    if norm_err or not norm:
        return 400, {"ok": False, "error": norm_err or "Некорректные данные задачи."}

    now = utc_now()
    existing = None
    target_id = str(task_id or body.get("id") or "").strip()
    if target_id:
        existing = db.fetchone("SELECT * FROM team_tasks WHERE id = ?", (target_id,))
        if existing and existing["team_id"] != team["id"] and not user_row.get("is_admin"):
            return 403, {"ok": False, "error": "Нет доступа к этой задаче."}
    elif norm["base_task_id"]:
        existing = db.fetchone(
            "SELECT * FROM team_tasks WHERE team_id = ? AND base_task_id = ?",
            (team["id"], norm["base_task_id"]),
        )

    if existing:
        db.execute(
            """
            UPDATE team_tasks
            SET title = ?, track = ?, difficulty = ?, time_limit_label = ?, runs_limit_label = ?,
                condition_text = ?, reference_file = ?, reference_code = ?,
                steps_json = ?, tests_json = ?, rubric_profile_id = ?, status = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                norm["title"],
                norm["track"],
                norm["difficulty"],
                norm["time_limit_label"],
                norm["runs_limit_label"],
                norm["condition_text"],
                norm["reference_file"],
                norm["reference_code"],
                norm["steps_json"],
                norm["tests_json"],
                norm["rubric_profile_id"],
                norm["status"],
                now,
                existing["id"],
            ),
        )
        row = db.fetchone("SELECT * FROM team_tasks WHERE id = ?", (existing["id"],))
        return 200, {"ok": True, "task": _serialize_team_task(row)}

    new_tid = new_id("tt")
    db.execute(
        """
        INSERT INTO team_tasks
          (id, team_id, base_task_id, title, track, difficulty, time_limit_label, runs_limit_label,
           condition_text, reference_file, reference_code, steps_json, tests_json,
           rubric_profile_id, status, created_by_user_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            new_tid,
            team["id"],
            norm["base_task_id"],
            norm["title"],
            norm["track"],
            norm["difficulty"],
            norm["time_limit_label"],
            norm["runs_limit_label"],
            norm["condition_text"],
            norm["reference_file"],
            norm["reference_code"],
            norm["steps_json"],
            norm["tests_json"],
            norm["rubric_profile_id"],
            norm["status"],
            user_row["id"],
            now,
            now,
        ),
    )
    row = db.fetchone("SELECT * FROM team_tasks WHERE id = ?", (new_tid,))
    return 201, {"ok": True, "task": _serialize_team_task(row)}


def delete_team_task(db: Database, user_row: dict[str, Any], task_id: str) -> tuple[int, dict[str, Any]]:
    row = db.fetchone("SELECT * FROM team_tasks WHERE id = ?", (task_id,))
    if not row:
        return 404, {"ok": False, "error": "Задача не найдена."}
    mem = get_membership(db, row["team_id"], user_row["id"])
    if not mem and not user_row.get("is_admin"):
        return 403, {"ok": False, "error": "Нет доступа к этой задаче."}
    db.execute("DELETE FROM team_tasks WHERE id = ?", (task_id,))
    return 200, {"ok": True, "deletedId": task_id}
