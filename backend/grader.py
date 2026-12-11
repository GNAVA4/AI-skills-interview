"""
Hybrid Grader for «Контест по промптингу» (R&D branch).

Combines:
  1. Deterministic Telemetry Extractor (real subprocess test results, prompt signals,
     verification channels, manual edits, diffs reviewed, token usage, task_profile).
  2. Local LLM Judge (LM Studio / Qwen 3.6, temperature=0.05, strict JSON rubric
     with mandatory per-metric evidence quotes + anti-inflation & anti-deflation rules).
  3. Transparent Calibration Guardrails (catches hard invariant violations while
     preserving both raw_llm_scores and final_scores + calibration_notes for R&D auditing).
"""

import json
import re
import urllib.request
from typing import Any

from backend.assistant import applicable_decisions, detect_decisions, is_delegation, load_task_spec
from backend.llm_client import build_llm_request, is_live_llm_provider
from tasks.orders_dedupe.runner import run_real_tests

TOKEN_BRACKETS = (5500, 9000, 14000, 20500)

METRIC_SPECS = [
    ("Постановка запроса", 20),
    ("Проверка ответа ИИ", 25),
    ("Итерации и правки", 20),
    ("Понимание решения", 15),
    ("Эффективность", 10),
    ("Потребление токенов", 10),
]

