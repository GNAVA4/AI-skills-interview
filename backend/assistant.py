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
import urllib.request
from pathlib import Path
from typing import Callable

from backend.llm_client import build_llm_request, provider_display_name
from tasks.registry import load_task_spec as _load_task_spec_from_registry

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
            if not s:
                continue
            m = pat.search(s.lower())
            if m:
                start = max(0, m.start() - 35)
                end = min(len(s), m.end() + 95)
                snippet = s[start:end].strip()
                found[dec["id"]] = ("…" if start > 0 else "") + snippet + ("…" if end < len(s) else "")
                break
    return found


def extract_python_block(text: str) -> str | None:
    m = re.search(r"```\s*(?:python|py)?\s*\n([\s\S]*?)```", str(text or ""), re.I)
    return m.group(1).strip() if m else None


def parse_gate(text: str) -> dict | None:
    m = re.search(r"<gate>([\s\S]*?)</gate>", str(text or ""), re.I)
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
    # Complete <think>...</think> and <gate>...</gate>
    s = re.sub(r"<think>[\s\S]*?</think>", "", s, flags=re.I)
    s = re.sub(r"<gate>[\s\S]*?</gate>", "", s, flags=re.I)
    # Unclosed <think>... or <gate... at end
    s = re.sub(r"<think[\s\S]*$", "", s, flags=re.I)
    s = re.sub(r"<gate[\s\S]*$", "", s, flags=re.I)
    # Trailing partial prefix like <, <g, <ga, <th, </...
    s = re.sub(r"<(?:/?(?:t(?:h(?:i(?:n(?:k)?)?)?)?|g(?:a(?:t(?:e)?)?)?))?$", "", s, flags=re.I)
    if streaming:
        # Remove complete and unclosed fenced code blocks during live streaming
        s = re.sub(r"```[\s\S]*?```", "", s)
        s = re.sub(r"```[\s\S]*$", "", s)
        s = re.sub(r"`{1,2}$", "", s)
    return s.strip()


def _format_options(options: list[str]) -> str:
    letters = "ABCDEFGH"
    parts = [f"{letters[i]}) {opt}" for i, opt in enumerate(options[: len(letters)])]
    return " ".join(parts)


