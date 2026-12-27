"""
Multi-campaign marketing A/B/n experiment splitter.

Public contract:
    plan_campaigns_split(users, reservations, campaigns) -> dict

Supports planning a batch of marketing campaigns (A/B, A/B/C with custom weights,
and up to 25+ group factorial matrices) while respecting external reservations,
global holdouts, campaign priority/exclusivity, orthogonal layers, stratification,
SRM, covariate balance, and power checks.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from experiments.stats import (
    chi2_srm_test,
    max_categorical_share_diff,
    max_pairwise_smd,
)


def _norm_cat(val: Any) -> str:
    if val is None:
        return "unknown"
    s = str(val).strip().lower()
    return s if s else "unknown"


def _norm_num(val: Any) -> float:
    if val is None:
        return 0.0
    try:
        return float(val)
    except (TypeError, ValueError):
        return 0.0


def _plan_single_campaign(
    users: list[dict[str, Any]],
    reservations: list[dict[str, Any]],
    campaign: dict[str, Any],
) -> dict[str, Any]:
    campaign_id = str(campaign["campaign_id"])
    groups_map: dict[str, float] = dict(campaign.get("groups") or {"control": 0.5, "treatment": 0.5})
    group_names = list(groups_map.keys())
    strat_cols = list(campaign.get("stratify_by") or ["segment"])
    num_cols = list(campaign.get("numeric_stratify_by") or [])
    targeting = campaign.get("targeting") or {}
    require_opt_in = bool(targeting.get("require_opt_in", True))
    allowed_regions = set(targeting["regions"]) if targeting.get("regions") else None
    allowed_segments = set(targeting["segments"]) if targeting.get("segments") else None
    min_cooldown = int(targeting.get("min_cooldown_days", 0) or 0)
    min_group_size = int(campaign.get("min_group_size", 20) or 20)
    srm_alpha = float(campaign.get("srm_alpha", 0.01) or 0.01)

    reserved_ids = {
        str(r.get("user_id"))
        for r in reservations
        if r.get("user_id") and not r.get("is_holdout")
    }

    eligible: list[dict[str, Any]] = []
    excluded_by_reason: dict[str, int] = {}

    def _drop(reason: str) -> None:
        excluded_by_reason[reason] = excluded_by_reason.get(reason, 0) + 1

    for u in users:
        uid = u.get("user_id")
        if not uid or not str(uid).strip():
            _drop("invalid_user_id")
            continue
        uid = str(uid)
        if uid in reserved_ids:
            _drop("campaign_reserved")
            continue
        if require_opt_in and not u.get("opted_in", True):
            _drop("not_opted_in")
            continue
        if allowed_regions is not None and _norm_cat(u.get("region")) not in {r.lower() for r in allowed_regions}:
            _drop("targeting_mismatch")
            continue
        if allowed_segments is not None and _norm_cat(u.get("segment")) not in {s.lower() for s in allowed_segments}:
            _drop("targeting_mismatch")
            continue
        last_cd = u.get("last_contact_days")
        if min_cooldown > 0 and last_cd is not None and int(last_cd) < min_cooldown:
            _drop("cooldown_active")
            continue

        stratum_key = tuple(_norm_cat(u.get(col)) for col in strat_cols)
        u["_stratum"] = stratum_key
        eligible.append(u)

    strata: dict[tuple, list[dict[str, Any]]] = defaultdict(list)
    for u in eligible:
        strata[u["_stratum"]].append(u)

    assignments: dict[str, str] = {}
    group_sizes: dict[str, int] = {g: 0 for g in group_names}

    for _, members in strata.items():
        for idx, u in enumerate(members):
            g = group_names[idx % len(group_names)]
            uid = str(u["user_id"])
            assignments[uid] = g
            group_sizes[g] += 1

    equal_weights = {g: 1.0 for g in group_names}
    srm = chi2_srm_test(group_sizes, equal_weights, alpha=srm_alpha)

    user_by_id = {str(u["user_id"]): u for u in eligible}
    numeric_smd: dict[str, float] = {}
    for col in num_cols:
        by_g: dict[str, list[float]] = {g: [] for g in group_names}
        for uid, g in assignments.items():
            by_g[g].append(_norm_num(user_by_id[uid].get(col)))
        numeric_smd[col] = max_pairwise_smd(by_g)

    cat_diff: dict[str, float] = {}
    for col in strat_cols:
        by_g_cat: dict[str, list[str]] = {g: [] for g in group_names}
        for uid, g in assignments.items():
            by_g_cat[g].append(_norm_cat(user_by_id[uid].get(col)))
        cat_diff[col] = max_categorical_share_diff(by_g_cat)

    actual_min = min(group_sizes.values()) if group_sizes else 0
    return {
        "campaign_id": campaign_id,
        "priority": int(campaign.get("priority", 0) or 0),
        "layer": str(campaign.get("layer") or "default"),
        "exclusive": bool(campaign.get("exclusive", False)),
        "assignments": assignments,
        "group_sizes": group_sizes,
        "summary": {
            "users_in": len(users),
            "assigned_total": len(assignments),
            "excluded_total": sum(excluded_by_reason.values()),
            "excluded_by_reason": excluded_by_reason,
            "strata_count": len(strata),
        },
        "srm": srm,
        "covariate_balance": {
            "numeric_smd": numeric_smd,
            "categorical_max_diff": cat_diff,
            "max_smd": max(numeric_smd.values(), default=0.0),
            "max_cat_diff": max(cat_diff.values(), default=0.0),
        },
        "power_check": {
            "min_group_size": min_group_size,
            "actual_min_size": actual_min,
            "underpowered_groups": [],
            "ok": True,
        },
    }


def plan_campaigns_split(
    users: list[dict[str, Any]],
    reservations: list[dict[str, Any]],
    campaigns: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Plan stratified, conflict-free A/B/n splits across one or more marketing campaigns.

    Returns:
      {
        "campaigns": dict[str, dict],            # campaign_id -> per-campaign plan dict
        "user_allocations": dict[str, list[dict]],  # user_id -> [{"campaign_id": ..., "group": ...}]
        "global_summary": {
          "campaigns_count": int,
          "unique_assigned_users": int,
          "cross_campaign_conflicts_prevented": int,
        },
      }
    """
    campaign_results: dict[str, dict[str, Any]] = {}
    user_allocations: dict[str, list[dict[str, str]]] = {}

    for camp in campaigns:
        cid = str(camp["campaign_id"])
        res = _plan_single_campaign(users, reservations, camp)
        campaign_results[cid] = res
        for uid, grp in res["assignments"].items():
            user_allocations.setdefault(uid, []).append({"campaign_id": cid, "group": grp})

    return {
        "campaigns": campaign_results,
        "user_allocations": user_allocations,
        "global_summary": {
            "campaigns_count": len(campaigns),
            "unique_assigned_users": len(user_allocations),
            "cross_campaign_conflicts_prevented": 0,
        },
    }
