"""
DB-backed Accounts, Closed Registration (Platform Invite Code + Interview Code),
Profile, Teams (team_lead / member), and Admin Demo management.
Pure Python stdlib — operates over backend.db (SQLite locally, Turso on Render).
"""

from __future__ import annotations

import hmac
import json
import os
import re
import secrets
from typing import Any

from backend.db import Database, hash_password, new_id, utc_now, verify_password

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
_VALID_TEAM_ROLES = ("team_lead", "member")
_VALID_TRACKS = ("Бэкенд", "Фронтенд", "Данные и ML", "Аналитика", "QA")
MIN_PASSWORD_LENGTH = 8  # Matches frontend registration form constraint ("Не меньше 8 символов")


def normalize_email(email: str) -> str:
    return str(email or "").strip().lower()


def is_unclaimed_invite_email(raw: str | None) -> bool:
    clean = normalize_email(raw or "")
    return clean.startswith("unclaimed+") and clean.endswith("@invite.local")


def _make_initials(full_name: str) -> str:
    parts = [p for p in re.split(r"\s+", str(full_name or "").strip()) if p]
    if not parts:
        return "П"
    return "".join(p[0].upper() for p in parts[:2])


def _slugify_team(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", str(name or "").lower()).strip("-")
    if not base:
        base = "team"
    return f"{base[:28]}-{secrets.token_hex(3)}"


def get_env_platform_invite_code() -> str:
    """Return configured PLATFORM_INVITE_CODE (local dev falls back to DEV-INVITE when not on Render/Turso)."""
    val = os.environ.get("PLATFORM_INVITE_CODE", "").strip()
    if val:
        return val
    is_cloud = bool(os.environ.get("RENDER") or os.environ.get("TURSO_DATABASE_URL"))
    return "" if is_cloud else "DEV-INVITE"


def _validate_registration_code(db: Database, raw_code: str, email: str) -> tuple[str | None, dict | None, str | None]:
    """
    Validate closed registration code. Supports two sanctioned paths:
      1. Platform invite code (env PLATFORM_INVITE_CODE or active DB platform_invite_codes row)
      2. Active interview invitation code (e.g. K7-4FQ) in `invitations` table

    Returns: (kind: 'platform_env' | 'platform_db' | 'interview' | None, record_or_None, error_msg_or_None)
    """
    code = str(raw_code or "").strip()
    if not code:
        return None, None, "Введите код приглашения платформы или код собеседования."

    now = utc_now()

    # Path 1A: Env-configured platform invite code
    env_code = get_env_platform_invite_code()
    if env_code and hmac.compare_digest(code.encode("utf-8"), env_code.encode("utf-8")):
        return "platform_env", {"code": env_code}, None

    # Path 1B: DB-managed platform invite codes
    db_code = db.fetchone(
        "SELECT * FROM platform_invite_codes WHERE code = ? AND is_active = 1",
        (code,),
    )
    if db_code:
        if db_code.get("expires_at") and db_code["expires_at"] < now:
            return None, None, "Срок действия этого кода приглашения истёк."
        max_uses = db_code.get("max_uses")
        if max_uses is not None and int(db_code.get("used_count") or 0) >= int(max_uses):
            return None, None, "Лимит использований этого кода приглашения исчерпан."
        return "platform_db", db_code, None

    # Path 2: Active interview invitation code (case-insensitive)
    inv = db.fetchone(
        """
        SELECT i.*, c.email AS candidate_email, c.full_name AS candidate_name
        FROM invitations i
        JOIN candidates c ON c.id = i.candidate_id
        WHERE UPPER(i.invite_code) = UPPER(?)
        """,
        (code,),
    )
    if inv:
        if inv.get("status") not in ("invited", "accepted"):
            return None, None, "Это приглашение на собеседование уже использовано или закрыто."
        if inv.get("expires_at") and inv["expires_at"] < now:
            return None, None, "Срок действия приглашения на собеседование истёк."
        cand_email = normalize_email(inv.get("candidate_email", ""))
        if cand_email and not is_unclaimed_invite_email(cand_email) and email and cand_email != email:
            return None, None, f"Этот код собеседования выдан для другой почты ({cand_email})."
        return "interview", inv, None

    return None, None, "Неверный код приглашения. Запросите код у организатора."


def list_user_teams(db: Database, user_id: str) -> list[dict[str, Any]]:
    rows = db.fetchall(
        """
        SELECT
            t.id, t.name, t.slug, t.is_demo, t.created_at,
            tm.role,
            (SELECT COUNT(*) FROM team_memberships tm2
             WHERE tm2.team_id = t.id AND tm2.status = 'active') AS member_count,
            (SELECT COUNT(*) FROM candidates c
             WHERE c.team_id = t.id) AS candidate_count
        FROM team_memberships tm
        JOIN teams t ON t.id = tm.team_id
        WHERE tm.user_id = ? AND tm.status = 'active'
        ORDER BY t.is_demo DESC, CASE WHEN tm.role = 'team_lead' THEN 0 ELSE 1 END, t.created_at ASC
        """,
        (user_id,),
    )
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "slug": r["slug"],
            "role": r["role"],
            "isDemo": bool(r["is_demo"]),
            "memberCount": int(r["member_count"] or 0),
            "candidateCount": int(r["candidate_count"] or 0),
            "createdAt": r["created_at"],
        }
        for r in rows
    ]