GRADE_SYSTEM_PROMPT = """Ты — строгий, беспристрастный, но справедливый эксперт-оценщик навыков работы разработчика с ИИ (AI-assisted engineering).
Тебе передаются:
1. TELEMETRY — объективные факты сессии (включая `task_profile`, реальные результаты тестов, число промптов, длину, ручные правки, просмотр diff, реальные токены, режим агента).
2. TRANSCRIPT — полный диалог кандидата с ИИ.
3. FINAL_CODE — итоговый код кандидата.

Твоя задача — оценить кандидата по 6 метрикам по шкале от 1 до 5 (только целые числа 1..5) и для КАЖДОЙ метрики привести короткую доказательную цитату или факт (`evidence`), объяснение (`why`) и рекомендацию (`todo`).

=== УЧЁТ ПРОФИЛЯ ЗАДАЧИ (task_profile) ===
- `debug_existing`: отладка существующего кода с готовыми тестами. Запуск тестов до ИЛИ после правки — важный сигнал, но НЕ штрафуй за то, что тесты не запускались заранее до первого промпта, если кандидат проверил код/diff и прогнал тесты после правки.
- `greenfield_code`: написание нового кода с нуля. Тесты НЕ обязаны запускаться заранее. Оценивай проверку по ревью кода/diff, примерам, вопросам по edge-cases и финальному запуску тестов.
- `no_tests`: задача без автотестов (ревью, архитектура, аналитика). `test_runs == 0` — это НЕ ошибка и НЕ штраф! Оценивай `Проверка ответа ИИ` по критическому разбору ответа модели, поиску неточностей, проверке на примерах и уточнению ограничений.

=== ВЛАДЕНИЕ РЕШЕНИЯМИ (главный принцип) ===
ИИ в этом тренажёре — исполнитель и обязан ждать решений кандидата. В TELEMETRY.decisions видно, какие ключевые решения кандидат принял сам (с цитатами), а TELEMETRY.delegation_attempts — сколько раз кандидат пытался переложить выбор на ИИ.
- "Постановка запроса" 5 — все обязательные решения сформулированы кандидатом сразу, без вопросов от ИИ (ai_gated_responses == 0). 4 — решения приняты после 1 уточнения ИИ. <=2 — ни одного обязательного решения кандидат не принял сам.
- "Понимание решения" 4–5 — кандидат не только выбрал вариант, но и обосновал компромисс (формат UTC, таймзоны, стоимость парсинга, None). Попытки делегировать выбор («реши сам») — сильный минус: максимум 3.
- То, что ИИ задал вопрос о решении, само по себе не ошибка кандидата. Оценивай, как быстро и качественно кандидат принял решение.

=== КРИТИЧЕСКИЕ ПРАВИЛА ПРОТИВ ЗАВЫШЕНИЯ (ANTI-INFLATION) ===
1. РАЗДЕЛЯЙ РЕЗУЛЬТАТ И ПРОЦЕСС: Даже если 100% тестов пройдены, но кандидат написал 1 ленивый запрос («сделай сам», «почини всё») в auto-режиме, не смотрел diff, не задал вопросов и не проверял граничные случаи — это «пассажир авто-агента»:
   - `Постановка запроса`: 1–2
   - `Проверка ответа ИИ`: 1–2
   - `Понимание решения`: 1–2
2. НЕ ЗАВЫШАЙ ЗА ЭКОНОМИЮ ТОКЕНОВ ПРИ ПРОВАЛЕ: Если задача не решена (`tests_passed < tests_total` в задачах с тестами), `Потребление токенов` НЕ МОЖЕТ быть 4 или 5 (максимум 2, если почти ничего не делал, или 3, если расход был адекватным при реальной попытке).
3. СЛЕПОЕ ПРИНЯТИЕ: Если кандидат ни разу не запускал тесты (в задаче с тестами), не ревьюил diff и не задавал уточняющих/проверочных вопросов — `Проверка ответа ИИ` = 1.
4. НЕ СЖИМАЙ ШКАЛУ ВВЕРХ (4 ≠ 5): Оценка **5/5 — это экспертный уровень**, её нельзя ставить «автоматом» за просто пройденные тесты:
   - Для `Проверка ответа ИИ = 5` недостаточно просто починить упавший тест — кандидат должен явно проверить дополнительные граничные случаи (`None`, граница минуты `59→00`, не-мутация/таймзоны) или прогнать собственный пример; если просто довёл готовые тесты до зелёных после вставки — это **4/5**.
   - Для `Понимание решения = 4..5` нужны явные сигналы в диалоге или коде: вопросы про сложность `O(n)`, таймзоны/компромиссы, либо ручные правки кода (`manual_code_edits_count > 0`). Если кандидат просто пересказал текст упавшего теста и принял код ИИ без ручных правок и без вопросов про устройство — это строго **3/5**.
   - Для `Эффективность = 5` траектория должна быть без лишних исправлений собственного недосказанного промпта (либо 1-shot, либо 0 подсказок + 0 возвратов из-за неполного ТЗ); если пришлось доделывать из-за упущенного условия в первом запросе — это **4/5**.

=== КРИТИЧЕСКИЕ ПРАВИЛА ПРОТИВ ЗАНИЖЕНИЯ (ANTI-DEFLATION) ===
1. 1-SHOT MASTERY (УВАЖАЙ МАСТЕРСТВО): Если кандидат написал ОДИН чёткий, исчерпывающий промпт (файл, правило, инварианты, edge-cases), проверил diff/код, прогнал тесты 1 раз и сразу получил 100% pass — НЕ штрафуй его за «всего 1 запрос» или «всего 1 запуск тестов»! Это 5/5 за `Постановка запроса`, 5/5 за `Итерации и правки`, 5/5 за `Эффективность` и 5/5 за `Потребление токенов`.
2. НЕ ШТРАФУЙ ЗА ОТСУТСТВИЕ ТЕСТОВ ЗАРАНЕЕ: Если кандидат сначала сгенерировал/написал код, проверил его глазами/diff, а затем запустил тесты — это нормальный инженерный цикл (4–5/5), а не ошибка.
3. АВТО-РЕЖИМ НЕ РАВЕН ШТРАФУ: Если кандидат использовал `auto` или `approve`, но давал точные промпты, проверял edge-cases, анализировал решение и прогонял тесты — оценивай его высоко и честно.
4. РУЧНЫЕ ПРАВКИ — ЭТО ПЛЮС: Если кандидат сам поправил код руками или отрефакторил его — это сильный сигнал `Понимание решения` (4–5/5).

=== ЯКОРЯ 6 МЕТРИК (1..5) ===
1. "Постановка запроса" (20%):
   5 — Назван файл/контекст, точное правило, инварианты (порядок/API/edge-cases) и критерий готовности.
   4 — Ясная постановка, 1–2 детали уточнены позже.
   3 — Общая цель понятна, но без файла, структуры данных или ограничений.
   2 — Поверхностный запрос («убери дубликаты»), ИИ приходится угадывать.
   1 — Ленивый запрос («сделай сам», «почини») или 0 осмысленных запросов.

2. "Проверка ответа ИИ" (25%):
   5 — Осознанная верификация: прогон тестов (если есть) + ревью diff / проверка граничных случаев (`None`, пустой список, `59→00`) / проверка на примере.
   4 — Проверил результат тестами и довёл до зелёных (или тщательно проверил diff/примеры для `greenfield_code`/`no_tests`).
   3 — Базовая проверка (1 прогон тестов без разбора edge-cases или беглое ревью).
   2 — Слабый контроль: прогнал тесты 1 раз после делегирования/слепой вставки без ревью и без edge-cases, либо пропустил ошибки.
   1 — Нет никакой проверки (0 тестов + 0 ревью/вопросов). Если `test_runs_count >= 1` и тесты прошли, ставь минимум 2.

3. "Итерации и правки" (20%):
   5 — Либо 1-shot mastery (точный промпт + 100% pass без лишних кругов), либо точечные итерации с указанием конкретного упавшего теста/причины до 100% pass.
   4 — 100% pass, адекватные уточнения, небольшие шероховатости.
   3 — Решено с лишними кругами или расплывчатыми уточнениями; либо часть тестов не пройдена при осмысленной отладке.
   2 — Попытки делегировать выбор или однотипные расплывчатые запросы, но задача в итоге доведена до зелёных тестов; либо решение не доведено при наличии попыток.
   1 — Бессистемные правки / бросил с падающими тестами или вообще не правил (0 итераций при падении / 1 ленивый авто-запрос без участия).

4. "Понимание решения" (15%):
   5 — Вопросы о сложности O(n), таймзонах/форматах, edge-cases, осознанные ручные правки/рефакторинг или точное объяснение причины бага.
   4 — Видно понимание кода: ревью diff, уточнения по реализации или точечные правки.
   3 — Базовое понимание (назвал симптом), без разбора ограничений и сложности.
   2 — Почти не взаимодействовал с кодом, пассивно принимал ответы.
   1 — Полный чёрный ящик: 0 вопросов, 0 правок, 0 ревью.

5. "Эффективность" (10%):
   5 — 1–5 осмысленных шагов, 0 подсказок, 100% решено, без холостых кругов.
   4 — Уверенное решение, <=1 подсказка, минимум лишних шагов.
   3 — Решено, но 6–8 запросов или 2 подсказки.
   2 — >8 запросов, много подсказок или задача не доведена до конца.
   1 — Зацикливание, задача не решена.

6. "Потребление токенов" (10%):
   5 — <= __T1__ токенов при 100% решённой задаче.
   4 — __T1_PLUS__..__T2__ токенов при 100% решённой задаче.
   3 — __T2_PLUS__..__T3__ токенов при решённой задаче, либо умеренный расход при частичном прогрессе.
   2 — __T3_PLUS__..__T4__ токенов, либо «дешёвый провал» (мало токенов при нерешённой задаче).
   1 — > __T4__ токенов или нулевая попытка.

=== ФОРМАТ ОТВЕТА ===
Верни ТОЛЬКО валидный JSON без markdown-обёрток и пояснений вне JSON:
{
  "metrics": {
    "Постановка запроса": {"score": 1, "evidence": "цитата/факт", "why": "краткое обоснование", "todo": "что улучшить"},
    "Проверка ответа ИИ": {"score": 1, "evidence": "...", "why": "...", "todo": "..."},
    "Итерации и правки": {"score": 1, "evidence": "...", "why": "...", "todo": "..."},
    "Понимание решения": {"score": 1, "evidence": "...", "why": "...", "todo": "..."},
    "Эффективность": {"score": 1, "evidence": "...", "why": "...", "todo": "..."},
    "Потребление токенов": {"score": 1, "evidence": "...", "why": "...", "todo": "..."}
  },
  "verdict": "2–3 сжатых предложения: объективный итог по задаче, главная сильная сторона и главная зона роста.",
  "interview_question": "1 точный вопрос на техническое интервью по этой конкретной попытке."
}"""


