"""
Read-only feature, calendar, and business-metric helpers for `demand_forecast`
(«Прогноз спроса в Магнит Косметик»).
Pure Python stdlib — zero external dependencies.
"""

from __future__ import annotations

from datetime import date, timedelta
import math
import statistics
from typing import Any


def parse_date(val: str | date) -> date:
    if isinstance(val, date):
        return val
    return date.fromisoformat(str(val).strip()[:10])


def date_range(start: date, days: int) -> list[date]:
    return [start + timedelta(days=i) for i in range(days)]


def safe_median(vals: list[float], default: float = 0.0) -> float:
    clean = [float(v) for v in vals if v is not None and not math.isnan(float(v))]
    return float(statistics.median(clean)) if clean else float(default)


def safe_mean(vals: list[float], default: float = 0.0) -> float:
    clean = [float(v) for v in vals if v is not None and not math.isnan(float(v))]
    return float(statistics.mean(clean)) if clean else float(default)


def build_promo_index(promo_calendar: list[dict[str, Any]]) -> dict[tuple[str, str], list[tuple[date, date, float]]]:
    """Index promo intervals by (store_id, sku_id) and ('*', sku_id) for chain-wide promos."""
    idx: dict[tuple[str, str], list[tuple[date, date, float]]] = {}
    for row in promo_calendar or []:
        store_id = str(row.get("store_id") or "*").strip()
        sku_id = str(row.get("sku_id") or "").strip()
        if not sku_id:
            continue
        start = parse_date(row["start_date"])
        end = parse_date(row["end_date"])
        disc = float(row.get("discount_pct") or 0.0)
        idx.setdefault((store_id, sku_id), []).append((start, end, disc))
    return idx


def get_promo_discount(
    promo_idx: dict[tuple[str, str], list[tuple[date, date, float]]],
    store_id: str,
    sku_id: str,
    day: date,
) -> float:
    """Return active discount_pct (0.0 if no promo) for (store_id, sku_id) on `day`."""
    best = 0.0
    for key in ((store_id, sku_id), ("*", sku_id)):
        for start, end, disc in promo_idx.get(key, ()):
            if start <= day <= end and disc > best:
                best = disc
    return best


def days_since_last_promo(
    promo_idx: dict[tuple[str, str], list[tuple[date, date, float]]],
    store_id: str,
    sku_id: str,
    day: date,
) -> int | None:
    """Return number of days elapsed since the most recent promo ended strictly before `day`."""
    best_delta: int | None = None
    for key in ((store_id, sku_id), ("*", sku_id)):
        for _start, end, _disc in promo_idx.get(key, ()):
            if end < day:
                delta = (day - end).days
                if best_delta is None or delta < best_delta:
                    best_delta = delta
    return best_delta


def compute_wape(actuals: list[float], preds: list[float]) -> float:
    """Weighted Absolute Percentage Error: sum(|y - yhat|) / sum(|y|)."""
    denom = sum(abs(float(a)) for a in actuals)
    if denom <= 1e-9:
        return 0.0
    num = sum(abs(float(a) - float(p)) for a, p in zip(actuals, preds))
    return round(num / denom, 4)


def compute_asymmetric_loss(
    actuals: list[float],
    preds: list[float],
    under_costs: list[float],
    over_costs: list[float],
) -> float:
    """
    Retail economic loss:
      - underforecast (actual > pred): lost margin per unit = under_cost
      - overforecast  (pred > actual): holding/write-off cost per unit = over_cost
    Returns mean economic loss per observation.
    """
    if not actuals:
        return 0.0
    total = 0.0
    for a, p, cu, co in zip(actuals, preds, under_costs, over_costs):
        diff = float(a) - float(p)
        if diff > 0:
            total += diff * float(cu)
        else:
            total += (-diff) * float(co)
    return round(total / len(actuals), 4)


def compute_bias(actuals: list[float], preds: list[float]) -> float:
    """Signed forecast bias: (sum(pred) - sum(actual)) / sum(actual). Negative = systematic underforecast."""
    denom = sum(abs(float(a)) for a in actuals)
    if denom <= 1e-9:
        return 0.0
    return round((sum(float(p) for p in preds) - sum(float(a) for a in actuals)) / denom, 4)


def round_to_moq(qty: float, min_order_qty: int = 1) -> int:
    """Round non-negative order quantity up to a multiple of min_order_qty (0 stays 0)."""
    q = max(0.0, float(qty))
    if q <= 0.0:
        return 0
    moq = max(1, int(min_order_qty))
    return int(math.ceil(q / moq) * moq)
