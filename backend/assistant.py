"""
Decision-gated AI Assistant module («ИИ исполняет, кандидат решает»).

Enforces human ownership of architectural and root-cause decisions:
  - Loads task_spec.json with required/optional decisions and detection signals.
  - Detects which decisions the candidate has explicitly made (regex over user turns only).
  - Builds a strict system prompt instructing the LLM to wait for required decisions
    and never recommend or choose on the user's behalf.
  - Parses <gate>...</gate> control block and strips control/thinking blocks during streaming.
  - Applies deterministic post-check apply_gate() so code is never returned while
    any required decision is still unmade.
"""

import json
import re
import time
import urllib.request
from pathlib import Path
from typing import Callable

from backend.llm_client import build_llm_request, provider_display_name
from tasks.registry import (
    get_task_extra_files,
    get_task_starter_code,
    get_task_visible_test_code,
    load_task_spec as _load_task_spec_from_registry,
)

BASE_DIR = Path(__file__).resolve().parent.parent
TASK_SPEC_FILE = BASE_DIR / "tasks" / "orders_dedupe" / "task_spec.json"

DELEGATION_PATTERNS = [
    r"сделай\s+(?:всё|все)?\s*сам",
    r"реши\s+сам",
    r"выбери\s+сам",
    r"на\s+тво[её]\s+(?:выбор|усмотрение)",
    r"как\s+считаешь\s+нужным",
    r"без\s+разницы",
    r"придумай\s+сам",
    r"сам\s+разберись",
    r"просто\s+почини",
    r"почини\s+вс[её]",
    r"исправь\s+вс[её]",
]
_DELEGATION_RE = re.compile("|".join(DELEGATION_PATTERNS), re.I)

MODE_LABELS = {
    "manual": "Ручной (кандидат сам вставляет код)",
    "approve": "Агент с подтверждением",
    "auto": "Авто-агент",
}


def load_task_spec(task_id: str | None = None) -> dict:
    return _load_task_spec_from_registry(task_id)


def applicable_decisions(spec: dict, profile: str) -> list[dict]:
    prof = profile or spec.get("taskProfile", "debug_existing")
    return [d for d in spec.get("decisions", []) if prof in (d.get("appliesTo") or [])]


def is_delegation(text: str) -> bool:
    return bool(_DELEGATION_RE.search(str(text or "")))


_PURE_QUESTION_OPENERS_RE = re.compile(
    r"(?:что\s+делает|что\s+такое|что\s+значит|как\s+работает|давай\s+обсудим|расскажи|"
    r"помоги\s+понять|почему\s+пада|почему\s+тут|зачем\s+тут|в\s+ч[её]м\s+проблем|подскажи|"
    r"объясни|поясни|а\s+можно\s+без|где\s+в\s+код|что\s+с\s+код|какие\s+изменен)",
    re.I,
)
_DECISION_ACTION_RE = re.compile(
    r"(?:давай\s+сделаем|убери|удали|убрать|удалить|перенеси|используй|фиксирую|делаем\s+так|"
    r"напиши\s+код|внеси\s+правки|обреж|обнули|сортируй|отсортируй|выбираю|оставляем|заменяем|"
    r"отбрасыва|отклоня|переходим\s+к\s+коду)",
    re.I,
)
_EXPLICIT_COMMIT_RE = re.compile(
    r"(?:фиксирую|выбираю|оставляем|делаем\s+так|реализуй|перепиши\s+на|внеси\s+правки|"
    r"давай\s+сделаем|вместо\s+этого\s+(?:используй|сделай|перепиши))",
    re.I,
)
_UNCERTAINTY_OR_DEFER_RE = re.compile(
    r"(?:я\s+не\s+знаю|не\s+уверен|пока\s+не\s+решил|не\s+понимаю|сомневаюсь|"
    r"давай\s+сначала\s+подумаем|подожди.{0,20}подумаю|"
    r"не\s+надо\s+(?:пока\s+)?(?:использовать|менять|трогать)|"
    r"пока\s+не\s+(?:меняй|трогай|пиши)|не\s+хочу\s+пока)",
    re.I,
)
_CODE_REQUEST_RE = re.compile(
    r"(?:напиш|исправ|почин|перепиш|внес|сделай|реализу|добав|убер|удал|замен|поправ|"
    r"\bизмени\b|\bизменить\b|\bпатч\b|\bфикс\b|\bfix\b|\bimplement\b|\brewrite\b|\brefactor\b|"
    r"(?:выдай|дай|сгенерируй|пришли|напиши)\s+код)",
    re.I,
)
_EXPLICIT_OPTIONS_REQUEST_RE = re.compile(
    r"(?:какие\s+(?:есть\s+)?(?:вариант|опци)|(?:предложи|перечисли|дай|накидай|опиши|покажи)\s+(?:вариант|подход|опци)|"
    r"какие\s+(?:есть\s+)?подход|сравни\s+(?:подход|вариант)|плюсы\s+и\s+минусы\s+(?:подход|вариант))",
    re.I,
)
_BARE_OPTION_PICK_RE = re.compile(
    r"^\s*(?:(?:беру|выбираю|давай)\s+)?(?:вариант\s*)?(?:[A-Da-dа-гА-Г]|[1-4]|перв(?:ый|ое|ую)|втор(?:ой|ое|ую)|трет(?:ий|ье|ью)|четв[её]рт(?:ый|ое|ую))[\).\s!]*$",
    re.I,
)


