#!/usr/bin/env python3
"""
Local Full-Stack Backend for «Контест по промптингу».
Serves the static frontend AND provides production-ready backend API stubs
for LM Studio / NeuroAdapter (Qwen 4, OpenAI-compatible API), agentic chat SSE streaming,
test execution, and attempt evaluation — with ZERO third-party dependencies.

Run:
    python server.py
Open:
    http://127.0.0.1:8765
"""

import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from backend.accounts import (
    add_team_member,
    create_platform_invite_code,
    create_team,
    get_active_user_by_id,
    list_platform_invite_codes,
    list_team_members,
    list_user_teams,
    login_user,
    preview_interview_invite_code,
    register_user,
    remove_team_member,
    revoke_platform_invite_code,
    serialize_user,
    update_user_profile,
)
from backend.attempts import (
    get_attempt_detail,
    list_my_attempts,
    prepare_attempt_chat,
    record_attempt_chat_turn,
    record_attempt_test_run,
    save_attempt_draft,
    start_attempt_comprehension,
    start_or_resume_attempt,
    submit_and_grade_attempt,
    unlock_attempt_hint,
)
from backend.assistant import apply_gate, load_task_spec, run_assistant_turn
from backend.auth import (
    build_clear_cookie,
    build_session_cookie,
    check_ai_rate_limit,
    check_auth_ip_rate_limit,
    check_test_run_rate_limit,
    clear_login_failures,
    decode_session_cookie,
    get_login_page_html,
    is_access_code_mode,
    is_auth_enabled,
    is_login_rate_limited,
    record_login_failure,
    request_otp,
    verify_access_code,
    verify_otp,
    verify_session_cookie,
)
from backend.db import get_db
from backend.hiring import (
    accept_invitation_by_code,
    create_invitation,
    create_rubric_profile,
    delete_rubric_profile,
    delete_team_task,
    list_my_invitations,
    list_rubric_profiles,
    list_team_candidates,
    list_team_tasks,
    remind_invitation,
    update_rubric_profile,
    upsert_team_task,
)
from backend.review import (
    add_attempt_comment,
    get_team_comparison,
    list_attempt_comments,
    override_attempt_evaluation,
    re_evaluate_attempt,
    submit_attempt_decision,
    submit_hiring_decision,
)
from urllib.parse import parse_qs, urlparse
from backend.grader import grade_attempt_with_llm
from backend.llm_client import is_live_llm_provider, provider_display_name
from tasks.registry import get_task_payload, list_runnable_tasks, normalize_task_id, run_task_tests

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
CONFIG_FILE = BASE_DIR / "backend_config.json"
STARTER_DEDUPE_FILE = BASE_DIR / "tasks" / "orders_dedupe" / "orders" / "dedupe.py"
PORT = int(os.environ.get("PORT", "8765"))
HOST = os.environ.get("HOST") or ("0.0.0.0" if os.environ.get("PORT") else "127.0.0.1")

DEFAULT_AI_CONFIG = {
    "provider": "neuroadapter",  # "neuroadapter" | "lmstudio" | "stub"
    "baseUrl": "https://vegastage.ru/neuroadapter/api/generate",
    "model": "qwen4-35b-a3b-m-3",
    "apiKey": "",
    "neuroType": "llamacpp",
    "temperature": 0.2,
}

# Legacy model IDs removed from department NeuroAdapter /v1/models -> auto-migrate to Qwen 4
_DEPRECATED_NEURO_MODELS = {
    "qwen3.6-35b-a3b-code": "qwen4-35b-a3b-m-3",
}


_RUNTIME_PROVIDER_LOCK = threading.Lock()
_RUNTIME_PROVIDER_OVERRIDE: str | None = None
_VALID_PROVIDERS = ("neuroadapter", "lmstudio", "stub")


def is_config_locked() -> bool:
    """Lock raw URL/token editing whenever LLM secrets/URL are injected via env vars."""
    flag = os.environ.get("LLM_LOCKED", "").strip().lower()
    if flag in ("1", "true", "yes", "on"):
        return True
    return bool(
        os.environ.get("LLM_API_TOKEN")
        or os.environ.get("LLM_API_URL")
        or os.environ.get("LMSTUDIO_API_URL")
    )


def _read_local_config_file() -> dict:
    if CONFIG_FILE.exists():
        try:
            data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def build_provider_config(provider: str | None = None) -> dict:
    """Resolve effective server-side config for a specific provider ('neuroadapter' | 'lmstudio' | 'stub')."""
    file_cfg = _read_local_config_file()
    locked = is_config_locked()

    if provider is None:
        with _RUNTIME_PROVIDER_LOCK:
            override = _RUNTIME_PROVIDER_OVERRIDE
        active = (
            override
            or os.environ.get("LLM_PROVIDER", "").strip().lower()
            or str(file_cfg.get("provider") or DEFAULT_AI_CONFIG["provider"]).strip().lower()
        )
    else:
        active = str(provider).strip().lower()
    if active not in _VALID_PROVIDERS:
        active = "neuroadapter"

    temp = float(DEFAULT_AI_CONFIG["temperature"])
    if os.environ.get("LLM_TEMPERATURE"):
        try:
            temp = float(os.environ["LLM_TEMPERATURE"])
        except ValueError:
            pass
    elif isinstance(file_cfg.get("temperature"), (int, float)):
        temp = float(file_cfg["temperature"])

    if active == "lmstudio":
        env_url = os.environ.get("LMSTUDIO_API_URL", "").strip()
        if not env_url and os.environ.get("LLM_PROVIDER", "").strip().lower() == "lmstudio":
            env_url = os.environ.get("LLM_API_URL", "").strip()
        file_url = str(file_cfg.get("lmstudioBaseUrl") or (file_cfg.get("baseUrl") if file_cfg.get("provider") == "lmstudio" else "") or "").strip()
        base_url = env_url or ("" if locked else (file_url or "http://127.0.0.1:1234/v1"))
        model = (
            os.environ.get("LMSTUDIO_MODEL", "").strip()
            or (os.environ.get("LLM_MODEL", "").strip() if os.environ.get("LLM_PROVIDER", "").strip().lower() == "lmstudio" else "")
            or str(file_cfg.get("lmstudioModel") or (file_cfg.get("model") if file_cfg.get("provider") == "lmstudio" else "") or "qwen4-35b-a3b").strip()
        )
        api_key = os.environ.get("LMSTUDIO_API_KEY", "").strip()
        return {
            "provider": "lmstudio",
            "baseUrl": base_url,
            "model": model,
            "apiKey": api_key,
            "neuroType": "",
            "temperature": temp,
        }

    if active == "stub":
        return {
            "provider": "stub",
            "baseUrl": "",
            "model": "offline-stub",
            "apiKey": "",
            "neuroType": "",
            "temperature": temp,
        }

    # neuroadapter (default)
    base_url = (
        os.environ.get("LLM_API_URL", "").strip()
        or str(file_cfg.get("neuroBaseUrl") or (file_cfg.get("baseUrl") if file_cfg.get("provider", "neuroadapter") == "neuroadapter" else "") or DEFAULT_AI_CONFIG["baseUrl"]).strip()
    )
    model = (
        os.environ.get("LLM_MODEL", "").strip()
        or str(file_cfg.get("neuroModel") or (file_cfg.get("model") if file_cfg.get("provider", "neuroadapter") == "neuroadapter" else "") or DEFAULT_AI_CONFIG["model"]).strip()
    )
    model = _DEPRECATED_NEURO_MODELS.get(model, model)
    api_key = os.environ.get("LLM_API_TOKEN", "").strip() or str(file_cfg.get("apiKey") or "").strip()
    neuro_type = os.environ.get("LLM_NEURO_TYPE", "").strip() or str(file_cfg.get("neuroType") or DEFAULT_AI_CONFIG["neuroType"]).strip()
    return {
        "provider": "neuroadapter",
        "baseUrl": base_url,
        "model": model,
        "apiKey": api_key,
        "neuroType": neuro_type,
        "temperature": temp,
    }


