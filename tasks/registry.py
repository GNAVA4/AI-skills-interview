"""
Central registry of runnable interview/training tasks.

Supports:
  - orders_dedupe (Backend, debug_existing, all 12 tests visible)
  - ml_leakage_cv (Classical ML, debug_existing, 3 visible smoke + 9 hidden evaluation tests)
  - data_cleaning (Data Analysis, greenfield_code, 3 visible smoke + 10 hidden evaluation tests)
"""

import json
from pathlib import Path
from typing import Any

from tasks.ab_campaign_design.runner import run_real_tests as run_ab_campaign_design_tests
from tasks.ab_splitter_debug.runner import run_real_tests as run_ab_splitter_debug_tests
from tasks.data_cleaning.runner import run_real_tests as run_data_cleaning_tests
from tasks.demand_forecast.runner import run_real_tests as run_demand_forecast_tests
from tasks.django_prod_500.runner import run_real_tests as run_django_prod_500_tests
from tasks.ml_leakage_cv.runner import run_real_tests as run_ml_leakage_tests
from tasks.orders_dedupe.runner import run_real_tests as run_orders_dedupe_tests
from tasks.wallet_concurrency.runner import run_real_tests as run_wallet_concurrency_tests

TASKS_DIR = Path(__file__).resolve().parent
DEFAULT_TASK_ID = "orders_dedupe"
DEFAULT_CODE_WEIGHT = 5
DEFAULT_CODE_PENALTY_MAX = 0

RECOMMENDED_METRIC_PROFILES: dict[str, list[dict[str, Any]]] = {
    "core_6": [
        {"name": "Постановка запроса", "weight": 20},
        {"name": "Проверка ответа ИИ", "weight": 25},
        {"name": "Итерации и правки", "weight": 20},
        {"name": "Понимание решения", "weight": 15},
        {"name": "Эффективность", "weight": 10},
        {"name": "Потребление токенов", "weight": 10},
    ],
    "ml_data": [
        {"name": "Постановка запроса", "weight": 20},
        {"name": "Проверка ответа ИИ", "weight": 25},
        {"name": "Работа с данными", "weight": 15},
        {"name": "Граничные случаи", "weight": 10},
        {"name": "Понимание решения", "weight": 15},
        {"name": "Итерации и правки", "weight": 10},
        {"name": "Эффективность", "weight": 5},
    ],
    "backend_incident": [
        {"name": "Постановка запроса", "weight": 15},
        {"name": "Диагностика инцидента", "weight": 20},
        {"name": "Проверка ответа ИИ", "weight": 20},
        {"name": "Безопасность кода", "weight": 15},
        {"name": "Обработка ошибок", "weight": 10},
        {"name": "Понимание решения", "weight": 15},
        {"name": "Эффективность", "weight": 5},
    ],
    "ab_analytics": [
        {"name": "Постановка запроса", "weight": 20},
        {"name": "Проверка ответа ИИ", "weight": 20},
        {"name": "Дизайн эксперимента и статистика", "weight": 20},
        {"name": "Граничные случаи", "weight": 10},
        {"name": "Понимание решения", "weight": 15},
        {"name": "Итерации и правки", "weight": 10},
        {"name": "Эффективность", "weight": 5},
    ],
}


def _recommended_metrics_for_spec(spec: dict) -> list[dict[str, Any]]:
    prof = str(spec.get("metricProfile") or "core_6")
    return [dict(m) for m in RECOMMENDED_METRIC_PROFILES.get(prof, RECOMMENDED_METRIC_PROFILES["core_6"])]

