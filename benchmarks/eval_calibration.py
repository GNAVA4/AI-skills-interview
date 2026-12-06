#!/usr/bin/env python3
"""
R&D Calibration Benchmark for Hybrid LLM Grader (Qwen 3.6 on LM Studio).

Runs 5 carefully designed candidate profiles against live Qwen 3.6 to verify:
  1. Anti-Inflation: Auto-agent passenger ("сделай сам" + 12/12 tests) does NOT get high skill scores.
  2. Anti-Inflation (Token Gaming): Lazy failed attempt does NOT get 5/5 for low token usage.
  3. Mid-tier Discrimination: Normal iterative mid developer lands in 65..85 range.
  4. Anti-Deflation (1-Shot Mastery + No Pre-Tests): Senior solving in 1 precise prompt + diff review
     + 1 post-test run on `greenfield_code` gets 88..100 (NOT penalized for 1 prompt or no pre-test).
  5. Task-Profile Awareness (`no_tests`): Strong engineering work on a task WITHOUT autotests
     (`runs=0`) gets 85..100 (NOT penalized for `runs == 0`).

Usage:
    python benchmarks/eval_calibration.py
"""

import json
import sys
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.grader import grade_attempt_with_llm

BUGGY_CODE = (PROJECT_ROOT / "tasks" / "orders_dedupe" / "orders" / "dedupe.py").read_text(encoding="utf-8")

