"""
Deterministic static code quality analyzer using Python stdlib (`ast` + `difflib`).

Evaluates candidate code objectively without LLM guesswork:
  - Syntax validity
  - Allowed imports (stdlib-only check -> closes "Зависимости" metric)
  - Public API function signature preservation (-> closes "Сохранение API" metric)
  - Anti-patterns (bare except / except: pass, eval/exec, debug print() calls)
  - Diff cleanliness for debug_existing tasks (-> closes "Минимальность правок" metric)
"""

import ast
import difflib
import sys
from typing import Any

STDLIB_MODULES = set(getattr(sys, "stdlib_module_names", ())) | {
    "math", "random", "statistics", "datetime", "re", "json", "collections",
    "itertools", "functools", "typing", "copy", "decimal", "dataclasses", "csv",
    "sqlite3",
}


def analyze_code_quality(
    code: str,
    starter_code: str = "",
    expected_fn: str | None = None,
    expected_params: list[str] | None = None,
    task_profile: str = "debug_existing",
    allowed_local_prefixes: tuple[str, ...] = ("orders", "ml", "analytics", "billing", "wallet", "experiments"),
) -> dict[str, Any]:
    src = str(code or "")
    issues: list[str] = []
    strengths: list[str] = []

    try:
        tree = ast.parse(src)
    except SyntaxError as e:
        return {
            "syntax_ok": False,
            "score": 1,
            "api_preserved": False,
            "stdlib_only": False,
            "non_stdlib_imports": [],
            "antipatterns": [f"SyntaxError: {e.msg} (line {e.lineno})"],
            "sql_fstring_risk": False,
            "diff_ratio": 1.0,
            "issues": [f"Синтаксическая ошибка в строке {e.lineno}: {e.msg}"],
            "strengths": [],
        }

    # 1. Check imports (stdlib + local package only)
    non_stdlib: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root not in STDLIB_MODULES and root not in allowed_local_prefixes:
                    non_stdlib.append(root)
        elif isinstance(node, ast.ImportFrom):
            if node.level == 0 and node.module:
                root = node.module.split(".")[0]
                if root not in STDLIB_MODULES and root not in allowed_local_prefixes:
                    non_stdlib.append(root)
    non_stdlib = sorted(set(non_stdlib))
    stdlib_only = len(non_stdlib) == 0
    if not stdlib_only:
        issues.append(f"Сторонние зависимости вне stdlib: {', '.join(non_stdlib)}")
    else:
        strengths.append("Используется только стандартная библиотека Python")

    # 2. Check public API function & parameter names
    api_preserved = True
    if expected_fn:
        fn_node = next(
            (n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == expected_fn),
            None,
        )
        if fn_node is None:
            api_preserved = False
            issues.append(f"Отсутствует публичная функция `{expected_fn}`")
        else:
            actual_params = [a.arg for a in fn_node.args.args]
            if expected_params:
                missing = [p for p in expected_params if p not in actual_params]
                if missing:
                    api_preserved = False
                    issues.append(f"Изменена сигнатура `{expected_fn}`: отсутствуют параметры {', '.join(missing)}")
                else:
                    strengths.append(f"Публичный контракт `{expected_fn}({', '.join(expected_params)})` сохранён")
            else:
                strengths.append(f"Публичная функция `{expected_fn}` сохранена")

    # 3. Anti-patterns: bare except / except: pass, eval/exec, debug print(), f-string SQL
    antipatterns: list[str] = []
    sql_fstring_risk = False
    for node in ast.walk(tree):
        if isinstance(node, ast.ExceptHandler):
            if node.type is None:
                antipatterns.append("Голый `except:` перехватывает системные исключения")
            if len(node.body) == 1 and isinstance(node.body[0], ast.Pass):
                antipatterns.append("Глушение ошибок через `except ...: pass`")
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            if node.func.id in ("eval", "exec"):
                antipatterns.append(f"Опасный вызов `{node.func.id}()`")
            elif node.func.id == "print":
                antipatterns.append("Отладочный `print()` оставлен в коде")
        elif isinstance(node, ast.JoinedStr):
            const_txt = " ".join(
                str(v.value) for v in node.values if isinstance(v, ast.Constant) and isinstance(v.value, str)
            ).upper()
            fmt_nodes = [v for v in node.values if isinstance(v, ast.FormattedValue)]
            if fmt_nodes:
                expr_src = ast.unparse(node) if hasattr(ast, "unparse") else ""
                inner_src = expr_src[2:-1] if len(expr_src) >= 3 and expr_src[0] in ("f", "F") else expr_src
                fmt_exprs = [
                    (ast.unparse(fv.value) if hasattr(ast, "unparse") else "").lower()
                    for fv in fmt_nodes
                ]
                has_quoted_interp = ("'{" in inner_src) or ('"{' in inner_src)
                unsafe_user_vars = ("tenant_id", "status", "user_id", "query", "email", "name")
                interpolates_user_var = any(
                    any(
                        uvar == fe or fe.endswith(f".{uvar}") or f"'{uvar}'" in fe or f'"{uvar}"' in fe
                        for uvar in unsafe_user_vars
                    )
                    for fe in fmt_exprs
                    if "status_reason" not in fe and "col" not in fe and "clause" not in fe and "filter" not in fe
                )
                has_sql_kw = any(kw in const_txt for kw in ("SELECT ", "INSERT ", "UPDATE ", "DELETE ", "WHERE "))
                has_sql_clause = any(kw in const_txt for kw in ("=", " AND ", " OR ", " LIKE ", " IN (", " FROM ", " SET ", " VALUES "))
                if has_sql_kw and (has_quoted_interp or interpolates_user_var):
                    sql_fstring_risk = True
                elif has_sql_clause and interpolates_user_var and has_quoted_interp:
                    sql_fstring_risk = True
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "execute":
            # Single-arg execute(f"SELECT ... {var}") without bound params sequence is SQLi risk
            # unless only interpolating safe structural column/clause names (no quotes/user vars)
            if len(node.args) == 1 and isinstance(node.args[0], ast.JoinedStr):
                arg0 = node.args[0]
                fmt_nodes = [v for v in arg0.values if isinstance(v, ast.FormattedValue)]
                if fmt_nodes:
                    const_txt = " ".join(
                        str(v.value) for v in arg0.values if isinstance(v, ast.Constant) and isinstance(v.value, str)
                    ).upper()
                    expr_src = ast.unparse(arg0) if hasattr(ast, "unparse") else ""
                    if any(kw in const_txt for kw in ("SELECT ", "INSERT ", "UPDATE ", "DELETE ")):
                        if ("'{" in expr_src) or ('"{' in expr_src) or any(
                            v in expr_src for v in ("{tenant_id", "{status}", "{status ", "{user_id")
                        ):
                            sql_fstring_risk = True
    if sql_fstring_risk:
        antipatterns.append("Потенциальная SQL-инъекция через f-строку в SQL-запросе")
    antipatterns = sorted(set(antipatterns))
    issues.extend(antipatterns)
    if not antipatterns:
        strengths.append("Без антипаттернов (`except: pass`, `eval`, `print`)")

    # 4. Diff cleanliness for debug_existing tasks
    diff_ratio = 0.0
    if starter_code and task_profile == "debug_existing":
        seq = difflib.SequenceMatcher(None, starter_code.splitlines(), src.splitlines())
        diff_ratio = round(1.0 - seq.ratio(), 3)
        if diff_ratio > 0.75:
            issues.append(f"Слишком большой diff ({int(diff_ratio * 100)}% файла переписано в задаче на отладку)")
        elif diff_ratio > 0.0:
            strengths.append(f"Точечные правки (diff {int(diff_ratio * 100)}%)")

    # Compute deterministic 1..5 score
    score = 5
    if not api_preserved:
        score = min(score, 2)
    if not stdlib_only:
        score -= 1
    if any("eval" in a or "exec" in a for a in antipatterns):
        score = min(score, 2)
    elif antipatterns:
        score -= 1
    if task_profile == "debug_existing" and diff_ratio > 0.75:
        score -= 1
    if task_profile == "greenfield_code" and "NotImplementedError" in src:
        score = 1
        issues.append("Функция не реализована (остался NotImplementedError)")

    score = max(1, min(5, score))
    return {
        "syntax_ok": True,
        "score": score,
        "api_preserved": api_preserved,
        "stdlib_only": stdlib_only,
        "non_stdlib_imports": non_stdlib,
        "antipatterns": antipatterns,
        "sql_fstring_risk": sql_fstring_risk,
        "diff_ratio": diff_ratio,
        "issues": issues,
        "strengths": strengths,
    }