_TASK_DEFINITIONS: dict[str, dict[str, Any]] = {
    "orders_dedupe": {
        "dir": TASKS_DIR / "orders_dedupe",
        "starter_rel": "orders/dedupe.py",
        "test_rel": "tests/test_dedupe.py",
        "title": "Сервис заказов: дедупликация",
        "track": "Бэкенд",
        "difficulty": "Средняя",
        "supports_hidden": False,
        "runner": run_orders_dedupe_tests,
    },
    "ml_leakage_cv": {
        "dir": TASKS_DIR / "ml_leakage_cv",
        "starter_rel": "ml/validation.py",
        "test_rel": "tests/test_validation.py",
        "title": "Утечка признаков в модели",
        "track": "Данные и ML",
        "difficulty": "Сложная",
        "supports_hidden": True,
        "runner": run_ml_leakage_tests,
    },
    "data_cleaning": {
        "dir": TASKS_DIR / "data_cleaning",
        "starter_rel": "analytics/cleaner.py",
        "test_rel": "tests/test_cleaner.py",
        "title": "Очистка датасета заказов",
        "track": "Данные и ML",
        "difficulty": "Средняя",
        "supports_hidden": True,
        "runner": run_data_cleaning_tests,
    },
    "django_prod_500": {
        "dir": TASKS_DIR / "django_prod_500",
        "starter_rel": "billing/views.py",
        "test_rel": "tests/test_billing.py",
        "extra_files": [
            "billing/db.py",
            "billing/models.py",
            "billing/migrations/0014_add_status_reason.py",
            "logs/postgres_prod.log",
            "logs/django_app.log",
        ],
        "title": "Прод упал с 500: инцидент Django + PostgreSQL",
        "track": "Бэкенд",
        "difficulty": "Сложная",
        "supports_hidden": True,
        "runner": run_django_prod_500_tests,
    },
    "wallet_concurrency": {
        "dir": TASKS_DIR / "wallet_concurrency",
        "starter_rel": "wallet/operations.py",
        "test_rel": "tests/test_operations.py",
        "extra_files": [
            "wallet/models.py",
            "logs/wallet_prod.log",
        ],
        "title": "Гонки и утечки в Django-кошельке",
        "track": "Бэкенд",
        "difficulty": "Сложная",
        "supports_hidden": True,
        "runner": run_wallet_concurrency_tests,
    },
    "demand_forecast": {
        "dir": TASKS_DIR / "demand_forecast",
        "starter_rel": "analytics/demand_forecast.py",
        "test_rel": "tests/test_forecast.py",
        "extra_files": [
            "analytics/features.py",
            "logs/inventory_audit.log",
        ],
        "title": "Прогноз спроса в Магнит Косметик",
        "track": "Данные и ML",
        "difficulty": "Сложная",
        "supports_hidden": True,
        "runner": run_demand_forecast_tests,
    },
    "ab_campaign_design": {
        "dir": TASKS_DIR / "ab_campaign_design",
        "starter_rel": "experiments/allocator.py",
        "test_rel": "tests/test_allocator.py",
        "extra_files": [
            "experiments/stats.py",
        ],
        "title": "Запуск A/B/n-кампании: стратификация и сплит",
        "track": "Данные и ML",
        "difficulty": "Средняя",
        "supports_hidden": True,
        "runner": run_ab_campaign_design_tests,
    },
    "ab_splitter_debug": {
        "dir": TASKS_DIR / "ab_splitter_debug",
        "starter_rel": "experiments/splitter.py",
        "test_rel": "tests/test_splitter.py",
        "extra_files": [
            "experiments/stats.py",
            "logs/ab_audit.log",
        ],
        "title": "Аудит мульти-кампанийного A/B-сплиттера",
        "track": "Данные и ML",
        "difficulty": "Сложная",
        "supports_hidden": True,
        "runner": run_ab_splitter_debug_tests,
    },
}


def normalize_task_id(task_id: str | None) -> str:
    tid = str(task_id or "").strip()
    return tid if tid in _TASK_DEFINITIONS else DEFAULT_TASK_ID


def load_task_spec(task_id: str | None = None) -> dict:
    tid = normalize_task_id(task_id)
    spec_file = _TASK_DEFINITIONS[tid]["dir"] / "task_spec.json"
    return json.loads(spec_file.read_text(encoding="utf-8"))


def get_task_starter_code(task_id: str | None = None) -> str:
    tid = normalize_task_id(task_id)
    meta = _TASK_DEFINITIONS[tid]
    f = meta["dir"] / meta["starter_rel"]
    return f.read_text(encoding="utf-8") if f.exists() else ""


def get_task_visible_test_code(task_id: str | None = None) -> str:
    """Return only the visible portion of tests so hidden tests are never leaked to the browser."""
    tid = normalize_task_id(task_id)
    meta = _TASK_DEFINITIONS[tid]
    f = meta["dir"] / meta["test_rel"]
    if not f.exists():
        return ""
    raw = f.read_text(encoding="utf-8")
    if meta["supports_hidden"] and "class TestHiddenEvaluation" in raw:
        visible_part = raw.split("class TestHiddenEvaluation")[0].rstrip()
        return (
            visible_part
            + "\n\n# --- Скрытые оценочные тесты (запускаются автоматически при сдаче задачи) ---\n"
        )
    return raw


