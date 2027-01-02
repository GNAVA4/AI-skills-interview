"""
Real isolated subprocess Python test runner for tasks/orders_dedupe.
Executes actual unittest suite against candidate's orders/dedupe.py code
and returns structured per-test pass/fail results, timings (ms), and tracebacks.
"""

import json
import subprocess
import tempfile
import time
from pathlib import Path

from tasks.sandbox import run_sandboxed_python

TASK_DIR = Path(__file__).resolve().parent
TEST_FILE = TASK_DIR / "tests" / "test_dedupe.py"

DRIVER_CODE = r'''
import json, time, traceback, unittest
from tests.test_dedupe import TestDeduplicateOrders

loader = unittest.TestLoader()
suite = loader.loadTestsFromTestCase(TestDeduplicateOrders)
results = []
t0_all = time.perf_counter()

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
    results.append({"name": name, "ms": f"{ms:g}ms", "pass": passed, "err": err})

total_s = round(time.perf_counter() - t0_all, 3)
print(json.dumps({"results": results, "duration_s": total_s}, ensure_ascii=False))
'''


def run_real_tests(candidate_code: str, timeout_sec: float = 5.0) -> dict:
    with tempfile.TemporaryDirectory(prefix="dedupe_run_") as tmp:
        tmp_path = Path(tmp)
        (tmp_path / "orders").mkdir()
        (tmp_path / "tests").mkdir()
        (tmp_path / "orders" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_path / "tests" / "__init__.py").write_text("", encoding="utf-8")
        (tmp_path / "orders" / "dedupe.py").write_text(candidate_code or "", encoding="utf-8")
        (tmp_path / "tests" / "test_dedupe.py").write_text(
            TEST_FILE.read_text(encoding="utf-8"), encoding="utf-8"
        )
        driver = tmp_path / "_driver.py"
        driver.write_text(DRIVER_CODE, encoding="utf-8")

        t0 = time.perf_counter()
        try:
            proc = run_sandboxed_python(driver, tmp_path, timeout_sec=timeout_sec)
        except subprocess.TimeoutExpired:
            return {
                "passed": 0,
                "total": 12,
                "allPassed": False,
                "duration": f">{timeout_sec}s",
                "tests": [],
                "failedSummary": f"TIMEOUT: выполнение тестов превысило {timeout_sec}s (возможен бесконечный цикл)",
                "runner": "real-python-subprocess",
            }

        elapsed = round(time.perf_counter() - t0, 2)
        if proc.returncode != 0 or not proc.stdout.strip():
            err_lines = [l.strip() for l in (proc.stderr or proc.stdout).splitlines() if l.strip()]
            short_err = err_lines[-1] if err_lines else "SyntaxError / ImportError в orders/dedupe.py"
            return {
                "passed": 0,
                "total": 12,
                "allPassed": False,
                "duration": f"{elapsed}s",
                "tests": [{"name": "import orders.dedupe", "ms": "0ms", "pass": False, "err": short_err}],
                "failedSummary": f"ERROR: {short_err}",
                "runner": "real-python-subprocess",
            }

        try:
            payload = json.loads(proc.stdout.strip().splitlines()[-1])
        except (ValueError, IndexError):
            raw_err = (proc.stderr or "").strip() or (proc.stdout or "").strip() or "Некорректный вывод раннера"
            short_err = raw_err.splitlines()[-1][:160]
            return {
                "passed": 0,
                "total": 12,
                "allPassed": False,
                "duration": f"{elapsed}s",
                "tests": [{"name": "run tests", "ms": "0ms", "pass": False, "err": short_err}],
                "failedSummary": f"ERROR: процесс завершился до отчёта тестов ({short_err})",
                "runner": "real-python-subprocess",
            }
        tests = payload.get("results", [])
        passed = sum(1 for t in tests if t.get("pass"))
        total = len(tests)
        first_fail = next((t for t in tests if not t.get("pass")), None)
        return {
            "passed": passed,
            "total": total,
            "allPassed": passed == total and total > 0,
            "duration": f"{payload.get('duration_s', elapsed)}s",
            "tests": tests,
            "failedSummary": (
                f"PASSED все {total} тестов (реальный Python unittest)"
                if passed == total
                else f"FAILED {total - passed} из {total} · {first_fail['name']}: {first_fail.get('err', '')}"
            ),
            "runner": "real-python-subprocess",
        }