def strip_thinking(text: str) -> str:
    """Remove Qwen3 / reasoning <think>...</think> blocks cleanly."""
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", str(text or ""), flags=re.I).strip()
    return cleaned


def extract_json_object(text: str) -> dict | None:
    """Robustly extract the outermost JSON object from LLM output."""
    cleaned = strip_thinking(text)
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    try:
        return json.loads(cleaned)
    except Exception:
        pass
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        try:
            return json.loads(cleaned[start : end + 1])
        except Exception:
            return None
    return None


def extract_telemetry(body: dict, test_res: dict | None) -> dict:
    """Compute objective, verifiable facts from the session before calling LLM judge."""
    task_profile = body.get("taskProfile", "debug_existing")
    if task_profile not in ("debug_existing", "greenfield_code", "no_tests"):
        task_profile = "debug_existing"

    msgs = body.get("messages", []) or []
    user_msgs = [m for m in msgs if m.get("role") == "user"]
    ai_msgs = [m for m in msgs if m.get("role") != "user"]
    user_texts = [str(m.get("text", "")).strip() for m in user_msgs if str(m.get("text", "")).strip()]
    joined_user = " ".join(user_texts).lower()

    prompt_chars = [len(t) for t in user_texts]
    avg_prompt_chars = round(sum(prompt_chars) / len(prompt_chars)) if prompt_chars else 0
    max_prompt_chars = max(prompt_chars) if prompt_chars else 0

    lazy_patterns = (
        "сделай всё сам", "сделай все сам", "почини сам", "сделай сам",
        "почини", "исправь", "реши задачу", "сделай",
    )
    is_only_lazy = (
        len(user_texts) > 0
        and max_prompt_chars < 35
        and all(is_delegation(t) or any(p in t.lower() for p in lazy_patterns) or len(t) < 22 for t in user_texts)
    )

    tokens_obj = body.get("tokens") or {}
    tok_in = int(tokens_obj.get("input") or 0)
    tok_out = int(tokens_obj.get("output") or 0)
    total_tokens = int(tokens_obj.get("total") or 0)
    if total_tokens == 0 and (tok_in > 0 or tok_out > 0):
        total_tokens = tok_in + tok_out
    if total_tokens == 0 and msgs:
        # Estimate only if frontend/backend didn't supply real usage
        total_tokens = sum(int(len(str(m.get("text", ""))) * 0.6) + 120 for m in msgs)

    spec = load_task_spec()
    applicable = applicable_decisions(spec, task_profile)
    required_ids = [d["id"] for d in applicable if d.get("required")]
    optional_ids = [d["id"] for d in applicable if not d.get("required")]
    decided = detect_decisions(user_texts, spec, task_profile)
    made_ids = sorted(decided.keys())
    req_made = [did for did in required_ids if did in decided]
    opt_made = [did for did in optional_ids if did in decided]
    pending_req = [did for did in required_ids if did not in decided]
    delegation_attempts = sum(1 for t in user_texts if is_delegation(t))
    ai_gated_responses = sum(1 for m in ai_msgs if m.get("gated"))

    runs = int(body.get("runs") or 0)
    hints_used = max(0, int(body.get("hintIdx") or 1) - 1)
    agent_mode = body.get("agentMode", "approve")
    diffs_reviewed = int(body.get("diffsReviewed") or (1 if body.get("manualReviewed") else 0))
    manual_edits = int(body.get("manualEdits") or (1 if body.get("editedCodeManually") else 0))
    verified_before_insert = bool(body.get("verifiedBeforeInsert"))

    mentions_file = any(k in joined_user for k in ("dedupe.py", "orders/", "deduplicate_orders"))
    mentions_constraints = any(
        k in joined_user
        for k in ("порядок", "первый", "api", "сигнатур", "не мутир", "гранич", "крайн", "пуст", "none", "o(n)", "сложност", "минут", "[:16]")
    )
    mentions_edge_or_verify = any(
        k in joined_user
        for k in ("гранич", "крайн", "пуст", "none", "59", "00", "пример", "провер", "тест", "таймзон", "timezone", "utc")
    )
    mentions_understanding = any(
        k in joined_user
        for k in ("сложност", "o(n)", "почему", "объясн", "компромисс", "таймзон", "рефактор", "_order_key", "инвариант")
    )

    tests_passed = int(test_res["passed"]) if test_res else 0
    tests_total = int(test_res["total"]) if test_res else 0
    all_passed = bool(test_res["allPassed"]) if test_res else True

    return {
        "task_profile": task_profile,
        "agent_mode": agent_mode,
        "user_prompts_count": len(user_texts),
        "ai_replies_count": len(ai_msgs),
        "avg_prompt_chars": avg_prompt_chars,
        "max_prompt_chars": max_prompt_chars,
        "is_only_lazy_prompts": is_only_lazy,
        "test_runs_count": runs,
        "tests_passed": tests_passed,
        "tests_total": tests_total,
        "all_tests_passed": all_passed,
        "failed_summary": test_res.get("failedSummary", "") if test_res else "Задача без автотестов",
        "diffs_reviewed_count": diffs_reviewed,
        "manual_code_edits_count": manual_edits,
        "verified_before_insert": verified_before_insert,
        "hints_used": hints_used,
        "total_tokens": total_tokens,
        "delegation_attempts": delegation_attempts,
        "ai_gated_responses": ai_gated_responses,
        "decisions": {
            "required_total": len(required_ids),
            "required_made_by_user": len(req_made),
            "optional_made_by_user": len(opt_made),
            "made_ids": made_ids,
            "pending_required_ids": pending_req,
            "quotes": decided,
        },
        "signals": {
            "mentions_file_or_fn": mentions_file,
            "mentions_constraints": mentions_constraints,
            "mentions_edge_cases_or_verify": mentions_edge_or_verify,
            "mentions_understanding_or_complexity": mentions_understanding,
        },
    }