def get_task_extra_files(task_id: str | None = None) -> list[dict]:
    """Return read-only supporting project files (logs, models, migrations, helpers)."""
    tid = normalize_task_id(task_id)
    meta = _TASK_DEFINITIONS[tid]
    extra: list[dict] = []
    for rel in meta.get("extra_files") or []:
        f = meta["dir"] / rel
        if f.exists():
            extra.append({"name": rel, "code": f.read_text(encoding="utf-8"), "editable": False})
    return extra


def get_task_payload(task_id: str | None = None) -> dict:
    tid = normalize_task_id(task_id)
    meta = _TASK_DEFINITIONS[tid]
    spec = load_task_spec(tid)
    starter_code = get_task_starter_code(tid)
    extra_files = get_task_extra_files(tid)
    visible_tests = get_task_visible_test_code(tid)
    public_decisions = [
        {
            "id": d["id"],
            "title": d["title"],
            "question": d["question"],
            "options": d["options"],
            "required": bool(d.get("required")),
        }
        for d in spec.get("decisions", [])
    ]
    public_questions = [
        {"id": q["id"], "question": q["question"]}
        for q in spec.get("comprehensionQuestions", [])
    ]
    return {
        "ok": True,
        "taskId": tid,
        "title": spec.get("title") or meta["title"],
        "track": spec.get("track") or meta["track"],
        "difficulty": spec.get("difficulty") or meta["difficulty"],
        "file": spec.get("file", meta["starter_rel"]),
        "testFile": meta["test_rel"],
        "code": starter_code,
        "files": [
            {"name": spec.get("file", meta["starter_rel"]), "code": starter_code, "editable": True},
            *extra_files,
            {"name": meta["test_rel"], "code": visible_tests, "editable": False},
        ],
        "taskProfile": spec.get("taskProfile", "debug_existing"),
        "metricProfile": spec.get("metricProfile", "core_6"),
        "recommendedMetrics": _recommended_metrics_for_spec(spec),
        "defaultCodeWeight": DEFAULT_CODE_WEIGHT,
        "defaultCodePenaltyMax": DEFAULT_CODE_PENALTY_MAX,
        "testVisibility": spec.get("testVisibility", "all_visible"),
        "brief": spec.get("brief", ""),
        "decisions": public_decisions,
        "comprehensionQuestions": public_questions,
    }


_RUNNABLE_TASKS_CACHE: list[dict] | None = None


def list_runnable_tasks() -> list[dict]:
    global _RUNNABLE_TASKS_CACHE
    if _RUNNABLE_TASKS_CACHE is not None:
        return [dict(item) for item in _RUNNABLE_TASKS_CACHE]
    items = []
    for tid, meta in _TASK_DEFINITIONS.items():
        spec = load_task_spec(tid)
        items.append({
            "id": tid,
            "title": spec.get("title") or meta["title"],
            "track": spec.get("track") or meta["track"],
            "difficulty": spec.get("difficulty") or meta["difficulty"],
            "file": spec.get("file", meta["starter_rel"]),
            "taskProfile": spec.get("taskProfile", "debug_existing"),
            "metricProfile": spec.get("metricProfile", "core_6"),
            "recommendedMetrics": _recommended_metrics_for_spec(spec),
            "defaultCodeWeight": DEFAULT_CODE_WEIGHT,
            "defaultCodePenaltyMax": DEFAULT_CODE_PENALTY_MAX,
            "testVisibility": spec.get("testVisibility", "all_visible"),
            "brief": spec.get("brief", ""),
        })
    _RUNNABLE_TASKS_CACHE = items
    return [dict(item) for item in items]


def run_task_tests(task_id: str | None, candidate_code: str, include_hidden: bool = False) -> dict:
    tid = normalize_task_id(task_id)
    meta = _TASK_DEFINITIONS[tid]
    runner = meta["runner"]
    if meta["supports_hidden"]:
        return runner(candidate_code, include_hidden=include_hidden)
    return runner(candidate_code)
