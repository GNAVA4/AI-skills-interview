"""
Sandboxed real test runner for `demand_forecast` («Прогноз спроса в Магнит Косметик»).
"""

import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

from tasks.sandbox import run_sandboxed_python

TASK_DIR = Path(__file__).resolve().parent
TEST_FILE = TASK_DIR / "tests" / "test_forecast.py"
FEATURES_FILE = TASK_DIR / "analytics" / "features.py"

TEST_META = {
    "test_smoke_contract_keys_and_horizon_length": {
        "group": "Контракт и горизонт (smoke)",
        "title": "Возвращает forecasts, validation, business_metric нужной длины",
        "hidden": False,
    },
    "test_smoke_non_negative_forecasts_and_valid_dates": {
        "group": "Контракт и горизонт (smoke)",
        "title": "Прогнозы и заказы >= 0, без NaN/Inf, валидные ISO-даты",
        "hidden": False,
    },
    "test_smoke_empty_input_handled_gracefully": {
        "group": "Контракт и горизонт (smoke)",
        "title": "Корректная обработка пустых таблиц на входе",
        "hidden": False,
    },
    "test_censored_demand_stockout_spiral_recovered": {
        "group": "Работа с данными и спросом",
        "title": "Восстановление истинного спроса при stockout (нет спирали недопрогноза)",
        "hidden": True,
    },
    "test_post_promo_hangover_eliminated": {
        "group": "Работа с данными и спросом",
        "title": "Устранение пост-промо перепрогноза (декомпозиция промо-всплеска)",
        "hidden": True,
    },
    "test_strict_temporal_walk_forward_validation_no_leakage": {
        "group": "Работа с данными и спросом",
        "title": "Строгая временная walk-forward валидация без утечки будущего",
        "hidden": True,
    },
    "test_asymmetric_business_metric_replaces_r2": {
        "group": "Работа с данными и спросом",
        "title": "Асимметричная бизнес-метрика (WAPE + штраф за дефицит/перезапас вместо R²)",
        "hidden": True,
    },
    "test_cold_start_new_sku_uses_category_hierarchy": {
        "group": "Граничные случаи и пополнение",
        "title": "Cold-start нового SKU через иерархический fallback по категории",
        "hidden": True,
    },
    "test_moq_rounding_and_future_promo_uplift": {
        "group": "Граничные случаи и пополнение",
        "title": "Кратность заказа min_order_qty и учёт будущих промо-акций",
        "hidden": True,
    },
    "test_input_not_mutated_and_deterministic": {
        "group": "Граничные случаи и пополнение",
        "title": "Не-мутация входных таблиц и детерминизм прогноза",
        "hidden": True,
    },
}

_HARNESS_CODE = r"""
import json, sys, time, unittest

include_hidden = (sys.argv[1] == "1") if len(sys.argv) > 1 else False
loader = unittest.TestLoader()
import tests.test_forecast as mod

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
    tmp_dir = Path(tempfile.mkdtemp(prefix="demand_fc_"))
    try:
        (tmp_dir / "analytics").mkdir(parents=True, exist_ok=True)
        (tmp_dir / "tests").mkdir(parents=True, exist_ok=True)
        (tmp_dir / "analytics" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_dir / "tests" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_dir / "analytics" / "features.py").write_text(FEATURES_FILE.read_text(encoding="utf-8"), encoding="utf-8")
        (tmp_dir / "analytics" / "demand_forecast.py").write_text(candidate_code or "", encoding="utf-8")
        (tmp_dir / "tests" / "test_forecast.py").write_text(TEST_FILE.read_text(encoding="utf-8"), encoding="utf-8")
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
            "total": len(TEST_META) if include_hidden else 3,
            "visiblePassed": 0,
            "visibleTotal": 3,
            "hiddenPassed": 0,
            "hiddenTotal": 7 if include_hidden else 0,
            "allPassed": False,
            "duration": f"{timeout_sec}s",
            "durationMs": round(timeout_sec * 1000, 1),
            "failedSummary": f"Таймаут выполнения ({timeout_sec}s).",
            "tests": [],
        }
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
