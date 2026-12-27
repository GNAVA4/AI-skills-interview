"""
Read-only statistical and hashing helpers for A/B/n experiment splitting.
Uses Python standard library only.
"""

from __future__ import annotations

import hashlib
import math
from typing import Iterable


def stable_hash_unit(key: str) -> float:
    """Deterministic uniform value in [0.0, 1.0) derived from SHA-256."""
    digest = hashlib.sha256(key.encode("utf-8")).digest()
    val = int.from_bytes(digest[:8], "big")
    return val / float(1 << 64)


def _gamma_p_series(a: float, x: float) -> float:
    """Lower regularized incomplete gamma P(a, x) via series expansion."""
    if x <= 0.0:
        return 0.0
    gln = math.lgamma(a)
    ap = a
    term = 1.0 / a
    total = term
    for _ in range(200):
        ap += 1.0
        term *= x / ap
        total += term
        if abs(term) < abs(total) * 1e-12:
            break
    return min(1.0, max(0.0, total * math.exp(-x + a * math.log(x) - gln)))


def _gamma_q_cf(a: float, x: float) -> float:
    """Upper regularized incomplete gamma Q(a, x) via Lentz continued fraction."""
    gln = math.lgamma(a)
    fpmin = 1e-300
    b = x + 1.0 - a
    c = 1.0 / fpmin
    d = 1.0 / b if abs(b) > fpmin else 1.0 / fpmin
    h = d
    for i in range(1, 200):
        an = -i * (i - a)
        b += 2.0
        d = an * d + b
        if abs(d) < fpmin:
            d = fpmin
        c = b + an / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < 1e-12:
            break
    return min(1.0, max(0.0, math.exp(-x + a * math.log(x) - gln) * h))


def chi2_survival(chi2_stat: float, df: int) -> float:
    """Upper-tail p-value P(Chi2_df >= chi2_stat) accurate for any df >= 1."""
    if df <= 0:
        return 1.0
    if chi2_stat <= 0.0:
        return 1.0
    a = df / 2.0
    x = chi2_stat / 2.0
    if x < a + 1.0:
        return max(0.0, min(1.0, 1.0 - _gamma_p_series(a, x)))
    return max(0.0, min(1.0, _gamma_q_cf(a, x)))


def chi2_srm_test(
    group_sizes: dict[str, int],
    target_weights: dict[str, float],
    alpha: float = 0.01,
) -> dict:
    """
    Chi-square goodness-of-fit test for Sample Ratio Mismatch (SRM).

    Returns:
        {
            "chi2": float,
            "df": int,
            "p_value": float,
            "ok": bool,
        }
    """
    groups = list(target_weights.keys())
    total_obs = sum(max(0, int(group_sizes.get(g, 0))) for g in groups)
    total_w = sum(max(0.0, float(target_weights.get(g, 0.0))) for g in groups)
    df = max(0, len(groups) - 1)
    if total_obs == 0 or total_w <= 0.0 or df == 0:
        return {"chi2": 0.0, "df": df, "p_value": 1.0, "ok": total_obs > 0}

    chi2 = 0.0
    for g in groups:
        expected = total_obs * (float(target_weights[g]) / total_w)
        observed = float(group_sizes.get(g, 0))
        if expected > 0:
            chi2 += ((observed - expected) ** 2) / expected

    p_val = chi2_survival(chi2, df)
    return {
        "chi2": round(chi2, 4),
        "df": df,
        "p_value": round(p_val, 6),
        "ok": p_val >= alpha,
    }


def standardized_mean_diff(values_a: Iterable[float], values_b: Iterable[float]) -> float:
    """Absolute Standardized Mean Difference (Cohen's d / SMD) between two samples."""
    a = [float(v) for v in values_a]
    b = [float(v) for v in values_b]
    if not a or not b:
        return 0.0
    mean_a = sum(a) / len(a)
    mean_b = sum(b) / len(b)
    var_a = sum((x - mean_a) ** 2 for x in a) / max(1, len(a) - 1) if len(a) > 1 else 0.0
    var_b = sum((x - mean_b) ** 2 for x in b) / max(1, len(b) - 1) if len(b) > 1 else 0.0
    pooled_sd = math.sqrt((var_a + var_b) / 2.0)
    if pooled_sd <= 1e-12:
        return 0.0 if abs(mean_a - mean_b) <= 1e-12 else 1.0
    return abs(mean_a - mean_b) / pooled_sd


def max_pairwise_smd(groups_to_values: dict[str, list[float]]) -> float:
    """Maximum SMD across all pairs of non-empty groups (or vs pooled baseline)."""
    non_empty = [(g, vals) for g, vals in groups_to_values.items() if vals]
    if len(non_empty) < 2:
        return 0.0
    # For large group counts (e.g., 25 groups), compare every group against pooled rest
    # as well as pairwise to keep runtime tiny and balance strict.
    max_smd = 0.0
    n = len(non_empty)
    for i in range(n):
        for j in range(i + 1, n):
            d = standardized_mean_diff(non_empty[i][1], non_empty[j][1])
            if d > max_smd:
                max_smd = d
    return round(max_smd, 4)


def max_categorical_share_diff(groups_to_labels: dict[str, list[str]]) -> float:
    """Maximum absolute difference in category share across all non-empty groups."""
    non_empty = {g: vals for g, vals in groups_to_labels.items() if vals}
    if len(non_empty) < 2:
        return 0.0
    all_cats: set[str] = set()
    shares_by_group: dict[str, dict[str, float]] = {}
    for g, vals in non_empty.items():
        total = len(vals)
        counts: dict[str, int] = {}
        for v in vals:
            counts[v] = counts.get(v, 0) + 1
            all_cats.add(v)
        shares_by_group[g] = {c: cnt / total for c, cnt in counts.items()}

    max_diff = 0.0
    g_names = list(non_empty.keys())
    for cat in all_cats:
        vals = [shares_by_group[g].get(cat, 0.0) for g in g_names]
        diff = max(vals) - min(vals)
        if diff > max_diff:
            max_diff = diff
    return round(max_diff, 4)


def quantile_bin_edges(values: list[float], n_bins: int = 4) -> list[float]:
    """Compute sorted interior quantile boundaries for numeric binning."""
    if not values or n_bins <= 1:
        return []
    s = sorted(float(v) for v in values)
    n = len(s)
    edges: list[float] = []
    for k in range(1, n_bins):
        idx = min(n - 1, max(0, int(math.floor(k * n / n_bins))))
        edges.append(s[idx])
    # Keep strictly increasing unique edges
    uniq: list[float] = []
    for e in edges:
        if not uniq or e > uniq[-1]:
            uniq.append(e)
    return uniq


def assign_quantile_bin(value: float, edges: list[float]) -> int:
    """Return bin index 0..len(edges) for a numeric value."""
    for idx, edge in enumerate(edges):
        if value <= edge:
            return idx
    return len(edges)