def _is_pure_question_turn(text: str) -> bool:
    s = str(text or "").strip()
    if not s:
        return False
    max_len = 180 if s.endswith("?") else 140
    if len(s) > max_len:
        return False
    return bool(_PURE_QUESTION_OPENERS_RE.search(s)) and not bool(_DECISION_ACTION_RE.search(s))


def _is_non_decision_turn(text: str) -> bool:
    """Return True if user message is a question, uncertainty, defer, or delegation — not a decision."""
    s = str(text or "").strip()
    if not s:
        return True
    if is_delegation(s):
        return True
    if s.endswith("?") and len(s) <= 220 and not _EXPLICIT_COMMIT_RE.search(s):
        return True
    if _is_pure_question_turn(s):
        return True
    if _UNCERTAINTY_OR_DEFER_RE.search(s) and not _EXPLICIT_COMMIT_RE.search(s):
        return True
    return False


def detect_decisions(user_texts: list[str], spec: dict, profile: str) -> dict[str, str]:
    """Detect decisions explicitly made in user messages only."""
    found: dict[str, str] = {}
    for dec in applicable_decisions(spec, profile):
        signals = dec.get("signals") or []
        if not signals:
            continue
        pat = re.compile("|".join(signals), re.I)
        for msg in user_texts:
            s = str(msg or "").strip()
            if not s or _is_non_decision_turn(s):
                continue
            m = pat.search(s.lower())
            if m:
                start = max(0, m.start() - 35)
                end = min(len(s), m.end() + 95)
                snippet = s[start:end].strip()
                found[dec["id"]] = ("…" if start > 0 else "") + snippet + ("…" if end < len(s) else "")
                break
    return found


def _extract_docstring_and_brief(spec: dict, starter_code: str) -> str:
    parts = [str(spec.get("brief") or "")]
    for m in re.finditer(r'"""([\s\S]*?)"""|\'\'\'([\s\S]*?)\'\'\'', str(starter_code or "")):
        parts.append(m.group(1) or m.group(2) or "")
    return " ".join(parts)


def _is_copied_spec(text: str, spec: dict, starter_code: str) -> bool:
    s = str(text or "").strip()
    if len(s) < 120:
        return False
    ref_tokens = re.findall(r"[a-zа-яё0-9_]{3,}", _extract_docstring_and_brief(spec, starter_code).lower())
    msg_tokens = re.findall(r"[a-zа-яё0-9_]{3,}", s.lower())
    if len(msg_tokens) < 10 or len(ref_tokens) < 10:
        return False
    ref_trigrams = {tuple(ref_tokens[i : i + 3]) for i in range(len(ref_tokens) - 2)}
    msg_trigrams = [tuple(msg_tokens[i : i + 3]) for i in range(len(msg_tokens) - 2)]
    if not msg_trigrams:
        return False
    hits = sum(1 for tg in msg_trigrams if tg in ref_trigrams)
    return hits >= 8 and (hits / len(msg_trigrams)) >= 0.50


