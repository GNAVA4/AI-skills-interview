# Bug: Unsandboxed Subprocess Env Secret Leak + Dropped `sessionMode`/`hintsTaken` + `wallet` AST False Positive
_Filed: 2026-12-22 (Session 058) | Severity: critical | Status: fixed_

## Symptoms & Root Cause
1. **Critical Secret Exfiltration (`tasks/*/runner.py`)**: All 6 task runners either omitted `env=` in `subprocess.run()` or passed `os.environ.copy()`, exposing `TURSO_AUTH_TOKEN`, `LLM_API_TOKEN`, `AUTH_SECRET`, and `BREVO_API_KEY` to untrusted candidate Python code via `import os; raise RuntimeError(dict(os.environ))`.
2. **Global LLM Config Hijack (`backend/server.py:818-837`)**: Any authenticated user could call `POST /api/ai/config` to switch global `_RUNTIME_PROVIDER_OVERRIDE` to `"stub"` for all users.
3. **Dropped Tiered Hints Telemetry (`frontend/ai-client.js:428-447`)**: `evaluateAttemptBackend()` omitted `sessionMode` and `hintsTaken` from the `/api/ai/evaluate` JSON payload, preventing L1–L3 hint penalties from reaching `backend/grader.py`.
4. **AST False Positive (`backend/code_analyzer.py:30`)**: `allowed_local_prefixes` omitted `"wallet"`, penalizing valid `from wallet.models import ...` imports in `wallet_concurrency`.
5. **Wizard Copy-Paste Bug (`frontend/js/native-dashboard.js:959`)**: `data_cleaning` in `4.2` mapped `checks` to `TASK_LIST[3].checks` (Django) instead of `TASK_LIST[0].checks`.

## Fix
- Added shared `tasks/sandbox.py` (`build_clean_env`, `run_sandboxed_python`, `MAX_CONCURRENT_TEST_RUNS=2`, POSIX `RLIMIT_CPU`/`RLIMIT_FSIZE`) and migrated all 6 `tasks/*/runner.py`.
- Restricted `POST /api/ai/config` and `POST /api/ai/test-connection` to `user["is_admin"] == 1` (`403` otherwise); added `30/min` rate limit on `/api/workspace/run-tests` and fixed `_client_ip()` to take rightmost `X-Forwarded-For` entry.
- Forwarded `sessionMode`, `hintsTaken`, and `attemptId` in `frontend/ai-client.js:429-441`.
- Added `"wallet"` to `allowed_local_prefixes` in `backend/code_analyzer.py:30`.
- Fixed `TASK_LIST[0].checks` in `frontend/js/native-dashboard.js:959`.

## Verification Evidence
- `python -m unittest benchmarks.test_db_auth_security -v`: `test_all_6_runners_scrub_parent_env_secrets` PASS, `test_wallet_local_import_allowed_in_code_analyzer` PASS, `test_03_closed_registration_and_rbac` (`403` on `/api/ai/config` for non-admin) PASS.
- All 6 starter tasks verified running cleanly under `tasks/sandbox.py` + `benchmarks/eval_calibration_v2.py --offline` ALL PASS.