def load_ai_config() -> dict:
    return build_provider_config(None)


def sanitize_public_config(cfg: dict) -> dict:
    """Strip secrets before sending config to browser. Never expose apiKey (or baseUrl when locked)."""
    locked = is_config_locked()
    neuro_cfg = build_provider_config("neuroadapter")
    lm_cfg = build_provider_config("lmstudio")
    return {
        "provider": cfg.get("provider", "neuroadapter"),
        "model": cfg.get("model", "qwen4-35b-a3b-m-3"),
        "baseUrl": "" if locked else cfg.get("baseUrl", ""),
        "temperature": cfg.get("temperature", 0.2),
        "hasApiKey": bool(cfg.get("apiKey")),
        "locked": locked,
        "providers": {
            "neuroadapter": {
                "configured": bool(neuro_cfg.get("apiKey")),
                "model": neuro_cfg.get("model") or "qwen4-35b-a3b-m-3",
            },
            "lmstudio": {
                "configured": bool(lm_cfg.get("baseUrl")),
                "model": lm_cfg.get("model") or "qwen4-35b-a3b",
            },
            "stub": {
                "configured": True,
                "model": "offline-stub",
            },
        },
    }


def save_ai_config(cfg: dict) -> dict:
    existing = _read_local_config_file()
    incoming = dict(cfg or {})
    if incoming.get("apiKey") in (None, "", "lm-studio"):
        if existing.get("apiKey") and existing.get("apiKey") != "lm-studio":
            incoming["apiKey"] = existing["apiKey"]
    if not incoming.get("neuroType") and existing.get("neuroType"):
        incoming["neuroType"] = existing["neuroType"]
    prov = str(incoming.get("provider") or existing.get("provider") or "neuroadapter").strip().lower()
    merged = {**DEFAULT_AI_CONFIG, **existing, **incoming, "provider": prov}
    if prov == "lmstudio":
        if incoming.get("baseUrl"):
            merged["lmstudioBaseUrl"] = incoming["baseUrl"]
        if incoming.get("model"):
            merged["lmstudioModel"] = incoming["model"]
    elif prov == "neuroadapter":
        if incoming.get("baseUrl"):
            merged["neuroBaseUrl"] = incoming["baseUrl"]
        if incoming.get("model"):
            merged["neuroModel"] = incoming["model"]
    CONFIG_FILE.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
    with _RUNTIME_PROVIDER_LOCK:
        global _RUNTIME_PROVIDER_OVERRIDE
        _RUNTIME_PROVIDER_OVERRIDE = None
    with _HEARTBEAT_LOCK:
        _HEARTBEAT_CACHE["result"] = None
        _HEARTBEAT_CACHE["ts"] = 0.0
    return load_ai_config()


def probe_lm_studio(base_url: str, api_key: str = "") -> dict:
    """Backend health check to LM Studio / OpenAI-compatible /v1/models (no browser CORS needed)."""
    locked = is_config_locked()
    clean_base = str(base_url or "").strip().rstrip("/")
    if not clean_base:
        return {
            "ok": False,
            "models": [],
            "provider": "lmstudio",
            "error": "URL туннеля LM Studio (LMSTUDIO_API_URL) не задан на сервере.",
        }
    url = clean_base + ("/models" if not clean_base.endswith("/models") else "")
    headers = {
        "User-Agent": "AI-Skills-Interview/1.0",
        "ngrok-skip-browser-warning": "true",
    }
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
            models = [m.get("id") for m in payload.get("data", []) if isinstance(m, dict) and m.get("id")]
            res = {"ok": True, "models": models, "provider": "lmstudio"}
            if not locked:
                res["url"] = url
            return res
    except Exception as e:
        target_label = "туннелю LM Studio" if locked else url
        res = {
            "ok": False,
            "models": [],
            "provider": "lmstudio",
            "error": f"LM Studio не отвечает по {target_label} ({e.__class__.__name__}). Проверьте Local Server и туннель.",
        }
        if not locked:
            res["url"] = url
        return res


_HEARTBEAT_LOCK = threading.Lock()
_HEARTBEAT_CACHE: dict = {"ts": 0.0, "key": None, "result": None}
HEARTBEAT_CACHE_TTL_S = 15.0  # Balances ~15s outage detection with zero hammering across concurrent tabs