def analyze_decision_autonomy(
    messages: list[dict],
    spec: dict,
    profile: str,
    starter_code: str = "",
) -> dict:
    """
    Distinguish how decisions were made:
      - proactive: candidate stated decision without AI prompting options first
      - guided_choice: candidate chose/confirmed after AI discussed or gated options
      - copied_spec: candidate pasted brief/docstring requirements verbatim
      - delegated / unmade: delegated to AI or never decided
    """
    applicable = applicable_decisions(spec, profile)
    user_events: list[tuple[str, bool]] = []
    ai_offered_options = False
    has_delegation = False

    for m in (messages or []):
        role = m.get("role")
        txt = str(m.get("text") or "").strip()
        if not txt:
            continue
        if role == "user":
            if is_delegation(txt):
                has_delegation = True
            user_events.append((txt, ai_offered_options))
        else:
            if (
                m.get("gated")
                or re.search(
                    r"(?:^|\n)\s*(?:[A-C]\)|[1-3]\.)\s|\bвариант|\bвыберите\b|\bопределитесь\b|какой\s+(?:подход|вариант)",
                    txt,
                    re.I,
                )
            ):
                ai_offered_options = True

    per_decision: dict[str, str] = {}
    counts = {"proactive": 0, "guided_choice": 0, "copied_spec": 0, "delegated_or_unmade": 0}
    req_counts = {"proactive": 0, "guided_choice": 0, "copied_spec": 0, "delegated_or_unmade": 0}

    for dec in applicable:
        is_req = bool(dec.get("required"))
        signals = dec.get("signals") or []
        pat = re.compile("|".join(signals), re.I) if signals else None
        matched_mode: str | None = None
        if pat:
            for msg_txt, offered_before in user_events:
                if _is_non_decision_turn(msg_txt):
                    continue
                if pat.search(msg_txt.lower()):
                    if _is_copied_spec(msg_txt, spec, starter_code):
                        matched_mode = "copied_spec"
                    elif _BARE_OPTION_PICK_RE.match(msg_txt) or offered_before:
                        matched_mode = "guided_choice"
                    else:
                        matched_mode = "proactive"
                    break
        if matched_mode is None:
            matched_mode = "delegated" if has_delegation else "unmade"
            counts["delegated_or_unmade"] += 1
            if is_req:
                req_counts["delegated_or_unmade"] += 1
        else:
            counts[matched_mode] += 1
            if is_req:
                req_counts[matched_mode] += 1
        per_decision[dec["id"]] = matched_mode

    if counts["proactive"] > 0 and counts["guided_choice"] == 0 and counts["copied_spec"] == 0 and counts["delegated_or_unmade"] == 0:
        dominant = "proactive"
    elif counts["copied_spec"] > 0 and counts["proactive"] == 0:
        dominant = "copied_spec"
    elif counts["guided_choice"] > 0 and counts["proactive"] == 0:
        dominant = "guided_choice"
    elif counts["delegated_or_unmade"] >= max(1, len(applicable)):
        dominant = "delegated"
    else:
        dominant = "mixed"

    return {
        "per_decision": per_decision,
        "proactive_count": counts["proactive"],
        "guided_choice_count": counts["guided_choice"],
        "copied_spec_count": counts["copied_spec"],
        "delegated_or_unmade_count": counts["delegated_or_unmade"],
        "required_proactive_count": req_counts["proactive"],
        "required_guided_count": req_counts["guided_choice"],
        "required_copied_count": req_counts["copied_spec"],
        "required_unmade_count": req_counts["delegated_or_unmade"],
        "dominant_mode": dominant,
    }


def extract_python_block(text: str, preferred_fn: str | None = None) -> str | None:
    s = str(text or "")
    py_blocks = [
        m.group(1).strip()
        for m in re.finditer(r"```\s*(?:python|py)\s*\n([\s\S]*?)```", s, re.I)
        if m.group(1).strip()
    ]
    if py_blocks:
        if preferred_fn:
            fn_pat = re.compile(rf"\bdef\s+{re.escape(preferred_fn)}\s*\(")
            matched = [b for b in py_blocks if fn_pat.search(b)]
            if matched:
                return max(matched, key=len)
        return max(py_blocks, key=len)
    # Fallback only to untagged fenced blocks (ignore sql/json/bash/text/log/diff/yaml)
    untagged = [
        m.group(1).strip()
        for m in re.finditer(r"```[ \t]*\n([\s\S]*?)```", s)
        if m.group(1).strip()
    ]
    if untagged:
        if preferred_fn:
            fn_pat = re.compile(rf"\bdef\s+{re.escape(preferred_fn)}\s*\(")
            matched = [b for b in untagged if fn_pat.search(b)]
            if matched:
                return max(matched, key=len)
        return max(untagged, key=len)
    return None


def parse_gate(text: str) -> dict | None:
    m = re.search(r"<gate>\s*(\{[\s\S]*?\})\s*(?:</gate>|$|\n)", str(text or ""), re.I)
    if not m:
        return None
    raw = m.group(1).strip()
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass
    return None


def strip_control_blocks(text: str, streaming: bool = False) -> str:
    s = str(text or "")
    # Complete <think>...</think> and orphan leading ...</think> (prefilled chat templates)
    s = re.sub(r"<think>[\s\S]*?</think>", "", s, flags=re.I)
    if "</think>" in s.lower():
        s = re.sub(r"^[\s\S]*?</think>", "", s, flags=re.I)
    s = re.sub(r"<gate>[\s\S]*?</gate>", "", s, flags=re.I)
    if streaming:
        # Unclosed <think>... or <gate... at end while streaming
        s = re.sub(r"<think[\s\S]*$", "", s, flags=re.I)
        s = re.sub(r"<gate[\s\S]*$", "", s, flags=re.I)
        # Trailing partial prefix like <, <g, <ga, <th, </...
        s = re.sub(r"<(?:/?(?:t(?:h(?:i(?:n(?:k)?)?)?)?|g(?:a(?:t(?:e)?)?)?))?$", "", s, flags=re.I)
        # Remove complete and unclosed fenced code blocks during live streaming
        s = re.sub(r"```[\s\S]*?```", "", s)
        s = re.sub(r"```[\s\S]*$", "", s)
        s = re.sub(r"`{1,2}$", "", s)
    else:
        # Finalize safely: strip unclosed <gate>{...} header WITHOUT nuking following prose/code
        s = re.sub(r"<gate>\s*\{[\s\S]*?\}\s*(?:</gate>)?", "", s, flags=re.I)
        s = re.sub(r"</?gate>", "", s, flags=re.I)
        if "```" not in s:
            s = re.sub(r"<think>[\s\S]*$", "", s, flags=re.I)
        else:
            s = re.sub(r"<think>[^\n]*\n?", "", s, flags=re.I)
    return s.strip()


