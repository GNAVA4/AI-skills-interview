"""
Transaction dataset cleaning and Data Quality (DQ) reporting pipeline.
"""


def clean_transactions(rows: list[dict], as_of_date: str = "2026-10-15") -> dict:
    """
    Cleans raw transaction records and computes Data Quality (DQ) & segment statistics.

    Each input row may contain:
      - tx_id: str | None
      - user_id: str | None
      - segment: str | None
      - amount: str | int | float | None  (e.g. 120.5, "1 250,50", "$99.90", "N/A", None)
      - currency: str | None
      - tx_date: str | None               (expected ISO date "YYYY-MM-DD")

    Requirements:
      1. Do not mutate input list or row dicts.
      2. Parse dirty amounts (spaces/NBSP, comma decimals, currency symbols/codes).
         Reject unparseable or missing amounts -> reason "invalid_amount".
         Reject amounts <= 0 -> reason "non_positive_amount".
      3. Validate tx_date as real YYYY-MM-DD date -> reason "invalid_date".
         Reject future dates (> as_of_date) -> reason "future_date".
      4. Deduplicate by tx_id (keep first valid occurrence; reject missing tx_id as "invalid_tx_id",
         subsequent duplicates as "duplicate_tx_id").
      5. Filter extreme positive amount outliers using IQR upper fence (Q3 + 1.5 * IQR)
         when at least 4 valid rows remain and IQR > 0 -> reason "outlier".
      6. Normalize segment (strip + lowercase; missing/empty -> "unknown").
      7. Maintain invariant: rows_in == rows_out + dropped_total == rows_out + sum(dropped_by_reason.values()).

    Returns:
      {
        "cleaned_rows": list[dict],
        "dq_report": {
          "rows_in": int,
          "rows_out": int,
          "dropped_total": int,
          "dropped_by_reason": dict[str, int],
        },
        "segment_stats": {
          "<segment>": {
            "count": int,
            "revenue": float,
            "mean": float,
            "median": float,
            "p95": float,
          }
        },
      }
    """
    raise NotImplementedError("Реализуйте clean_transactions(rows, as_of_date)")