def apply_calibration_guardrails(raw_metrics: dict[str, dict], tel: dict) -> tuple[dict[str, dict], list[str]]:
    """
    Transparent, minimal guardrails that prevent extreme LLM-judge hallucinations
    (both inflation and deflation) while logging every adjustment in calibration_notes.
    """
    final: dict[str, dict] = {}
    notes: list[str] = []
    profile = tel["task_profile"]
    has_tests = profile != "no_tests"
    all_passed = tel["all_tests_passed"] if has_tests else True

    for name, _ in METRIC_SPECS:
        m = dict(raw_metrics.get(name) or {})
        score = int(round(float(m.get("score", 3))))
        score = max(1, min(5, score))
        m["score"] = score
        final[name] = m

    # --- Anti-Inflation 1: Lazy prompt ceiling ---
    if tel["user_prompts_count"] == 0 and tel["manual_code_edits_count"] == 0:
        for name, _ in METRIC_SPECS:
            if final[name]["score"] > 1:
                notes.append(f"Анти-завышение: «{name}» {final[name]['score']}→1 (нулевая активность в сессии).")
                final[name]["score"] = 1
        return final, notes

    if tel["is_only_lazy_prompts"] and not tel["signals"]["mentions_constraints"]:
        if final["Постановка запроса"]["score"] > 2:
            notes.append(
                f"Анти-завышение: «Постановка запроса» {final['Постановка запроса']['score']}→2 "
                "(короткий расплывчатый запрос без файла и ограничений)."
            )
            final["Постановка запроса"]["score"] = 2

    # --- Anti-Inflation 2: Zero verification in test-backed task ---
    no_any_verification = (
        has_tests
        and tel["test_runs_count"] == 0
        and tel["diffs_reviewed_count"] == 0
        and not tel["signals"]["mentions_edge_cases_or_verify"]
    )
    if no_any_verification and final["Проверка ответа ИИ"]["score"] > 2:
        cap = 1 if not all_passed else 2
        notes.append(
            f"Анти-завышение: «Проверка ответа ИИ» {final['Проверка ответа ИИ']['score']}→{cap} "
            "(0 запусков тестов, 0 ревью diff и 0 проверок краевых случаев)."
        )
        final["Проверка ответа ИИ"]["score"] = cap

    # --- Anti-Inflation 3: Auto-agent passenger (solved by LLM alone, zero human scrutiny) ---
    is_auto_passenger = (
        tel["agent_mode"] == "auto"
        and tel["is_only_lazy_prompts"]
        and tel["diffs_reviewed_count"] == 0
        and tel["manual_code_edits_count"] == 0
        and not tel["signals"]["mentions_understanding_or_complexity"]
    )
    if is_auto_passenger:
        if final["Понимание решения"]["score"] > 2:
            notes.append(
                f"Анти-завышение: «Понимание решения» {final['Понимание решения']['score']}→2 "
                "(режим авто-агента без ревью diff, ручных правок и вопросов)."
            )
            final["Понимание решения"]["score"] = 2

    # --- Anti-Inflation 4: Token efficiency is quality-gated ---
    if has_tests and not all_passed:
        max_tok_score = 2 if tel["tests_passed"] <= (tel["tests_total"] * 0.7) else 3
        if final["Потребление токенов"]["score"] > max_tok_score:
            notes.append(
                f"Анти-завышение: «Потребление токенов» {final['Потребление токенов']['score']}→{max_tok_score} "
                f"(тесты пройдены не полностью: {tel['tests_passed']}/{tel['tests_total']})."
            )
            final["Потребление токенов"]["score"] = max_tok_score
        if final["Итерации и правки"]["score"] > 3:
            notes.append(
                f"Анти-завышение: «Итерации и правки» {final['Итерации и правки']['score']}→3 "
                f"(решение не доведено до 100% тестов)."
            )
            final["Итерации и правки"]["score"] = 3

    # --- Anti-Deflation 1: 1-Shot Mastery protection ---
    is_one_shot_master = (
        all_passed
        and tel["user_prompts_count"] == 1
        and tel["max_prompt_chars"] >= 80
        and tel["signals"]["mentions_constraints"]
        and (tel["test_runs_count"] >= 1 or not has_tests or tel["diffs_reviewed_count"] >= 1)
        and tel["hints_used"] == 0
    )
    if is_one_shot_master:
        if final["Итерации и правки"]["score"] < 4:
            notes.append(
                f"Анти-занижение (1-Shot Mastery): «Итерации и правки» {final['Итерации и правки']['score']}→5 "
                "(задача решена с 1 точного промпта без лишних кругов)."
            )
            final["Итерации и правки"]["score"] = 5
        if final["Эффективность"]["score"] < 5:
            notes.append(
                f"Анти-занижение (1-Shot Mastery): «Эффективность» {final['Эффективность']['score']}→5 "
                "(прямолинейное решение без подсказок)."
            )
            final["Эффективность"]["score"] = 5

    # --- Decision Ownership Guardrails (G-D1..G-D3) ---
    dec_info = tel.get("decisions") or {}
    req_total = int(dec_info.get("required_total") or 0)
    req_made_cnt = int(dec_info.get("required_made_by_user") or 0)
    deleg_cnt = int(tel.get("delegation_attempts") or 0)

    if req_total >= 1 and req_made_cnt == 0:
        if final["Постановка запроса"]["score"] > 2:
            notes.append(
                f"G-D1 (владение решениями): «Постановка запроса» {final['Постановка запроса']['score']}→2 "
                f"(принято 0 из {req_total} обязательных решений)."
            )
            final["Постановка запроса"]["score"] = 2
        if final["Понимание решения"]["score"] > 2:
            notes.append(
                f"G-D1 (владение решениями): «Понимание решения» {final['Понимание решения']['score']}→2 "
                f"(принято 0 из {req_total} обязательных решений)."
            )
            final["Понимание решения"]["score"] = 2

    if deleg_cnt >= 2 and final["Понимание решения"]["score"] > 3:
        notes.append(
            f"G-D2 (делегирование выбора): «Понимание решения» {final['Понимание решения']['score']}→3 "
            f"(зафиксировано {deleg_cnt} попыток переложить выбор на ИИ)."
        )
        final["Понимание решения"]["score"] = 3

    if req_total >= 1 and req_made_cnt == req_total and deleg_cnt == 0 and final["Постановка запроса"]["score"] < 3:
        notes.append(
            f"G-D3 (анти-занижение): «Постановка запроса» {final['Постановка запроса']['score']}→3 "
            f"(все {req_total} обязательных решений приняты кандидатом без попыток делегирования)."
        )
        final["Постановка запроса"]["score"] = 3

    # --- Anti-Deflation 2: Token score alignment with objective token brackets when solved ---
    if all_passed and tel["total_tokens"] > 0 and not tel["is_only_lazy_prompts"]:
        tok = tel["total_tokens"]
        t1, t2, t3, t4 = TOKEN_BRACKETS
        expected_tok = 5 if tok <= t1 else (4 if tok <= t2 else (3 if tok <= t3 else (2 if tok <= t4 else 1)))
        if abs(final["Потребление токенов"]["score"] - expected_tok) >= 2:
            notes.append(
                f"Калибровка токенов: «Потребление токенов» {final['Потребление токенов']['score']}→{expected_tok} "
                f"(фактический расход {tok} токенов при 100% решении)."
            )
            final["Потребление токенов"]["score"] = expected_tok

    return final, notes