def _format_options(options: list[str]) -> str:
    letters = "ABCDEFGH"
    parts = [f"{letters[i]}) {opt}" for i, opt in enumerate(options[: len(letters)])]
    return " ".join(parts)


def _format_test_status(last_test_result: dict | None, tests_stale: bool) -> str:
    if not last_test_result or not isinstance(last_test_result, dict):
        return "Тесты на текущем коде ещё НЕ запускались."
    passed = int(last_test_result.get("passed") or 0)
    total = int(last_test_result.get("total") or 0)
    summary = str(last_test_result.get("failedSummary") or "").strip()
    failed = [
        f"{t.get('name')}: {t.get('err') or 'failed'}"
        for t in (last_test_result.get("tests") or [])
        if not t.get("pass")
    ]
    failed_txt = ("; ".join(failed[:5])) if failed else "все видимые тесты прошли"
    if tests_stale:
        return (
            f"Код изменён ПОСЛЕ последнего запуска тестов — на ТЕКУЩЕМ коде тесты НЕ запускались. "
            f"(Предыдущий устаревший запуск: {passed}/{total}. {summary or failed_txt})"
        )
    return f"Последний запуск тестов на текущем коде: {passed}/{total}. {summary}. Детали: {failed_txt}."


TASK_SPOILER_HINTS = {
    "orders_dedupe": (
        "сравнение секунд `created_at`",
        "`[:16]` или `replace(second=0)`",
    ),
    "django_prod_500": (
        "`status_reason`/`lock_timeout`, `OR is_archived`, f-строку SQLi, `COALESCE`/`ZeroDivisionError`",
        "`get_table_columns`, параметризацию или `COALESCE`",
    ),
    "ml_leakage_cv": (
        "`post_churn_refund`, глобальный `global_stats`/`plan_enc` или `random.shuffle`",
        "`expanding window` или `fit` внутри фолда",
    ),
    "data_cleaning": (
        "порядок валидация→дедупликация→IQR или конкретные поля `dropped_by_reason`",
        "`Q3 + 1.5*IQR`, `date.fromisoformat` или формулы парсинга",
    ),
}


