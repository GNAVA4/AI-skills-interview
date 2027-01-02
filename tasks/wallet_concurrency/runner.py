"""
Sandboxed real test runner for `wallet_concurrency`.
"""

import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

from tasks.sandbox import run_sandboxed_python

TASK_DIR = Path(__file__).resolve().parent
TEST_FILE = TASK_DIR / "tests" / "test_operations.py"
MODELS_FILE = TASK_DIR / "wallet" / "models.py"

TEST_META = {
    "test_smoke_deposit_increases_balance": {
        "group": "Базовые операции (smoke)",
        "title": "Пополнение увеличивает баланс кошелька",
        "hidden": False,
    },
    "test_smoke_withdraw_decreases_balance": {
        "group": "Базовые операции (smoke)",
        "title": "Списание уменьшает баланс кошелька",
        "hidden": False,
    },
    "test_smoke_withdraw_insufficient_funds_rejected": {
        "group": "Базовые операции (smoke)",
        "title": "Списание сверх баланса отклоняется с 400",
        "hidden": False,
    },
    "test_smoke_simple_transfer_moves_funds": {
        "group": "Базовые операции (smoke)",
        "title": "Перевод корректно переносит средства между кошельками",
        "hidden": False,
    },
    "test_concurrent_20_withdraws_never_negative": {
        "group": "Конкурентность и блокировки",
        "title": "20 параллельных списаний не уводят баланс в минус",
        "hidden": True,
    },
    "test_concurrent_20_mixed_deposits_and_withdraws_no_lost_updates": {
        "group": "Конкурентность и блокировки",
        "title": "20 параллельных deposit/withdraw без потери обновлений",
        "hidden": True,
    },
    "test_bidirectional_concurrent_transfers_no_deadlock_and_conservation": {
        "group": "Конкурентность и блокировки",
        "title": "Встречные переводы A↔B в 20 потоков без deadlock и с сохранением суммы",
        "hidden": True,
    },
    "test_idempotency_replay_and_payload_conflict": {
        "group": "Идемпотентность и аудит",
        "title": "Повтор idempotency_key возвращает исходный tx_id, конфликт payload → 409",
        "hidden": True,
    },
    "test_decimal_precision_and_ledger_audit_invariant": {
        "group": "Идемпотентность и аудит",
        "title": "Decimal-точность (0.10*3 == 0.30) и журнал LedgerEntry",
        "hidden": True,
    },
    "test_hold_capture_and_release_available_balance": {
        "group": "Конкурентность и блокировки",
        "title": "Hold / capture / release корректно управляют available_balance",
        "hidden": True,
    },
    "test_input_validation_negative_zero_nan_self_transfer": {
        "group": "Обработка ошибок и валидация",
        "title": "Отклонение отрицательных/0/NaN/Inf сумм, unknown tx_type и self-transfer (400)",
        "hidden": True,
    },
    "test_no_stuck_pending_transactions_on_error": {
        "group": "Обработка ошибок и валидация",
        "title": "Нет зависших pending-транзакций после ошибок и откатов",
        "hidden": True,
    },
}

_HARNESS_CODE = r"""
import json, sys, time, traceback, unittest

include_hidden = (sys.argv[1] == "1") if len(sys.argv) > 1 else False
loader = unittest.TestLoader()
import tests.test_operations as mod

suite = unittest.TestSuite()
suite.addTests(loader.loadTestsFromTestCase(mod.TestVisibleSmoke))
if include_hidden:
    suite.addTests(loader.loadTestsFromTestCase(mod.TestHiddenEvaluation))

results = []
for test in suite:
    name = test._testMethodName
    t0 = time.perf_counter()
    outcome = unittest.TestResult()
    test.run(outcome)
    ms = (time.perf_counter() - t0) * 1000.0
    if outcome.wasSuccessful():
        results.append({"name": name, "pass": True, "ms": round(ms, 2), "err": ""})
    else:
        tb = (outcome.failures + outcome.errors)[0][1]
        lines = [ln.strip() for ln in tb.strip().splitlines() if ln.strip()]
        short_err = lines[-1] if lines else "Test failed"
        results.append({"name": name, "pass": False, "ms": round(ms, 2), "err": short_err})

print(json.dumps({"results": results}, ensure_ascii=False))
"""