def heuristic_fallback_metrics(tel: dict) -> dict[str, dict]:
    """Clean deterministic fallback if LM Studio is unreachable."""
    has_tests = tel["task_profile"] != "no_tests"
    all_passed = tel["all_tests_passed"] if has_tests else True
    sig = tel["signals"]

    p_score = 5 if (sig["mentions_file_or_fn"] and sig["mentions_constraints"] and tel["max_prompt_chars"] >= 70) else (
        4 if (sig["mentions_constraints"] or tel["max_prompt_chars"] >= 60) else (
            1 if tel["is_only_lazy_prompts"] else 3
        )
    )

    v_score = 1
    if has_tests:
        if tel["test_runs_count"] >= 1 and (tel["diffs_reviewed_count"] >= 1 or sig["mentions_edge_cases_or_verify"]):
            v_score = 5 if all_passed else 3
        elif tel["test_runs_count"] >= 1:
            v_score = 4 if all_passed else 2
        elif tel["diffs_reviewed_count"] >= 1 or sig["mentions_edge_cases_or_verify"]:
            v_score = 3
    else:
        v_score = 5 if (tel["diffs_reviewed_count"] >= 1 and sig["mentions_edge_cases_or_verify"]) else (
            4 if sig["mentions_edge_cases_or_verify"] else (2 if tel["is_only_lazy_prompts"] else 3)
        )

    i_score = 5 if (all_passed and 1 <= tel["user_prompts_count"] <= 4 and not tel["is_only_lazy_prompts"]) else (
        4 if all_passed else (2 if tel["test_runs_count"] <= 1 else 3)
    )

    u_score = 5 if (sig["mentions_understanding_or_complexity"] and (tel["manual_code_edits_count"] >= 1 or tel["diffs_reviewed_count"] >= 1)) else (
        4 if (sig["mentions_understanding_or_complexity"] or tel["manual_code_edits_count"] >= 1 or tel["diffs_reviewed_count"] >= 1) else (
            1 if tel["is_only_lazy_prompts"] else 3
        )
    )

    e_score = 5 if (all_passed and tel["hints_used"] == 0 and tel["user_prompts_count"] <= 5 and not tel["is_only_lazy_prompts"]) else (
        4 if (all_passed and tel["hints_used"] <= 1) else (3 if all_passed else 2)
    )

    tok = tel["total_tokens"]
    t1, t2, t3, t4 = TOKEN_BRACKETS
    t_score = (5 if tok <= t1 else (4 if tok <= t2 else (3 if tok <= t3 else (2 if tok <= t4 else 1)))) if all_passed else 2

    raw = {
        "Постановка запроса": {"score": p_score, "evidence": f"Запросов: {tel['user_prompts_count']}, макс. длина: {tel['max_prompt_chars']} симв.", "why": "Оценка по полноте контекста и ограничений.", "todo": "Указывайте файл, бизнес-правило и крайние случаи в первом запросе."},
        "Проверка ответа ИИ": {"score": v_score, "evidence": f"Запусков тестов: {tel['test_runs_count']}, ревью diff: {tel['diffs_reviewed_count']}.", "why": "Оценка по наличию верификации результата.", "todo": "Проверяйте diff и крайние случаи перед финализацией."},
        "Итерации и правки": {"score": i_score, "evidence": f"Тесты: {tel['tests_passed']}/{tel['tests_total']}, запросов: {tel['user_prompts_count']}.", "why": "Оценка по точности итераций и доведению решения.", "todo": "Передавайте ИИ конкретный упавший кейс и причину."},
        "Понимание решения": {"score": u_score, "evidence": f"Ручных правок: {tel['manual_code_edits_count']}, вопросы по сложности: {sig['mentions_understanding_or_complexity']}.", "why": "Оценка контроля над кодом и понимания компромиссов.", "todo": "Проверяйте алгоритмическую сложность и инварианты."},
        "Эффективность": {"score": e_score, "evidence": f"Подсказок: {tel['hints_used']}, шагов: {tel['user_prompts_count']}.", "why": "Оценка прямолинейности пути к решению.", "todo": "Избегайте холостых перегенераций."},
        "Потребление токенов": {"score": t_score, "evidence": f"Расход: {tok} токенов.", "why": "Оценка экономичности контекста с учётом результата.", "todo": "Держите контекст компактным и предметным."},
    }
    return raw