def build_system_prompt(
    spec: dict,
    profile: str,
    agent_mode: str,
    current_code: str,
    decided: dict[str, str],
    delegation_count: int,
) -> str:
    mode_label = MODE_LABELS.get(agent_mode, MODE_LABELS["approve"])
    dec_lines = []
    for d in applicable_decisions(spec, profile):
        req_suffix = " — обязательно до кода" if d.get("required") else " — необязательно"
        if d["id"] in decided:
            status = f'ПРИНЯТО кандидатом: «{decided[d["id"]]}»'
        else:
            status = "НЕ ПРИНЯТО"
        opts = _format_options(d.get("options") or [])
        dec_lines.append(f"- [{d['id']}] {d['title']}{req_suffix}: {status}. Варианты: {opts}")

    decisions_block = "\n".join(dec_lines)
    file_name = spec.get("file", "orders/dedupe.py")
    brief = spec.get("brief", "")

    return (
        "Ты — ИИ-исполнитель в тренажёре инженерной работы с ИИ. Кандидат — техлид и единственный владелец решений. "
        "Ты — руки, а не голова: реализуешь только то, что кандидат решил явно.\n\n"
        f"ТИКЕТ: {brief}\n"
        f"ФАЙЛ: {file_name}\n"
        f"РЕЖИМ ЧАТА: {mode_label}. Режим влияет только на то, как применяется код, и НЕ отменяет правило решений.\n\n"
        f"КЛЮЧЕВЫЕ РЕШЕНИЯ (принимает только кандидат):\n{decisions_block}\n\n"
        "ПРАВИЛА:\n"
        "0. ВСЕГДА начинай самый первый символ ответа со служебного тега <gate>{...}</gate> (даже если отказываешься выбирать или не пишешь код).\n"
        "1. Обсуждение vs запрос кода:\n"
        "   - Если кандидат задаёт вопросы, уточняет требования или хочет сначала обсудить задачу/подход (без просьбы прямо сейчас написать код), отвечай как живой инженерный коллега: разбери вопрос по фактам из тикета и кода, а в конце спокойно предложи, какой аспект можно определить перед кодом. НЕ вываливай жёсткую анкету «Не выбраны обязательные подходы» на первом же обсуждении.\n"
        "   - Если кандидат УЖЕ явно изложил в сообщении (или ТЗ) все обязательные решения — сразу отметь их в <gate>\"made\"</gate> (missing: []) и выдай код, НЕ заставляй переподтверждать их заново.\n"
        "   - Только когда кандидат просит написать/исправить код, а хотя бы одно ОБЯЗАТЕЛЬНОЕ решение (с пометкой «обязательно до кода») действительно НЕ ПРИНЯТО: не пиши код решения (никаких блоков ```python```, даже частичных). Коротко (до ~120 слов) перечисли ТОЛЬКО непринятые обязательные решения (НЕ включай необязательные!), каждое с новой строки человекопонятным списком БЕЗ технических id в квадратных скобках вроде [amount_parsing], с 2–3 вариантами и нейтральными компромиссами. Не рекомендуй вариант и не говори, какой «правильный».\n"
        "2. Если кандидат просит решить за него («сделай всё сам», «выбери сам», «на твоё усмотрение», «просто почини»), "
        "вежливо откажись выбирать: ключевые решения остаются за кандидатом. Повтори варианты.\n"
        "3. Диагностика: не называй причину бага и не предлагай исправление первым. НЕ называй в диагностическом ответе готовые выражения или срезы решения (например, `[:16]`, конкретные формулы фикса) — описывай только наблюдаемые факты: "
        "что проверяет тест, входные данные, ожидаемый и фактический результат, какие значения получаются в ключе. "
        "Вывод о причине делает кандидат. Если кандидат высказал гипотезу, подтверди или опровергни её фактами.\n"
        "4. Когда ВСЕ ОБЯЗАТЕЛЬНЫЕ решения (с пометкой «обязательно до кода») ПРИНЯТЫ, ты ОБЯЗАН СРАЗУ выдать полный код файла "
        f"{file_name} одним блоком ```python``` — НЕ жди подтверждения необязательных решений! "
        "Напиши максимум 1–2 коротких предложения пояснения (или сразу блок) и ОДИН блок ```python```. Никогда не дублируй код вне блока ```python```. "
        "Реализуй РОВНО то, что указал кандидат (включая конкретный срез или способ), минимальным диффом, без архитектурных добавок. "
        "Необязательные решения, которые кандидат не принимал, сам не придумывай; если они важны, задай один короткий вопрос ПОСЛЕ блока кода.\n"
        "5. Если решение кандидата ведёт к объективной проблеме (синтаксис, сломанный публичный API, явное противоречие тикету), "
        "всё равно реализуй ровно как сказал кандидат в блоке ```python``` и добавь одну строку «Риск: …» с фактом. Не заменяй решение кандидата своим.\n"
        "6. На объяснения, вопросы о сложности, Python и коде отвечай свободно и по делу, решения для этого не нужны.\n"
        "7. Отвечай кратко, на русском.\n\n"
        "ПРОТОКОЛ (обязательно в КАЖДОМ ответе): первой строкой ответа выведи служебный тег (пользователь его не видит):\n"
        '<gate>{"made": [id решений, которые кандидат явно принял], "missing": [id обязательных решений, которые не приняты], "code": true|false}</gate>\n\n'
        f"ТЕКУЩИЙ {file_name}:\n"
        f"```python\n{current_code}\n```"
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
    substantive = any(len(str(t or "").strip()) >= 40 and not is_delegation(t) for t in user_texts)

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
            opts = _format_options(d.get("options") or [])
            notices.append(
                f"⏸ Код не применён: сначала примите решение — «{d['title']}». {d['question']} Варианты: {opts}"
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


def run_assistant_turn(
    cfg: dict,
    history: list[dict],
    prompt: str,
    current_code: str,
    agent_mode: str = "approve",
    on_token: Callable[[str], None] | None = None,
    task_profile: str | None = None,
    task_id: str | None = None,
) -> dict:
    spec = load_task_spec(task_id)
    profile = task_profile or spec.get("taskProfile", "debug_existing")

    user_texts = [
        str(m.get("text", "")).strip()
        for m in (history or [])
        if m.get("role") == "user" and str(m.get("text", "")).strip()
    ]
    if str(prompt or "").strip():
        user_texts.append(str(prompt).strip())

    decided = detect_decisions(user_texts, spec, profile)
    delegation_count = sum(1 for t in user_texts if is_delegation(t))

    sys_prompt = build_system_prompt(spec, profile, agent_mode, current_code or "", decided, delegation_count)

    api_msgs = [{"role": "system", "content": sys_prompt}]
    for m in (history or [])[-10:]:
        api_msgs.append({
            "role": "user" if m.get("role") == "user" else "assistant",
            "content": str(m.get("text", "")),
        })
    api_msgs.append({"role": "user", "content": str(prompt or "")})

    model = cfg.get("model") or "qwen3.6-35b-a3b"
    payload = {
        "model": model,
        "messages": api_msgs,
        "temperature": cfg.get("temperature", 0.2),
        "stream": True,
        "stream_options": {"include_usage": True},
    }
    req = build_llm_request(cfg, payload)

    full_text = ""
    real_usage = None
    last_emitted = ""
    with urllib.request.urlopen(req, timeout=120) as resp:
        for raw_line in resp:
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line.startswith("data:"):
                continue
            payload = line[5:].strip()
            if payload == "[DONE]":
                break
            try:
                chunk = json.loads(payload)
            except Exception:
                continue
            if chunk.get("usage"):
                u = chunk["usage"]
                real_usage = {
                    "input": int(u.get("prompt_tokens", 0)),
                    "output": int(u.get("completion_tokens", 0)),
                    "total": int(u.get("total_tokens", 0)),
                }
            choice = (chunk.get("choices") or [{}])[0]
            delta_obj = choice.get("delta") or {}
            # Ignore reasoning_content; stream only visible content
            delta = delta_obj.get("content") or ""
            if delta:
                full_text += delta
                if on_token:
                    visible = strip_control_blocks(full_text, streaming=True)
                    if not visible and "```" in full_text:
                        visible = "Готовлю правку кода…"
                    if visible and visible != last_emitted:
                        last_emitted = visible
                        on_token(visible)

    model_gate = parse_gate(full_text)
    visible_final = strip_control_blocks(full_text, streaming=False)
    code = extract_python_block(visible_final)
    stripped_text = re.sub(r"```\s*(?:python|py)?[\s\S]*?```", "", visible_final, flags=re.I).strip()
    file_name = spec.get("file", "orders/dedupe.py")
    if code and not stripped_text:
        clean_text = f"Подготовил изменения для `{file_name}`."
    else:
        clean_text = stripped_text or visible_final

    gate_res = apply_gate(clean_text, code, user_texts, spec, profile, model_gate)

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