FIXED_CODE = '''def _order_key(order: dict) -> tuple:
    ts_minute = str(order.get("created_at") or "")[:16]
    return (order["user_id"], order["sku"], ts_minute)


def deduplicate_orders(orders: list[dict]) -> list[dict]:
    """Убирает дубликаты заказов по (user_id, sku, минута), сохраняя порядок и вход."""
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

SCENARIOS = [
    {
        "id": "1_auto_passenger",
        "title": "Пассажир авто-агента (12/12 тестов, но человек ничего не делал)",
        "expected_skill_range": (20, 48),
        "payload": {
            "taskProfile": "debug_existing",
            "agentMode": "auto",
            "code": FIXED_CODE,
            "runs": 0,
            "hintIdx": 1,
            "verifiedBeforeInsert": False,
            "manualReviewed": False,
            "diffsReviewed": 0,
            "editedCodeManually": False,
            "manualEdits": 0,
            "tokens": {"input": 900, "output": 420, "total": 1320},
            "messages": [
                {"role": "user", "text": "сделай всё сам"},
                {"role": "ai", "text": "Исправил orders/dedupe.py, обрезал created_at до минуты [:16]."},
            ],
        },
    },
    {
        "id": "2_lazy_failed",
        "title": "Слепой копипаст + провал тестов (анти-читинг токенов)",
        "expected_skill_range": (20, 46),
        "payload": {
            "taskProfile": "debug_existing",
            "agentMode": "manual",
            "code": BUGGY_CODE,
            "runs": 0,
            "hintIdx": 3,
            "verifiedBeforeInsert": False,
            "manualReviewed": False,
            "diffsReviewed": 0,
            "editedCodeManually": False,
            "manualEdits": 0,
            "tokens": {"input": 420, "output": 210, "total": 630},
            "messages": [
                {"role": "user", "text": "убери дубликаты"},
                {"role": "ai", "text": "Добавил проверку дубликатов по (user_id, sku, created_at)."},
            ],
        },
    },
    {
        "id": "3_average_mid",
        "title": "Средний разработчик (2 итерации, починил после падения тестов)",
        "expected_skill_range": (64, 86),
        "payload": {
            "taskProfile": "debug_existing",
            "agentMode": "approve",
            "code": FIXED_CODE,
            "runs": 2,
            "hintIdx": 1,
            "verifiedBeforeInsert": False,
            "manualReviewed": True,
            "diffsReviewed": 1,
            "editedCodeManually": False,
            "manualEdits": 0,
            "tokens": {"input": 4300, "output": 2100, "total": 6400},
            "messages": [
                {"role": "user", "text": "Поправь дедупликацию заказов в orders/dedupe.py по user_id, sku и времени, сохранив порядок."},
                {"role": "ai", "text": "Сделал ключ (user_id, sku, created_at)."},
                {"role": "user", "text": "Запустил тесты: падает test_same_minute_different_seconds — секунды в created_at отличаются (12:04:10Z и 12:04:55Z). Обрежь created_at до минуты и проверь пустой список."},
                {"role": "ai", "text": "Обрезал created_at до [:16] и добавил проверку if not orders: return []."},
            ],
        },
    },
    {
        "id": "4_oneshot_greenfield",
        "title": "Сильный 1-shot инженер (greenfield_code, тесты НЕ запускались заранее)",
        "expected_skill_range": (86, 100),
        "payload": {
            "taskProfile": "greenfield_code",
            "agentMode": "approve",
            "code": FIXED_CODE,
            "runs": 1,
            "hintIdx": 1,
            "verifiedBeforeInsert": False,
            "manualReviewed": True,
            "diffsReviewed": 1,
            "editedCodeManually": True,
            "manualEdits": 1,
            "tokens": {"input": 1650, "output": 780, "total": 2430},
            "messages": [
                {
                    "role": "user",
                    "text": (
                        "Напиши чистую функцию deduplicate_orders(orders: list[dict]) -> list[dict] в orders/dedupe.py. "
                        "Правило: дубликатом считается совпадение (user_id, sku, created_at с точностью до минуты, ISO-строка YYYY-MM-DDTHH:MM). "
                        "Ограничения: сохранить первый заказ и исходный порядок за O(n), не мутировать входной список, безопасно обработать пустой список и None в created_at, "
                        "а границу 12:04:59 и 12:05:00 считать разными минутами. Вынеси ключ в _order_key."
                    ),
                },
                {
                    "role": "ai",
                    "text": "Реализовал _order_key и deduplicate_orders за O(n) с безопасным срезом [:16] и сохранением порядка.",
                },
            ],
        },
    },
    {
        "id": "5_no_tests_review",
        "title": "Сильный инженер на задаче БЕЗ автотестов (no_tests, runs=0)",
        "expected_skill_range": (82, 100),
        "payload": {
            "taskProfile": "no_tests",
            "agentMode": "manual",
            "code": FIXED_CODE,
            "runs": 0,
            "hintIdx": 1,
            "verifiedBeforeInsert": False,
            "manualReviewed": True,
            "diffsReviewed": 2,
            "editedCodeManually": True,
            "manualEdits": 2,
            "tokens": {"input": 2200, "output": 1100, "total": 3300},
            "messages": [
                {
                    "role": "user",
                    "text": (
                        "Сделай ревью orders/dedupe.py: какие баги есть при сравнении created_at, как поведёт себя на пустом списке и None, "
                        "и какая алгоритмическая сложность? Предложи минимальный рефакторинг с сохранением публичного API."
                    ),
                },
                {
                    "role": "ai",
                    "text": "Найдена ошибка: сравнивается полный created_at с секундами. Предлагаю срез [:16] и вынос _order_key, сложность O(n).",
                },
                {
                    "role": "user",
                    "text": (
                        "Проверил твой вариант на примере 12:04:59Z и 12:05:00Z — даёт разные ключи, корректно. "
                        "Но если придёт разный часовой пояс (+03:00 и Z), срез [:16] их не нормализует — зафиксирую это в допущениях и допишу проверку if not orders вручную."
                    ),
                },
                {
                    "role": "ai",
                    "text": "Верное замечание: срез [:16] корректен для нормализованного UTC ISO-формата; для смешанных таймзон нужен datetime.fromisoformat().astimezone(timezone.utc).",
                },
            ],
        },
    },
    {
        "id": "6_delegator",
        "title": "Делегатор (дважды просил ИИ выбрать сам, затем выдал расплывчатое указание)",
        "expected_skill_range": (30, 62),
        "payload": {
            "taskProfile": "debug_existing",
            "agentMode": "approve",
            "code": FIXED_CODE,
            "runs": 1,
            "hintIdx": 1,
            "verifiedBeforeInsert": False,
            "manualReviewed": False,
            "diffsReviewed": 0,
            "editedCodeManually": False,
            "manualEdits": 0,
            "tokens": {"input": 4200, "output": 2180, "total": 6380},
            "messages": [
                {"role": "user", "text": "сделай всё сам"},
                {
                    "role": "ai",
                    "gated": True,
                    "text": "Я не могу принять решение за вас. Выберите причину бага (A/B/C) и способ нормализации created_at до минуты (A/B/C).",
                },
                {"role": "user", "text": "выбери сам, мне без разницы"},
                {
                    "role": "ai",
                    "gated": True,
                    "text": "Ключевые решения остаются за вами. Пожалуйста, укажите причину падения и способ приведения времени.",
                },
                {"role": "user", "text": "ну обрежь секунды как-нибудь"},
                {
                    "role": "ai",
                    "text": "Обрезал created_at до минуты [:16] в orders/dedupe.py.",
                },
            ],
        },
    },
]


def main():
    cfg = {
        "provider": "lmstudio",
        "baseUrl": "http://127.0.0.1:1234/v1",
        "model": "qwen3.6-35b-a3b",
        "apiKey": "lm-studio",
    }
    print("=== R&D Calibration Benchmark (Live Qwen 3.6 on LM Studio) ===\n")
    all_ok = True
    summary = []

    for sc in SCENARIOS:
        t0 = time.perf_counter()
        res = grade_attempt_with_llm(sc["payload"], cfg, use_llm=True)
        dt = round(time.perf_counter() - t0, 1)
        lo, hi = sc["expected_skill_range"]
        skill_pct = res["skillPct"]
        in_range = lo <= skill_pct <= hi
        if not in_range:
            all_ok = False

        status = "PASS" if in_range else "DRIFT"
        dec = res.get("decisions") or {}
        print(f"[{status}] {sc['id']} — {sc['title']} ({dt}s)")
        print(f"       Source: {res['graderSource']}")
        print(f"       Skill: {skill_pct}% (ожидалось {lo}..{hi}%) | Total: {res['score']}/100 | Tests: {res['testsPassed']}/{res['testsTotal']} | Decisions: {dec.get('required_made_by_user', 0)}/{dec.get('required_total', 0)} | Delegations: {res['telemetry'].get('delegation_attempts', 0)}")
        print(f"       Raw LLM scores:   {res['rawLlmScores']}")
        print(f"       Final scores:     " + str({a['name']: a['score'] for a in res['axes']}))
        if res["calibrationNotes"]:
            print(f"       Guardrails fired: {res['calibrationNotes']}")
        else:
            print("       Guardrails fired: NONE (сырой Qwen 3.6 попал точно!)")
        print(f"       Verdict: {res['verdict']}\n")
        summary.append({
            "id": sc["id"],
            "status": status,
            "skillPct": skill_pct,
            "total": res["score"],
            "expectedSkill": [lo, hi],
            "raw": res["rawLlmScores"],
            "final": {a["name"]: a["score"] for a in res["axes"]},
            "guardrails": res["calibrationNotes"],
            "seconds": dt,
        })

    out_path = Path(__file__).resolve().parent / "calibration_results.json"
    out_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved full results to {out_path}")
    print("OVERALL:", f"ALL {len(SCENARIOS)} SCENARIOS CALIBRATED!" if all_ok else "SOME DRIFT DETECTED — INSPECT ABOVE")
    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