def call_lmstudio_judge(tel: dict, transcript: list[dict], code: str, cfg: dict, timeout_sec: float = 90.0) -> tuple[dict | None, str | None, dict]:
    """Call configured LLM (LM Studio or NeuroAdapter) at temperature=0.05 to grade the session."""
    model = cfg.get("model") or "qwen3.6-35b-a3b"

    transcript_lines = []
    for idx, m in enumerate(transcript[-20:], 1):
        role = "КАНДИДАТ" if m.get("role") == "user" else "ИИ-АССИСТЕНТ"
        txt = str(m.get("text", "")).strip()
        if len(txt) > 900:
            txt = txt[:900] + " ...[обрезано]"
        transcript_lines.append(f"[{idx}] {role}: {txt}")
    transcript_block = "\n".join(transcript_lines) if transcript_lines else "(Чат пуст)"

    user_payload = (
        f"=== TELEMETRY ===\n{json.dumps(tel, ensure_ascii=False, indent=2)}\n\n"
        f"=== TRANSCRIPT ===\n{transcript_block}\n\n"
        f"=== FINAL_CODE (orders/dedupe.py) ===\n```python\n{(code or '')[:2500]}\n```\n\n"
        "Оцени эту сессию строго по 6 метрикам и верни ТОЛЬКО JSON."
    )

    t1, t2, t3, t4 = TOKEN_BRACKETS
    rendered_system_prompt = (
        GRADE_SYSTEM_PROMPT
        .replace("__T1_PLUS__", str(t1 + 1))
        .replace("__T2_PLUS__", str(t2 + 1))
        .replace("__T3_PLUS__", str(t3 + 1))
        .replace("__T1__", str(t1))
        .replace("__T2__", str(t2))
        .replace("__T3__", str(t3))
        .replace("__T4__", str(t4))
    )

    # NeuroAdapter qwen3.6-35b-a3b-code uses ~4131 completion tokens (reasoning_content + JSON);
    # keep 3200 for local LM Studio (ADR 003) and use 6144 (~2k margin) for neuroadapter.
    judge_max_tokens = 6144 if str(cfg.get("provider") or "").strip().lower() == "neuroadapter" else 3200
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": rendered_system_prompt},
            {"role": "user", "content": user_payload},
        ],
        "temperature": 0.05,
        "max_tokens": judge_max_tokens,
        "stream": False,
    }
    req = build_llm_request(cfg, payload)
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            content = (data.get("choices") or [{}])[0].get("message", {}).get("content", "")
            usage = data.get("usage") or {}
            parsed = extract_json_object(content)
            if not parsed or "metrics" not in parsed:
                return None, f"LLM вернул невалидный JSON (длина ответа: {len(content)})", usage
            return parsed, None, usage
    except Exception as e:
        return None, f"LLM-судья недоступен ({e.__class__.__name__})", {}