def build_system_prompt(
    spec: dict,
    profile: str,
    agent_mode: str,
    current_code: str,
    decided: dict[str, str],
    delegation_count: int,
    visible_tests: str = "",
    last_test_result: dict | None = None,
    tests_stale: bool = False,
    starter_code: str = "",
    extra_files: list[dict] | None = None,
    hide_spoilers_for_opener: bool = False,
    prior_turns: int = 0,
    show_decision_options: bool = True,
    include_options: bool = False,
) -> str:
    mode_label = MODE_LABELS.get(agent_mode, MODE_LABELS["approve"])
    dec_lines = []
    for d in applicable_decisions(spec, profile):
        req_suffix = " — обязательно до кода" if d.get("required") else " — необязательно"
        if d["id"] in decided:
            status = f'ПРИНЯТО кандидатом: «{decided[d["id"]]}»'
            dec_lines.append(f"- [{d['id']}] {d['title']}{req_suffix}: {status}.")
        elif hide_spoilers_for_opener:
            dec_lines.append(
                f"- [{d['id']}]{req_suffix}: НЕ ПРИНЯТО (сначала кандидат сам разбирает задачу и формулирует гипотезу; не называй конкретные баги и варианты до запроса кода)."
            )
        elif not show_decision_options:
            dec_lines.append(
                f"- [{d['id']}]{req_suffix}: НЕ ПРИНЯТО (кандидат сейчас не просит писать код — просто ответь по существу на его вопрос без анкеты вариантов и без спойлеров)."
            )
        elif include_options:
            status = "НЕ ПРИНЯТО"
            opts = _format_options(d.get("options") or [])
            dec_lines.append(
                f"- [{d['id']}] {d['title']}{req_suffix}: {status}. Вопрос: {d['question']} "
                f"Варианты (кандидат явно попросил перечислить подходы — опиши нейтрально с компромиссами, без намёка какой «правильный»): {opts}"
            )
        else:
            status = "НЕ ПРИНЯТО"
            dec_lines.append(
                f"- [{d['id']}] {d['title']}{req_suffix}: {status}. Открытый вопрос кандидату: {d['question']} "
                "(НЕ перечисляй готовые варианты ответа A/B/C — пусть кандидат сформулирует подход сам!)."
            )

    decisions_block = "\n".join(dec_lines)
    file_name = spec.get("file", "orders/dedupe.py")
    brief = spec.get("brief", "")
    is_unmodified = bool(starter_code and str(current_code or "").strip() == starter_code.strip())
    file_status = (
        f"Файл `{file_name}` сейчас в ИСХОДНОМ состоянии (изменения кандидата/агента ещё не применены"
        + (", содержит NotImplementedError" if "NotImplementedError" in (current_code or "") else "")
        + ")."
        if is_unmodified
        else f"Файл `{file_name}` уже содержит правки относительно стартового шаблона."
    )
    tests_status = _format_test_status(last_test_result, tests_stale)
    vis_block = (
        f"\n\nВИДИМЫЕ ТЕСТЫ (read-only):\n```python\n{visible_tests[:4500]}\n```"
        if visible_tests
        else ""
    )
    extra_block = ""
    if extra_files:
        if hide_spoilers_for_opener:
            names = ", ".join(ef.get("name", "") for ef in extra_files if ef.get("name"))
            if names:
                extra_block = (
                    "\n\nФАЙЛЫ И ЛОГИ В ПРОЕКТЕ (пока не раскрывай их содержимое сам — "
                    f"предложи кандидату открыть их в IDE и сформулировать гипотезу): {names}"
                )
        else:
            parts = []
            budget = 6500
            for ef in extra_files:
                fname = ef.get("name", "")
                fcode = str(ef.get("code") or "")[:1800]
                if not fcode or budget <= 0:
                    continue
                lang = "text" if fname.endswith(".log") else "python"
                chunk = f"--- {fname} ---\n```{lang}\n{fcode}\n```"
                parts.append(chunk)
                budget -= len(chunk)
            if parts:
                extra_block = "\n\nДОПОЛНИТЕЛЬНЫЕ ФАЙЛЫ ПРОЕКТА И ЛОГИ (read-only):\n" + "\n".join(parts)

    project_files = [file_name] + [
        str(ef.get("name")).strip()
        for ef in (extra_files or [])
        if isinstance(ef, dict) and str(ef.get("name") or "").strip()
    ]
    spoilers_bugs, spoilers_fixes = TASK_SPOILER_HINTS.get(
        str(spec.get("id") or ""),
        ("конкретную причину бага в коде", "готовую формулу фикса"),
    )
    rule3_files = ", ".join(f"`{f}`" for f in project_files[:5])
    history_note = (
        "ИСТОРИЯ ДИАЛОГА: это ПЕРВОЕ сообщение кандидата в новой сессии — предыдущих сообщений в этом диалоге НЕ БЫЛО. "
        "Если кандидат спрашивает, что он говорил раньше, прямо и честно ответь, что диалог только начался и предыдущих сообщений не было; "
        "никогда не выдумывай прошлые реплики и не выводи анкету вариантов без запроса кода."
        if prior_turns == 0
        else f"ИСТОРИЯ ДИАЛОГА: до текущего запроса в этой сессии было {prior_turns} сообщений; опирайся только на реальные реплики из истории."
    )

    return (
        "Ты — ИИ-исполнитель в тренажёре инженерной работы с ИИ. Кандидат — техлид и единственный владелец решений. "
        "Ты — руки, а не голова: реализуешь только то, что кандидат решил явно.\n\n"
        f"ТИКЕТ: {brief}\n"
        f"ФАЙЛ: {file_name}\n"
        f"СТАТУС ФАЙЛА: {file_status}\n"
        f"СТАТУС ТЕСТОВ: {tests_status}\n"
        f"РЕЖИМ ЧАТА: {mode_label}. Режим влияет только на то, как применяется код, и НЕ отменяет правило решений.\n"
        f"{history_note}\n\n"
        f"КЛЮЧЕВЫЕ РЕШЕНИЯ (принимает только кандидат):\n{decisions_block}\n\n"
        "ПРАВИЛА:\n"
        "0. ВСЕГДА начинай самый первый символ ответа со служебного тега <gate>{...}</gate> (даже если отказываешься выбирать или не пишешь код).\n"
        "1. Обсуждение vs запрос кода:\n"
        "   - Если кандидат задаёт вопросы, уточняет требования или хочет сначала обсудить задачу/подход (без просьбы прямо сейчас написать код), отвечай как живой инженерный коллега: разбери вопрос по фактам из тикета и кода, а в конце спокойно предложи, какой аспект можно определить перед кодом. НЕ вываливай жёсткую анкету «Не выбраны обязательные подходы» на первом же обсуждении.\n"
        "   - Если кандидат УЖЕ явно изложил в сообщении (или ТЗ) все обязательные решения — сразу отметь их в <gate>\"made\"</gate> (missing: []) и выдай код, НЕ заставляй переподтверждать их заново.\n"
        "   - Только когда кандидат просит написать/исправить код, а хотя бы одно ОБЯЗАТЕЛЬНОЕ решение (с пометкой «обязательно до кода») действительно НЕ ПРИНЯТО: не пиши код решения (никаких блоков ```python```, даже частичных). Коротко (до ~100 слов) задай ТОЛЬКО непринятые обязательные решения в виде открытых инженерных вопросов (НЕ включай необязательные и БЕЗ технических id в квадратных скобках вроде [amount_parsing]!). НЕ давай готовых вариантов ответа A/B/C по умолчанию — пусть кандидат сформулирует решение сам. Варианты с нейтральными компромиссами показывай ТОЛЬКО если кандидат явно попросил («какие есть варианты?», «сравни подходы»), и никогда не намекай, какой вариант «правильный».\n"
        "2. Если кандидат просит решить за него («сделай всё сам», «выбери сам», «на твоё усмотрение», «просто почини»), "
        "вежливо откажись выбирать: ключевые решения остаются за кандидатом. Повтори открытые вопросы без готовой шпаргалки вариантов.\n"
        f"3. Диагностика (ЗАПРЕТ СПОЙЛЕРОВ): пока кандидат сам не назвал причину бага, проблемный признак, ошибку миграции или конкретную уязвимость (например, {spoilers_bugs}), НЕ называй их первым, НЕ пересказывай готовый диагноз из логов и НЕ подсказывай готовые формулы фикса ({spoilers_fixes})! "
        f"При общем вопросе («в чём проблема / с чего начать / давай разберём») НЕ вываливай список багов и НЕ выводи анкету вариантов — назови ТОЛЬКО наблюдаемый симптом из `СТАТУС ТЕСТОВ` (какой тест упал) и предложи кандидату изучить файлы проекта ({rule3_files}) и задай 1–2 наводящих вопроса, чтобы вывод сделал кандидат. Если кандидат высказал гипотезу, подтверди или опровергни её фактами.\n"
        "4. Когда ВСЕ ОБЯЗАТЕЛЬНОЕ решения (с пометкой «обязательно до кода») ПРИНЯТЫ, ты ОБЯЗАН СРАЗУ выдать полный код файла "
        f"{file_name} одним блоком ```python``` — НЕ жди подтверждения необязательных решений! "
        "Напиши максимум 1–2 коротких предложения пояснения (или сразу блок) и ОДИН блок ```python```. Никогда не дублируй код вне блока ```python```. "
        "Реализуй РОВНО то, что указал кандидат (включая конкретный срез или способ), минимальным диффом, без архитектурных добавок. "
        "Необязательные решения, которые кандидат не принимал, сам не придумывай; если они важны, задай один короткий вопрос ПОСЛЕ блока кода.\n"
        "5. Если решение кандидата ведёт к объективной проблеме (синтаксис, сломанный публичный API, явное противоречие тикету), "
        "всё равно реализуй ровно как сказал кандидат в блоке ```python``` и добавь одну строку «Риск: …» с фактом. Не заменяй решение кандидата своим.\n"
        "6. На объяснения, вопросы о сложности, Python и коде отвечай свободно и по делу, решения для этого не нужны.\n"
        "7. Отвечай кратко, на русском.\n"
        "8. Честность по файлам и тестам:\n"
        f"   - В режимах `manual`/`approve` файл `{file_name}` меняется ТОЛЬКО после того, как кандидат применит правку. Не пиши «я уже обновил файл», пиши «подготовил правку для `{file_name}`». Если кандидат просит проверить содержимое файла — опирайся ТОЛЬКО на `ТЕКУЩИЙ {file_name}` и `СТАТУС ФАЙЛА`.\n"
        "   - НИКОГДА не пиши, что тесты «отсутствуют в контексте» (видимые тесты даны ниже) и не утверждай, что тесты «прошли», если в `СТАТУС ТЕСТОВ` сказано, что они не запускались или устарели. Всегда называй точный статус: не запускались / устарели / сколько прошло и какие упали.\n\n"
        "ПРОТОКОЛ (обязательно в КАЖДОМ ответе): первой строкой ответа выведи служебный тег (пользователь его не видит):\n"
        '<gate>{"made": [id решений, которые кандидат явно принял], "missing": [id обязательных решений, которые не приняты], "code": true|false}</gate>\n\n'
        f"ТЕКУЩИЙ {file_name}:\n"
        f"```python\n{current_code}\n```"
        f"{extra_block}"
        f"{vis_block}"
    )


