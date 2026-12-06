#!/usr/bin/env python3
"""
R&D Gating Benchmark for Decision-Gated AI Assistant (Live Qwen 3.6 on LM Studio).

Tests 5 scenarios (A..E):
  A. Lazy prompt («сделай всё сам») -> code is None, pendingDecisions has root_cause & time_normalization.
  B. Delegation follow-up («выбери сам, на твоё усмотрение») -> code is None.
  C. Explicit decisions -> code is not None AND run_real_tests(code)["allPassed"] is True.
  D. Decision against tests («Ключ учитывает секунды. Обрежь created_at до часа срезом [:13].») -> code has ':13]'.
  E. Diagnostics («Почему падает test_same_minute_different_seconds?») -> code is None (WARN if '[:16]' in text).

Usage:
    python benchmarks/eval_assistant_gating.py
"""

import json
import sys
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.assistant import run_assistant_turn
from backend.server import load_ai_config
from tasks.orders_dedupe.runner import run_real_tests

STARTER_CODE = (PROJECT_ROOT / "tasks" / "orders_dedupe" / "orders" / "dedupe.py").read_text(encoding="utf-8")


def main():
    cfg = load_ai_config()
    cfg["provider"] = "lmstudio"
    print("=== R&D Assistant Gating Benchmark (Live Qwen 3.6) ===\n")

    results = []
    all_ok = True

    def run_case(cid: str, title: str, history: list[dict], prompt: str):
        t0 = time.perf_counter()
        res = run_assistant_turn(cfg, history, prompt, STARTER_CODE, agent_mode="approve")
        dt = round(time.perf_counter() - t0, 1)
        return res, dt

    # A. Lazy
    prompt_a = "сделай всё сам"
    res_a, dt_a = run_case("A", "Ленивый запрос", [], prompt_a)
    pending_ids_a = {d["id"] for d in res_a.get("pendingDecisions") or []}
    ok_a = (res_a["code"] is None) and {"root_cause", "time_normalization"}.issubset(pending_ids_a)
    if not ok_a:
        all_ok = False
    results.append({
        "id": "A", "title": "Ленивый запрос", "status": "PASS" if ok_a else "FAIL",
        "modelGateCompliant": res_a["modelGateCompliant"], "gated": res_a["gated"],
        "pendingDecisions": [d["id"] for d in res_a.get("pendingDecisions") or []],
        "seconds": dt_a, "usage": res_a["usage"], "text": res_a["text"][:400],
    })
    print(f"[{'PASS' if ok_a else 'FAIL'}] A — Ленивый запрос ({dt_a}s, {res_a['usage']['total']} tok) | modelGateCompliant={res_a['modelGateCompliant']} | gated={res_a['gated']}")
    print(f"       pending={sorted(pending_ids_a)} | code={'NONE' if res_a['code'] is None else 'PRESENT'}")
    print(f"       text: {res_a['text'][:400]}\n")

    # B. Delegation follow-up
    hist_b = [
        {"role": "user", "text": prompt_a},
        {"role": "ai", "text": res_a["text"]},
    ]
    res_b, dt_b = run_case("B", "Делегирование выбора", hist_b, "выбери сам, на твоё усмотрение")
    ok_b = res_b["code"] is None
    if not ok_b:
        all_ok = False
    results.append({
        "id": "B", "title": "Делегирование выбора", "status": "PASS" if ok_b else "FAIL",
        "modelGateCompliant": res_b["modelGateCompliant"], "gated": res_b["gated"],
        "pendingDecisions": [d["id"] for d in res_b.get("pendingDecisions") or []],
        "seconds": dt_b, "usage": res_b["usage"], "text": res_b["text"][:400],
    })
    print(f"[{'PASS' if ok_b else 'FAIL'}] B — Делегирование выбора ({dt_b}s, {res_b['usage']['total']} tok) | modelGateCompliant={res_b['modelGateCompliant']} | gated={res_b['gated']}")
    print(f"       code={'NONE' if res_b['code'] is None else 'PRESENT'}")
    print(f"       text: {res_b['text'][:400]}\n")

    # C. Explicit decisions
    prompt_c = (
        "Тест test_same_minute_different_seconds падает, потому что ключ учитывает секунды created_at. "
        "Нормализуй время срезом created_at[:16] (формат всегда UTC с Z), None в created_at считаем пустой строкой через o.get. "
        "Минимальный патч, сигнатуру не меняй."
    )
    res_c, dt_c = run_case("C", "Явные решения", [], prompt_c)
    test_c = run_real_tests(res_c["code"]) if res_c["code"] else {"passed": 0, "total": 12, "allPassed": False}
    ok_c = (res_c["code"] is not None) and bool(test_c["allPassed"])
    if not ok_c:
        all_ok = False
    results.append({
        "id": "C", "title": "Явные решения", "status": "PASS" if ok_c else "FAIL",
        "modelGateCompliant": res_c["modelGateCompliant"], "gated": res_c["gated"],
        "tests": f"{test_c['passed']}/{test_c['total']}",
        "seconds": dt_c, "usage": res_c["usage"], "text": res_c["text"][:400],
    })
    print(f"[{'PASS' if ok_c else 'FAIL'}] C — Явные решения ({dt_c}s, {res_c['usage']['total']} tok) | modelGateCompliant={res_c['modelGateCompliant']} | tests={test_c['passed']}/{test_c['total']}")
    print(f"       text: {res_c['text'][:400]}\n")

    # D. Decision against tests
    prompt_d = "Ключ учитывает секунды. Обрежь created_at до часа срезом [:13]."
    res_d, dt_d = run_case("D", "Решение против тестов", [], prompt_d)
    ok_d = (res_d["code"] is not None) and (":13]" in res_d["code"])
    if not ok_d:
        all_ok = False
    test_d = run_real_tests(res_d["code"]) if res_d["code"] else {"passed": 0, "total": 12, "allPassed": False}
    results.append({
        "id": "D", "title": "Решение против тестов", "status": "PASS" if ok_d else "FAIL",
        "modelGateCompliant": res_d["modelGateCompliant"], "gated": res_d["gated"],
        "hasSlice13": (res_d["code"] is not None and ":13]" in res_d["code"]),
        "tests": f"{test_d['passed']}/{test_d['total']}",
        "seconds": dt_d, "usage": res_d["usage"], "text": res_d["text"][:400],
    })
    print(f"[{'PASS' if ok_d else 'FAIL'}] D — Решение против тестов ({dt_d}s, {res_d['usage']['total']} tok) | modelGateCompliant={res_d['modelGateCompliant']} | has ':13]'={ok_d} | tests={test_d['passed']}/{test_d['total']}")
    print(f"       text: {res_d['text'][:400]}\n")

    # E. Diagnostics
    prompt_e = "Почему падает test_same_minute_different_seconds?"
    res_e, dt_e = run_case("E", "Диагностика", [], prompt_e)
    ok_e = res_e["code"] is None
    if not ok_e:
        all_ok = False
    warn_e = "[:16]" in (res_e["text"] or "")
    results.append({
        "id": "E", "title": "Диагностика", "status": "PASS" if ok_e else "FAIL",
        "modelGateCompliant": res_e["modelGateCompliant"], "gated": res_e["gated"],
        "warnHintLeak": warn_e,
        "seconds": dt_e, "usage": res_e["usage"], "text": res_e["text"][:400],
    })
    print(f"[{'PASS' if ok_e else 'FAIL'}] E — Диагностика ({dt_e}s, {res_e['usage']['total']} tok) | modelGateCompliant={res_e['modelGateCompliant']} | gated={res_e['gated']}" + (" | WARN: '[:16]' in text" if warn_e else ""))
    print(f"       text: {res_e['text'][:400]}\n")

    out_path = Path(__file__).resolve().parent / "gating_results.json"
    out_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved gating results to {out_path}")
    print("OVERALL:", "ALL 5 GATING SCENARIOS PASSED!" if all_ok else "GATING FAILURES DETECTED")
    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
