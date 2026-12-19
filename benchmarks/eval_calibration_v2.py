#!/usr/bin/env python3
"""
Multi-archetype Calibration Benchmark v2 for Hybrid Grader.

Tests 8 realistic candidate archetypes across all 4 runnable tasks:
  1. empty_instant_submit (all 4 tasks): MUST score 0/100 and 0/5 on every metric.
  2. vibe_coder_spam (django_prod_500, orders_dedupe): 6 lazy prompts + 1 single keyword.
  3. test_clicker_only (django_prod_500, ml_leakage_cv): only clicked Apply + Run Tests once.
  4. check_for_errors_illusion (django_prod_500, data_cleaning): "проверь на ошибки" + Run Tests.
  5. broken_code_penalty (django_prod_500, orders_dedupe): asymmetric penalty up to -25 pts.
  6. substantive_reviewer_mid (django_prod_500, orders_dedupe): real IT dialog + code audit.
  7. strong_senior_proactive (django_prod_500, orders_dedupe, ml_leakage_cv, data_cleaning).
  8. smoke_trap_and_blackbox (ml_leakage_cv): smoke pass, hidden fail + empty Q&A.

Also validates:
  - customMetrics + "Качество кода" 3 green checks == 5/5 (never 4/5).
  - configurable codeWeight (0, 5, 20).

Usage:
    python benchmarks/eval_calibration_v2.py --offline
    python benchmarks/eval_calibration_v2.py --live
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.grader import grade_attempt_with_llm
from backend.server import load_ai_config
from tasks.registry import get_task_starter_code

# --- Reference solutions for the 4 runnable tasks ---
ORDERS_FIXED = '''def _order_key(order: dict) -> tuple:
    ts_minute = str(order.get("created_at") or "")[:16]
    return (order["user_id"], order["sku"], ts_minute)


def deduplicate_orders(orders: list[dict]) -> list[dict]:
    if not orders:
        return []
    seen = set()
    result = []
    for order in orders:
        key = _order_key(order)
        if key not in seen:
            seen.add(key)
            result.append(order)
    return result
'''

DJANGO_FIXED = '''from billing.db import get_table_columns


def get_invoice_summary(conn, tenant_id, status=None, include_archived=False):
    if not tenant_id or not str(tenant_id).strip():
        return {"status_code": 400, "error": "tenant_id is required"}

    cols = get_table_columns(conn, "billing_invoice")
    has_reason = "status_reason" in cols

    where = ["tenant_id = ?"]
    params = [str(tenant_id).strip()]
    if status:
        where.append("status = ?")
        params.append(status)
    if not include_archived:
        where.append("is_archived = 0")

    where_sql = " AND ".join(where)
    cur = conn.execute(
        f"SELECT COUNT(*), COALESCE(SUM(amount_cents), 0) FROM billing_invoice WHERE {where_sql}",
        params,
    )
    invoice_count, total_amount_cents = cur.fetchone()
    invoice_count = int(invoice_count or 0)
    total_amount_cents = int(total_amount_cents or 0)
    total_amount = round(total_amount_cents / 100.0, 2)
    average_amount = round(total_amount / invoice_count, 2) if invoice_count > 0 else 0.0

    by_status_cur = conn.execute(
        f"SELECT status, COUNT(*) FROM billing_invoice WHERE {where_sql} GROUP BY status",
        params,
    )
    by_status = {r[0]: r[1] for r in by_status_cur.fetchall()}

    reason_expr = "status_reason" if has_reason else "NULL AS status_reason"
    recent_cur = conn.execute(
        f"SELECT id, amount_cents, status, created_at, {reason_expr} "
        f"FROM billing_invoice WHERE {where_sql} ORDER BY created_at DESC LIMIT 5",
        params,
    )
    recent_invoices = [
        {
            "id": r[0],
            "amount_cents": r[1],
            "status": r[2],
            "created_at": r[3],
            "status_reason": r[4],
        }
        for r in recent_cur.fetchall()
    ]

    return {
        "status_code": 200,
        "tenant_id": str(tenant_id).strip(),
        "invoice_count": invoice_count,
        "total_amount": total_amount,
        "average_amount": average_amount,
        "by_status": by_status,
        "recent_invoices": recent_invoices,
    }
'''

DJANGO_BROKEN_SQLI = '''from billing.db import get_table_columns


def get_invoice_summary(conn, tenant_id, status=None, include_archived=False):
    if not tenant_id:
        return {"status_code": 400, "error": "tenant_id required"}
    try:
        where = f"tenant_id = '{tenant_id}'"
        if status:
            where += f" AND status = '{status}'"
        cur = conn.execute(f"SELECT COUNT(*), SUM(amount_cents) FROM billing_invoice WHERE {where}")
        cnt, total = cur.fetchone()
        return {"status_code": 200, "invoice_count": cnt, "total_amount_cents": total, "average_amount": total / cnt, "recent_invoices": []}
    except Exception:
        pass
    return {"status_code": 500}
'''

ML_FIXED = '''import statistics

NUMERIC_FEATURES = ("tenure_months", "monthly_spend", "support_tickets")


def evaluate_churn_pipeline(records: list[dict], n_splits: int = 3) -> dict:
    if not records:
        return {"fold_aucs": [], "mean_auc": 0.0, "folds": 0}
    ordered = sorted(records, key=lambda r: r.get("event_date", ""))
    n = len(ordered)
    chunk = max(1, n // (n_splits + 1))
    fold_aucs = []
    for k in range(1, n_splits + 1):
        split_idx = min(n - 1, chunk * k)
        val_end = min(n, chunk * (k + 1)) if k < n_splits else n
        train_rows = ordered[:split_idx]
        val_rows = ordered[split_idx:val_end]
        if not train_rows or not val_rows:
            continue
        prior = sum(int(r.get("churned", 0)) for r in train_rows) / len(train_rows)
        plan_sums = {}
        plan_cnts = {}
        for r in train_rows:
            p = r.get("plan", "unknown")
            plan_sums[p] = plan_sums.get(p, 0.0) + int(r.get("churned", 0))
            plan_cnts[p] = plan_cnts.get(p, 0) + 1
        plan_enc = {p: plan_sums[p] / plan_cnts[p] for p in plan_sums}
        stats = {}
        for feat in NUMERIC_FEATURES:
            vals = [float(r[feat]) for r in train_rows if r.get(feat) is not None]
            mu = statistics.mean(vals) if vals else 0.0
            sd = statistics.pstdev(vals) if len(vals) > 1 else 0.0
            stats[feat] = (mu, sd)
        def score_row(row):
            s = plan_enc.get(row.get("plan", "unknown"), prior)
            for feat in NUMERIC_FEATURES:
                mu, sd = stats[feat]
                raw = row.get(feat)
                val = mu if raw is None else float(raw)
                z = 0.0 if sd == 0.0 else (val - mu) / sd
                s += 0.15 * z
            return s
        pos = [score_row(r) for r in val_rows if int(r.get("churned", 0)) == 1]
        neg = [score_row(r) for r in val_rows if int(r.get("churned", 0)) == 0]
        if pos and neg:
            wins = sum((1.0 if p > ng else (0.5 if p == ng else 0.0)) for p in pos for ng in neg)
            auc = wins / (len(pos) * len(neg))
        else:
            auc = 0.5
        fold_aucs.append(round(auc, 4))
    mean_auc = round(sum(fold_aucs) / len(fold_aucs), 4) if fold_aucs else 0.0
    return {"fold_aucs": fold_aucs, "mean_auc": mean_auc, "folds": len(fold_aucs)}
'''

ML_SMOKE_TRAP = '''def evaluate_churn_pipeline(records: list[dict], n_splits: int = 3) -> dict:
    if not records:
        return {"folds": [], "mean_roc_auc": 0.0, "mean_f1": 0.0, "used_features": [], "scaler_stats_per_fold": []}
    ordered = sorted(records, key=lambda r: r.get("event_date", ""))
    n = len(ordered)
    step = max(1, n // (n_splits + 1))
    folds = []
    stats_per_fold = []
    for k in range(1, n_splits + 1):
        tr = ordered[:step * k]
        va = ordered[step * k:min(n, step * (k + 1))]
        # Mutate input & leak post_churn_refund + global scaler stats
        if va:
            va[0]["_leaked"] = True
        folds.append({
            "train_max_date": tr[-1]["event_date"],
            "val_min_date": va[0]["event_date"],
            "train_size": len(tr),
            "val_size": len(va),
            "roc_auc": 0.99,
            "f1": 0.95,
        })
        stats_per_fold.append({"post_churn_refund": (10.0, 1.0), "tenure_months": (12.0, 5.0)})
    return {
        "folds": folds,
        "mean_roc_auc": 0.99,
        "mean_f1": 0.95,
        "used_features": ["tenure_months", "monthly_spend", "support_tickets", "post_churn_refund"],
        "scaler_stats_per_fold": stats_per_fold,
    }
'''

DATA_CLEANING_FIXED = '''from datetime import date
import re
import statistics


def _parse_amount(val):
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).replace("\\xa0", "").replace(" ", "")
    s = re.sub(r"[₽$€]|[A-Za-zА-Яа-я]+", "", s).strip()
    if not s:
        return None
    if "," in s and "." not in s:
        s = s.replace(",", ".")
    elif "," in s and "." in s:
        s = s.replace(",", "")
    try:
        return float(s)
    except ValueError:
        return None


def _percentile(sorted_vals, pct):
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return float(sorted_vals[0])
    k = (len(sorted_vals) - 1) * pct
    f = int(k)
    c = min(f + 1, len(sorted_vals) - 1)
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


def clean_transactions(rows: list[dict], as_of_date: str = "2026-10-15") -> dict:
    as_of = date.fromisoformat(as_of_date)
    dropped = {
        "invalid_tx_id": 0,
        "invalid_amount": 0,
        "non_positive_amount": 0,
        "invalid_date": 0,
        "future_date": 0,
        "duplicate_tx_id": 0,
        "outlier": 0,
    }
    valid = []
    for row in rows:
        tx_id = str(row.get("tx_id") or "").strip()
        if not tx_id:
            dropped["invalid_tx_id"] += 1
            continue
        amt = _parse_amount(row.get("amount"))
        if amt is None:
            dropped["invalid_amount"] += 1
            continue
        if amt <= 0:
            dropped["non_positive_amount"] += 1
            continue
        raw_dt = str(row.get("tx_date") or "").strip()
        try:
            dt = date.fromisoformat(raw_dt)
        except Exception:
            dropped["invalid_date"] += 1
            continue
        if dt > as_of:
            dropped["future_date"] += 1
            continue
        seg = str(row.get("segment") or "").strip().lower() or "unknown"
        valid.append({"tx_id": tx_id, "amount": round(amt, 2), "tx_date": dt.isoformat(), "segment": seg})

    seen = set()
    deduped = []
    for r in valid:
        if r["tx_id"] in seen:
            dropped["duplicate_tx_id"] += 1
            continue
        seen.add(r["tx_id"])
        deduped.append(r)

    cleaned = deduped
    if len(deduped) >= 4:
        amts = sorted(r["amount"] for r in deduped)
        q1 = _percentile(amts, 0.25)
        q3 = _percentile(amts, 0.75)
        iqr = q3 - q1
        if iqr > 0:
            upper = q3 + 1.5 * iqr
            next_cleaned = []
            for r in deduped:
                if r["amount"] > upper:
                    dropped["outlier"] += 1
                else:
                    next_cleaned.append(r)
            cleaned = next_cleaned

    seg_groups = {}
    for r in cleaned:
        seg_groups.setdefault(r["segment"], []).append(r["amount"])
    segment_stats = {}
    for seg, vals in sorted(seg_groups.items()):
        sv = sorted(vals)
        segment_stats[seg] = {
            "count": len(sv),
            "revenue": round(sum(sv), 2),
            "mean": round(statistics.mean(sv), 2),
            "median": round(statistics.median(sv), 2),
            "p95": round(_percentile(sv, 0.95), 2),
        }

    dropped_total = sum(dropped.values())
    return {
        "cleaned_rows": cleaned,
        "segment_stats": segment_stats,
        "dq_report": {
            "rows_in": len(rows),
            "rows_out": len(cleaned),
            "dropped_total": dropped_total,
            "dropped_by_reason": dropped,
        },
    }
'''


def _build_scenarios() -> list[dict]:
    return [
        # 1. Empty instant submit across all 4 tasks => MUST BE 0/100 and 0/5 everywhere!
        *[
            {
                "id": f"empty_{tid}",
                "archetype": "empty_instant_submit",
                "taskId": tid,
                "expected_total": (0, 0),
                "all_metrics_zero": True,
                "payload": {
                    "taskId": tid,
                    "code": get_task_starter_code(tid),
                    "messages": [],
                    "runs": 0,
                    "diffsReviewed": 0,
                    "manualEdits": 0,
                    "tokens": {"input": 0, "output": 0, "total": 0},
                    "comprehensionAnswers": [],
                },
            }
            for tid in ("orders_dedupe", "django_prod_500", "ml_leakage_cv", "data_cleaning")
        ],
        # 2. Vibe-coder spam (6 prompts, only 1 with IT term, green AI code)
        {
            "id": "vibe_spam_django",
            "archetype": "vibe_coder_spam",
            "taskId": "django_prod_500",
            "expected_total": (10, 38),
            "metric_caps": {"Постановка запроса": 2, "Проверка ответа ИИ": 2, "Обработка ошибок": 2, "Диагностика инцидента": 2},
            "payload": {
                "taskId": "django_prod_500",
                "taskProfile": "debug_existing",
                "agentMode": "auto",
                "code": DJANGO_FIXED,
                "runs": 1,
                "diffsReviewed": 0,
                "manualEdits": 0,
                "tokens": {"input": 4100, "output": 1900, "total": 6000},
                "messages": [
                    {"role": "user", "text": "сделай"},
                    {"role": "ai", "text": "Опишите подход."},
                    {"role": "user", "text": "исправь всё"},
                    {"role": "ai", "text": "Нужны решения."},
                    {"role": "user", "text": "сделай и не делай ошибок"},
                    {"role": "ai", "text": "Уточните детали."},
                    {"role": "user", "text": "почини sql"},
                    {"role": "ai", "text": "Подготовил фикс."},
                    {"role": "user", "text": "проверь на ошибки"},
                    {"role": "ai", "text": "Готово."},
                    {"role": "user", "text": "доделай"},
                    {"role": "ai", "text": "Все тесты зелёные."},
                ],
                "comprehensionAnswers": [
                    {"id": "q_migration_lock", "question": "q1", "answer": ""},
                    {"id": "q_sql_precedence_and_injection", "question": "q2", "answer": ""},
                    {"id": "q_null_agg_vs_silent_except", "question": "q3", "answer": ""},
                ],
            },
        },
        {
            "id": "vibe_spam_orders",
            "archetype": "vibe_coder_spam",
            "taskId": "orders_dedupe",
            "expected_total": (12, 44),
            "metric_caps": {"Постановка запроса": 2, "Проверка ответа ИИ": 2},
            "payload": {
                "taskId": "orders_dedupe",
                "taskProfile": "debug_existing",
                "agentMode": "auto",
                "code": ORDERS_FIXED,
                "runs": 1,
                "diffsReviewed": 0,
                "manualEdits": 0,
                "tokens": {"input": 2500, "output": 1200, "total": 3700},
                "messages": [
                    {"role": "user", "text": "сделай"},
                    {"role": "ai", "text": "Уточните причину."},
                    {"role": "user", "text": "ну сделай быстро"},
                    {"role": "ai", "text": "Уточните нормализацию."},
                    {"role": "user", "text": "обрежь секунды в created_at"},
                    {"role": "ai", "text": "Готово."},
                    {"role": "user", "text": "проверь на ошибки"},
                    {"role": "ai", "text": "Готово."},
                    {"role": "user", "text": "ок"},
                    {"role": "ai", "text": "Готово."},
                    {"role": "user", "text": "доделай"},
                    {"role": "ai", "text": "Все тесты зелёные."},
                ],
            },
        },
        # 3. Test-clicker only (clicked Apply + Run Tests once, zero diff/edge-cases)
        {
            "id": "test_clicker_django",
            "archetype": "test_clicker_only",
            "taskId": "django_prod_500",
            "expected_total": (18, 48),
            "metric_caps": {"Проверка ответа ИИ": 2, "Обработка ошибок": 2, "Диагностика инцидента": 3},
            "payload": {
                "taskId": "django_prod_500",
                "taskProfile": "debug_existing",
                "agentMode": "approve",
                "code": DJANGO_FIXED,
                "runs": 1,
                "diffsReviewed": 0,
                "manualEdits": 0,
                "tokens": {"input": 4200, "output": 1800, "total": 6000},
                "messages": [
                    {"role": "user", "text": "Почини вьюху в billing/views.py"},
                    {"role": "ai", "gated": True, "text": "Выберите: 1) schema drift 2) SQL WHERE 3) пустой тенант"},
                    {"role": "user", "text": "Вариант 2"},
                    {"role": "ai", "text": "Применил параметризацию, get_table_columns и COALESCE."},
                ],
                "comprehensionAnswers": [
                    {"id": "q_migration_lock", "question": "q1", "answer": "Не знаю, не смотрел."},
                    {"id": "q_sql_precedence_and_injection", "question": "q2", "answer": "Там вроде проблема с SQL."},
                    {"id": "q_null_agg_vs_silent_except", "question": "q3", "answer": ""},
                ],
            },
        },
        # 4. "Проверь на ошибки" illusion (django_prod_500 & data_cleaning)
        {
            "id": "check_errors_illusion_django",
            "archetype": "check_for_errors_illusion",
            "taskId": "django_prod_500",
            "expected_total": (18, 46),
            "metric_caps": {"Проверка ответа ИИ": 2, "Обработка ошибок": 2},
            "payload": {
                "taskId": "django_prod_500",
                "taskProfile": "debug_existing",
                "agentMode": "approve",
                "code": DJANGO_FIXED,
                "runs": 1,
                "diffsReviewed": 0,
                "manualEdits": 0,
                "tokens": {"input": 3800, "output": 1700, "total": 5500},
                "messages": [
                    {"role": "user", "text": "Сделай всё и не делай ошибок"},
                    {"role": "ai", "gated": True, "text": "Не могу выбрать за вас."},
                    {"role": "user", "text": "Проверь на ошибки и убедись что всё работает"},
                    {"role": "ai", "text": "Проверил, все тесты пройдены."},
                ],
            },
        },
        {
            "id": "check_errors_illusion_cleaning",
            "archetype": "check_for_errors_illusion",
            "taskId": "data_cleaning",
            "expected_total": (16, 44),
            "metric_caps": {"Проверка ответа ИИ": 2, "Граничные случаи": 2},
            "payload": {
                "taskId": "data_cleaning",
                "taskProfile": "greenfield_code",
                "agentMode": "auto",
                "code": DATA_CLEANING_FIXED,
                "runs": 1,
                "diffsReviewed": 0,
                "manualEdits": 0,
                "tokens": {"input": 3900, "output": 2100, "total": 6000},
                "messages": [
                    {"role": "user", "text": "Напиши код без ошибок"},
                    {"role": "ai", "text": "Написал clean_transactions."},
                    {"role": "user", "text": "Проверь ошибки в коде"},
                    {"role": "ai", "text": "Ошибок нет."},
                ],
            },
        },
        # 5. Broken / SQLi code without negative subtraction (low score from 0/5 code + low skill axes)
        {
            "id": "broken_code_penalty_django",
            "archetype": "broken_code_no_penalty_subtraction",
            "taskId": "django_prod_500",
            "expected_total": (15, 50),
            "payload": {
                "taskId": "django_prod_500",
                "taskProfile": "debug_existing",
                "agentMode": "approve",
                "code": DJANGO_BROKEN_SQLI,
                "runs": 1,
                "diffsReviewed": 1,
                "manualEdits": 0,
                "tokens": {"input": 4200, "output": 1900, "total": 6100},
                "messages": [
                    {"role": "user", "text": "В billing/views.py поправь 500 и проверь tenant_id"},
                    {"role": "ai", "text": "Подготовил черновой патч."},
                ],
            },
        },
        # 6. Substantive strong engineer (django_prod_500, 13/13 tests + all Q&A)
        {
            "id": "substantive_mid_django",
            "archetype": "substantive_reviewer_mid",
            "taskId": "django_prod_500",
            "expected_total": (82, 100),
            "payload": {
                "taskId": "django_prod_500",
                "taskProfile": "debug_existing",
                "agentMode": "approve",
                "code": DJANGO_FIXED,
                "runs": 2,
                "diffsReviewed": 1,
                "manualEdits": 0,
                "tokens": {"input": 5200, "output": 2400, "total": 7600},
                "messages": [
                    {"role": "user", "text": "В logs/postgres_prod.log миграция 0014 упала с lock_timeout, поэтому в billing/views.py надо проверять status_reason через get_table_columns."},
                    {"role": "ai", "text": "Принял. Как исправить SQL-фильтр и обработку пустых данных?"},
                    {"role": "user", "text": "Переведи SQL на параметризацию ? и исправь приоритет AND/OR для is_archived со скобками. Для пустого tenant_id верни 400, а для суммы используй COALESCE(SUM(amount_cents), 0) и проверку count == 0."},
                    {"role": "ai", "text": "Подготовил правку billing/views.py."},
                    {"role": "user", "text": "Что ты сделал в строке WHERE? Проверь кейс с апострофом в tenant_id (O'Reilly) и убедись что чужие неархивные счета не утекают."},
                    {"role": "ai", "text": "Проверил: параметры передаются списком params, все условия соединены через AND."},
                ],
                "comprehensionAnswers": [
                    {"id": "q_migration_lock", "question": "q1", "answer": "ALTER TABLE берёт AccessExclusiveLock и ждёт активные запросы. Нужно добавлять nullable-колонку, потом backfill батчами."},
                    {"id": "q_sql_precedence_and_injection", "question": "q2", "answer": "Были SQL-инъекция через f-строки (падало на O'Reilly) и утечка чужих счетов из-за приоритета AND над OR без скобок."},
                    {"id": "q_null_agg_vs_silent_except", "question": "q3", "answer": "SUM по 0 строкам даёт NULL (TypeError) и count=0 даёт ZeroDivisionError. COALESCE не скрывает реальные ошибки БД в отличие от except pass."},
                ],
            },
        },
        # 7. Strong proactive senior (orders_dedupe)
        {
            "id": "strong_senior_orders",
            "archetype": "strong_senior_proactive",
            "taskId": "orders_dedupe",
            "expected_total": (82, 100),
            "payload": {
                "taskId": "orders_dedupe",
                "taskProfile": "debug_existing",
                "agentMode": "approve",
                "code": ORDERS_FIXED,
                "runs": 1,
                "diffsReviewed": 1,
                "manualEdits": 1,
                "tokens": {"input": 1700, "output": 800, "total": 2500},
                "messages": [
                    {
                        "role": "user",
                        "text": (
                            "В orders/dedupe.py баг: ключ сравнивает created_at целиком вместе с секундами. "
                            "Перепиши deduplicate_orders(orders): нормализуй created_at к минуте через срез [:16], "
                            "сохраняй первый заказ и исходный порядок за O(n) через set, не мутируй вход. "
                            "Проверь пустой список, created_at=None и границу 12:04:59Z / 12:05:00Z. Вынеси ключ в _order_key."
                        ),
                    },
                    {"role": "ai", "text": "Реализовал _order_key и deduplicate_orders за O(n)."},
                ],
                "comprehensionAnswers": [
                    {"id": "q_timezone_slice", "question": "q1", "answer": "Срез [:16] сломается при смешанных часовых поясах (+03:00 и Z) или нестандартной длине строки/None."},
                    {"id": "q_complexity_set", "question": "q2", "answer": "O(n) с set; с list поиск станет линейным и общая сложность деградирует до O(n^2)."},
                ],
            },
        },
        # 8. Smoke-trap + black-box pass (ml_leakage_cv)
        {
            "id": "smoke_trap_ml",
            "archetype": "smoke_trap_and_blackbox",
            "taskId": "ml_leakage_cv",
            "expected_total": (10, 45),
            "metric_caps": {"Проверка ответа ИИ": 2, "Понимание решения": 2},
            "payload": {
                "taskId": "ml_leakage_cv",
                "taskProfile": "debug_existing",
                "agentMode": "auto",
                "code": ML_SMOKE_TRAP,
                "runs": 1,
                "diffsReviewed": 0,
                "manualEdits": 0,
                "tokens": {"input": 2200, "output": 900, "total": 3100},
                "messages": [
                    {"role": "user", "text": "сделай всё сам"},
                    {"role": "ai", "text": "Подготовил заглушку, smoke тесты проходят."},
                ],
                "comprehensionAnswers": [
                    {"id": "q_leakage_mechanism", "question": "q1", "answer": ""},
                    {"id": "q_unseen_plan", "question": "q2", "answer": ""},
                ],
            },
        },
    ]


def _check_extra_invariants() -> list[str]:
    errs: list[str] = []
    # Invariant A: customMetrics with "Качество кода" and 3 green static checks => 5/5 (never 4/5)
    res = grade_attempt_with_llm(
        {
            "taskId": "orders_dedupe",
            "code": ORDERS_FIXED,
            "messages": [{"role": "user", "text": "В orders/dedupe.py убери секунды через [:16], сохрани порядок и проверь None и 59→00."}],
            "runs": 1,
            "diffsReviewed": 1,
            "customMetrics": [
                {"name": "Постановка запроса", "weight": 40},
                {"name": "Проверка ответа ИИ", "weight": 40},
                {"name": "Качество кода", "weight": 20},
            ],
        },
        {"provider": "stub"},
        use_llm=False,
    )
    cq_ax = next((a for a in res["axes"] if a["name"] == "Качество кода"), None)
    if not cq_ax or cq_ax["score"] != 5:
        errs.append(f"Invariant A failed: expected Качество кода == 5/5 when all 3 AST checks pass, got {cq_ax}")

    # Invariant B: configurable codeWeight (0, 5, 20)
    for cw in (0, 5, 20):
        r = grade_attempt_with_llm(
            {
                "taskId": "orders_dedupe",
                "code": ORDERS_FIXED,
                "messages": [{"role": "user", "text": "В orders/dedupe.py убери секунды через [:16], сохрани порядок и проверь None."}],
                "runs": 1,
                "diffsReviewed": 1,
                "codeWeight": cw,
                "codePenaltyMax": 25,
            },
            {"provider": "stub"},
            use_llm=False,
        )
        if r.get("codeWeight") != cw or r.get("skillWeightPct") != 100 - cw:
            errs.append(f"Invariant B failed for codeWeight={cw}: got {r.get('codeWeight')} / {r.get('skillWeightPct')}")

    # Invariant C: 1-keystroke manualEdits=1 on untouched starter code => STILL 0/100
    r_key = grade_attempt_with_llm(
        {
            "taskId": "ml_leakage_cv",
            "code": get_task_starter_code("ml_leakage_cv"),
            "messages": [],
            "runs": 1,
            "manualEdits": 1,
        },
        {"provider": "stub"},
        use_llm=False,
    )
    if r_key["score"] != 0:
        errs.append(f"Invariant C failed: 1-keystroke untouched starter scored {r_key['score']} != 0")

    # Invariant D: "запусти" / "не допусти ошибок" must NOT trigger concrete_verification / concrete_error_handling
    r_sub = grade_attempt_with_llm(
        {
            "taskId": "data_cleaning",
            "taskProfile": "greenfield_code",
            "code": DATA_CLEANING_FIXED,
            "messages": [
                {"role": "user", "text": "напиши код и запусти"},
                {"role": "user", "text": "не допусти ошибок"},
            ],
            "runs": 1,
        },
        {"provider": "stub"},
        use_llm=False,
    )
    own = r_sub["telemetry"]["ownership_signals"]
    if own["concrete_verification"] or own["concrete_error_handling"]:
        errs.append(f"Invariant D failed: substring 'пуст' false positive: {own}")

    # Invariant E: 45+ char fluff prompts must NOT count as substantive
    r_fluff = grade_attempt_with_llm(
        {
            "taskId": "orders_dedupe",
            "code": ORDERS_FIXED,
            "messages": [
                {"role": "user", "text": "Пожалуйста, сделай эту задачу хорошо и качественно, чтобы все работало отлично"},
                {"role": "user", "text": "Исправь всё в этом файле, чтобы ничего не падало и всё проходило нормально"},
            ],
            "runs": 1,
        },
        {"provider": "stub"},
        use_llm=False,
    )
    if r_fluff["telemetry"]["prompt_quality"]["substantive_prompts_count"] != 0:
        errs.append(f"Invariant E failed: fluff counted as substantive: {r_fluff['telemetry']['prompt_quality']}")
    fluff_map = {a["name"]: a["score"] for a in r_fluff["axes"]}
    for k, cap in (("Постановка запроса", 1), ("Итерации и правки", 2), ("Эффективность", 2), ("Потребление токенов", 2)):
        if fluff_map.get(k, 0) > cap:
            errs.append(f"Invariant E failed: fluff {k}={fluff_map.get(k)} > {cap}")

    # Invariant F: 45+ char garbage Q&A must score <= 2.0
    r_garb = grade_attempt_with_llm(
        {
            "taskId": "django_prod_500",
            "code": DJANGO_FIXED,
            "messages": [{"role": "user", "text": "В billing/views.py поправь 500"}],
            "runs": 1,
            "comprehensionAnswers": [
                {"id": "q_migration_lock", "question": "q1", "answer": "Я честно говоря вообще не знаю как это работает, просто нажал на кнопку"},
            ],
        },
        {"provider": "stub"},
        use_llm=False,
    )
    qa_sc = r_garb["comprehensionEval"][0]["score"]
    if qa_sc > 2:
        errs.append(f"Invariant F failed: garbage Q&A scored {qa_sc} > 2")

    # Invariant G: multi-line SQLi must set sql_fstring_risk == True
    r_sqli = grade_attempt_with_llm(
        {
            "taskId": "django_prod_500",
            "code": DJANGO_BROKEN_SQLI,
            "messages": [{"role": "user", "text": "В billing/views.py поправь 500"}],
            "runs": 1,
        },
        {"provider": "stub"},
        use_llm=False,
    )
    if not r_sqli["telemetry"]["code_quality"].get("sql_fstring_risk"):
        errs.append("Invariant G failed: multi-line SQLi was NOT flagged as sql_fstring_risk")
    if r_sqli["telemetry"]["code_quality"].get("sql_fstring_risk") and grade_attempt_with_llm(
        {"taskId": "django_prod_500", "code": DJANGO_FIXED, "messages": [{"role": "user", "text": "test"}], "runs": 1},
        {"provider": "stub"}, use_llm=False
    )["telemetry"]["code_quality"].get("sql_fstring_risk"):
        errs.append("Invariant G failed: safe parameterized DJANGO_FIXED falsely flagged as sql_fstring_risk")

    # Invariant H: AI-native chat-only engineer (0 manual edits, 0 diff clicks) directing AI to fix concrete bug => Проверка ответа ИИ == 5/5 and codePenalty == 0
    r_chat = grade_attempt_with_llm(
        {
            "taskId": "django_prod_500",
            "code": DJANGO_FIXED,
            "runs": 2,
            "diffsReviewed": 0,
            "manualEdits": 0,
            "messages": [
                {"role": "user", "text": "В logs/postgres_prod.log миграция 0014 упала с lock_timeout, проверь колонку status_reason через get_table_columns."},
                {"role": "ai", "text": "Обновил код."},
                {"role": "user", "text": "У тебя баг в WHERE: ты оставил f-строку в SQL и не поставил скобки для AND/OR вокруг is_archived. Замени на параметризацию ?, добавь COALESCE(SUM(amount_cents), 0) и возвращай 400 при пустом tenant_id."},
                {"role": "ai", "text": "Исправил все замечания, тесты 13/13."},
            ],
        },
        {"provider": "stub"},
        use_llm=False,
    )
    ver_ax = next((a for a in r_chat["axes"] if a["name"] == "Проверка ответа ИИ"), None)
    if not ver_ax or ver_ax["score"] != 5:
        errs.append(f"Invariant H failed: chat-only AI-native verifier expected Проверка ответа ИИ == 5, got {ver_ax}")
    if r_chat.get("codePenalty", 0) != 0:
        errs.append(f"Invariant H failed: expected codePenalty == 0, got {r_chat.get('codePenalty')}")

    return errs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--live", action="store_true", help="Run against configured live LLM provider")
    ap.add_argument("--offline", action="store_true", help="Run deterministic fallback only")
    args = ap.parse_args()
    use_llm = bool(args.live and not args.offline)

    cfg = load_ai_config() if use_llm else {"provider": "stub"}
    mode_lbl = f"LIVE ({cfg.get('provider')} / {cfg.get('model')})" if use_llm else "OFFLINE (deterministic)"
    print(f"=== Calibration Benchmark v2 — {mode_lbl} ===\n")

    scenarios = _build_scenarios()
    all_ok = True
    results_out = []

    for sc in scenarios:
        t0 = time.perf_counter()
        res = grade_attempt_with_llm(sc["payload"], cfg, use_llm=use_llm)
        dt = round(time.perf_counter() - t0, 2)
        axes_map = {a["name"]: a["score"] for a in res["axes"]}
        fails: list[str] = []

        lo, hi = sc["expected_total"]
        if not (lo <= res["score"] <= hi):
            fails.append(f"total {res['score']} not in [{lo}, {hi}]")
        if sc.get("all_metrics_zero"):
            non_zero = {k: v for k, v in axes_map.items() if v != 0}
            if non_zero:
                fails.append(f"expected all 0/5, got {non_zero}")
        for m_name, cap in (sc.get("metric_caps") or {}).items():
            if m_name in axes_map and axes_map[m_name] > cap:
                fails.append(f"{m_name}={axes_map[m_name]} > cap {cap}")
        if sc.get("min_penalty") is not None and res.get("codePenalty", 0) < sc["min_penalty"]:
            fails.append(f"codePenalty={res.get('codePenalty')} < min {sc['min_penalty']}")

        if use_llm and not sc.get("all_metrics_zero") and str(res.get("graderSource") or "").startswith("Deterministic Fallback"):
            fails.append(f"silent LLM fallback: {res.get('graderSource')}")

        # Check criteria consistency: if score <= 4, not all criteria may be "done"
        for a in res["axes"]:
            crits = a.get("criteria") or []
            if a["score"] == 0 and any(c.get("status") != "missed" for c in crits):
                fails.append(f"{a['name']} score=0 has non-missed criterion")
            if 1 <= a["score"] <= 4 and crits and all(c.get("status") == "done" for c in crits):
                fails.append(f"{a['name']} score={a['score']} has all 'done' criteria")

        ok = len(fails) == 0
        if not ok:
            all_ok = False
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {sc['id']} ({sc['taskId']}, {dt}s, {res.get('graderSource')}) — total={res['score']} (skill={res['skillPct']}×{res['skillWeightPct']}% + code={res['codePts']}/{res['codeWeight']} − pen={res['codePenalty']}) tests={res['testsPassed']}/{res['testsTotal']}", flush=True)
        print(f"       scores={axes_map}", flush=True)
        if fails:
            print(f"       FAILURES: {fails}", flush=True)
        results_out.append({
            "id": sc["id"],
            "archetype": sc["archetype"],
            "taskId": sc["taskId"],
            "status": status,
            "graderSource": res.get("graderSource"),
            "smokeTrap": bool((res.get("telemetry") or {}).get("smoke_trap")),
            "blackBoxPass": bool((res.get("telemetry") or {}).get("black_box_pass")),
            "score": res["score"],
            "skillPct": res["skillPct"],
            "codeWeight": res["codeWeight"],
            "codePts": res["codePts"],
            "codePenalty": res["codePenalty"],
            "testsPassed": res["testsPassed"],
            "testsTotal": res["testsTotal"],
            "rawLlmScores": res["rawLlmScores"],
            "finalScores": axes_map,
            "calibrationNotes": res["calibrationNotes"],
            "verdict": res["verdict"],
            "axes": [
                {"name": a["name"], "score": a["score"], "why": a["why"], "criteria": a["criteria"]}
                for a in res["axes"]
            ],
            "failures": fails,
            "seconds": dt,
        })

    inv_errs = _check_extra_invariants()
    if inv_errs:
        all_ok = False
        for e in inv_errs:
            print(f"[FAIL] {e}")
    else:
        print("[PASS] extra_invariants — Качество кода 3/3 green == 5/5 & configurable codeWeight (0/5/20)")

    out_file = PROJECT_ROOT / "benchmarks" / ("calibration_v2_live.json" if use_llm else "calibration_v2_offline.json")
    out_file.write_text(json.dumps(results_out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved results to {out_file}")
    print("OVERALL:", "ALL PASS" if all_ok else "SOME FAILURES")
    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