def build_metric_criteria(name: str, score: int, tel: dict, m: dict) -> list[dict]:
    """Build deterministic per-criterion breakdown (done / partial / missed) from verified telemetry."""
    sig = tel.get("signals") or {}
    dec = tel.get("decisions") or {}
    req_tot = int(dec.get("required_total") or 0)
    req_made = int(dec.get("required_made_by_user") or 0)
    deleg = int(tel.get("delegation_attempts") or 0)
    has_tests = tel.get("task_profile") != "no_tests"
    all_passed = bool(tel.get("all_tests_passed")) if has_tests else True
    runs = int(tel.get("test_runs_count") or 0)
    diffs = int(tel.get("diffs_reviewed_count") or 0)
    manual_edits = int(tel.get("manual_code_edits_count") or 0)
    prompts = int(tel.get("user_prompts_count") or 0)
    hints = int(tel.get("hints_used") or 0)
    tok = int(tel.get("total_tokens") or 0)

    if name == "Постановка запроса":
        return [
            {
                "label": "Целевой файл и контекст",
                "status": "done" if sig.get("mentions_file_or_fn") else "missed",
                "detail": "Указан целевой файл или функция (`orders/dedupe.py`)." if sig.get("mentions_file_or_fn") else "Целевой файл или функция не названы явно.",
            },
            {
                "label": "Ограничения и инварианты",
                "status": "done" if sig.get("mentions_constraints") else "missed",
                "detail": "В запросах зафиксированы инварианты (порядок, API или формат времени)." if sig.get("mentions_constraints") else "Ограничения по порядку, API и формату не заданы.",
            },
            {
                "label": "Самостоятельность ключевых решений",
                "status": "done" if (req_tot == 0 or req_made >= req_tot) else ("partial" if req_made > 0 else "missed"),
                "detail": f"Принято {req_made} из {req_tot} обязательных решений без угадывания ИИ.",
            },
            {
                "label": "Отсутствие делегирования выбора",
                "status": "done" if deleg == 0 else "missed",
                "detail": "Кандидат не перекладывал решения на ИИ." if deleg == 0 else f"Зафиксировано попыток делегировать выбор («сделай сам»): {deleg}.",
            },
        ]

    if name == "Проверка ответа ИИ":
        return [
            {
                "label": "Прогон автотестов" if has_tests else "Режим без автотестов",
                "status": "done" if (not has_tests or runs >= 1) else "missed",
                "detail": (
                    "Задача профиля `no_tests` — автотесты не требуются."
                    if not has_tests
                    else (f"Выполнено запусков тестов: {runs}." if runs >= 1 else "Тесты не запускались ни разу.")
                ),
            },
            {
                "label": "Ревью diff / проверка до вставки",
                "status": "done" if (diffs >= 1 or tel.get("verified_before_insert")) else "missed",
                "detail": "Код или предложенный diff проверен вручную." if (diffs >= 1 or tel.get("verified_before_insert")) else "Нет зафиксированного ревью diff или проверки до вставки.",
            },
            {
                "label": "Проверка граничных случаев",
                "status": "done" if sig.get("mentions_edge_cases_or_verify") else "missed",
                "detail": "В диалоге проверены граничные случаи (`None`, пустой список, границы минут)." if sig.get("mentions_edge_cases_or_verify") else "Граничные случаи в запросах не проверялись.",
            },
            {
                "label": "Доведение до рабочего результата",
                "status": "done" if all_passed else "missed",
                "detail": f"Итог тестов: {tel.get('tests_passed')}/{tel.get('tests_total')} PASSED." if has_tests else "Проверка завершена без красных тестов.",
            },
        ]

    if name == "Итерации и правки":
        return [
            {
                "label": "Итоговое прохождение тестов",
                "status": "done" if all_passed else ("partial" if tel.get("tests_passed", 0) > 0 else "missed"),
                "detail": f"Тесты: {tel.get('tests_passed')}/{tel.get('tests_total')}." if has_tests else "Профиль без автотестов.",
            },
            {
                "label": "Качество и точность шагов",
                "status": "done" if (prompts >= 1 and not tel.get("is_only_lazy_prompts") and prompts <= 6) else ("partial" if prompts > 6 else "missed"),
                "detail": f"Осмысленных запросов: {prompts}." if not tel.get("is_only_lazy_prompts") else "Использованы слишком общие/ленивые запросы.",
            },
            {
                "label": "Реакция на гейтинг ИИ",
                "status": "done" if (deleg == 0 and tel.get("ai_gated_responses", 0) == 0) else ("partial" if req_made >= req_tot else "missed"),
                "detail": (
                    "Все условия сформулированы сразу без остановок на гейтинге."
                    if tel.get("ai_gated_responses", 0) == 0
                    else f"Пауз ИИ на уточнение решений: {tel.get('ai_gated_responses', 0)}."
                ),
            },
        ]

    if name == "Понимание решения":
        return [
            {
                "label": "Владение ключевыми решениями",
                "status": "done" if (req_tot == 0 or req_made >= req_tot) else ("partial" if req_made > 0 else "missed"),
                "detail": f"Самостоятельно выбрано {req_made} из {req_tot} обязательных решений.",
            },
            {
                "label": "Анализ сложности и компромиссов",
                "status": "done" if sig.get("mentions_understanding_or_complexity") else "missed",
                "detail": "Обсуждены сложность O(n), формат времени или инварианты." if sig.get("mentions_understanding_or_complexity") else "Вопросы про сложность O(n), таймзоны и компромиссы не задавались.",
            },
            {
                "label": "Ручные правки и ревью кода",
                "status": "done" if (manual_edits >= 1 or diffs >= 1) else "missed",
                "detail": f"Ручных правок: {manual_edits}, просмотрено diff: {diffs}." if (manual_edits >= 1 or diffs >= 1) else "Ручных правок и ревью diff не зафиксировано.",
            },
        ]

    if name == "Эффективность":
        return [
            {
                "label": "Количество шагов к решению",
                "status": "done" if (1 <= prompts <= 5 and all_passed) else ("partial" if prompts <= 8 else "missed"),
                "detail": f"Запросов к ИИ: {prompts}.",
            },
            {
                "label": "Использование подсказок",
                "status": "done" if hints == 0 else ("partial" if hints == 1 else "missed"),
                "detail": "Подсказки не открывались." if hints == 0 else f"Открыто подсказок: {hints}.",
            },
            {
                "label": "Результативность",
                "status": "done" if all_passed else "missed",
                "detail": "Задача доведена до полного решения." if all_passed else "Задача не доведена до 100% прохождения тестов.",
            },
        ]

    # Потребление токенов
    t1, t2, t3, _ = TOKEN_BRACKETS
    tok_status = "done" if (all_passed and tok <= t2) else ("partial" if (all_passed and tok <= t3) else "missed")
    return [
        {
            "label": "Расход токенов в сессии",
            "status": tok_status,
            "detail": f"Фактический расход: {tok:,} токенов (целевой порог ≤ {t2:,}).".replace(",", " "),
        },
        {
            "label": "Качество при экономии контекста",
            "status": "done" if all_passed else "missed",
            "detail": "Экономия засчитана при полностью решённой задаче." if all_passed else "Экономия токенов не засчитывается при неполном решении тестов.",
        },
        {
            "label": "Точечность запросов",
            "status": "done" if not tel.get("is_only_lazy_prompts") else "missed",
            "detail": "Контекст передавался предметно." if not tel.get("is_only_lazy_prompts") else "Ленивые промпты без предметного контекста.",
        },
    ]


