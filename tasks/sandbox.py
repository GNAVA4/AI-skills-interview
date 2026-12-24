"""
Shared sandboxed subprocess launcher for all runnable task suites (`tasks/*/runner.py`).

Security guarantees:
  - Never inherits parent `os.environ` (prevents candidate code from reading
    TURSO_AUTH_TOKEN, LLM_API_TOKEN, AUTH_SECRET, BREVO_API_KEY, etc.).
  - Enforces bounded concurrency (`MAX_CONCURRENT_TEST_RUNS = 2`) for Render Free
    512 MB RAM / 0.1 vCPU stability.
  - Applies POSIX resource limits (`RLIMIT_CPU`, `RLIMIT_FSIZE`) when running on Linux.
"""

from __future__ import annotations

import os
import subprocess
import sys
import threading
from pathlib import Path

# Render Free has 512 MB RAM & 0.1 vCPU; cap concurrent test runners to prevent OOM.
MAX_CONCURRENT_TEST_RUNS = int(os.environ.get("MAX_CONCURRENT_TEST_RUNS", "2"))
_RUNNER_SEMAPHORE = threading.BoundedSemaphore(max(1, MAX_CONCURRENT_TEST_RUNS))
_MAX_FSIZE_BYTES = 10 * 1024 * 1024  # 10 MB max file size written by candidate code


def build_clean_env(cwd: Path) -> dict[str, str]:
    """Construct a minimal subprocess environment with zero application secrets."""
    env: dict[str, str] = {
        "PYTHONPATH": str(cwd),
        "PYTHONIOENCODING": "utf-8",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONNOUSERSITE": "1",
    }
    if os.name == "nt":
        # Windows needs SystemRoot/ComSpec/TEMP for Python/stdlib sockets & tempfile
        for key in ("SYSTEMROOT", "WINDIR", "COMSPEC"):
            val = os.environ.get(key)
            if val:
                env[key] = val
        env["TEMP"] = str(cwd)
        env["TMP"] = str(cwd)
        env["PATH"] = str(Path(sys.executable).resolve().parent)
    else:
        env["PATH"] = "/usr/local/bin:/usr/bin:/bin"
        env["TMPDIR"] = str(cwd)
        env["HOME"] = str(cwd)
        env["LC_ALL"] = "C.UTF-8"
        env["LANG"] = "C.UTF-8"
    return env


def _make_posix_preexec(timeout_sec: float):
    if os.name != "posix":
        return None
    try:
        import resource
    except ImportError:
        return None

    cpu_limit = max(5, int(timeout_sec) + 2)

    def _apply_limits():
        try:
            resource.setrlimit(resource.RLIMIT_CPU, (cpu_limit, cpu_limit))
        except Exception:
            pass
        try:
            resource.setrlimit(resource.RLIMIT_FSIZE, (_MAX_FSIZE_BYTES, _MAX_FSIZE_BYTES))
        except Exception:
            pass

    return _apply_limits


def run_sandboxed_python(
    driver_path: Path,
    cwd: Path,
    args: tuple[str, ...] = (),
    timeout_sec: float = 5.0,
) -> subprocess.CompletedProcess:
    """Execute a task test driver script in a secret-free, concurrency-bounded subprocess."""
    cmd = [sys.executable, "-s", str(driver_path), *args]
    env = build_clean_env(cwd)
    preexec = _make_posix_preexec(timeout_sec)
    with _RUNNER_SEMAPHORE:
        return subprocess.run(
            cmd,
            cwd=str(cwd),
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout_sec,
            preexec_fn=preexec,
        )