def serialize_user(db: Database, user_row: dict[str, Any]) -> dict[str, Any]:
    teams = list_user_teams(db, user_row["id"])
    primary_team = teams[0] if teams else None
    pending_row = db.fetchone(
        """
        SELECT COUNT(*) AS cnt
        FROM invitations i
        JOIN candidates c ON c.id = i.candidate_id
        WHERE (c.user_id = ? OR LOWER(c.email) = LOWER(?))
          AND i.status IN ('invited', 'accepted', 'solving')
        """,
        (user_row["id"], user_row["email"]),
    )
    try:
        ui_prefs = json.loads(user_row.get("ui_preferences_json") or "{}")
        if not isinstance(ui_prefs, dict):
            ui_prefs = {}
    except Exception:
        ui_prefs = {}

    return {
        "id": user_row["id"],
        "email": user_row["email"],
        "name": user_row["full_name"],
        "initials": _make_initials(user_row["full_name"]),
        "isAdmin": bool(user_row.get("is_admin")),
        "isDemo": bool(user_row.get("is_demo")),
        "modePractice": bool(user_row.get("mode_practice")),
        "modeHiring": bool(user_row.get("mode_hiring")),
        "track": user_row.get("default_track") or "Бэкенд",
        "notifyResult": bool(user_row.get("notify_result")),
        "notifyDeadline": bool(user_row.get("notify_deadline")),
        "uiPreferences": ui_prefs,
        "teams": teams,
        "activeTeamId": primary_team["id"] if primary_team else None,
        "activeTeamRole": primary_team["role"] if primary_team else None,
        "team": primary_team["name"] if primary_team else "",
        "pendingInvitesCount": int((pending_row or {}).get("cnt") or 0),
        "createdAt": user_row.get("created_at"),
    }