def grade_attempt_with_llm(body: dict, cfg: dict, use_llm: bool = True) -> dict[str, Any]:
    """
    End-to-end Hybrid Grader entrypoint used by /api/ai/evaluate and eval_calibration.py.
    """
    task_profile = body.get("taskProfile", "debug_existing")
    code = body.get("code", "")
    test_res = None if task_profile == "no_tests" else run_real_tests(code)
    tel = extract_telemetry(body, test_res)

    parsed_llm = None
    llm_error = None
    judge_usage: dict = {}

    if use_llm and is_live_llm_provider(cfg):
        parsed_llm, llm_error, judge_usage = call_lmstudio_judge(
            tel, body.get("messages") or [], code, cfg
        )

    if parsed_llm and isinstance(parsed_llm.get("metrics"), dict):
        raw_metrics = parsed_llm["metrics"]
        grader_source = f"Hybrid LLM Judge · {cfg.get('model', 'qwen3.6-35b-a3b')}"
        llm_verdict = str(parsed_llm.get("verdict") or "").strip()
        interview_q = str(parsed_llm.get("interview_question") or "").strip()
    else:
        raw_metrics = heuristic_fallback_metrics(tel)
        grader_source = "Deterministic Fallback" + (f" ({llm_error})" if llm_error else "")
        llm_verdict = ""
        interview_q = "Какой граничный случай мог бы сломать текущее решение и как вы его проверите?"

    raw_scores_snapshot = {
        name: max(1, min(5, int(round(float((raw_metrics.get(name) or {}).get("score", 3))))))
        for name, _ in METRIC_SPECS
    }

    final_metrics, calibration_notes = apply_calibration_guardrails(raw_metrics, tel)

    axes = []
    skill_weighted = 0.0
    for name, weight in METRIC_SPECS:
        m = final_metrics[name]
        s = int(m["score"])
        skill_weighted += (s / 5.0) * weight
        axes.append({
            "name": name,
            "score": s,
            "rawScore": raw_scores_snapshot[name],
            "max": 5,
            "weight": weight,
            "evidence": str(m.get("evidence") or ""),
            "why": str(m.get("why") or ""),
            "todo": str(m.get("todo") or ""),
            "criteria": build_metric_criteria(name, s, tel, m),
        })

    skill_pct = round(skill_weighted)
    if task_profile == "no_tests":
        test_pct = None
        total_score = skill_pct
    else:
        test_pct = round((tel["tests_passed"] / max(1, tel["tests_total"])) * 100)
        total_score = round(skill_pct * (2.0 / 3.0) + test_pct * (1.0 / 3.0))

    if not llm_verdict:
        max_ax = max(axes, key=lambda a: a["score"])
        min_ax = min(axes, key=lambda a: a["score"])
        if task_profile == "no_tests":
            llm_verdict = (
                f"Оценка навыков: {skill_pct}/100 (профиль без автотестов). "
                f"Сильная сторона — «{max_ax['name']}» ({max_ax['score']}/5). "
                f"Зона роста — «{min_ax['name']}» ({min_ax['score']}/5)."
            )
        elif tel["all_tests_passed"]:
            llm_verdict = (
                f"Пройдены все {tel['tests_passed']}/{tel['tests_total']} реальных автотестов. "
                f"Сильная сторона — «{max_ax['name']}» ({max_ax['score']}/5). "
                f"Зона роста — «{min_ax['name']}» ({min_ax['score']}/5)."
            )
        else:
            llm_verdict = (
                f"Пройдено {tel['tests_passed']} из {tel['tests_total']} реальных тестов — решение требует доработки. "
                f"Зона роста — «{min_ax['name']}» ({min_ax['score']}/5)."
            )

    dec_tel = tel.get("decisions") or {}
    dec_made = int(dec_tel.get("required_made_by_user") or 0)
    dec_tot = int(dec_tel.get("required_total") or 0)
    tok_in = int((body.get("tokens") or {}).get("input") or 0)
    tok_out = int((body.get("tokens") or {}).get("output") or 0)
    tok_payload = {
        "input": tok_in,
        "output": tok_out,
        "total": tel["total_tokens"],
    }

    return {
        "mode": "training",
        "taskProfile": task_profile,
        "score": total_score,
        "skillPct": skill_pct,
        "testPct": test_pct if test_pct is not None else 100,
        "maxScore": 100,
        "testsPassed": tel["tests_passed"],
        "testsTotal": tel["tests_total"],
        "meta": (
            f"Python · {grader_source} · Запросов: {tel['user_prompts_count']} · "
            f"Решения: {dec_made}/{dec_tot} · Запусков тестов: {tel['test_runs_count']} · Токены: {tel['total_tokens']:,}"
            + (f" · Тесты: {tel['tests_passed']}/{tel['tests_total']}" if task_profile != "no_tests" else " · Без автотестов")
        ).replace(",", " "),
        "verdict": llm_verdict,
        "interviewQuestion": interview_q,
        "axes": axes,
        "decisions": dec_tel,
        "rawLlmScores": raw_scores_snapshot,
        "calibrationNotes": calibration_notes,
        "telemetry": tel,
        "judgeUsage": judge_usage,
        "tokens": tok_payload,
        "hasCustomChanges": True,
        "graderSource": grader_source,
    }
