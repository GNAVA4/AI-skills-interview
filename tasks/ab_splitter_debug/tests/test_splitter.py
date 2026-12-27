import copy
import random
import unittest

from experiments.splitter import plan_campaigns_split


def _make_users(n: int = 300, seed: int = 42, heavy_tail: bool = False) -> list[dict]:
    rng = random.Random(seed)
    regions = ["msk", "spb", "kzn", "ekb"]
    segments = ["vip", "active", "new"]
    devices = ["ios", "android", "web"]
    users = []
    for i in range(n):
        seg = rng.choices(segments, weights=[0.18, 0.52, 0.30], k=1)[0]
        reg = rng.choice(regions)
        dev = rng.choice(devices)
        base_ltv = {"vip": 5200.0, "active": 1100.0, "new": 280.0}[seg]
        ltv = round(base_ltv * rng.uniform(0.6, 1.5), 2)
        if heavy_tail and i % 14 == 0:
            ltv = round(ltv * 10.0, 2)
        users.append({
            "user_id": f"u_{i:04d}",
            "region": reg,
            "segment": seg,
            "device": dev,
            "ltv_30d": ltv,
            "orders_30d": rng.randint(0, 14),
            "opted_in": True,
            "last_contact_days": rng.randint(6, 30),
        })
    return users


class TestVisibleSmoke(unittest.TestCase):
    def test_single_campaign_contract_and_sizes(self):
        users = _make_users(120, seed=10)
        campaigns = [
            {
                "campaign_id": "smoke_ab",
                "start_date": "2026-04-01",
                "end_date": "2026-04-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 10,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 30,
            }
        ]
        res = plan_campaigns_split(users, [], campaigns)
        self.assertIn("smoke_ab", res["campaigns"])
        camp = res["campaigns"]["smoke_ab"]
        self.assertEqual(camp["summary"]["assigned_total"], 120)
        self.assertEqual(sum(camp["group_sizes"].values()), 120)
        self.assertTrue(camp["srm"]["ok"])

    def test_output_schema_keys_present(self):
        users = _make_users(40, seed=11)
        campaigns = [
            {
                "campaign_id": "smoke_schema",
                "start_date": "2026-04-01",
                "end_date": "2026-04-10",
                "channel": "email",
                "layer": "crm_email",
                "priority": 5,
                "exclusive": False,
                "groups": {"control": 0.5, "variant": 0.5},
                "stratify_by": ["segment"],
                "min_group_size": 10,
            }
        ]
        res = plan_campaigns_split(users, [], campaigns)
        self.assertIn("campaigns", res)
        self.assertIn("user_allocations", res)
        self.assertIn("global_summary", res)
        self.assertEqual(res["global_summary"]["campaigns_count"], 1)

    def test_no_input_mutation(self):
        users = _make_users(50, seed=12)
        campaigns = [
            {
                "campaign_id": "smoke_immut",
                "start_date": "2026-04-01",
                "end_date": "2026-04-10",
                "channel": "push",
                "layer": "crm_push",
                "priority": 1,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment", "region"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 10,
            }
        ]
        u_snap = copy.deepcopy(users)
        c_snap = copy.deepcopy(campaigns)
        plan_campaigns_split(users, [], campaigns)
        self.assertEqual(users, u_snap, "Input users list/dicts must not be mutated")
        self.assertEqual(campaigns, c_snap, "Input campaigns must not be mutated")


