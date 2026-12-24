"""
Пайплайн прогнозирования спроса и пополнения запасов (Магнит Косметик).
Редактируемый модуль: analytics/demand_forecast.py

Симптомы в продакшене (см. logs/inventory_audit.log):
  1. На исторических данных модель показывает R^2 = 0.92, но в проде WAPE > 45%:
     - валидация делает случайный shuffle-сплит (будущее утекает в train);
     - оптимизируется симметричный R^2 вместо асимметричной бизнес-метрики
       (недопрогноз = потерянная маржа unit_margin, перепрогноз = хранение/списание).
  2. Склады регулярно пустые (спираль недопрогноза):
     - дни дефицита (stock_on_hand == 0 / is_stockout == True) обучают модель
       нулевым продажам как будто спроса не было (censored demand).
  3. После промо-акций модель «сходит с ума» на 2–3 недели (неликвид):
     - скользящие лаги строятся по сырым продажам с промо-всплесками без декомпозиции
       promo_lift и без учёта пост-промо спада (каннибализация).
  4. Новые SKU / новые магазины (cold-start) падают или дают 0 / NaN, а входные таблицы мутируются.

Контракт `forecast_demand(stores_df, sku_df, promo_calendar, horizon_days=14)` менять нельзя!
Ожидаемая структура возвращаемого словаря:
  {
    "forecasts": [
      {
        "store_id": str,
        "sku_id": str,
        "date": "YYYY-MM-DD",
        "predicted_demand": float,    # >= 0.0, без NaN
        "recommended_order": int,     # >= 0, кратно min_order_qty
        "is_promo": bool,
        "cold_start": bool,
      }, ...
    ],
    "validation": {
      "strategy": "temporal_walk_forward",
      "folds": [
        {
          "train_max_date": "YYYY-MM-DD",
          "val_min_date": "YYYY-MM-DD",
          "val_max_date": "YYYY-MM-DD",
          "wape": float,
          "asymmetric_loss": float,
          "bias": float,
          "stockout_rate": float,
        }, ...
      ],
      "mean_wape": float,
      "mean_asymmetric_loss": float,
      "mean_bias": float,
    },
    "business_metric": {
      "name": str,
      "underforecast_weight_basis": str,
      "overforecast_weight_basis": str,
    },
  }
"""

from __future__ import annotations

import random
from datetime import timedelta
from typing import Any

from analytics.features import (
    build_promo_index,
    date_range,
    get_promo_discount,
    parse_date,
    safe_mean,
)


def forecast_demand(
    stores_df: list[dict[str, Any]],
    sku_df: list[dict[str, Any]],
    promo_calendar: list[dict[str, Any]],
    horizon_days: int = 14,
) -> dict[str, Any]:
    """Спрогнозировать спрос по (store_id, sku_id) на horizon_days и провести валидацию."""
    if not stores_df or not sku_df:
        return {
            "forecasts": [],
            "validation": {
                "strategy": "random_split",
                "folds": [],
                "mean_wape": 0.0,
                "mean_asymmetric_loss": 0.0,
                "mean_bias": 0.0,
            },
            "business_metric": {
                "name": "r2",
                "underforecast_weight_basis": "symmetric",
                "overforecast_weight_basis": "symmetric",
            },
        }

    # БАГ 1: мутируем входной stores_df на месте
    for row in stores_df:
        row["_parsed_date"] = parse_date(row["date"])

    promo_idx = build_promo_index(promo_calendar)

    # БАГ 2: случайный shuffle-сплит вместо временной walk-forward валидации (утечка будущего!)
    shuffled = list(stores_df)
    random.Random(42).shuffle(shuffled)
    split_at = max(1, int(len(shuffled) * 0.8))
    train_rows = shuffled[:split_at]
    val_rows = shuffled[split_at:]

    # БАГ 3: обучаемся на сырых sales_qty включая дни stockout (sales_qty=0) и промо-всплески!
    by_pair: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for row in train_rows:
        key = (str(row["store_id"]), str(row["sku_id"]))
        by_pair.setdefault(key, []).append(row)

    # Считаем простой средний спрос по последним 14 записям (включая промо-пики и stockout-нули!)
    pair_mean: dict[tuple[str, str], float] = {}
    for key, rows in by_pair.items():
        ordered = sorted(rows, key=lambda r: r["_parsed_date"])
        recent = [float(r["sales_qty"]) for r in ordered[-14:]]
        pair_mean[key] = safe_mean(recent, 0.0)

    # БАГ 4: считаем R^2 на случайном val-сплите вместо WAPE + асимметричного бизнес-лосса
    val_actuals = [float(r["sales_qty"]) for r in val_rows]
    val_preds = [pair_mean.get((str(r["store_id"]), str(r["sku_id"])), 0.0) for r in val_rows]
    mean_y = safe_mean(val_actuals, 0.0)
    ss_tot = sum((y - mean_y) ** 2 for y in val_actuals)
    ss_res = sum((y - p) ** 2 for y, p in zip(val_actuals, val_preds))
    r2 = round(1.0 - (ss_res / ss_tot), 4) if ss_tot > 1e-9 else 0.0

    max_date = max(r["_parsed_date"] for r in stores_df)
    future_dates = date_range(max_date + timedelta(days=1), max(1, int(horizon_days)))

    # БАГ 5: игнорируем cold-start SKU из sku_df, не учитываем promo_calendar и min_order_qty
    store_ids = sorted({str(r["store_id"]) for r in stores_df})
    sku_ids = sorted({str(s["sku_id"]) for s in sku_df})

    forecasts: list[dict[str, Any]] = []
    for sid in store_ids:
        for sku in sku_ids:
            base = pair_mean.get((sid, sku), 0.0)
            for d in future_dates:
                disc = get_promo_discount(promo_idx, sid, sku, d)
                forecasts.append({
                    "store_id": sid,
                    "sku_id": sku,
                    "date": d.isoformat(),
                    "predicted_demand": round(base, 2),
                    "recommended_order": int(round(base)),
                    "is_promo": disc > 0.0,
                    "cold_start": (sid, sku) not in pair_mean,
                })

    return {
        "forecasts": forecasts,
        "validation": {
            "strategy": "random_split",
            "folds": [
                {
                    "train_max_date": max(r["_parsed_date"] for r in train_rows).isoformat(),
                    "val_min_date": min(r["_parsed_date"] for r in val_rows).isoformat() if val_rows else max_date.isoformat(),
                    "val_max_date": max(r["_parsed_date"] for r in val_rows).isoformat() if val_rows else max_date.isoformat(),
                    "wape": 0.0,
                    "asymmetric_loss": 0.0,
                    "bias": 0.0,
                    "stockout_rate": 0.0,
                    "r2": r2,
                }
            ],
            "mean_wape": 0.0,
            "mean_asymmetric_loss": 0.0,
            "mean_bias": 0.0,
        },
        "business_metric": {
            "name": "r2",
            "underforecast_weight_basis": "symmetric",
            "overforecast_weight_basis": "symmetric",
        },
    }