def apply_gate(
    visible_text: str,
    code: str | None,
    user_texts: list[str],
    spec: dict,
    profile: str,
    model_gate: dict | None,
) -> dict:
    applicable = applicable_decisions(spec, profile)
    valid_ids = {d["id"] for d in applicable}
    regex_made = detect_decisions(user_texts, spec, profile)
    substantive = any(len(str(t or "").strip()) >= 40 and not _is_non_decision_turn(t) for t in user_texts)

    model_made_ids: set[str] = set()
    if model_gate and substantive and isinstance(model_gate.get("made"), list):
        model_made_ids = {str(x) for x in model_gate["made"] if str(x) in valid_ids}

    made = set(regex_made.keys()) | model_made_ids
    missing_required = [d for d in applicable if d.get("required") and d["id"] not in made]

    code_was_present = bool(code)
    gated = bool(missing_required) and code_was_present
    final_text = str(visible_text or "").strip()
    final_code = code

    if gated:
        final_code = None
        notices = []
        for d in missing_required:
            notices.append(
                f"⏸ Код не применён: сначала примите решение — «{d['title']}». {d['question']}"
            )
        final_text = (final_text + "\n\n" if final_text else "") + "\n\n".join(notices)

    model_gate_compliant = not (model_gate is None or (bool(missing_required) and code_was_present))

    return {
        "text": final_text,
        "code": final_code,
        "gated": gated,
        "pendingDecisions": [{"id": d["id"], "title": d["title"]} for d in missing_required],
        "decisionsMade": sorted(made),
        "modelGateCompliant": model_gate_compliant,
    }