class TestHiddenEvaluation(unittest.TestCase):
    def test_external_reservations_dates_holdout_and_channels(self):
        users = _make_users(60, seed=20)
        reservations = [
            {"user_id": "u_0000", "campaign_id": "global_holdout_q2", "start_date": "2026-04-01", "end_date": "2026-06-30", "channel": "email", "exclusive": False, "is_holdout": True},
            {"user_id": "u_0001", "campaign_id": "expired_march", "start_date": "2026-03-01", "end_date": "2026-03-28", "channel": "push", "exclusive": True, "is_holdout": False},
            {"user_id": "u_0002", "campaign_id": "active_excl", "start_date": "2026-04-10", "end_date": "2026-04-20", "channel": "email", "exclusive": True, "is_holdout": False},
            {"user_id": "u_0003", "campaign_id": "active_same_ch", "start_date": "2026-04-02", "end_date": "2026-04-05", "channel": "push", "exclusive": False, "is_holdout": False},
            {"user_id": "u_0004", "campaign_id": "active_other_ch", "start_date": "2026-04-02", "end_date": "2026-04-05", "channel": "email", "exclusive": False, "is_holdout": False},
        ]
        campaigns = [
            {
                "campaign_id": "spring_push",
                "start_date": "2026-04-01",
                "end_date": "2026-04-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 10,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 10,
            }
        ]
        res = plan_campaigns_split(users, reservations, campaigns)
        c = res["campaigns"]["spring_push"]
        self.assertNotIn("u_0000", c["assignments"], "Global holdout user must be excluded")
        self.assertIn("u_0001", c["assignments"], "Expired reservation must NOT block user")
        self.assertNotIn("u_0002", c["assignments"], "Active exclusive reservation must block user")
        self.assertNotIn("u_0003", c["assignments"], "Active same-channel reservation must block user")
        self.assertIn("u_0004", c["assignments"], "Active non-exclusive different-channel reservation must NOT block user")
        self.assertEqual(c["summary"]["excluded_by_reason"].get("holdout_reserved"), 1)
        self.assertEqual(c["summary"]["excluded_by_reason"].get("campaign_reserved"), 2)
        self.assertEqual(c["summary"]["users_in"], c["summary"]["assigned_total"] + c["summary"]["excluded_total"])

    def test_multi_campaign_priority_exclusivity_and_orthogonal_layers(self):
        users = _make_users(400, seed=33)
        # Intentionally pass lower-priority campaign FIRST to verify priority sorting
        campaigns = [
            {
                "campaign_id": "mass_push_ab",
                "start_date": "2026-04-01",
                "end_date": "2026-04-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 2,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 40,
            },
            {
                "campaign_id": "vip_cashback_excl",
                "start_date": "2026-04-01",
                "end_date": "2026-04-14",
                "channel": "email",
                "layer": "crm_vip",
                "priority": 10,
                "exclusive": True,
                "targeting": {"segments": ["vip"]},
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["region"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 10,
            },
            {
                "campaign_id": "inapp_banner_ortho",
                "start_date": "2026-04-01",
                "end_date": "2026-04-14",
                "channel": "inapp",
                "layer": "ui_banner",
                "priority": 1,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 40,
            },
        ]
        res = plan_campaigns_split(users, [], campaigns)
        vip_ids = set(res["campaigns"]["vip_cashback_excl"]["assignments"].keys())
        push_ids = set(res["campaigns"]["mass_push_ab"]["assignments"].keys())
        inapp_ids = set(res["campaigns"]["inapp_banner_ortho"]["assignments"].keys())

        self.assertGreater(len(vip_ids), 20)
        # Exclusive high-priority VIP campaign must lock out BOTH mass_push_ab and inapp_banner_ortho
        self.assertEqual(vip_ids & push_ids, set(), "Exclusive high-priority campaign leaked users to lower-priority push campaign")
        self.assertEqual(vip_ids & inapp_ids, set(), "Exclusive high-priority campaign leaked users to inapp campaign")
        self.assertGreater(res["global_summary"]["cross_campaign_conflicts_prevented"], 0)

        # Non-exclusive campaigns on different layers & channels should share remaining non-VIP users orthogonally
        shared = push_ids & inapp_ids
        self.assertGreater(len(shared), 200, "Orthogonal non-exclusive layers should share non-VIP audience")
        same_grp = sum(
            1 for uid in shared
            if res["campaigns"]["mass_push_ab"]["assignments"][uid]
            == res["campaigns"]["inapp_banner_ortho"]["assignments"][uid]
        ) / len(shared)
        self.assertGreater(same_grp, 0.35, f"Orthogonal layers look inversely correlated: {same_grp}")
        self.assertLess(same_grp, 0.65, f"Orthogonal layers look identically correlated: {same_grp}")

    def test_heavy_tail_ltv_stratification_and_abc_weights_srm(self):
        users = _make_users(1200, seed=44, heavy_tail=True)
        campaigns = [
            {
                "campaign_id": "vip_abc_weighted",
                "start_date": "2026-05-01",
                "end_date": "2026-05-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 5,
                "exclusive": False,
                "groups": {"control": 0.5, "variant_b": 0.3, "variant_c": 0.2},
                "stratify_by": ["segment", "region"],
                "numeric_stratify_by": ["ltv_30d", "orders_30d"],
                "numeric_bins": 4,
                "min_group_size": 180,
            }
        ]
        res = plan_campaigns_split(users, [], campaigns)
        c = res["campaigns"]["vip_abc_weighted"]
        sizes = c["group_sizes"]
        self.assertAlmostEqual(sizes["control"] / 1200, 0.5, delta=0.03)
        self.assertAlmostEqual(sizes["variant_b"] / 1200, 0.3, delta=0.03)
        self.assertAlmostEqual(sizes["variant_c"] / 1200, 0.2, delta=0.03)
        self.assertTrue(c["srm"]["ok"], f"Weighted ABC SRM failed: {c['srm']}")
        self.assertLessEqual(c["covariate_balance"]["max_smd"], 0.15, f"LTV heavy-tail imbalance: {c['covariate_balance']}")
        self.assertLessEqual(c["covariate_balance"]["max_cat_diff"], 0.05)

    def test_25_group_matrix_rare_strata_no_srm(self):
        users = _make_users(1250, seed=77, heavy_tail=True)
        for i in range(150):
            users[i]["region"] = f"micro_city_{i // 5}"
            users[i]["segment"] = "vip" if i % 3 == 0 else "new"
        groups_25 = {f"c{c}_o{o}": 1.0 for c in range(1, 6) for o in range(1, 6)}
        campaigns = [
            {
                "campaign_id": "promo_5x5_matrix",
                "start_date": "2026-06-01",
                "end_date": "2026-06-21",
                "channel": "inapp",
                "layer": "promo_matrix",
                "priority": 10,
                "exclusive": True,
                "groups": groups_25,
                "stratify_by": ["region", "segment"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 40,
            }
        ]
        res = plan_campaigns_split(users, [], campaigns)
        c = res["campaigns"]["promo_5x5_matrix"]
        counts = list(c["group_sizes"].values())
        self.assertEqual(len(counts), 25)
        self.assertEqual(sum(counts), 1250)
        self.assertLessEqual(max(counts) - min(counts), 4, f"25-group rare strata skew: {c['group_sizes']}")
        self.assertTrue(c["srm"]["ok"], f"25-group SRM failed: {c['srm']}")
        self.assertTrue(c["power_check"]["ok"])

    def test_power_check_flags_underpowered_groups(self):
        users = _make_users(100, seed=55)
        groups_25 = {f"g_{i:02d}": 1.0 for i in range(25)}
        campaigns = [
            {
                "campaign_id": "micro_test_25g",
                "start_date": "2026-06-01",
                "end_date": "2026-06-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 5,
                "exclusive": False,
                "groups": groups_25,
                "stratify_by": ["segment"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 25,
            }
        ]
        res = plan_campaigns_split(users, [], campaigns)
        pc = res["campaigns"]["micro_test_25g"]["power_check"]
        self.assertFalse(pc["ok"])
        self.assertEqual(pc["min_group_size"], 25)
        self.assertLess(pc["actual_min_size"], 25)
        self.assertEqual(len(pc["underpowered_groups"]), 25)

    def test_deduplication_and_invalid_user_ids(self):
        users = _make_users(50, seed=60)
        users.append(copy.deepcopy(users[0]))
        users.append(copy.deepcopy(users[1]))
        users.append({"user_id": None, "region": "msk", "segment": "vip", "ltv_30d": 1000, "opted_in": True})
        campaigns = [
            {
                "campaign_id": "dedupe_check",
                "start_date": "2026-06-01",
                "end_date": "2026-06-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 5,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment"],
                "min_group_size": 10,
            }
        ]
        res = plan_campaigns_split(users, [], campaigns)
        s = res["campaigns"]["dedupe_check"]["summary"]
        self.assertEqual(s["users_in"], 53)
        self.assertEqual(s["assigned_total"], 50)
        self.assertEqual(s["excluded_by_reason"].get("duplicate_user_id"), 2)
        self.assertEqual(s["excluded_by_reason"].get("invalid_user_id"), 1)
        self.assertEqual(s["users_in"], s["assigned_total"] + s["excluded_total"])

    def test_deterministic_across_order_and_repeated_runs(self):
        users = _make_users(200, seed=88, heavy_tail=True)
        reversed_users = list(reversed(users))
        campaigns = [
            {
                "campaign_id": "order_invariance_ab",
                "salt": "v2026_q2",
                "start_date": "2026-06-01",
                "end_date": "2026-06-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 5,
                "exclusive": False,
                "groups": {"control": 0.6, "treatment": 0.4},
                "stratify_by": ["segment", "region"],
                "numeric_stratify_by": ["ltv_30d"],
                "min_group_size": 30,
            }
        ]
        r1 = plan_campaigns_split(users, [], campaigns)["campaigns"]["order_invariance_ab"]["assignments"]
        r2 = plan_campaigns_split(reversed_users, [], campaigns)["campaigns"]["order_invariance_ab"]["assignments"]
        self.assertEqual(r1, r2, "Assignments must be deterministic and independent of input user row order")

    def test_empty_campaigns_or_empty_users(self):
        r_empty_c = plan_campaigns_split(_make_users(20, seed=1), [], [])
        self.assertEqual(r_empty_c["campaigns"], {})
        self.assertEqual(r_empty_c["global_summary"]["campaigns_count"], 0)

        campaigns = [
            {
                "campaign_id": "empty_u",
                "start_date": "2026-06-01",
                "end_date": "2026-06-14",
                "channel": "push",
                "layer": "crm_push",
                "priority": 1,
                "exclusive": False,
                "groups": {"control": 0.5, "treatment": 0.5},
                "stratify_by": ["segment"],
                "min_group_size": 10,
            }
        ]
        r_empty_u = plan_campaigns_split([], [], campaigns)
        self.assertEqual(r_empty_u["campaigns"]["empty_u"]["assignments"], {})
        self.assertFalse(r_empty_u["campaigns"]["empty_u"]["power_check"]["ok"])


if __name__ == "__main__":
    unittest.main()