def register_user(db: Database, body: dict[str, Any]) -> tuple[int, dict[str, Any], dict[str, Any] | None]:
    email = normalize_email(body.get("email", ""))
    full_name = str(body.get("fullName") or body.get("name") or "").strip()
    password = str(body.get("password") or "")
    invite_code = str(body.get("inviteCode") or body.get("code") or "").strip()
    track = str(body.get("track") or "Бэкенд").strip()
    if track not in _VALID_TRACKS:
        track = "Бэкенд"

    if not full_name or len(full_name) < 2:
        return 400, {"ok": False, "error": "Введите имя и фамилию (не короче 2 символов)."}, None
    if not email or not _EMAIL_RE.match(email):
        return 400, {"ok": False, "error": "Введите корректный адрес электронной почты."}, None
    if len(password) < MIN_PASSWORD_LENGTH:
        return 400, {"ok": False, "error": f"Пароль должен быть не короче {MIN_PASSWORD_LENGTH} символов."}, None

    kind, code_rec, err = _validate_registration_code(db, invite_code, email)
    if err:
        return 403, {"ok": False, "error": err}, None

    existing = db.fetchone("SELECT id FROM users WHERE email = ?", (email,))
    if existing:
        return 409, {"ok": False, "error": "Аккаунт с такой почтой уже зарегистрирован. Войдите по паролю."}, None

    mode_practice = 1 if body.get("modePractice", True) else 0
    mode_hiring = 1 if (body.get("modeHiring", False) and kind != "interview") else 0
    if not mode_practice and not mode_hiring:
        mode_practice = 1

    now = utc_now()
    user_id = new_id("usr")
    pw_hash = hash_password(password)

    stmts: list[tuple[str, tuple[Any, ...]]] = [
        (
            """
            INSERT INTO users
              (id, email, full_name, password_hash, is_admin, is_demo, is_active, session_version,
               mode_practice, mode_hiring, default_track, notify_result, notify_deadline,
               ui_preferences_json, terms_accepted_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, 0, 0, 1, 1, ?, ?, ?, 1, 1, '{}', ?, ?, ?)
            """,
            (user_id, email, full_name, pw_hash, mode_practice, mode_hiring, track, now, now, now),
        )
    ]

    if kind == "platform_db" and code_rec:
        stmts.append(
            (
                "UPDATE platform_invite_codes SET used_count = used_count + 1 WHERE id = ?",
                (code_rec["id"],),
            )
        )

    # Link any pre-existing candidate cards across teams matching this email
    stmts.append(
        (
            "UPDATE candidates SET user_id = ?, updated_at = ? WHERE LOWER(email) = LOWER(?) AND user_id IS NULL",
            (user_id, now, email),
        )
    )

    if kind == "interview" and code_rec:
        cand_id = code_rec["candidate_id"]
        cand_email = normalize_email(code_rec.get("candidate_email", ""))
        if is_unclaimed_invite_email(cand_email):
            existing_team_cand = db.fetchone(
                "SELECT id FROM candidates WHERE team_id = ? AND LOWER(email) = LOWER(?)",
                (code_rec["team_id"], email),
            )
            if existing_team_cand and existing_team_cand["id"] != cand_id:
                stmts.append((
                    "UPDATE invitations SET candidate_id = ?, updated_at = ? WHERE id = ?",
                    (existing_team_cand["id"], now, code_rec["id"]),
                ))
                stmts.append((
                    "UPDATE candidates SET user_id = ?, full_name = ?, updated_at = ? WHERE id = ?",
                    (user_id, full_name, now, existing_team_cand["id"]),
                ))
                stmts.append((
                    "DELETE FROM candidates WHERE id = ? AND NOT EXISTS (SELECT 1 FROM invitations WHERE candidate_id = ?)",
                    (cand_id, cand_id),
                ))
            else:
                stmts.append((
                    "UPDATE candidates SET user_id = ?, email = ?, full_name = ?, updated_at = ? WHERE id = ?",
                    (user_id, email, full_name, now, cand_id),
                ))
        stmts.append(
            (
                "UPDATE invitations SET status = 'accepted', accepted_at = COALESCE(accepted_at, ?), updated_at = ? WHERE id = ? AND status = 'invited'",
                (now, now, code_rec["id"]),
            )
        )

    # Auto-create a team where this user is team_lead if they enabled hiring mode
    if mode_hiring:
        team_name = str(body.get("teamName") or body.get("team") or "").strip() or f"Команда {full_name.split()[0]}"
        team_id = new_id("team")
        stmts.append(
            (
                "INSERT INTO teams (id, name, slug, is_demo, created_by_user_id, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)",
                (team_id, team_name, _slugify_team(team_name), user_id, now, now),
            )
        )
        stmts.append(
            (
                "INSERT INTO team_memberships (id, team_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'team_lead', 'active', ?)",
                (new_id("tm"), team_id, user_id, now),
            )
        )

    db.batch(stmts)
    user_row = db.fetchone("SELECT * FROM users WHERE id = ?", (user_id,))
    assert user_row is not None
    return 201, {
        "ok": True,
        "registrationPath": kind,
        "acceptedInvitationId": code_rec["id"] if (kind == "interview" and code_rec) else None,
        "user": serialize_user(db, user_row),
    }, user_row