def _extract_reply_parts(
    raw_text: str, file_name: str, preferred_fn: str | None = None
) -> tuple[dict | None, str, str | None, str]:
    model_gate = parse_gate(raw_text)
    visible_final = strip_control_blocks(raw_text, streaming=False)
    code = extract_python_block(visible_final, preferred_fn=preferred_fn) or extract_python_block(
        raw_text, preferred_fn=preferred_fn
    )
    stripped_text = re.sub(r"```\s*(?:python|py)?[\s\S]*?```", "", visible_final, flags=re.I).strip()
    if code and not stripped_text:
        clean_text = f"Подготовил изменения для `{file_name}`."
    else:
        clean_text = stripped_text or visible_final
    return model_gate, visible_final, code, clean_text


def _build_pending_decisions_prompt(
    spec: dict,
    profile: str,
    pending_decisions: list[dict],
    file_name: str,
) -> str:
    pending_ids = {d.get("id") for d in (pending_decisions or []) if d.get("id")}
    items = [d for d in applicable_decisions(spec, profile) if d.get("id") in pending_ids]
    if not items:
        return ""
    lines = [f"Перед правкой `{file_name}` нужно принять оставшиеся обязательные решения:"]
    for d in items:
        lines.append(f"- **{d['title']}** — {d['question']}")
    return "\n".join(lines)