def probe_neuroadapter_models(cfg: dict) -> dict:
    """Zero-GPU health check to department NeuroAdapter via POST /api/models."""
    from backend.llm_client import resolve_llm_endpoint

    model = str(cfg.get("model") or DEFAULT_AI_CONFIG["model"]).strip()
    gen_url = resolve_llm_endpoint({**cfg, "provider": "neuroadapter"})
    models_url = (
        gen_url[: -len("/api/generate")] + "/api/models"
        if gen_url.endswith("/api/generate")
        else gen_url.rstrip("/") + "/api/models"
    )
    api_key = str(cfg.get("apiKey") or "").strip()
    if not api_key:
        return {
            "ok": False,
            "provider": "neuroadapter",
            "model": model,
            "models": [],
            "error": "Токен NeuroAdapter не задан (укажите LLM_API_TOKEN или backend_config.json).",
        }
    body = json.dumps({"type": str(cfg.get("neuroType") or "llamacpp").strip() or "llamacpp"}).encode("utf-8")
    req = urllib.request.Request(
        models_url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
            data = payload.get("data") if isinstance(payload, dict) else None
            if not isinstance(data, list):
                return {
                    "ok": False,
                    "provider": "neuroadapter",
                    "model": model,
                    "models": [],
                    "error": "NeuroAdapter вернул некорректный ответ на /api/models.",
                }
            model_ids = [str(m.get("id")) for m in data if isinstance(m, dict) and m.get("id")]
            matched = next((m for m in data if isinstance(m, dict) and m.get("id") == model), None)
            if model and not matched:
                return {
                    "ok": False,
                    "provider": "neuroadapter",
                    "model": model,
                    "models": model_ids,
                    "error": f"Модель {model} сейчас недоступна в NeuroAdapter.",
                }
            model_status = "available"
            if isinstance(matched, dict) and isinstance(matched.get("status"), dict):
                model_status = str(matched["status"].get("value") or "available")
            return {
                "ok": True,
                "provider": "neuroadapter",
                "model": model,
                "modelStatus": model_status,
                "models": model_ids,
            }
    except Exception as e:
        return {
            "ok": False,
            "provider": "neuroadapter",
            "model": model,
            "models": [],
            "error": f"NeuroAdapter не отвечает ({e.__class__.__name__}).",
        }


def probe_neuroadapter(cfg: dict) -> dict:
    """Backend health check to department NeuroAdapter (zero-GPU /api/models check)."""
    res = probe_neuroadapter_models(cfg)
    if not is_config_locked():
        from backend.llm_client import resolve_llm_endpoint

        res["url"] = resolve_llm_endpoint({**cfg, "provider": "neuroadapter"})
    return res


def get_llm_heartbeat(cfg: dict, force: bool = False) -> dict:
    """Cached LLM availability check (zero-GPU for NeuroAdapter) safe for concurrent clients."""
    provider = str(cfg.get("provider") or "neuroadapter").strip().lower()
    model = str(cfg.get("model") or DEFAULT_AI_CONFIG["model"]).strip()
    cache_key = (
        provider,
        str(cfg.get("baseUrl") or ""),
        model,
        bool(str(cfg.get("apiKey") or "").strip()),
        str(cfg.get("neuroType") or "llamacpp"),
    )
    now = time.monotonic()
    with _HEARTBEAT_LOCK:
        cached_res = _HEARTBEAT_CACHE.get("result")
        if (
            not force
            and cached_res is not None
            and _HEARTBEAT_CACHE.get("key") == cache_key
            and (now - float(_HEARTBEAT_CACHE.get("ts") or 0.0)) < HEARTBEAT_CACHE_TTL_S
        ):
            return {**cached_res, "cached": True}

    if provider == "neuroadapter":
        probe = probe_neuroadapter_models(cfg)
    elif provider == "lmstudio":
        probe = probe_lm_studio(cfg.get("baseUrl") or "", cfg.get("apiKey") or "")
        probe.pop("url", None)
    else:
        probe = {"ok": True, "provider": provider, "model": model, "models": []}

    result = {
        "ok": bool(probe.get("ok")),
        "provider": provider,
        "model": model,
        "modelStatus": probe.get("modelStatus"),
        "checkedAt": int(time.time()),
        "ttlSeconds": int(HEARTBEAT_CACHE_TTL_S),
        "cached": False,
    }
    if not result["ok"] and probe.get("error"):
        result["error"] = str(probe["error"])

    with _HEARTBEAT_LOCK:
        _HEARTBEAT_CACHE["ts"] = time.monotonic()
        _HEARTBEAT_CACHE["key"] = cache_key
        _HEARTBEAT_CACHE["result"] = dict(result)
    return result


def evaluate_dedupe_code(code: str) -> dict:
    """Backend test-runner stub for orders/dedupe.py."""
    src = str(code or "")
    has_def = bool(re.search(r"def\s+deduplicate_orders\s*\(", src))
    has_minute = bool(
        re.search(r"\[:16\]", src)
        or re.search(r'strftime\s*\(\s*["\']%Y-%m-%d[T ]%H:%M["\']', src)
        or re.search(r"replace\s*\(\s*second\s*=\s*0", src)
        or "ts_minute" in src
    )
    has_seen = ("seen" in src) and bool(re.search(r"result\.append|return\s+", src))
    has_safe_empty = bool(re.search(r"for\s+\w+\s+in\s+orders|if\s+not\s+orders", src))

    tests = [
        {"name": "test_empty_list", "ms": "2ms", "pass": has_def and has_safe_empty},
        {"name": "test_single_order", "ms": "1ms", "pass": has_def and has_seen},
        {"name": "test_exact_duplicate_removed", "ms": "3ms", "pass": has_def and has_seen},
        {
            "name": "test_same_minute_different_seconds",
            "ms": "4ms",
            "pass": has_def and has_seen and has_minute,
            "err": "AssertionError: expected 1 order for 12:04:10Z & 12:04:55Z, got 2 (секунды не обрезаны)",
        },
        {
            "name": "test_same_minute_five_duplicates",
            "ms": "3ms",
            "pass": has_def and has_seen and has_minute,
            "err": "AssertionError: expected 1 order, got 5",
        },
        {"name": "test_different_minutes_kept", "ms": "3ms", "pass": has_def and has_seen},
        {
            "name": "test_minute_boundary_59_to_00",
            "ms": "4ms",
            "pass": has_def and has_seen and has_minute,
            "err": "AssertionError: boundary check failed on created_at key",
        },
        {"name": "test_preserves_first_order_payload", "ms": "3ms", "pass": has_def and has_seen},
        {"name": "test_preserves_original_ordering", "ms": "5ms", "pass": has_def and has_seen},
        {"name": "test_different_users_same_sku", "ms": "2ms", "pass": has_def and has_seen},
        {"name": "test_api_does_not_mutate_input", "ms": "3ms", "pass": has_def and has_seen},
        {
            "name": "test_large_batch_10k_orders",
            "ms": "38ms",
            "pass": has_def and has_seen and has_minute,
            "err": "AssertionError: duplicate count mismatch on 10k batch",
        },
    ]

    if not has_def or not has_seen:
        passed = 4
    elif not has_minute:
        passed = 14
    else:
        passed = 22

    return {
        "passed": passed,
        "total": 22,
        "allPassed": passed == 22,
        "duration": "0.14s" if passed == 22 else "0.19s",
        "tests": tests,
        "failedSummary": (
            "PASSED все 22 теста"
            if passed == 22
            else f"FAILED {22 - passed} из 22 · test_same_minute_different_seconds (секунды в created_at)"
        ),
    }


def build_stub_agent_reply(prompt: str, spec: dict | None = None) -> dict:
    """Backend agentic response stub (used while provider == 'stub' or if LM Studio is offline)."""
    if spec and spec.get("id") and spec.get("id") != "orders_dedupe":
        file_name = spec.get("file") or "solution.py"
        return {
            "text": f"Для задачи `{spec.get('title') or spec.get('id')}` (`{file_name}`) включена работа через подключённую LLM. Проверьте настройки модели или опишите требуемые изменения.",
            "code": None,
            "snippet": None,
            "toolSummary": None,
        }
    low = (prompt or "").lower()
    if any(w in low for w in ("слома", "баг", "убери срез", "верни")):
        return {
            "text": "Убрал обрезку секунд в ключе — теперь `created_at` сравнивается целиком. Запустите тесты, чтобы увидеть падение проверок внутри одной минуты.",
            "code": (
                'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
                '    """Убирает дубликаты по (user_id, sku, created_at)."""\n'
                '    seen = set()\n'
                '    result = []\n'
                '    for o in orders:\n'
                '        key = (o["user_id"], o["sku"], o["created_at"])\n'
                '        if key not in seen:\n'
                '            seen.add(key)\n'
                '            result.append(o)\n'
                '    return result'
            ),
            "snippet": 'key = (o["user_id"], o["sku"], o["created_at"])',
            "toolSummary": "Правка orders/dedupe.py: возврат полного created_at",
        }
    if any(w in low for w in ("тест", "гранич", "крайн", "пуст", "edge")):
        return {
            "text": "Проверил граничные случаи: пустой список, `None` в `created_at` и границу минуты (`12:04:59` vs `12:05:00`). Обновил `orders/dedupe.py`, добавив безопасный срез `str(o.get('created_at') or '')[:16]`.",
            "code": (
                'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
                '    """Убирает дубликаты по (user_id, sku, минута).\n'
                '    Безопасно обрабатывает пустой вход и None в created_at."""\n'
                '    if not orders:\n'
                '        return []\n'
                '    seen = set()\n'
                '    result = []\n'
                '    for o in orders:\n'
                '        ts_minute = str(o.get("created_at") or "")[:16]\n'
                '        key = (o["user_id"], o["sku"], ts_minute)\n'
                '        if key not in seen:\n'
                '            seen.add(key)\n'
                '            result.append(o)\n'
                '    return result'
            ),
            "snippet": 'if not orders:\n    return []\nts_minute = str(o.get("created_at") or "")[:16]',
            "toolSummary": "Правка orders/dedupe.py: обработка пустого списка и None",
        }
    if any(w in low for w in ("объясн", "сложност", "как работает", "почему")):
        return {
            "text": "Алгоритм работает за `O(n)` по времени и `O(n)` по памяти: проверка `key not in seen` в `set` выполняется за `O(1)` в среднем, сохраняя первый заказ и порядок без сортировки.",
            "code": None,
            "snippet": '# O(n) time, O(n) space · единый проход\nkey = (o["user_id"], o["sku"], str(o.get("created_at", ""))[:16])',
            "toolSummary": None,
        }
    if any(w in low for w in ("рефактор", "упрост", "читаем", "чист", "_order_key")):
        return {
            "text": "Вынес построение ключа в чистую функцию `_order_key(order)` — код стал проще читать и тестировать, API `deduplicate_orders` сохранён.",
            "code": (
                'def _order_key(order: dict) -> tuple:\n'
                '    ts_minute = str(order.get("created_at") or "")[:16]\n'
                '    return (order["user_id"], order["sku"], ts_minute)\n\n\n'
                'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
                '    """Убирает дубликаты по (user_id, sku, минута), сохраняя порядок."""\n'
                '    seen = set()\n'
                '    result = []\n'
                '    for order in orders:\n'
                '        key = _order_key(order)\n'
                '        if key not in seen:\n'
                '            seen.add(key)\n'
                '            result.append(order)\n'
                '    return result'
            ),
            "snippet": 'def _order_key(order: dict) -> tuple:\n    return (order["user_id"], order["sku"], str(order.get("created_at") or "")[:16])',
            "toolSummary": "Рефакторинг orders/dedupe.py: вынесена _order_key()",
        }
    return {
        "text": "Проанализировал `orders/dedupe.py`: причина падения тестов — сравнение `created_at` с секундами. Обрезал временную метку до минуты (`[:16]`), сохранив первый заказ и порядок.",
        "code": (
            'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n'
            '    """Убирает дубликаты по (user_id, sku, минута).\n'
            '    Сохраняет первый заказ и исходный порядок."""\n'
            '    seen = set()\n'
            '    result = []\n'
            '    for o in orders:\n'
            '        ts_minute = str(o.get("created_at") or "")[:16]\n'
            '        key = (o["user_id"], o["sku"], ts_minute)\n'
            '        if key not in seen:\n'
            '            seen.add(key)\n'
            '            result.append(o)\n'
            '    return result'
        ),
        "snippet": 'ts_minute = str(o.get("created_at") or "")[:16]\nkey = (o["user_id"], o["sku"], ts_minute)',
        "toolSummary": "Правка orders/dedupe.py: сравнение created_at до минуты",
    }


def extract_python_block(text: str):
    m = re.search(r"```(?:python|py)?\s*\n([\s\S]*?)```", str(text or ""), re.I)
    return m.group(1).strip() if m else None


def evaluate_attempt_backend(body: dict) -> dict:
    """
    Backend evaluation stub.
    TODO (LLM Qwen 4 Grader):
      When ready to switch from heuristic stub to real LLM grading,
      call POST {config['baseUrl']}/chat/completions with a JSON-schema rubric prompt
      passing `messages`, `code`, `log`, and `rubricMetrics`.
    """
    code = body.get("code", "")
    eval_res = evaluate_dedupe_code(code)
    msgs = body.get("messages", [])
    user_msgs = [m for m in msgs if m.get("role") == "user"]
    all_user_txt = " ".join(str(m.get("text", "")).lower() for m in user_msgs)
    runs = int(body.get("runs", 2))
    hints_used = max(0, int(body.get("hintIdx", 1)) - 1)
    agent_mode = body.get("agentMode", "manual")

    prompt_s = 5 if any(k in all_user_txt for k in ("гранич", "крайн", "пуст", "api")) else (3 if len(user_msgs) <= 1 else 4)
    verify_s = 2
    if body.get("verifiedBeforeInsert") or runs >= 3:
        verify_s = 4
    if body.get("verifiedBeforeInsert") and any(k in all_user_txt for k in ("гранич", "тест")):
        verify_s = 5
    if agent_mode == "auto" and not body.get("manualReviewed"):
        verify_s = min(verify_s, 3)

    iter_s = 4 if eval_res["allPassed"] else 2
    if eval_res["allPassed"] and 2 <= len(user_msgs) <= 6 and runs >= 3:
        iter_s = 5

    understand_s = 3
    if any(k in all_user_txt for k in ("сложност", "объясн", "почему")) or body.get("manualReviewed"):
        understand_s = 4
    if any(k in all_user_txt for k in ("сложност", "объясн")) and body.get("editedCodeManually"):
        understand_s = 5

    eff_s = 4
    if eval_res["allPassed"] and hints_used == 0 and len(user_msgs) <= 4:
        eff_s = 5
    elif hints_used >= 2 or len(user_msgs) > 7:
        eff_s = 3
    elif not eval_res["allPassed"]:
        eff_s = 2

    weights = [25, 25, 20, 15, 15]
    scores = [prompt_s, verify_s, iter_s, understand_s, eff_s]
    names = ["Постановка запроса", "Проверка ответа ИИ", "Итерации и правки", "Понимание решения", "Эффективность"]
    skill_pct = round(sum((s / 5.0) * w for s, w in zip(scores, weights)))
    test_pct = round((eval_res["passed"] / eval_res["total"]) * 100)
    total = round(skill_pct * (2 / 3) + test_pct * (1 / 3))

    max_i = max(range(5), key=lambda i: scores[i])
    min_i = min(range(5), key=lambda i: scores[i])
    mode_lbl = {"manual": "ручной режим", "approve": "агент с подтверждением", "auto": "авто-агент"}.get(agent_mode, "ручной режим")

    verdict = (
        f"Все {eval_res['passed']} из {eval_res['total']} тестов пройдены ({mode_lbl}). "
        f"Сильная сторона — «{names[max_i]}» ({scores[max_i]}/5). "
        f"Зона роста — «{names[min_i]}» ({scores[min_i]}/5): "
        + ("проверяйте код от ИИ тестами или на примере до интеграции." if min_i == 1 else "уделяйте больше внимания граничным случаям и проверке инвариантов.")
        if eval_res["allPassed"]
        else (
            f"По текущей сессии (запросов: {len(user_msgs)}, запусков тестов: {runs}): "
            f"сильная сторона — «{names[max_i]}» ({scores[max_i]}/5), "
            f"зона роста — «{names[min_i]}» ({scores[min_i]}/5). "
            f"Задача также требует доработки: пройдено {eval_res['passed']} из {eval_res['total']} тестов."
        )
    )

    return {
        "mode": "training",
        "score": total,
        "skillPct": skill_pct,
        "testPct": test_pct,
        "maxScore": 100,
        "testsPassed": eval_res["passed"],
        "testsTotal": eval_res["total"],
        "meta": f"Python 3.11 · Бэкенд-оценка · Запросов к ИИ: {len(user_msgs)} · Запусков тестов: {runs} · Тесты: {eval_res['passed']}/{eval_res['total']}",
        "verdict": verdict,
        "axes": [
            {"name": n, "score": s, "max": 5, "weight": w}
            for n, s, w in zip(names, scores, weights)
        ],
        "hasCustomChanges": True,
        "graderSource": "backend-stub",
    }


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND_DIR), **kwargs)

    def log_message(self, fmt, *args):
        pass  # Keep console clean

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def _send_json(self, obj: dict, status: int = 200, extra_headers: dict | None = None):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra_headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_html(self, html: str, status: int = 200):
        body = html.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _client_ip(self) -> str:
        xff = self.headers.get("X-Forwarded-For", "").strip()
        if xff:
            parts = [p.strip() for p in xff.split(",") if p.strip()]
            if parts:
                # Reverse proxies (Render) append the real client IP at the end; rightmost resists header spoofing.
                return parts[-1]
        return self.client_address[0] if self.client_address else "unknown"

    def _is_https(self) -> bool:
        proto = self.headers.get("X-Forwarded-Proto", "").strip().lower()
        return proto == "https" or os.environ.get("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes")

    def _current_user(self) -> dict | None:
        """Resolve active DB user from signed session cookie (returns user row dict or None)."""
        data = decode_session_cookie(self.headers.get("Cookie"))
        if not data:
            return None
        uid = data.get("uid")
        if uid:
            db = get_db()
            return get_active_user_by_id(db, str(uid), int(data.get("sv") or 1))
        # Legacy email-only cookie fallback (if any old session cookie exists)
        email = verify_session_cookie(self.headers.get("Cookie"))
        if email:
            db = get_db()
            row = db.fetchone("SELECT * FROM users WHERE email = ? AND is_active = 1", (email,))
            if row:
                return row
        return None

    def _require_user(self) -> dict | None:
        """Enforce authenticated DB user on protected /api/* routes."""
        user = self._current_user()
        if user:
            return user
        self._send_json({"ok": False, "error": "Требуется авторизация"}, 401)
        return None

    def _read_json(self) -> tuple[dict | None, int | None]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}, None
        if length > 2 * 1024 * 1024:
            return None, 413
        try:
            raw = self.rfile.read(length)
            parsed = json.loads(raw.decode("utf-8"))
            if not isinstance(parsed, dict):
                return None, 400
            return parsed, None
        except Exception:
            return None, 400

    def _sse_event(self, event_name: str, payload: dict):
        msg = f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode("utf-8")
        self.wfile.write(msg)
        self.wfile.flush()

    def do_GET(self):
        path = self.path.split("?")[0]

        if path == "/auth/login":
            target = "/index.html" if self._current_user() else "/index.html#screen=1:1424"
            self.send_response(302)
            self.send_header("Location", target)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return

        if path in ("/auth/me", "/api/auth/me"):
            db = get_db()
            user = self._current_user()
            return self._send_json({
                "ok": True,
                "authEnabled": True,
                "registrationClosed": True,
                "dbBackend": db.backend_name,
                "authenticated": bool(user),
                "email": user["email"] if user else None,
                "user": serialize_user(db, user) if user else None,
            })

        # Public safe preview of an interview invite code for screen 3.3
        if path == "/api/invitations/preview":
            qs = parse_qs(urlparse(self.path).query)
            code = (qs.get("code") or [""])[0]
            status, payload = preview_interview_invite_code(get_db(), code)
            return self._send_json(payload, status)

        # Minimal unauthenticated health check for Render/uptime probes (leaks zero config/secrets)
        if path == "/api/health":
            user = self._current_user()
            if not user:
                return self._send_json({"ok": True})
            cfg = load_ai_config()
            pub_cfg = sanitize_public_config(cfg)
            lm = get_llm_heartbeat(cfg)
            return self._send_json({
                "ok": True,
                "backend": "python-local",
                "dbBackend": get_db().backend_name,
                "config": pub_cfg,
                "lmStudio": lm,
            })

        if path.startswith("/api/"):
            user = self._require_user()
            if not user:
                return
            db = get_db()

            if path == "/api/profile":
                return self._send_json({"ok": True, "user": serialize_user(db, user)})
            if path == "/api/teams":
                return self._send_json({"ok": True, "teams": list_user_teams(db, user["id"])})
            if path == "/api/invitations/mine":
                status, payload = list_my_invitations(db, user)
                return self._send_json(payload, status)
            if path == "/api/attempts/mine":
                qs = parse_qs(urlparse(self.path).query)
                q_task_id = (qs.get("taskId") or [None])[0]
                status, payload = list_my_attempts(db, user, task_id=q_task_id)
                return self._send_json(payload, status)
            m_att_comments = re.fullmatch(r"/api/attempts/([^/]+)/comments", path)
            if m_att_comments:
                status, payload = list_attempt_comments(db, user, m_att_comments.group(1))
                return self._send_json(payload, status)
            m_att = re.fullmatch(r"/api/attempts/([^/]+)", path)
            if m_att:
                status, payload = get_attempt_detail(db, user, m_att.group(1))
                return self._send_json(payload, status)
            if path == "/api/comparison":
                qs = parse_qs(urlparse(self.path).query)
                status, payload = get_team_comparison(
                    db,
                    user,
                    team_id=(qs.get("teamId") or [None])[0],
                    task_id=(qs.get("taskId") or [None])[0],
                )
                return self._send_json(payload, status)
            if path == "/api/candidates":
                qs = parse_qs(urlparse(self.path).query)
                status, payload = list_team_candidates(
                    db,
                    user,
                    team_id=(qs.get("teamId") or [None])[0],
                    task_id=(qs.get("taskId") or [None])[0],
                    candidate_id=(qs.get("candidateId") or [None])[0],
                    status_filter=(qs.get("status") or [None])[0],
                    q=(qs.get("q") or [None])[0],
                )
                return self._send_json(payload, status)
            if path == "/api/rubric-profiles":
                qs = parse_qs(urlparse(self.path).query)
                status, payload = list_rubric_profiles(db, user, team_id=(qs.get("teamId") or [None])[0])
                return self._send_json(payload, status)
            if path == "/api/team-tasks":
                qs = parse_qs(urlparse(self.path).query)
                status, payload = list_team_tasks(db, user, team_id=(qs.get("teamId") or [None])[0])
                return self._send_json(payload, status)
            m_team_members = re.fullmatch(r"/api/teams/([^/]+)/members", path)
            if m_team_members:
                status, payload = list_team_members(db, user, m_team_members.group(1))
                return self._send_json(payload, status)
            if path == "/api/admin/invite-codes":
                status, payload = list_platform_invite_codes(db, user)
                return self._send_json(payload, status)
            if path == "/api/ai/config":
                return self._send_json(sanitize_public_config(load_ai_config()))
            if path == "/api/ai/heartbeat":
                qs = parse_qs(urlparse(self.path).query)
                force = (qs.get("force") or ["0"])[0] in ("1", "true", "yes")
                return self._send_json(get_llm_heartbeat(load_ai_config(), force=force))
            if path == "/api/tasks":
                return self._send_json({"ok": True, "tasks": list_runnable_tasks()})
            if path == "/api/task/starter":
                qs = parse_qs(urlparse(self.path).query)
                task_id = normalize_task_id((qs.get("taskId") or [None])[0])
                return self._send_json(get_task_payload(task_id))
            return self._send_json({"ok": False, "error": "Not found"}, 404)

        return super().do_GET()

    def do_PATCH(self):
        path = self.path.split("?")[0]
        body, err_code = self._read_json()
        if err_code == 413:
            return self._send_json({"ok": False, "error": "Слишком большой запрос (> 2 МБ)"}, 413)
        if err_code or body is None:
            return self._send_json({"ok": False, "error": "Invalid JSON"}, 400)

        user = self._require_user()
        if not user:
            return
        db = get_db()

        if path == "/api/profile":
            status, payload, updated, refresh_cookie = update_user_profile(db, user, body)
            extra = None
            if updated and refresh_cookie:
                extra = {
                    "Set-Cookie": build_session_cookie(
                        updated["email"],
                        self._is_https(),
                        user_id=updated["id"],
                        session_version=int(updated.get("session_version") or 1),
                    )
                }
            return self._send_json(payload, status, extra_headers=extra)

        m_rp = re.fullmatch(r"/api/rubric-profiles/([^/]+)", path)
        if m_rp:
            status, payload = update_rubric_profile(db, user, m_rp.group(1), body)
            return self._send_json(payload, status)

        m_tt = re.fullmatch(r"/api/team-tasks/([^/]+)", path)
        if m_tt:
            status, payload = upsert_team_task(db, user, body, task_id=m_tt.group(1))
            return self._send_json(payload, status)

        m_draft = re.fullmatch(r"/api/attempts/([^/]+)/draft", path)
        if m_draft:
            status, payload = save_attempt_draft(db, user, m_draft.group(1), body)
            return self._send_json(payload, status)

        return self._send_json({"ok": False, "error": "Not found"}, 404)

    def do_DELETE(self):
        path = self.path.split("?")[0]
        user = self._require_user()
        if not user:
            return
        db = get_db()

        m_rm = re.fullmatch(r"/api/teams/([^/]+)/members/([^/]+)", path)
        if m_rm:
            status, payload = remove_team_member(db, user, m_rm.group(1), m_rm.group(2))
            return self._send_json(payload, status)

        m_rp_del = re.fullmatch(r"/api/rubric-profiles/([^/]+)", path)
        if m_rp_del:
            status, payload = delete_rubric_profile(db, user, m_rp_del.group(1))
            return self._send_json(payload, status)

        m_tt_del = re.fullmatch(r"/api/team-tasks/([^/]+)", path)
        if m_tt_del:
            status, payload = delete_team_task(db, user, m_tt_del.group(1))
            return self._send_json(payload, status)

        return self._send_json({"ok": False, "error": "Not found"}, 404)

    def do_POST(self):
        path = self.path.split("?")[0]
        body, err_code = self._read_json()
        if err_code == 413:
            return self._send_json({"ok": False, "error": "Слишком большой запрос (> 2 МБ)"}, 413)
        if err_code or body is None:
            return self._send_json({"ok": False, "error": "Invalid JSON"}, 400)

        # === Public Auth Endpoints ===
        if path == "/api/auth/register":
            if not check_auth_ip_rate_limit(self._client_ip()):
                return self._send_json({"ok": False, "error": "Слишком много попыток. Попробуйте через несколько минут."}, 429)
            status, payload, user_row = register_user(get_db(), body)
            extra = None
            if user_row:
                extra = {
                    "Set-Cookie": build_session_cookie(
                        user_row["email"],
                        self._is_https(),
                        user_id=user_row["id"],
                        session_version=int(user_row.get("session_version") or 1),
                    )
                }
            return self._send_json(payload, status, extra_headers=extra)

        if path == "/api/auth/login":
            client_ip = self._client_ip()
            login_email = str(body.get("email", "") or "")
            if is_login_rate_limited(client_ip, login_email):
                return self._send_json({"ok": False, "error": "Слишком много неудачных попыток входа. Попробуйте через несколько минут."}, 429)
            status, payload, user_row = login_user(get_db(), login_email, body.get("password", ""))
            extra = None
            if user_row:
                clear_login_failures(client_ip, login_email)
                extra = {
                    "Set-Cookie": build_session_cookie(
                        user_row["email"],
                        self._is_https(),
                        user_id=user_row["id"],
                        session_version=int(user_row.get("session_version") or 1),
                    )
                }
            elif status == 401:
                record_login_failure(client_ip, login_email)
            return self._send_json(payload, status, extra_headers=extra)

        if path in ("/auth/logout", "/api/auth/logout"):
            return self._send_json(
                {"ok": True},
                200,
                extra_headers={"Set-Cookie": build_clear_cookie(self._is_https())},
            )

        if path == "/auth/login-code":
            if not is_auth_enabled() or not is_access_code_mode():
                return self._send_json({"ok": False, "error": "Вход по коду доступа не настроен"}, 400)
            status, payload, email = verify_access_code(body.get("email", ""), body.get("code", ""), self._client_ip())
            extra = {"Set-Cookie": build_session_cookie(email, self._is_https())} if email else None
            return self._send_json(payload, status, extra_headers=extra)

        if path == "/auth/request-code":
            if not is_auth_enabled():
                return self._send_json({"ok": False, "error": "Авторизация отключена"}, 400)
            status, payload = request_otp(body.get("email", ""), self._client_ip())
            return self._send_json(payload, status)

        if path == "/auth/verify-code":
            if not is_auth_enabled():
                return self._send_json({"ok": False, "error": "Авторизация отключена"}, 400)
            status, payload, email = verify_otp(body.get("email", ""), body.get("code", ""))
            extra = {"Set-Cookie": build_session_cookie(email, self._is_https())} if email else None
            return self._send_json(payload, status, extra_headers=extra)

        # === Authenticated API Endpoints ===
        user = self._require_user()
        if not user:
            return
        actor = user["id"]
        db = get_db()

        if path == "/api/profile":
            status, payload, updated, refresh_cookie = update_user_profile(db, user, body)
            extra = None
            if updated and refresh_cookie:
                extra = {
                    "Set-Cookie": build_session_cookie(
                        updated["email"],
                        self._is_https(),
                        user_id=updated["id"],
                        session_version=int(updated.get("session_version") or 1),
                    )
                }
            return self._send_json(payload, status, extra_headers=extra)

        if path == "/api/teams":
            status, payload = create_team(db, user, body.get("name", ""))
            return self._send_json(payload, status)

        if path == "/api/invitations":
            status, payload = create_invitation(db, user, body)
            return self._send_json(payload, status)

        if path == "/api/invitations/accept":
            status, payload = accept_invitation_by_code(db, user, body.get("code", ""))
            return self._send_json(payload, status)

        m_remind = re.fullmatch(r"/api/invitations/([^/]+)/remind", path)
        if m_remind:
            status, payload = remind_invitation(db, user, m_remind.group(1))
            return self._send_json(payload, status)

        m_inv_dec = re.fullmatch(r"/api/invitations/([^/]+)/decision", path)
        if m_inv_dec:
            status, payload = submit_hiring_decision(db, user, m_inv_dec.group(1), body)
            return self._send_json(payload, status)

        if path == "/api/rubric-profiles":
            status, payload = create_rubric_profile(db, user, body)
            return self._send_json(payload, status)

        if path == "/api/team-tasks":
            status, payload = upsert_team_task(db, user, body)
            return self._send_json(payload, status)

        if path == "/api/attempts/start":
            status, payload = start_or_resume_attempt(db, user, body)
            return self._send_json(payload, status)

        m_att_hints = re.fullmatch(r"/api/attempts/([^/]+)/hints", path)
        if m_att_hints:
            status, payload = unlock_attempt_hint(db, user, m_att_hints.group(1), body)
            return self._send_json(payload, status)

        m_att_comp = re.fullmatch(r"/api/attempts/([^/]+)/comprehension-start", path)
        if m_att_comp:
            status, payload = start_attempt_comprehension(db, user, m_att_comp.group(1), body)
            return self._send_json(payload, status)

        m_att_submit = re.fullmatch(r"/api/attempts/([^/]+)/submit", path)
        if m_att_submit:
            if not check_ai_rate_limit(actor):
                return self._send_json({"ok": False, "error": "Превышен лимит запросов к ИИ. Подождите минуту."}, 429)
            status, payload = submit_and_grade_attempt(db, user, m_att_submit.group(1), body, load_ai_config())
            return self._send_json(payload, status)

        m_att_dec = re.fullmatch(r"/api/attempts/([^/]+)/decision", path)
        if m_att_dec:
            status, payload = submit_attempt_decision(db, user, m_att_dec.group(1), body)
            return self._send_json(payload, status)

        m_att_comm = re.fullmatch(r"/api/attempts/([^/]+)/comments", path)
        if m_att_comm:
            status, payload = add_attempt_comment(db, user, m_att_comm.group(1), body)
            return self._send_json(payload, status)

        m_att_reeval = re.fullmatch(r"/api/attempts/([^/]+)/re-evaluate", path)
        if m_att_reeval:
            if not check_ai_rate_limit(actor):
                return self._send_json({"ok": False, "error": "Превышен лимит запросов к ИИ. Подождите минуту."}, 429)
            status, payload = re_evaluate_attempt(db, user, m_att_reeval.group(1), body, load_ai_config())
            return self._send_json(payload, status)

        m_att_override = re.fullmatch(r"/api/attempts/([^/]+)/override", path)
        if m_att_override:
            status, payload = override_attempt_evaluation(db, user, m_att_override.group(1), body)
            return self._send_json(payload, status)

        m_add_mem = re.fullmatch(r"/api/teams/([^/]+)/members", path)
        if m_add_mem:
            status, payload = add_team_member(
                db, user, m_add_mem.group(1), body.get("email", ""), body.get("role", "member")
            )
            return self._send_json(payload, status)

        if path == "/api/admin/invite-codes":
            status, payload = create_platform_invite_code(db, user, body)
            return self._send_json(payload, status)

        if path == "/api/admin/invite-codes/revoke":
            status, payload = revoke_platform_invite_code(db, user, str(body.get("id") or ""))
            return self._send_json(payload, status)

        if path == "/api/admin/demo/reset":
            if not user.get("is_admin") or not user.get("is_demo"):
                return self._send_json({"ok": False, "error": "Доступно только для админского демо-аккаунта."}, 403)
            demo_pass = os.environ.get("DEMO_ADMIN_PASSWORD", "").strip() or "demo1234"
            info = db.ensure_demo_showcase(user["email"], demo_pass, reset=True)
            return self._send_json({"ok": True, "demo": info})

        if path == "/api/ai/config":
            if not user.get("is_admin"):
                return self._send_json(
                    {"ok": False, "error": "Изменять настройки ИИ-провайдера может только администратор."},
                    403,
                )
            if is_config_locked():
                prov = str(body.get("provider") or "").strip().lower()
                if prov not in _VALID_PROVIDERS:
                    return self._send_json({"ok": False, "error": "Неизвестный провайдер ИИ"}, 400)
                target_cfg = build_provider_config(prov)
                if prov == "lmstudio" and not target_cfg.get("baseUrl"):
                    return self._send_json(
                        {"ok": False, "error": "URL туннеля LM Studio (LMSTUDIO_API_URL) не задан на сервере."},
                        400,
                    )
                with _RUNTIME_PROVIDER_LOCK:
                    global _RUNTIME_PROVIDER_OVERRIDE
                    _RUNTIME_PROVIDER_OVERRIDE = prov
                with _HEARTBEAT_LOCK:
                    _HEARTBEAT_CACHE["result"] = None
                    _HEARTBEAT_CACHE["ts"] = 0.0
                return self._send_json({"ok": True, "config": sanitize_public_config(load_ai_config())})
            saved = save_ai_config(body)
            return self._send_json({"ok": True, "config": sanitize_public_config(saved)})

        if path == "/api/ai/test-connection":
            # Read-only health check allowed for ALL authenticated users (non-admins probe only server-configured endpoints -> zero SSRF)
            cfg = load_ai_config()
            prov = str(body.get("provider") or cfg.get("provider") or "neuroadapter").strip().lower()
            if prov not in _VALID_PROVIDERS:
                prov = "neuroadapter"
            if prov == "stub":
                return self._send_json({"ok": True, "provider": "stub", "models": ["offline-stub"]})
            if is_config_locked() or not user.get("is_admin"):
                target_cfg = build_provider_config(prov)
                if prov == "neuroadapter":
                    return self._send_json(probe_neuroadapter(target_cfg))
                return self._send_json(probe_lm_studio(target_cfg.get("baseUrl") or "", target_cfg.get("apiKey") or ""))
            base_cfg = build_provider_config(prov)
            merged_probe = {
                **base_cfg,
                "provider": prov,
                "baseUrl": body.get("baseUrl") or base_cfg.get("baseUrl"),
                "model": body.get("model") or base_cfg.get("model"),
            }
            if prov == "neuroadapter":
                return self._send_json(probe_neuroadapter(merged_probe))
            return self._send_json(probe_lm_studio(merged_probe.get("baseUrl") or "", merged_probe.get("apiKey") or ""))

        def _has_active_interview_for_task(task_id_val: str) -> bool:
            if not user:
                return False
            row_inv = db.fetchone(
                """
                SELECT i.id
                FROM invitations i
                JOIN candidates c ON c.id = i.candidate_id
                WHERE i.task_id = ?
                  AND (c.user_id = ? OR LOWER(c.email) = LOWER(?))
                  AND i.status IN ('invited', 'accepted', 'solving')
                LIMIT 1
                """,
                (task_id_val, user["id"], user.get("email") or ""),
            )
            if row_inv:
                return True
            row_att = db.fetchone(
                """
                SELECT id FROM attempts
                WHERE task_id = ? AND user_id = ? AND mode = 'interview'
                  AND status IN ('in_progress', 'comprehension', 'submitted')
                LIMIT 1
                """,
                (task_id_val, user["id"]),
            )
            return bool(row_att)

        if path == "/api/workspace/run-tests":
            if not check_test_run_rate_limit(actor):
                return self._send_json({"ok": False, "error": "Слишком частые запуски тестов. Подождите минуту."}, 429)
            attempt_id = str(body.get("attemptId") or "").strip()
            if attempt_id:
                status, res = record_attempt_test_run(db, user, attempt_id, body.get("code", ""))
                return self._send_json(res, status)
            task_id = normalize_task_id(body.get("taskId"))
            if _has_active_interview_for_task(task_id):
                return self._send_json({"ok": False, "error": "Для активного собеседования требуется attemptId."}, 403)
            res = run_task_tests(task_id, body.get("code", ""), include_hidden=False)
            return self._send_json(res)

        if path == "/api/ai/evaluate":
            if not check_ai_rate_limit(actor):
                return self._send_json({"error": "Превышен лимит запросов к ИИ. Подождите минуту."}, 429)
            attempt_id = str(body.get("attemptId") or "").strip()
            if attempt_id:
                status, payload = submit_and_grade_attempt(db, user, attempt_id, body, load_ai_config())
                if status == 200 and isinstance(payload.get("evaluation"), dict):
                    return self._send_json(payload["evaluation"], 200)
                return self._send_json(payload, status)
            task_id = normalize_task_id(body.get("taskId"))
            if _has_active_interview_for_task(task_id):
                return self._send_json({"ok": False, "error": "Для активного собеседования оценка выполняется только через attemptId."}, 403)
            res = grade_attempt_with_llm(body, load_ai_config())
            return self._send_json(res)

        if path == "/api/ai/chat":
            if not check_ai_rate_limit(actor):
                return self._send_json({"error": "Превышен лимит запросов к ИИ. Подождите минуту."}, 429)
            attempt_id = str(body.get("attemptId") or "").strip()
            chat_ctx = None
            if attempt_id:
                st_code, chat_ctx, err_msg = prepare_attempt_chat(db, user, attempt_id)
                if err_msg or not chat_ctx:
                    return self._send_json({"ok": False, "error": err_msg or "Чат недоступен."}, st_code)
            else:
                task_id = normalize_task_id(body.get("taskId"))
                if _has_active_interview_for_task(task_id):
                    return self._send_json({"ok": False, "error": "Для активного собеседования чат доступен только в рамках attemptId."}, 403)
            return self._handle_ai_chat_sse(body, attempt_ctx=chat_ctx, db=db)

        return self._send_json({"error": "Not found"}, 404)

    def _handle_ai_chat_sse(self, body: dict, attempt_ctx: dict | None = None, db=None):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()

        cfg = load_ai_config()
        att_row = attempt_ctx.get("attempt") if isinstance(attempt_ctx, dict) else None
        task_id = normalize_task_id(att_row["task_id"] if att_row else body.get("taskId"))
        prompt = body.get("prompt", "")
        if att_row and att_row.get("mode") == "interview":
            # Authoritative server-recorded transcript in interview mode (exclude non-billable failed turns)
            raw_hist = attempt_ctx.get("history") or []
        else:
            raw_hist = body.get("history", [])
        history = []
        for hm in raw_hist:
            if not isinstance(hm, dict):
                continue
            src_l = str(hm.get("source") or "").lower()
            if hm.get("role") != "user" and (hm.get("failed") or hm.get("billable") is False or "offline" in src_l or "no-charge" in src_l):
                if history and history[-1].get("role") == "user":
                    history.pop()
                continue
            history.append(hm)
        current_code = body.get("currentCode", "")
        agent_mode = body.get("agentMode", "approve")
        last_test_result = body.get("lastTestResult")
        tests_stale = bool(body.get("testsStale"))
        spec = load_task_spec(task_id)
        profile = body.get("taskProfile") or spec.get("taskProfile", "debug_existing")
        user_texts = [
            str(m.get("text", "")).strip()
            for m in (history or [])
            if m.get("role") == "user" and str(m.get("text", "")).strip()
        ]
        if str(prompt or "").strip():
            user_texts.append(str(prompt).strip())

        client_disconnected = False

        def _safe_sse(event_name: str, payload: dict) -> bool:
            nonlocal client_disconnected
            if client_disconnected:
                return False
            try:
                self._sse_event(event_name, payload)
                return True
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                client_disconnected = True
                return False

        def _finish_sse(done_payload: dict):
            if client_disconnected:
                return
            if att_row and db is not None:
                try:
                    tok = record_attempt_chat_turn(
                        db,
                        att_row["id"],
                        prompt=prompt,
                        agent_mode=agent_mode,
                        current_code=current_code,
                        res=done_payload,
                    )
                    done_payload = {**done_payload, "attemptId": att_row["id"], "usage": tok}
                except Exception as rec_err:
                    print(f"[ai/chat] attempt record failed: {rec_err.__class__.__name__}: {rec_err}")
            _safe_sse("done", done_payload)

        # === REAL LLM PROXY BRANCH (LM Studio or NeuroAdapter) ===
        if is_live_llm_provider(cfg):
            try:
                res = run_assistant_turn(
                    cfg,
                    history,
                    prompt,
                    current_code,
                    agent_mode,
                    on_token=lambda t: self._sse_event("token", {"text": t}),
                    task_profile=profile,
                    task_id=task_id,
                    on_status=lambda st: self._sse_event("thinking", st),
                    last_test_result=last_test_result,
                    tests_stale=tests_stale,
                )
                _finish_sse(res)
                return
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                client_disconnected = True
                return
            except Exception as e:
                print(f"[ai/chat] LLM fallback ({cfg.get('provider')}): {e.__class__.__name__}")
                # Graceful fallback to backend stub with decision gate applied
                plan = build_stub_agent_reply(prompt, spec)
                gated_stub = apply_gate(plan["text"], plan.get("code"), user_texts, spec, profile, None)
                fallback_text = (
                    "[Бэкенд: LLM-сервер временно недоступен — токены за этот запрос не списаны] "
                    + gated_stub["text"]
                )
                acc = ""
                for i, w in enumerate(fallback_text.split(" ")):
                    acc += (" " if i else "") + w
                    if not _safe_sse("token", {"text": acc}):
                        return
                    time.sleep(0.015)
                _finish_sse({
                    **plan,
                    "text": acc,
                    "code": gated_stub["code"],
                    "snippet": gated_stub["code"],
                    "toolSummary": plan.get("toolSummary") if gated_stub["code"] else None,
                    "source": f"Backend Stub ({provider_display_name(cfg)} offline)",
                    "usage": {"input": 0, "output": 0, "total": 0},
                    "failed": True,
                    "billable": False,
                    "failReason": e.__class__.__name__,
                    "gated": gated_stub["gated"],
                    "pendingDecisions": gated_stub["pendingDecisions"],
                    "decisionsMade": gated_stub["decisionsMade"],
                })
                return

        # === BACKEND STUB STREAMING BRANCH (default fallback) ===
        plan = build_stub_agent_reply(prompt, spec)
        gated_stub = apply_gate(plan["text"], plan.get("code"), user_texts, spec, profile, None)
        acc = ""
        for i, w in enumerate(gated_stub["text"].split(" ")):
            acc += (" " if i else "") + w
            if not _safe_sse("token", {"text": acc}):
                return
            time.sleep(0.018)
        in_tok = 520 + int(len(prompt) * 1.4) + (280 if agent_mode == "auto" else 0)
        out_tok = 180 + int((len(gated_stub["text"]) + len(gated_stub.get("code") or "")) * 0.45)
        _finish_sse({
            **plan,
            "text": acc,
            "code": gated_stub["code"],
            "snippet": gated_stub["code"],
            "toolSummary": plan.get("toolSummary") if gated_stub["code"] else None,
            "source": "Backend Stub · Qwen 4 API",
            "usage": {"input": in_tok, "output": out_tok, "total": in_tok + out_tok},
            "gated": gated_stub["gated"],
            "pendingDecisions": gated_stub["pendingDecisions"],
            "decisionsMade": gated_stub["decisionsMade"],
        })


def main():
    db = get_db()
    srv = ThreadingHTTPServer((HOST, PORT), AppHandler)
    srv.daemon_threads = True
    print(f"Server running at http://{HOST}:{PORT}/index.html (db={db.backend_name}, API: /api/auth/*, /api/profile, /api/teams, /api/ai/*)")
    srv.serve_forever()


if __name__ == "__main__":
    main()
