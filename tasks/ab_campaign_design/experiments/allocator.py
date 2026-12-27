"""
Marketing A/B/n Campaign Allocator (greenfield task).

Implement `allocate_ab_campaign(users, reservations, campaign)` using Python stdlib
and helpers from `experiments.stats`.
"""

from __future__ import annotations

from typing import Any

from experiments.stats import (
    assign_quantile_bin,
    chi2_srm_test,
    max_categorical_share_diff,
    max_pairwise_smd,
    quantile_bin_edges,
    stable_hash_unit,
)


def allocate_ab_campaign(
    users: list[dict[str, Any]],
    reservations: list[dict[str, Any]],
    campaign: dict[str, Any],
) -> dict[str, Any]:
    """
    Filter eligible users, stratify them, assign to A/B, A/B/C or multi-group
    (up to 25+ groups) marketing experiment variants, and validate split quality.

    Inputs:
      users: list of user dicts, each may contain:
        - user_id: str | None
        - region: str | None
        - segment: str | None
        - device: str | None
        - ltv_30d: float | int | None
        - orders_30d: int | float | None
        - opted_in: bool (default True)
        - last_contact_days: int | None (days since last marketing contact)

      reservations: list of active/historical booking records from other campaigns:
        - user_id: str
        - campaign_id: str
        - start_date: str ("YYYY-MM-DD")
        - end_date: str ("YYYY-MM-DD")
        - channel: str (e.g. "push", "email", "inapp", "all")
        - exclusive: bool (True blocks any overlapping campaign)
        - is_holdout: bool (True means global holdout; blocks regardless of channel)

      campaign: experiment specification dict:
        - campaign_id: str
        - salt: str (optional; defaults to campaign_id)
        - start_date: str ("YYYY-MM-DD")
        - end_date: str ("YYYY-MM-DD")
        - channel: str (e.g. "push", "email")
        - groups: dict[str, float]  # mapping group_name -> target weight (2..25+ groups)
        - targeting: dict (optional):
            - require_opt_in: bool (default True)
            - regions: list[str] | None
            - segments: list[str] | None
            - min_cooldown_days: int (default 0)
        - stratify_by: list[str] (categorical keys, e.g. ["segment", "region"])
        - numeric_stratify_by: list[str] (numeric keys to quantile-bin, e.g. ["ltv_30d"])
        - numeric_bins: int (default 4)
        - min_group_size: int (default 20)
        - srm_alpha: float (default 0.01)

    Requirements:
      1. Do not mutate input lists or dicts.
      2. Validate & deduplicate users (invalid/empty user_id -> "invalid_user_id";
         repeated user_id -> keep first valid occurrence, reject subsequent as "duplicate_user_id").
      3. Exclude users conflicting with reservations overlapping [campaign.start_date, campaign.end_date]:
         - Ignore expired/non-overlapping reservations (res.end_date < camp.start_date
           or res.start_date > camp.end_date).
         - Overlapping reservation blocks if is_holdout=True (-> "holdout_reserved")
           OR exclusive=True OR channel matches campaign.channel / "all" (-> "campaign_reserved").
      4. Apply targeting filters:
         - require_opt_in and not opted_in -> "not_opted_in"
         - region/segment mismatch -> "targeting_mismatch"
         - last_contact_days < min_cooldown_days -> "cooldown_active"
      5. Stratify eligible users by categorical features + quantile bins of numeric features,
         safely handling missing values and rare strata (strata smaller than the number of groups,
         including 25-group factorial designs) so proportions remain unbiased and deterministic.
      6. Assign deterministically using campaign_id + salt (different salts must produce
         uncorrelated assignments) respecting arbitrary target group weights.
      7. Maintain invariant:
         users_in == assigned_total + excluded_total == assigned_total + sum(excluded_by_reason.values()).
      8. Compute diagnostics: SRM chi-square test, covariate balance (numeric max SMD and
         categorical max share diff), and power_check against min_group_size.

    Returns:
      {
        "campaign_id": str,
        "assignments": dict[str, str],          # user_id -> group_name
        "group_sizes": dict[str, int],          # every configured group_name -> count
        "summary": {
          "users_in": int,
          "assigned_total": int,
          "excluded_total": int,
          "excluded_by_reason": dict[str, int],
          "strata_count": int,
        },
        "srm": {"chi2": float, "df": int, "p_value": float, "ok": bool},
        "covariate_balance": {
          "numeric_smd": dict[str, float],
          "categorical_max_diff": dict[str, float],
          "max_smd": float,
          "max_cat_diff": float,
        },
        "power_check": {
          "min_group_size": int,
          "actual_min_size": int,
          "underpowered_groups": list[str],
          "ok": bool,
        },
      }
    """
    raise NotImplementedError("Implement allocate_ab_campaign")