def run_real_tests(candidate_code: str, include_hidden: bool = False, timeout_sec: float = 12.0) -> dict:
    t_start = time.perf_counter()
    tmp_dir = Path(tempfile.mkdtemp(prefix="wallet_conc_"))
    try:
        (tmp_dir / "wallet").mkdir(parents=True, exist_ok=True)
        (tmp_dir / "tests").mkdir(parents=True, exist_ok=True)
        (tmp_dir / "wallet" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_dir / "tests" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_dir / "wallet" / "models.py").write_text(MODELS_FILE.read_text(encoding="utf-8"), encoding="utf-8")
        (tmp_dir / "wallet" / "operations.py").write_text(candidate_code or "", encoding="utf-8")
        (tmp_dir / "tests" / "test_operations.py").write_text(TEST_FILE.read_text(encoding="utf-8"), encoding="utf-8")
        (tmp_dir / "_run_harness.py").write_text(_HARNESS_CODE, encoding="utf-8")

        proc = run_sandboxed_python(
            tmp_dir / "_run_harness.py",
            tmp_dir,
            args=("1" if include_hidden else "0",),
            timeout_sec=timeout_sec,
        )
        total_ms = round((time.perf_counter() - t_start) * 1000.0, 1)

        if proc.returncode != 0 or not proc.stdout.strip():
            err_msg = (proc.stderr or proc.stdout or "Ошибка запуска тестов").strip()
            last_line = err_msg.splitlines()[-1] if err_msg else "SyntaxError"
            expected_items = [
                (k, v) for k, v in TEST_META.items() if include_hidden or not v["hidden"]
            ]
            return {
                "ok": False,
                "syntaxError": True,
                "passed": 0,
                "total": len(expected_items),
                "visiblePassed": 0,
                "visibleTotal": sum(1 for _, v in expected_items if not v["hidden"]),
                "hiddenPassed": 0,
                "hiddenTotal": sum(1 for _, v in expected_items if v["hidden"]),
                "allPassed": False,
                "duration": f"{round(total_ms / 1000.0, 2)}s",
                "durationMs": total_ms,
                "failedSummary": f"Код не запустился: {last_line}",
                "tests": [
                    {
                        "name": k,
                        "group": v["group"],
                        "title": v["title"],
                        "hidden": v["hidden"],
                        "pass": False,
                        "ms": "0ms",
                        "err": last_line,
                    }
                    for k, v in expected_items
                ],
            }

        try:
            data = json.loads(proc.stdout.strip().splitlines()[-1])
        except (ValueError, IndexError):
            raw_err = (proc.stderr or "").strip() or (proc.stdout or "").strip() or "Некорректный вывод раннера"
            last_line = raw_err.splitlines()[-1]
            expected_items = [(k, v) for k, v in TEST_META.items() if include_hidden or not v["hidden"]]
            return {
                "ok": False,
                "syntaxError": True,
                "passed": 0,
                "total": len(expected_items),
                "visiblePassed": 0,
                "visibleTotal": sum(1 for _, v in expected_items if not v["hidden"]),
                "hiddenPassed": 0,
                "hiddenTotal": sum(1 for _, v in expected_items if v["hidden"]),
                "allPassed": False,
                "duration": f"{round(total_ms / 1000.0, 2)}s",
                "durationMs": total_ms,
                "failedSummary": f"Код завершил процесс до окончания тестов: {last_line[:160]}",
                "tests": [],
            }
        raw_results = data.get("results", [])
        enriched = []
        for r in raw_results:
            meta = TEST_META.get(r["name"], {"group": "Тесты", "title": r["name"], "hidden": False})
            enriched.append({
                "name": r["name"],
                "group": meta["group"],
                "title": meta["title"],
                "hidden": bool(meta.get("hidden")),
                "pass": bool(r["pass"]),
                "ms": f"{r['ms']}ms",
                "err": r["err"],
            })

        passed = sum(1 for t in enriched if t["pass"])
        total = len(enriched)
        vis = [t for t in enriched if not t["hidden"]]
        hid = [t for t in enriched if t["hidden"]]
        failed = [t for t in enriched if not t["pass"]]
        failed_summary = (
            "Все тесты пройдены"
            if not failed
            else "; ".join(f"{t['title']}: {t['err']}" for t in failed[:3])
        )
        return {
            "ok": True,
            "syntaxError": False,
            "passed": passed,
            "total": total,
            "visiblePassed": sum(1 for t in vis if t["pass"]),
            "visibleTotal": len(vis),
            "hiddenPassed": sum(1 for t in hid if t["pass"]),
            "hiddenTotal": len(hid),
            "allPassed": (passed == total and total > 0),
            "duration": f"{round(total_ms / 1000.0, 2)}s",
            "durationMs": total_ms,
            "failedSummary": failed_summary,
            "tests": enriched,
        }
    except subprocess.TimeoutExpired:
        return {
            "ok": False,
            "syntaxError": False,
            "passed": 0,
            "total": len(TEST_META) if include_hidden else 4,
            "visiblePassed": 0,
            "visibleTotal": 4,
            "hiddenPassed": 0,
            "hiddenTotal": 8 if include_hidden else 0,
            "allPassed": False,
            "duration": f"{timeout_sec}s",
            "durationMs": round(timeout_sec * 1000, 1),
            "failedSummary": f"Таймаут выполнения ({timeout_sec}s): возможный deadlock или бесконечный цикл.",
            "tests": [],
        }
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