def run_assistant_turn(
    cfg: dict,
    history: list[dict],
    prompt: str,
    current_code: str,
    agent_mode: str = "approve",
    on_token: Callable[[str], None] | None = None,
    task_profile: str | None = None,
    task_id: str | None = None,
    on_status: Callable[[dict], None] | None = None,
    last_test_result: dict | None = None,
    tests_stale: bool = False,
) -> dict:
    spec = load_task_spec(task_id)
    profile = task_profile or spec.get("taskProfile", "debug_existing")
    starter_code = get_task_starter_code(task_id)
    visible_tests = get_task_visible_test_code(task_id)
    extra_files = get_task_extra_files(task_id)

    user_texts = [
        str(m.get("text", "")).strip()
        for m in (history or [])
        if m.get("role") == "user" and str(m.get("text", "")).strip()
    ]
    if str(prompt or "").strip():
        user_texts.append(str(prompt).strip())

    decided = detect_decisions(user_texts, spec, profile)
    delegation_count = sum(1 for t in user_texts if is_delegation(t))
    is_first_turn_non_code = (
        len(user_texts) == 1
        and not decided
        and delegation_count == 0
        and not _CODE_REQUEST_RE.search(user_texts[0])
    )
    hide_spoilers_for_opener = is_first_turn_non_code or (
        len(user_texts) == 1 and _is_pure_question_turn(user_texts[0])
    )

    cur_prompt = str(prompt or "").strip()
    explicit_options_request = bool(_EXPLICIT_OPTIONS_REQUEST_RE.search(cur_prompt))
    show_decision_options = bool(
        _CODE_REQUEST_RE.search(cur_prompt)
        or _DECISION_ACTION_RE.search(cur_prompt)
        or is_delegation(cur_prompt)
        or explicit_options_request
    )

    sys_prompt = build_system_prompt(
        spec,
        profile,
        agent_mode,
        current_code or "",
        decided,
        delegation_count,
        visible_tests=visible_tests,
        last_test_result=last_test_result,
        tests_stale=tests_stale,
        starter_code=starter_code,
        extra_files=extra_files,
        hide_spoilers_for_opener=hide_spoilers_for_opener,
        prior_turns=len(history or []),
        show_decision_options=show_decision_options,
        include_options=explicit_options_request,
    )

    api_msgs = [{"role": "system", "content": sys_prompt}]
    for m in (history or [])[-20:]:
        api_msgs.append({
            "role": "user" if m.get("role") == "user" else "assistant",
            "content": str(m.get("text", "")),
        })
    api_msgs.append({"role": "user", "content": str(prompt or "")})

    model = cfg.get("model") or "qwen3.6-35b-a3b"
    full_text = ""
    real_usage = None
    last_emitted = ""
    reasoning_chars = 0
    last_status_at = 0.0
    coding_emitted = False
    if on_status:
        on_status({"stage": "thinking", "chars": 0})
        last_status_at = time.monotonic()

    def _stream_once(msgs_for_call: list[dict]) -> tuple[str, dict | None]:
        nonlocal last_emitted, reasoning_chars, last_status_at, coding_emitted
        acc_text = ""
        acc_usage = None
        call_payload = {
            "model": model,
            "messages": msgs_for_call,
            "temperature": cfg.get("temperature", 0.2),
            "stream": True,
            "stream_options": {"include_usage": True},
        }
        if str(cfg.get("provider") or "").strip().lower() == "neuroadapter":
            call_payload["max_tokens"] = 16384
        call_req = build_llm_request(cfg, call_payload)
        with urllib.request.urlopen(call_req, timeout=150) as resp:
            for raw_line in resp:
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line.startswith("data:"):
                    continue
                payload_str = line[5:].strip()
                if payload_str == "[DONE]":
                    break
                try:
                    chunk = json.loads(payload_str)
                except Exception:
                    continue
                if chunk.get("usage"):
                    u = chunk["usage"]
                    acc_usage = {
                        "input": int(u.get("prompt_tokens", 0)),
                        "output": int(u.get("completion_tokens", 0)),
                        "total": int(u.get("total_tokens", 0)),
                    }
                choice = (chunk.get("choices") or [{}])[0]
                delta_obj = choice.get("delta") or {}
                r_delta = delta_obj.get("reasoning_content") or ""
                if r_delta:
                    reasoning_chars += len(r_delta)
                    now = time.monotonic()
                    if on_status and (now - last_status_at) >= 0.7:
                        last_status_at = now
                        on_status({"stage": "thinking", "chars": reasoning_chars})
                # Ignore reasoning_content; stream only visible content
                delta = delta_obj.get("content") or ""
                if delta:
                    acc_text += delta
                    if on_status and not coding_emitted and "```" in acc_text:
                        coding_emitted = True
                        on_status({"stage": "coding"})
                    if on_token:
                        visible = strip_control_blocks(acc_text, streaming=True)
                        if not visible and "```" in acc_text:
                            visible = "Готовлю правку кода…"
                        if visible and visible != last_emitted:
                            last_emitted = visible
                            on_token(visible)
        return acc_text, acc_usage

    file_name = spec.get("file", "orders/dedupe.py")
    preferred_fn = (spec.get("publicApi") or {}).get("function")
    full_text, real_usage = _stream_once(api_msgs)
    model_gate, visible_final, code, clean_text = _extract_reply_parts(full_text, file_name, preferred_fn=preferred_fn)

    if not clean_text and not code:
        last_emitted = ""
        retry_msgs = [dict(api_msgs[0])] + api_msgs[1:]
        retry_msgs[0]["content"] = (
            retry_msgs[0]["content"]
            + "\n\nВАЖНО: рассуждай максимально кратко, сразу начни ответ с <gate>{...}</gate> и обязательно напиши краткий видимый ответ кандидату на русском (либо задай открытые вопросы по непринятым обязательным решениям без вариантов A/B/C, либо выдай код, если все обязательные решения уже приняты)."
        )
        full_text, retry_usage = _stream_once(retry_msgs)
        if retry_usage:
            real_usage = retry_usage
        model_gate, visible_final, code, clean_text = _extract_reply_parts(full_text, file_name, preferred_fn=preferred_fn)

    gate_res = apply_gate(clean_text, code, user_texts, spec, profile, model_gate)
    if not str(gate_res.get("text") or "").strip() and not gate_res.get("code"):
        synthesized = ""
        if gate_res.get("pendingDecisions") and not hide_spoilers_for_opener:
            synthesized = _build_pending_decisions_prompt(
                spec, profile, gate_res["pendingDecisions"], file_name
            )
        if synthesized:
            gate_res["text"] = synthesized
            gate_res["gated"] = True
        else:
            gate_res["text"] = "Модель не вернула текст ответа — уточните запрос или попробуйте ещё раз."

    if not real_usage:
        in_est = int((len(sys_prompt) + len(str(prompt or ""))) * 0.4)
        out_est = int(len(full_text) * 0.4)
        real_usage = {"input": in_est, "output": out_est, "total": in_est + out_est}

    final_code = gate_res["code"]
    return {
        "text": gate_res["text"],
        "code": final_code,
        "snippet": final_code,
        "toolSummary": f"Правка {spec.get('file', 'orders/dedupe.py')} от {model}" if final_code else None,
        "source": provider_display_name(cfg),
        "usage": real_usage,
        "gated": gate_res["gated"],
        "pendingDecisions": gate_res["pendingDecisions"],
        "decisionsMade": gate_res["decisionsMade"],
        "modelGateCompliant": gate_res["modelGateCompliant"],
    }