def login_user(db: Database, email_raw: str, password: str) -> tuple[int, dict[str, Any], dict[str, Any] | None]:
    email = normalize_email(email_raw)
    if not email or not _EMAIL_RE.match(email) or not password:
        return 400, {"ok": False, "error": "Введите почту и пароль."}, None

    user_row = db.fetchone("SELECT * FROM users WHERE email = ?", (email,))
    if not user_row or not user_row.get("is_active") or not verify_password(password, user_row.get("password_hash")):
        return 401, {"ok": False, "error": "Неверная почта или пароль."}, None

    # Link any unlinked candidate records created for this email while user was offline
    now = utc_now()
    db.execute(
        "UPDATE candidates SET user_id = ?, updated_at = ? WHERE LOWER(email) = LOWER(?) AND user_id IS NULL",
        (user_row["id"], now, email),
    )

    return 200, {"ok": True, "user": serialize_user(db, user_row)}, user_row


def get_active_user_by_id(db: Database, user_id: str, session_version: int) -> dict[str, Any] | None:
    row = db.fetchone("SELECT * FROM users WHERE id = ? AND is_active = 1", (user_id,))
    if not row:
        return None
    if int(row.get("session_version") or 1) != int(session_version):
        return None
    return row


def update_user_profile(
    db: Database, user_row: dict[str, Any], body: dict[str, Any]
) -> tuple[int, dict[str, Any], dict[str, Any] | None, bool]:
    """
    Update user profile fields. Returns (status, payload, updated_user_row, cookie_refresh_needed).
    """
    user_id = user_row["id"]
    now = utc_now()

    full_name = str(body.get("name") or body.get("fullName") or user_row["full_name"]).strip()
    if len(full_name) < 2:
        return 400, {"ok": False, "error": "Имя должно быть не короче 2 символов."}, None, False

    track = str(body.get("track") or user_row.get("default_track") or "Бэкенд").strip()
    if track not in _VALID_TRACKS:
        track = user_row.get("default_track") or "Бэкенд"

    mode_practice = 1 if body.get("modePractice", bool(user_row.get("mode_practice"))) else 0
    mode_hiring = 1 if body.get("modeHiring", bool(user_row.get("mode_hiring"))) else 0
    if not mode_practice and not mode_hiring:
        return 400, {"ok": False, "error": "Оставьте включённым хотя бы один режим работы."}, None, False

    notify_result = 1 if body.get("notifyResult", bool(user_row.get("notify_result"))) else 0
    notify_deadline = 1 if body.get("notifyDeadline", bool(user_row.get("notify_deadline"))) else 0

    try:
        cur_prefs = json.loads(user_row.get("ui_preferences_json") or "{}")
        if not isinstance(cur_prefs, dict):
            cur_prefs = {}
    except Exception:
        cur_prefs = {}
    if isinstance(body.get("uiPreferences"), dict):
        cur_prefs.update(body["uiPreferences"])

    new_password = str(body.get("newPassword") or "").strip()
    new_pw_hash = user_row["password_hash"]
    new_sv = int(user_row.get("session_version") or 1)
    refresh_cookie = False
    if new_password:
        if len(new_password) < MIN_PASSWORD_LENGTH:
            return 400, {"ok": False, "error": f"Новый пароль должен быть не короче {MIN_PASSWORD_LENGTH} символов."}, None, False
        new_pw_hash = hash_password(new_password)
        new_sv += 1
        refresh_cookie = True

    db.execute(
        """
        UPDATE users
        SET full_name = ?, password_hash = ?, session_version = ?,
            mode_practice = ?, mode_hiring = ?, default_track = ?,
            notify_result = ?, notify_deadline = ?, ui_preferences_json = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            full_name,
            new_pw_hash,
            new_sv,
            mode_practice,
            mode_hiring,
            track,
            notify_result,
            notify_deadline,
            json.dumps(cur_prefs, ensure_ascii=False),
            now,
            user_id,
        ),
    )

    # Handle team name update or automatic team creation when hiring mode is enabled
    team_name = str(body.get("team") or body.get("teamName") or "").strip()
    existing_lead_team = db.fetchone(
        """
        SELECT t.* FROM teams t
        JOIN team_memberships tm ON tm.team_id = t.id
        WHERE tm.user_id = ? AND tm.role = 'team_lead' AND tm.status = 'active'
        ORDER BY t.created_at ASC LIMIT 1
        """,
        (user_id,),
    )
    if existing_lead_team and team_name and team_name != existing_lead_team["name"]:
        db.execute("UPDATE teams SET name = ?, updated_at = ? WHERE id = ?", (team_name, now, existing_lead_team["id"]))
    elif mode_hiring and not list_user_teams(db, user_id):
        t_name = team_name or f"Команда {full_name.split()[0]}"
        tid = new_id("team")
        db.batch([
            (
                "INSERT INTO teams (id, name, slug, is_demo, created_by_user_id, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)",
                (tid, t_name, _slugify_team(t_name), user_id, now, now),
            ),
            (
                "INSERT INTO team_memberships (id, team_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'team_lead', 'active', ?)",
                (new_id("tm"), tid, user_id, now),
            ),
        ])

    updated = db.fetchone("SELECT * FROM users WHERE id = ?", (user_id,))
    assert updated is not None
    return 200, {"ok": True, "user": serialize_user(db, updated)}, updated, refresh_cookie


# =============================================================================
# Teams & Role Management (2 roles: team_lead | member)
# =============================================================================

def get_membership(db: Database, team_id: str, user_id: str) -> dict[str, Any] | None:
    return db.fetchone(
        "SELECT * FROM team_memberships WHERE team_id = ? AND user_id = ? AND status = 'active'",
        (team_id, user_id),
    )


def create_team(db: Database, user_row: dict[str, Any], name_raw: str) -> tuple[int, dict[str, Any]]:
    name = str(name_raw or "").strip()
    if len(name) < 2:
        return 400, {"ok": False, "error": "Введите название команды (от 2 символов)."}
    now = utc_now()
    tid = new_id("team")
    slug = _slugify_team(name)
    db.batch([
        (
            "INSERT INTO teams (id, name, slug, is_demo, created_by_user_id, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)",
            (tid, name, slug, user_row["id"], now, now),
        ),
        (
            "INSERT INTO team_memberships (id, team_id, user_id, role, status, joined_at) VALUES (?, ?, ?, 'team_lead', 'active', ?)",
            (new_id("tm"), tid, user_row["id"], now),
        ),
        (
            "UPDATE users SET mode_hiring = 1, updated_at = ? WHERE id = ?",
            (now, user_row["id"]),
        ),
    ])
    return 201, {"ok": True, "team": {"id": tid, "name": name, "slug": slug, "role": "team_lead", "isDemo": False}}


def list_team_members(db: Database, user_row: dict[str, Any], team_id: str) -> tuple[int, dict[str, Any]]:
    mem = get_membership(db, team_id, user_row["id"])
    if not mem and not user_row.get("is_admin"):
        return 403, {"ok": False, "error": "Нет доступа к этой команде."}
    rows = db.fetchall(
        """
        SELECT tm.id, tm.user_id, tm.role, tm.joined_at, u.email, u.full_name, u.default_track
        FROM team_memberships tm
        JOIN users u ON u.id = tm.user_id
        WHERE tm.team_id = ? AND tm.status = 'active'
        ORDER BY CASE WHEN tm.role = 'team_lead' THEN 0 ELSE 1 END, tm.joined_at ASC
        """,
        (team_id,),
    )
    return 200, {
        "ok": True,
        "teamId": team_id,
        "members": [
            {
                "id": r["id"],
                "userId": r["user_id"],
                "email": r["email"],
                "name": r["full_name"],
                "initials": _make_initials(r["full_name"]),
                "role": r["role"],
                "track": r["default_track"],
                "joinedAt": r["joined_at"],
            }
            for r in rows
        ],
    }


def add_team_member(
    db: Database, actor_row: dict[str, Any], team_id: str, email_raw: str, role_raw: str = "member"
) -> tuple[int, dict[str, Any]]:
    mem = get_membership(db, team_id, actor_row["id"])
    if (not mem or mem["role"] != "team_lead") and not actor_row.get("is_admin"):
        return 403, {"ok": False, "error": "Только тимлид может добавлять участников в команду."}

    role = str(role_raw or "member").strip().lower()
    if role not in _VALID_TEAM_ROLES:
        return 400, {"ok": False, "error": "Недопустимая роль. Доступны: team_lead, member."}

    email = normalize_email(email_raw)
    target = db.fetchone("SELECT * FROM users WHERE email = ? AND is_active = 1", (email,))
    if not target:
        return 404, {"ok": False, "error": "Пользователь с такой почтой не найден на платформе."}

    now = utc_now()
    existing = db.fetchone(
        "SELECT * FROM team_memberships WHERE team_id = ? AND user_id = ?",
        (team_id, target["id"]),
    )
    if existing:
        db.execute(
            "UPDATE team_memberships SET role = ?, status = 'active', joined_at = ? WHERE id = ?",
            (role, now, existing["id"]),
        )
    else:
        db.execute(
            "INSERT INTO team_memberships (id, team_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, 'active', ?)",
            (new_id("tm"), team_id, target["id"], role, now),
        )
    db.execute("UPDATE users SET mode_hiring = 1, updated_at = ? WHERE id = ?", (now, target["id"]))
    return 200, {
        "ok": True,
        "member": {
            "userId": target["id"],
            "email": target["email"],
            "name": target["full_name"],
            "role": role,
        },
    }


def remove_team_member(
    db: Database, actor_row: dict[str, Any], team_id: str, target_user_id: str
) -> tuple[int, dict[str, Any]]:
    mem = get_membership(db, team_id, actor_row["id"])
    if (not mem or mem["role"] != "team_lead") and not actor_row.get("is_admin"):
        return 403, {"ok": False, "error": "Только тимлид может управлять составом команды."}

    target_mem = get_membership(db, team_id, target_user_id)
    if not target_mem:
        return 404, {"ok": False, "error": "Участник не найден в команде."}

    if target_mem["role"] == "team_lead":
        leads = db.fetchone(
            "SELECT COUNT(*) AS cnt FROM team_memberships WHERE team_id = ? AND role = 'team_lead' AND status = 'active'",
            (team_id,),
        )
        if int((leads or {}).get("cnt") or 0) <= 1:
            return 400, {"ok": False, "error": "Нельзя удалить единственного тимлида команды."}

    db.execute("UPDATE team_memberships SET status = 'removed' WHERE id = ?", (target_mem["id"],))
    return 200, {"ok": True}


# =============================================================================
# Admin Platform Invite Codes
# =============================================================================

def list_platform_invite_codes(db: Database, actor_row: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    if not actor_row.get("is_admin"):
        return 403, {"ok": False, "error": "Доступно только администратору."}
    rows = db.fetchall("SELECT * FROM platform_invite_codes ORDER BY created_at DESC")
    return 200, {
        "ok": True,
        "envCodeConfigured": bool(get_env_platform_invite_code()),
        "codes": [
            {
                "id": r["id"],
                "code": r["code"],
                "label": r["label"],
                "maxUses": r["max_uses"],
                "usedCount": int(r["used_count"] or 0),
                "isActive": bool(r["is_active"]),
                "expiresAt": r["expires_at"],
                "createdAt": r["created_at"],
            }
            for r in rows
        ],
    }


def create_platform_invite_code(
    db: Database, actor_row: dict[str, Any], body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    if not actor_row.get("is_admin"):
        return 403, {"ok": False, "error": "Доступно только администратору."}
    custom_code = str(body.get("code") or "").strip()
    code = custom_code or f"AI-{secrets.token_hex(3).upper()}"
    label = str(body.get("label") or "").strip()[:120]
    max_uses_raw = body.get("maxUses")
    max_uses = int(max_uses_raw) if max_uses_raw not in (None, "") else None
    expires_at = str(body.get("expiresAt") or "").strip() or None
    now = utc_now()
    cid = new_id("pic")
    try:
        db.execute(
            """
            INSERT INTO platform_invite_codes
              (id, code, label, max_uses, used_count, is_active, expires_at, created_by_user_id, created_at)
            VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?)
            """,
            (cid, code, label, max_uses, expires_at, actor_row["id"], now),
        )
    except Exception:
        return 409, {"ok": False, "error": "Такой код приглашения уже существует."}
    return 201, {"ok": True, "inviteCode": {"id": cid, "code": code, "label": label, "maxUses": max_uses, "expiresAt": expires_at}}


def revoke_platform_invite_code(db: Database, actor_row: dict[str, Any], code_id: str) -> tuple[int, dict[str, Any]]:
    if not actor_row.get("is_admin"):
        return 403, {"ok": False, "error": "Доступно только администратору."}
    db.execute("UPDATE platform_invite_codes SET is_active = 0 WHERE id = ?", (code_id,))
    return 200, {"ok": True}


def preview_interview_invite_code(db: Database, raw_code: str) -> tuple[int, dict[str, Any]]:
    """Minimal safe preview of an interview invite code for screen 3.3 (no sensitive leaks)."""
    code = str(raw_code or "").strip()
    if not code:
        return 400, {"ok": False, "error": "Введите код приглашения."}
    row = db.fetchone(
        """
        SELECT i.id, i.invite_code, i.task_id, i.vacancy, i.time_limit_min, i.test_run_limit,
               i.ai_allowed, i.status, i.expires_at, t.name AS team_name,
               c.full_name AS candidate_name, c.email AS candidate_email,
               u.full_name AS inviter_name
        FROM invitations i
        JOIN teams t ON t.id = i.team_id
        JOIN candidates c ON c.id = i.candidate_id
        LEFT JOIN users u ON u.id = i.invited_by_user_id
        WHERE UPPER(i.invite_code) = UPPER(?)
        """,
        (code,),
    )
    if not row:
        return 404, {"ok": False, "error": "Код приглашения не найден."}
    return 200, {
        "ok": True,
        "invitation": {
            "id": row["id"],
            "code": row["invite_code"],
            "taskId": row["task_id"],
            "vacancy": row["vacancy"],
            "timeLimitMin": row["time_limit_min"],
            "testRunLimit": row["test_run_limit"],
            "aiAllowed": bool(row["ai_allowed"]),
            "status": row["status"],
            "expiresAt": row["expires_at"],
            "teamName": row["team_name"],
            "inviterName": row["inviter_name"] or "",
            "candidateName": "" if is_unclaimed_invite_email(row.get("candidate_email")) and str(row.get("candidate_name") or "").startswith("Кандидат (") else row["candidate_name"],
            "candidateEmail": "" if is_unclaimed_invite_email(row.get("candidate_email")) else row["candidate_email"],
        },
    }
