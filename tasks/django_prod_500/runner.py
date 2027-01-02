"""
Isolated subprocess Python test runner for tasks/django_prod_500.
Supports two-tier execution:
  - include_hidden=False: runs ONLY visible smoke tests (3 tests) during coding.
  - include_hidden=True: runs BOTH visible (3) and hidden (10) evaluation tests on submission.
"""

import json
import subprocess
import tempfile
import time
from pathlib import Path

from tasks.sandbox import run_sandboxed_python

TASK_DIR = Path(__file__).resolve().parent
TEST_FILE = TASK_DIR / "tests" / "test_billing.py"
DB_FILE = TASK_DIR / "billing" / "db.py"
MODELS_FILE = TASK_DIR / "billing" / "models.py"

DRIVER_TEMPLATE = r'''
import json, time, unittest
from tests.test_billing import TestVisibleSmoke, TestHiddenEvaluation

include_hidden = __INCLUDE_HIDDEN__
loader = unittest.TestLoader()
groups = [("visible", TestVisibleSmoke)]
if include_hidden:
    groups.append(("hidden", TestHiddenEvaluation))

results = []
t0_all = time.perf_counter()

for tier, cls in groups:
    suite = loader.loadTestsFromTestCase(cls)
    for test in suite:
        name = test._testMethodName
        t0 = time.perf_counter()
        res = unittest.TestResult()
        test.run(res)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        passed = res.wasSuccessful()
        err = ""
        if not passed:
            tb = (res.failures + res.errors)[0][1]
            lines = [l.strip() for l in tb.strip().splitlines() if l.strip()]
            err = lines[-1] if lines else "Test failed"
        results.append({"name": name, "ms": f"{ms:g}ms", "pass": passed, "err": err, "hidden": tier == "hidden"})

total_s = round(time.perf_counter() - t0_all, 3)
print(json.dumps({"results": results, "duration_s": total_s}, ensure_ascii=False))
'''


def run_real_tests(candidate_code: str, timeout_sec: float = 5.0, include_hidden: bool = False) -> dict:
    expected_total = 13 if include_hidden else 3
    with tempfile.TemporaryDirectory(prefix="django500_run_") as tmp:
        tmp_path = Path(tmp)
        (tmp_path / "billing").mkdir()
        (tmp_path / "tests").mkdir()
        (tmp_path / "billing" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_path / "tests" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_path / "billing" / "db.py").write_text(DB_FILE.read_text(encoding="utf-8"), encoding="utf-8")
        (tmp_path / "billing" / "models.py").write_text(MODELS_FILE.read_text(encoding="utf-8"), encoding="utf-8")
        (tmp_path / "billing" / "views.py").write_text(candidate_code or "", encoding="utf-8")
        (tmp_path / "tests" / "test_billing.py").write_text(
            TEST_FILE.read_text(encoding="utf-8"), encoding="utf-8"
        )
        driver = tmp_path / "_driver.py"
        driver.write_text(
            DRIVER_TEMPLATE.replace("__INCLUDE_HIDDEN__", "True" if include_hidden else "False"),
            encoding="utf-8",
        )

        t0 = time.perf_counter()
        try:
            proc = run_sandboxed_python(driver, tmp_path, timeout_sec=timeout_sec)
        except subprocess.TimeoutExpired:
            return {
                "passed": 0,
                "total": expected_total,
                "allPassed": False,
                "duration": f">{timeout_sec}s",
                "tests": [],
                "failedSummary": f"TIMEOUT: выполнение тестов превысило {timeout_sec}s",
                "runner": "real-python-subprocess",
                "includeHidden": include_hidden,
            }

        elapsed = round(time.perf_counter() - t0, 2)
        if proc.returncode != 0 or not proc.stdout.strip():
            err_lines = [l.strip() for l in (proc.stderr or proc.stdout).splitlines() if l.strip()]
            short_err = err_lines[-1] if err_lines else "SyntaxError / ImportError в billing/views.py"
            return {
                "passed": 0,
                "total": expected_total,
                "allPassed": False,
                "duration": f"{elapsed}s",
                "tests": [{"name": "import billing.views", "ms": "0ms", "pass": False, "err": short_err, "hidden": False}],
                "failedSummary": f"ERROR: {short_err}",
                "runner": "real-python-subprocess",
                "includeHidden": include_hidden,
            }

        try:
            payload = json.loads(proc.stdout.strip().splitlines()[-1])
        except (ValueError, IndexError):
            raw_err = (proc.stderr or "").strip() or (proc.stdout or "").strip() or "Некорректный вывод раннера"
            short_err = raw_err.splitlines()[-1][:160]
            return {
                "passed": 0,
                "total": expected_total,
                "allPassed": False,
                "duration": f"{elapsed}s",
                "tests": [{"name": "run tests", "ms": "0ms", "pass": False, "err": short_err, "hidden": False}],
                "failedSummary": f"ERROR: процесс завершился до отчёта тестов ({short_err})",
                "runner": "real-python-subprocess",
                "includeHidden": include_hidden,
            }
        tests = payload.get("results", [])
        passed = sum(1 for t in tests if t.get("pass"))
        total = len(tests)
        vis_tests = [t for t in tests if not t.get("hidden")]
        hid_tests = [t for t in tests if t.get("hidden")]
        first_fail = next((t for t in tests if not t.get("pass")), None)
        return {
            "passed": passed,
            "total": total,
            "visiblePassed": sum(1 for t in vis_tests if t.get("pass")),
            "visibleTotal": len(vis_tests),
            "hiddenPassed": sum(1 for t in hid_tests if t.get("pass")),
            "hiddenTotal": len(hid_tests),
            "allPassed": passed == total and total > 0,
            "duration": f"{payload.get('duration_s', elapsed)}s",
            "tests": tests,
            "failedSummary": (
                f"PASSED все {total} тестов"
                + (f" ({len(vis_tests)} smoke + {len(hid_tests)} скрытых)" if include_hidden else " (видимые smoke-тесты; полная проверка со скрытыми тестами при сдаче)")
                if passed == total
                else f"FAILED {total - passed} из {total} · {first_fail['name']}: {first_fail.get('err', '')}"
            ),
            "runner": "real-python-subprocess",
            "includeHidden": include_hidden,
        }
