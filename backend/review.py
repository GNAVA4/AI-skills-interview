"""
Stage 4 Team Review, Decisions, Comments, Versioned Overrides & Dynamic Comparison.

Owns:
  - `POST /api/invitations/:id/decision` & `POST /api/attempts/:id/decision` (accepted_hire / rejected / reopen + is_locked)
  - `GET/POST /api/attempts/:id/comments` (team-internal persisted attempt_comments)
  - `POST /api/attempts/:id/re-evaluate` (versioned AI re-eval over authoritative DB attempt data)
  - `POST /api/attempts/:id/override` (versioned manual 0..5 score override + override_reason)
  - `GET /api/comparison` (dynamic per-task candidate radar & table from attempt_metric_scores)

Pure Python stdlib over `backend.db`.
"""

from __future__ import annotations

import json
from typing import Any

from backend.accounts import get_membership
from backend.attempts import _load_attempt_hints, _load_attempt_messages, _safe_json_loads
from backend.db import Database, new_id, slugify_metric_key, utc_now
from backend.grader import grade_attempt_with_llm
from backend.hiring import _normalize_metrics_list, _resolve_team_for_user
from tasks.registry import get_task_payload, get_task_starter_code, list_runnable_tasks

# Explicit justified operational constants:
MAX_COMMENT_CHARS = 2000            # Prevents oversized comment blobs while allowing detailed interview notes
MAX_OVERRIDE_REASON_CHARS = 1000    # Caps decision/override rationale text length


def _task_meta_map() -> dict[str, dict[str, Any]]:
    return {t["id"]: t for t in list_runnable_tasks()}


def _check_team_reviewer(db: Database, user_row: dict[str, Any], team_id: str | None) -> tuple[bool, str | None]:
    if not team_id:
        return False, None
    mem = get_membership(db, team_id, user_row["id"])
    if mem:
        return True, mem["role"]
    if user_row.get("is_admin"):
        return True, "team_lead"
    return False, None


# =============================================================================
# 1. Hiring Decision (`accepted_hire` / `rejected` / `reopen`) + `is_locked`
# =============================================================================

def submit_hiring_decision(
    db: Database, user_row: dict[str, Any], invitation_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    inv = db.fetchone("SELECT * FROM invitations WHERE id = ?", (invitation_id,))
    if not inv:
        return 404, {"ok": False, "error": "Приглашение не найдено."}

    allowed, role = _check_team_reviewer(db, user_row, inv.get("team_id"))
    if not allowed:
        return 403, {"ok": False, "error": "Нет доступа к этому кандидату."}

    decision = str(body.get("decision") or "accepted_hire").strip().lower()
    if decision not in ("accepted_hire", "rejected", "reopen"):
        return 400, {"ok": False, "error": "Некорректное решение. Допустимо: accepted_hire, rejected, reopen."}

    if decision == "reopen" and role != "team_lead" and not user_row.get("is_admin"):
        return 403, {"ok": False, "error": "Снять блокировку решения может только тимлид команды."}

    if decision in ("accepted_hire", "rejected") and body.get("reviewedBeforeDecision") is False:
        return 400, {"ok": False, "error": "Подтвердите, что путь решения и разбор по навыкам просмотрены."}

    note = str(body.get("note") or body.get("decisionNote") or "").strip()[:MAX_OVERRIDE_REASON_CHARS]
    now = utc_now()
    att = db.fetchone("SELECT * FROM attempts WHERE invitation_id = ?", (invitation_id,))

    new_status = "submitted" if decision == "reopen" else decision
    lock_flag = 0 if decision == "reopen" else 1

    stmts: list[tuple[str, tuple[Any, ...]]] = [
        (
            """
            UPDATE invitations
            SET status = ?,
                reviewed_before_decision = ?,
                decision_by_user_id = ?,
                decision_at = ?,
                decision_note = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                new_status,
                0 if decision == "reopen" else 1,
                None if decision == "reopen" else user_row["id"],
                None if decision == "reopen" else now,
                "" if decision == "reopen" else note,
                now,
                invitation_id,
            ),
        ),
    ]

    if att:
        stmts.append((
            "UPDATE attempt_evaluations SET is_locked = ? WHERE attempt_id = ? AND is_active = 1",
            (lock_flag, att["id"]),
        ))

    db.batch(stmts)

    # Recompute candidate overall_status across all their team invitations (1:N aware!)
    cand_invs = db.fetchall(
        "SELECT status FROM invitations WHERE candidate_id = ? AND team_id = ?",
        (inv["candidate_id"], inv["team_id"]),
    )
    statuses = [r["status"] for r in cand_invs]
    if any(s == "accepted_hire" for s in statuses):
        overall = "hired"
    elif statuses and all(s == "rejected" for s in statuses):
        overall = "rejected"
    else:
        overall = "active"
    db.execute(
        "UPDATE candidates SET overall_status = ?, updated_at = ? WHERE id = ?",
        (overall, now, inv["candidate_id"]),
    )

    return 200, {
        "ok": True,
        "invitationId": invitation_id,
        "attemptId": att["id"] if att else None,
        "status": new_status,
        "isLocked": bool(lock_flag),
        "decisionAt": None if decision == "reopen" else now,
        "decisionNote": "" if decision == "reopen" else note,
        "candidateOverallStatus": overall,
    }


def submit_attempt_decision(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT id, invitation_id FROM attempts WHERE id = ?", (attempt_id,))
    if not att or not att.get("invitation_id"):
        return 404, {"ok": False, "error": "Связанное приглашение собеседования не найдено."}
    return submit_hiring_decision(db, user_row, att["invitation_id"], body)


# =============================================================================
# 2. Team-Internal Comments (`GET/POST /api/attempts/:id/comments`)
# =============================================================================

def list_attempt_comments(
    db: Database, user_row: dict[str, Any], attempt_id: str
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT id, team_id FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    allowed, _role = _check_team_reviewer(db, user_row, att.get("team_id"))
    if not allowed:
        return 403, {"ok": False, "error": "Комментарии доступны только участникам команды найма."}

    rows = db.fetchall(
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
    return 200, {
        "ok": True,
        "comments": [
            {
                "id": r["id"],
                "body": r["body"],
                "authorName": r.get("author_name") or "Участник команды",
                "authorRole": r.get("author_role") or "member",
                "createdAt": r.get("created_at"),
            }
            for r in rows
        ],
    }


def add_attempt_comment(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT id, team_id FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}
    allowed, role = _check_team_reviewer(db, user_row, att.get("team_id"))
    if not allowed or not att.get("team_id"):
        return 403, {"ok": False, "error": "Оставлять комментарии могут только участники команды найма."}

    text = str(body.get("body") or body.get("text") or "").strip()
    if not text:
        return 400, {"ok": False, "error": "Введите текст комментария."}
    text = text[:MAX_COMMENT_CHARS]
    now = utc_now()
    cid = new_id("cm")

    db.execute(
        """
        INSERT INTO attempt_comments (id, attempt_id, team_id, author_user_id, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (cid, attempt_id, att["team_id"], user_row["id"], text, now),
    )
    return 201, {
        "ok": True,
        "comment": {
            "id": cid,
            "body": text,
            "authorName": user_row.get("full_name") or "Вы",
            "authorRole": role or "member",
            "createdAt": now,
        },
    }


# =============================================================================
# 3. Versioned AI Re-Evaluation & Manual Override (`114:12554`)
# =============================================================================

def _next_eval_version(db: Database, attempt_id: str) -> tuple[int, dict[str, Any] | None]:
    active = db.fetchone(
        "SELECT * FROM attempt_evaluations WHERE attempt_id = ? AND is_active = 1 ORDER BY version DESC LIMIT 1",
        (attempt_id,),
    )
    row = db.fetchone("SELECT COALESCE(MAX(version), 0) AS max_v FROM attempt_evaluations WHERE attempt_id = ?", (attempt_id,))
    return int((row or {}).get("max_v") or 0) + 1, active


def _persist_new_evaluation_version(
    db: Database,
    *,
    att: dict[str, Any],
    user_row: dict[str, Any],
    version: int,
    source_type: str,
    grader_source: str,
    eval_obj: dict[str, Any],
    rubric_snap: dict[str, Any],
    override_reason: str,
) -> str:
    now = utc_now()
    eval_id = new_id("ev")
    axes = eval_obj.get("axes") if isinstance(eval_obj.get("axes"), list) else []
    score = int(eval_obj.get("score") or 0)
    skill_pct = int(eval_obj.get("skillPct") or 0)
    test_pct = int(eval_obj.get("testPct") if eval_obj.get("testPct") is not None else 100)
    verdict = str(eval_obj.get("verdict") or "")
    meta = str(eval_obj.get("meta") or "")

    stmts: list[tuple[str, tuple[Any, ...]]] = [
        ("UPDATE attempt_evaluations SET is_active = 0 WHERE attempt_id = ?", (att["id"],)),
        ("UPDATE attempt_metric_scores SET is_active = 0 WHERE attempt_id = ?", (att["id"],)),
        (
            """
            INSERT INTO attempt_evaluations
              (id, attempt_id, version, is_active, is_locked, source_type, grader_source,
               rubric_snapshot_json, score, skill_pct, test_pct, code_weight, code_pts,
               code_penalty, hint_penalty, verdict, meta, evaluation_json, override_reason,
               created_by_user_id, created_at)
            VALUES (?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                eval_id,
                att["id"],
                version,
                source_type,
                grader_source[:140],
                json.dumps(rubric_snap, ensure_ascii=False),
                score,
                skill_pct,
                test_pct,
                int(eval_obj.get("codeWeight") if eval_obj.get("codeWeight") is not None else 5),
                int(eval_obj.get("codePts") or 0),
                int(eval_obj.get("codePenalty") or 0),
                int(eval_obj.get("hintPenalty") or 0),
                verdict,
                meta,
                json.dumps(eval_obj, ensure_ascii=False),
                override_reason[:MAX_OVERRIDE_REASON_CHARS],
                user_row["id"],
                now,
            ),
        ),
        (
            """
            UPDATE attempts
            SET active_evaluation_id = ?, score = ?, skill_pct = ?, test_pct = ?,
                verdict_short = ?, updated_at = ?
            WHERE id = ?
            """,
            (eval_id, score, skill_pct, test_pct, verdict[:220], now, att["id"]),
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
                att["id"],
                att["user_id"],
                att.get("team_id"),
                att.get("candidate_id"),
                att["task_id"],
                att["mode"],
                slugify_metric_key(ax_name),
                ax_name,
                float(ax.get("score") or 0),
                float(ax.get("rawScore") if ax.get("rawScore") is not None else (ax.get("score") or 0)),
                int(ax.get("weight") or 0),
                now,
            ),
        ))

    db.batch(stmts)
    return eval_id


def re_evaluate_attempt(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any], ai_cfg: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}

    is_team, _role = _check_team_reviewer(db, user_row, att.get("team_id"))
    is_training_owner = att["user_id"] == user_row["id"] and att["mode"] != "interview"
    if not is_team and not is_training_owner:
        return 403, {"ok": False, "error": "Нет прав на пересчёт этой попытки."}

    next_ver, active_ev = _next_eval_version(db, attempt_id)
    if active_ev and int(active_ev.get("is_locked") or 0) == 1:
        return 409, {"ok": False, "error": "Оценка зафиксирована принятым решением команды."}

    custom_metrics = body.get("customMetrics")
    norm_metrics = None
    if isinstance(custom_metrics, list) and custom_metrics:
        norm_metrics, m_err = _normalize_metrics_list(custom_metrics)
        if m_err:
            return 400, {"ok": False, "error": m_err}

    code_weight = max(0, min(35, int(round(float(body.get("codeWeight", 5))))))
    code_penalty_max = max(0, min(40, int(round(float(body.get("codePenaltyMax", 0))))))

    blob = db.fetchone("SELECT * FROM attempt_blobs WHERE attempt_id = ?", (attempt_id,)) or {}
    tp = get_task_payload(att["task_id"])
    messages = _load_attempt_messages(db, attempt_id)
    hints = [] if att["mode"] == "interview" else _load_attempt_hints(db, attempt_id)
    final_code = blob.get("final_code") or blob.get("current_code") or get_task_starter_code(att["task_id"])

    eval_input: dict[str, Any] = {
        "taskId": att["task_id"],
        "taskProfile": tp.get("taskProfile") or "debug_existing",
        "sessionMode": att["mode"],
        "code": final_code,
        "messages": messages,
        "log": _safe_json_loads(blob.get("log_json"), []),
        "runs": int(att.get("test_runs_used") or 0),
        "tokens": {
            "input": int(att.get("tokens_input") or 0),
            "output": int(att.get("tokens_output") or 0),
            "total": int(att.get("tokens_input") or 0) + int(att.get("tokens_output") or 0),
        },
        "hintsTaken": hints,
        "agentMode": att.get("agent_mode") or "approve",
        "verifiedBeforeInsert": bool(att.get("verified_before_insert")),
        "manualReviewed": bool(att.get("manual_reviewed")),
        "diffsReviewed": int(att.get("diffs_reviewed_count") or 0),
        "editedCodeManually": bool(att.get("edited_manually")),
        "manualEdits": 1 if att.get("edited_manually") else 0,
        "comprehensionAnswers": _safe_json_loads(blob.get("comprehension_answers_json"), []),
        "codeWeight": code_weight,
        "codePenaltyMax": code_penalty_max,
    }
    if norm_metrics:
        eval_input["customMetrics"] = norm_metrics

    eval_res = grade_attempt_with_llm(eval_input, ai_cfg)
    orig_score = int(active_ev["score"]) if active_ev else int(att.get("score") or eval_res.get("score") or 0)
    reason = f"Пересчитано ИИ ({eval_res.get('graderSource') or 'LLM'}) по профилю из {len(eval_res.get('axes') or [])} метрик"
    eval_res["origScore"] = orig_score
    eval_res["aiRecalculated"] = True
    eval_res["overrideReason"] = reason

    rubric_snap = {
        "codeWeight": int(eval_res.get("codeWeight") if eval_res.get("codeWeight") is not None else code_weight),
        "codePenaltyMax": int(eval_res.get("codePenaltyMax") or code_penalty_max),
        "passThreshold": 75,
        "metrics": [
            {"key": slugify_metric_key(a.get("name", "")), "name": a.get("name", ""), "weight": int(a.get("weight") or 0)}
            for a in (eval_res.get("axes") or [])
        ],
    }

    eval_id = _persist_new_evaluation_version(
        db,
        att=att,
        user_row=user_row,
        version=next_ver,
        source_type="ai_recalc",
        grader_source=str(eval_res.get("graderSource") or "Hybrid LLM Judge"),
        eval_obj=eval_res,
        rubric_snap=rubric_snap,
        override_reason=reason,
    )
    eval_res["evaluationId"] = eval_id
    eval_res["version"] = next_ver
    eval_res["sourceType"] = "ai_recalc"
    return 200, {"ok": True, "attemptId": attempt_id, "evaluationId": eval_id, "version": next_ver, "evaluation": eval_res}


def override_attempt_evaluation(
    db: Database, user_row: dict[str, Any], attempt_id: str, body: dict[str, Any]
) -> tuple[int, dict[str, Any]]:
    att = db.fetchone("SELECT * FROM attempts WHERE id = ?", (attempt_id,))
    if not att:
        return 404, {"ok": False, "error": "Попытка не найдена."}

    is_team, _role = _check_team_reviewer(db, user_row, att.get("team_id"))
    if not is_team:
        return 403, {"ok": False, "error": "Вручную корректировать оценку кандидата может только команда найма."}

    next_ver, active_ev = _next_eval_version(db, attempt_id)
    if active_ev and int(active_ev.get("is_locked") or 0) == 1:
        return 409, {"ok": False, "error": "Оценка зафиксирована принятым решением команды."}

    raw_axes = body.get("axes")
    if not isinstance(raw_axes, list) or not raw_axes:
        return 400, {"ok": False, "error": "Передайте список метрик с баллами."}

    prev_eval = _safe_json_loads(active_ev.get("evaluation_json") if active_ev else None, {})
    prev_axes_map = {str(a.get("name") or ""): a for a in (prev_eval.get("axes") or []) if isinstance(a, dict)}

    clean_axes: list[dict[str, Any]] = []
    sum_w = 0
    for item in raw_axes:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        try:
            sc = max(0, min(5, int(round(float(item.get("score", 0))))))
        except Exception:
            sc = 0
        prev_a = prev_axes_map.get(name) or {}
        try:
            w = max(0, min(100, int(round(float(item.get("weight", prev_a.get("weight", 0)))))))
        except Exception:
            w = int(prev_a.get("weight") or 0)
        sum_w += w
        clean_axes.append({
            **prev_a,
            "name": name,
            "score": sc,
            "rawScore": prev_a.get("rawScore", prev_a.get("score", sc)),
            "max": 5,
            "weight": w,
        })

    if not clean_axes:
        return 400, {"ok": False, "error": "Список метрик пуст."}

    eff_w = sum_w if sum_w > 0 else 100
    skill_pct = round(sum((a["score"] / 5.0) * (a["weight"] * 100.0 / eff_w) for a in clean_axes))
    code_weight = max(0, min(35, int(round(float(body.get("codeWeight", prev_eval.get("codeWeight", 5)))))))
    test_pct = int(prev_eval.get("testPct") if prev_eval.get("testPct") is not None else (att.get("test_pct") if att.get("test_pct") is not None else 100))
    code_pts = round(test_pct * code_weight / 100.0)
    total_score = max(0, min(100, round(skill_pct * ((100 - code_weight) / 100.0)) + code_pts))

    reason = str(body.get("reason") or body.get("overrideReason") or "").strip()[:MAX_OVERRIDE_REASON_CHARS]
    orig_score = int(prev_eval.get("origScore") if prev_eval.get("origScore") is not None else (active_ev["score"] if active_ev else total_score))

    new_eval = {
        **prev_eval,
        "score": total_score,
        "skillPct": skill_pct,
        "skillWeightPct": 100 - code_weight,
        "testPct": test_pct,
        "codeWeight": code_weight,
        "codePts": code_pts,
        "axes": clean_axes,
        "origScore": orig_score,
        "aiRecalculated": False,
        "overrideReason": reason,
        "graderSource": f"Ручная корректировка · {user_row.get('full_name') or 'команда'}",
    }
    rubric_snap = {
        "codeWeight": code_weight,
        "codePenaltyMax": int(prev_eval.get("codePenaltyMax") or 0),
        "passThreshold": 75,
        "metrics": [
            {"key": slugify_metric_key(a["name"]), "name": a["name"], "weight": a["weight"]}
            for a in clean_axes
        ],
    }

    eval_id = _persist_new_evaluation_version(
        db,
        att=att,
        user_row=user_row,
        version=next_ver,
        source_type="manual_override",
        grader_source=new_eval["graderSource"],
        eval_obj=new_eval,
        rubric_snap=rubric_snap,
        override_reason=reason,
    )
    new_eval["evaluationId"] = eval_id
    new_eval["version"] = next_ver
    new_eval["sourceType"] = "manual_override"
    return 200, {"ok": True, "attemptId": attempt_id, "evaluationId": eval_id, "version": next_ver, "evaluation": new_eval}


# =============================================================================
# 4. Dynamic Team Candidate Comparison (`GET /api/comparison?taskId=...`)
# =============================================================================

def get_team_comparison(
    db: Database,
    user_row: dict[str, Any],
    *,
    team_id: str | None = None,
    task_id: str | None = None,
) -> tuple[int, dict[str, Any]]:
    team, role, st, err = _resolve_team_for_user(db, user_row, team_id, auto_create=False)
    if err or not team:
        if not team_id and st == 404:
            return 200, {
                "ok": True,
                "teamId": None,
                "teamName": "",
                "availableTasks": [],
                "selectedTaskId": None,
                "axes": [],
                "candidates": [],
            }
        return st, {"ok": False, "error": err or "Нет доступа."}

    rows = db.fetchall(
        """
        SELECT
            a.id AS attempt_id,
            a.task_id,
            a.score,
            a.skill_pct,
            a.test_pct,
            a.tests_passed,
            a.tests_total,
            a.test_runs_used,
            a.tokens_input,
            a.tokens_output,
            a.verdict_short,
            a.submitted_at,
            c.id AS candidate_id,
            c.candidate_code,
            c.full_name,
            c.email,
            c.track,
            c.level,
            i.id AS invitation_id,
            i.vacancy,
            i.status AS invitation_status
        FROM attempts a
        JOIN candidates c ON c.id = a.candidate_id
        LEFT JOIN invitations i ON i.id = a.invitation_id
        WHERE a.team_id = ? AND a.status = 'graded' AND a.score IS NOT NULL
        ORDER BY a.score DESC, a.submitted_at DESC
        """,
        (team["id"],),
    )

    tmap = _task_meta_map()
    counts_by_task: dict[str, int] = {}
    for r in rows:
        tid = r["task_id"]
        counts_by_task[tid] = counts_by_task.get(tid, 0) + 1

    available_tasks = [
        {"id": tid, "title": (tmap.get(tid) or {}).get("title") or tid, "count": cnt}
        for tid, cnt in sorted(counts_by_task.items(), key=lambda kv: (-kv[1], kv[0]))
    ]

    clean_task = str(task_id or "").strip()
    if clean_task == "all":
        selected_task_id = None
    elif clean_task and clean_task in counts_by_task:
        selected_task_id = clean_task
    elif available_tasks:
        selected_task_id = available_tasks[0]["id"]
    else:
        selected_task_id = None

    filtered_rows = [r for r in rows if not selected_task_id or r["task_id"] == selected_task_id]
    att_ids = [r["attempt_id"] for r in filtered_rows]

    scores_by_att: dict[str, dict[str, dict[str, Any]]] = {}
    axis_meta: dict[str, dict[str, Any]] = {}

    if att_ids:
        placeholders = ",".join("?" for _ in att_ids)
        ms_rows = db.fetchall(
            f"""
            SELECT attempt_id, metric_key, metric_name, score, weight
            FROM attempt_metric_scores
            WHERE attempt_id IN ({placeholders}) AND is_active = 1
            """,
            tuple(att_ids),
        )
        for m in ms_rows:
            mname = m["metric_name"]
            scores_by_att.setdefault(m["attempt_id"], {})[mname] = {
                "key": m["metric_key"],
                "name": mname,
                "score": float(m["score"]),
                "weight": int(m["weight"]),
            }
            if mname not in axis_meta:
                axis_meta[mname] = {"key": m["metric_key"], "name": mname, "weight": int(m["weight"]), "count": 0}
            axis_meta[mname]["count"] += 1

    axes = sorted(axis_meta.values(), key=lambda x: (-x["count"], -x["weight"], x["name"]))
    axis_names = [a["name"] for a in axes]

    candidates_out = []
    for r in filtered_rows:
        m_map = scores_by_att.get(r["attempt_id"], {})
        candidates_out.append({
            "attemptId": r["attempt_id"],
            "invitationId": r.get("invitation_id"),
            "candidateId": r["candidate_id"],
            "candidateCode": r["candidate_code"],
            "fullName": r["full_name"],
            "email": r["email"],
            "track": r.get("track") or "",
            "level": r.get("level") or "",
            "vacancy": r.get("vacancy") or "",
            "taskId": r["task_id"],
            "taskTitle": (tmap.get(r["task_id"]) or {}).get("title") or r["task_id"],
            "invitationStatus": r.get("invitation_status") or "submitted",
            "score": int(r["score"]),
            "skillPct": int(r.get("skill_pct") or 0),
            "testPct": int(r.get("test_pct") if r.get("test_pct") is not None else 100),
            "testsPassed": int(r.get("tests_passed") or 0),
            "testsTotal": int(r.get("tests_total") or 0),
            "testRunsUsed": int(r.get("test_runs_used") or 0),
            "tokensTotal": int(r.get("tokens_input") or 0) + int(r.get("tokens_output") or 0),
            "verdictShort": r.get("verdict_short") or "",
            "submittedAt": r.get("submitted_at"),
            "scoresByMetric": {name: m_map[name]["score"] if name in m_map else None for name in axis_names},
            "axesValues": [m_map[name]["score"] if name in m_map else 0 for name in axis_names],
        })

    return 200, {
        "ok": True,
        "teamId": team["id"],
        "teamName": team["name"],
        "teamRole": role,
        "availableTasks": available_tasks,
        "selectedTaskId": selected_task_id,
        "selectedTaskTitle": (tmap.get(selected_task_id) or {}).get("title") if selected_task_id else "",
        "axes": [{"key": a["key"], "name": a["name"], "weight": a["weight"]} for a in axes],
        "candidates": candidates_out,
    }
