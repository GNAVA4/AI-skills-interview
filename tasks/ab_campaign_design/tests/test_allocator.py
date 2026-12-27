import copy
import random
import unittest

from experiments.allocator import allocate_ab_campaign


def _make_users(n: int = 300, seed: int = 42, heavy_tail: bool = False) -> list[dict]:
    rng = random.Random(seed)
    regions = ["msk", "spb", "kzn", "ekb"]
    segments = ["vip", "active", "new"]
    devices = ["ios", "android", "web"]
    users = []
    for i in range(n):
        seg = rng.choices(segments, weights=[0.15, 0.55, 0.30], k=1)[0]
        reg = rng.choice(regions)
        dev = rng.choice(devices)
        base_ltv = {"vip": 5000.0, "active": 1200.0, "new": 300.0}[seg]
        ltv = round(base_ltv * rng.uniform(0.6, 1.5), 2)
        if heavy_tail and i % 15 == 0:
            ltv = round(ltv * 18.0, 2)
        users.append({
            "user_id": f"u_{i:04d}",
            "region": reg,
            "segment": seg,
            "device": dev,
            "ltv_30d": ltv,
            "orders_30d": rng.randint(0, 12),
            "opted_in": True,
            "last_contact_days": rng.randint(5, 30),
        })
    return users


class TestVisibleSmoke(unittest.TestCase):
    def test_basic_ab_split_and_contract(self):
        users = _make_users(200, seed=1)
        campaign = {
            "campaign_id": "camp_spring_ab",
            "start_date": "2026-04-01",
            "end_date": "2026-04-14",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "stratify_by": ["segment", "region"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 50,
        }
        res = allocate_ab_campaign(users, [], campaign)
        self.assertEqual(res["campaign_id"], "camp_spring_ab")
        self.assertEqual(res["summary"]["users_in"], 200)
        self.assertEqual(res["summary"]["assigned_total"], 200)
        self.assertEqual(res["summary"]["excluded_total"], 0)
        self.assertEqual(len(res["assignments"]), 200)
        self.assertEqual(set(res["group_sizes"].keys()), {"control", "treatment"})
        self.assertEqual(sum(res["group_sizes"].values()), 200)
        self.assertTrue(res["srm"]["ok"])
        self.assertTrue(res["power_check"]["ok"])

    def test_active_reservation_excluded_expired_allowed(self):
        users = _make_users(60, seed=2)
        reservations = [
            {
                "user_id": "u_0000",
                "campaign_id": "other_active",
                "start_date": "2026-04-05",
                "end_date": "2026-04-20",
                "channel": "push",
                "exclusive": True,
                "is_holdout": False,
            },
            {
                "user_id": "u_0001",
                "campaign_id": "old_finished",
                "start_date": "2026-03-01",
                "end_date": "2026-03-31",
                "channel": "push",
                "exclusive": True,
                "is_holdout": False,
            },
        ]
        campaign = {
            "campaign_id": "camp_res_check",
            "start_date": "2026-04-01",
            "end_date": "2026-04-14",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "stratify_by": ["segment"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 10,
        }
        res = allocate_ab_campaign(users, reservations, campaign)
        self.assertNotIn("u_0000", res["assignments"])
        self.assertIn("u_0001", res["assignments"])
        self.assertEqual(res["summary"]["excluded_total"], 1)
        self.assertEqual(res["summary"]["excluded_by_reason"].get("campaign_reserved"), 1)

    def test_deterministic_and_non_mutating(self):
        users = _make_users(80, seed=3)
        reservations = [
            {
                "user_id": "u_0005",
                "campaign_id": "holdout_q2",
                "start_date": "2026-04-01",
                "end_date": "2026-06-30",
                "channel": "all",
                "exclusive": True,
                "is_holdout": True,
            }
        ]
        campaign = {
            "campaign_id": "camp_det",
            "start_date": "2026-04-01",
            "end_date": "2026-04-14",
            "channel": "push",
            "groups": {"control": 0.5, "variant_a": 0.5},
            "stratify_by": ["segment"],
            "numeric_stratify_by": ["ltv_30d"],
        }
        u_snap = copy.deepcopy(users)
        r_snap = copy.deepcopy(reservations)
        c_snap = copy.deepcopy(campaign)

        res1 = allocate_ab_campaign(users, reservations, campaign)
        res2 = allocate_ab_campaign(users, reservations, campaign)
        self.assertEqual(res1["assignments"], res2["assignments"])
        self.assertEqual(users, u_snap)
        self.assertEqual(reservations, r_snap)
        self.assertEqual(campaign, c_snap)


class TestHiddenEvaluation(unittest.TestCase):
    def test_reservations_holdout_channel_and_eligibility_filters(self):
        users = [
            {"user_id": "", "region": "msk", "segment": "vip", "ltv_30d": 5000, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_holdout", "region": "msk", "segment": "vip", "ltv_30d": 5000, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_excl", "region": "msk", "segment": "vip", "ltv_30d": 5000, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_same_ch", "region": "msk", "segment": "active", "ltv_30d": 1000, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_other_ch_ok", "region": "msk", "segment": "active", "ltv_30d": 1000, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_expired_ok", "region": "spb", "segment": "active", "ltv_30d": 1200, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_optout", "region": "msk", "segment": "active", "ltv_30d": 1000, "opted_in": False, "last_contact_days": 10},
            {"user_id": "u_region_out", "region": "ekb", "segment": "active", "ltv_30d": 1000, "opted_in": True, "last_contact_days": 10},
            {"user_id": "u_cooldown", "region": "msk", "segment": "active", "ltv_30d": 1000, "opted_in": True, "last_contact_days": 2},
            {"user_id": "u_other_ch_ok", "region": "msk", "segment": "active", "ltv_30d": 1000, "opted_in": True, "last_contact_days": 10},
        ] + _make_users(40, seed=11)
        for u in users[10:]:
            u["region"] = "msk"
            u["segment"] = "active"
            u["last_contact_days"] = 10

        reservations = [
            {"user_id": "u_holdout", "campaign_id": "g_hold", "start_date": "2026-04-01", "end_date": "2026-04-30", "channel": "email", "exclusive": False, "is_holdout": True},
            {"user_id": "u_excl", "campaign_id": "vip_promo", "start_date": "2026-04-10", "end_date": "2026-04-25", "channel": "email", "exclusive": True, "is_holdout": False},
            {"user_id": "u_same_ch", "campaign_id": "push_2", "start_date": "2026-04-02", "end_date": "2026-04-05", "channel": "push", "exclusive": False, "is_holdout": False},
            {"user_id": "u_other_ch_ok", "campaign_id": "email_2", "start_date": "2026-04-02", "end_date": "2026-04-05", "channel": "email", "exclusive": False, "is_holdout": False},
            {"user_id": "u_expired_ok", "campaign_id": "march_push", "start_date": "2026-03-01", "end_date": "2026-03-31", "channel": "push", "exclusive": True, "is_holdout": True},
        ]
        campaign = {
            "campaign_id": "camp_elig",
            "start_date": "2026-04-01",
            "end_date": "2026-04-14",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "targeting": {
                "require_opt_in": True,
                "regions": ["msk", "spb"],
                "segments": ["vip", "active"],
                "min_cooldown_days": 7,
            },
            "stratify_by": ["segment", "region"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 10,
        }
        res = allocate_ab_campaign(users, reservations, campaign)
        s = res["summary"]
        self.assertEqual(s["users_in"], len(users))
        self.assertEqual(s["users_in"], s["assigned_total"] + s["excluded_total"])
        self.assertEqual(s["excluded_total"], sum(s["excluded_by_reason"].values()))
        self.assertNotIn("u_holdout", res["assignments"])
        self.assertNotIn("u_excl", res["assignments"])
        self.assertNotIn("u_same_ch", res["assignments"])
        self.assertNotIn("u_optout", res["assignments"])
        self.assertNotIn("u_region_out", res["assignments"])
        self.assertNotIn("u_cooldown", res["assignments"])
        self.assertIn("u_other_ch_ok", res["assignments"])
        self.assertIn("u_expired_ok", res["assignments"])
        self.assertEqual(s["excluded_by_reason"].get("holdout_reserved"), 1)
        self.assertEqual(s["excluded_by_reason"].get("campaign_reserved"), 2)
        self.assertEqual(s["excluded_by_reason"].get("duplicate_user_id"), 1)
        self.assertEqual(s["excluded_by_reason"].get("invalid_user_id"), 1)
        self.assertEqual(s["excluded_by_reason"].get("not_opted_in"), 1)
        self.assertEqual(s["excluded_by_reason"].get("targeting_mismatch"), 1)
        self.assertEqual(s["excluded_by_reason"].get("cooldown_active"), 1)

    def test_stratification_heavy_tail_ltv_balance(self):
        users = _make_users(600, seed=77, heavy_tail=True)
        campaign = {
            "campaign_id": "camp_heavy_ltv",
            "start_date": "2026-05-01",
            "end_date": "2026-05-15",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "stratify_by": ["segment", "region"],
            "numeric_stratify_by": ["ltv_30d", "orders_30d"],
            "numeric_bins": 4,
            "min_group_size": 100,
        }
        res = allocate_ab_campaign(users, [], campaign)
        self.assertTrue(res["srm"]["ok"], f"SRM failed: {res['srm']}")
        self.assertLessEqual(res["covariate_balance"]["max_smd"], 0.12, f"Unbalanced numeric covariates: {res['covariate_balance']}")
        self.assertLessEqual(res["covariate_balance"]["max_cat_diff"], 0.05, f"Unbalanced categories: {res['covariate_balance']}")

    def test_abc_unequal_weights_and_srm_pass(self):
        users = _make_users(1000, seed=21, heavy_tail=True)
        campaign = {
            "campaign_id": "camp_abc_unequal",
            "start_date": "2026-05-01",
            "end_date": "2026-05-20",
            "channel": "email",
            "groups": {"control": 0.5, "variant_b": 0.3, "variant_c": 0.2},
            "stratify_by": ["segment", "device"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 150,
        }
        res = allocate_ab_campaign(users, [], campaign)
        sizes = res["group_sizes"]
        self.assertAlmostEqual(sizes["control"] / 1000, 0.5, delta=0.03)
        self.assertAlmostEqual(sizes["variant_b"] / 1000, 0.3, delta=0.03)
        self.assertAlmostEqual(sizes["variant_c"] / 1000, 0.2, delta=0.03)
        self.assertTrue(res["srm"]["ok"], f"SRM failed on ABC unequal weights: {res['srm']}")
        self.assertTrue(res["power_check"]["ok"])

    def test_factorial_25_groups_with_rare_strata_no_srm(self):
        users = _make_users(1250, seed=99, heavy_tail=True)
        # Inject many rare region+segment combinations (< 25 users per stratum)
        for i in range(120):
            users[i]["region"] = f"rare_city_{i // 4}"
            users[i]["segment"] = "vip" if i % 2 == 0 else "new"
        groups_25 = {f"cat{c}_offer{o}": 1.0 for c in range(1, 6) for o in range(1, 6)}
        campaign = {
            "campaign_id": "camp_matrix_5x5",
            "start_date": "2026-06-01",
            "end_date": "2026-06-21",
            "channel": "inapp",
            "groups": groups_25,
            "stratify_by": ["region", "segment"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 40,
        }
        res = allocate_ab_campaign(users, [], campaign)
        self.assertEqual(len(res["group_sizes"]), 25)
        self.assertEqual(sum(res["group_sizes"].values()), 1250)
        counts = list(res["group_sizes"].values())
        self.assertLessEqual(max(counts) - min(counts), 4, f"25-group imbalance from rare strata: {res['group_sizes']}")
        self.assertTrue(res["srm"]["ok"], f"SRM failed on 25 groups: {res['srm']}")
        self.assertTrue(res["power_check"]["ok"])

    def test_underpowered_detection_when_below_min_group_size(self):
        users = _make_users(100, seed=31)
        groups_25 = {f"g_{i:02d}": 1.0 for i in range(25)}
        campaign = {
            "campaign_id": "camp_small_25",
            "start_date": "2026-06-01",
            "end_date": "2026-06-14",
            "channel": "push",
            "groups": groups_25,
            "stratify_by": ["segment"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 20,
        }
        res = allocate_ab_campaign(users, [], campaign)
        self.assertFalse(res["power_check"]["ok"])
        self.assertEqual(res["power_check"]["min_group_size"], 20)
        self.assertLess(res["power_check"]["actual_min_size"], 20)
        self.assertEqual(len(res["power_check"]["underpowered_groups"]), 25)

    def test_different_campaign_salts_produce_orthogonal_splits(self):
        users = _make_users(400, seed=55)
        c1 = {
            "campaign_id": "camp_alpha",
            "salt": "salt_alpha_v1",
            "start_date": "2026-07-01",
            "end_date": "2026-07-14",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "stratify_by": ["segment"],
            "numeric_stratify_by": ["ltv_30d"],
        }
        c2 = dict(c1, campaign_id="camp_beta", salt="salt_beta_v2")
        r1 = allocate_ab_campaign(users, [], c1)["assignments"]
        r2 = allocate_ab_campaign(users, [], c2)["assignments"]
        same = sum(1 for uid in r1 if r1[uid] == r2[uid]) / len(r1)
        self.assertGreater(same, 0.35, f"Splits look inversely coupled: overlap={same}")
        self.assertLess(same, 0.65, f"Splits look identically coupled (salt ignored): overlap={same}")

    def test_empty_or_all_excluded_users_handled_cleanly(self):
        campaign = {
            "campaign_id": "camp_empty",
            "start_date": "2026-07-01",
            "end_date": "2026-07-14",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "stratify_by": ["segment"],
            "numeric_stratify_by": ["ltv_30d"],
            "min_group_size": 10,
        }
        res_empty = allocate_ab_campaign([], [], campaign)
        self.assertEqual(res_empty["assignments"], {})
        self.assertEqual(res_empty["group_sizes"], {"control": 0, "treatment": 0})
        self.assertEqual(res_empty["summary"]["users_in"], 0)
        self.assertFalse(res_empty["power_check"]["ok"])

        blocked_users = [{"user_id": "u1", "opted_in": False, "segment": "new", "ltv_30d": 100}]
        res_all_out = allocate_ab_campaign(blocked_users, [], campaign)
        self.assertEqual(res_all_out["assignments"], {})
        self.assertEqual(res_all_out["summary"]["excluded_total"], 1)
        self.assertFalse(res_all_out["power_check"]["ok"])

    def test_missing_feature_values_and_none_ltv(self):
        users = _make_users(120, seed=88)
        for i in range(0, 30, 3):
            users[i]["region"] = None
            users[i]["segment"] = ""
            users[i]["ltv_30d"] = None
            users[i]["orders_30d"] = None
        campaign = {
            "campaign_id": "camp_nulls",
            "start_date": "2026-07-01",
            "end_date": "2026-07-14",
            "channel": "push",
            "groups": {"control": 0.5, "treatment": 0.5},
            "stratify_by": ["region", "segment"],
            "numeric_stratify_by": ["ltv_30d", "orders_30d"],
            "min_group_size": 20,
        }
        res = allocate_ab_campaign(users, [], campaign)
        self.assertEqual(res["summary"]["assigned_total"], 120)
        self.assertTrue(res["srm"]["ok"])


if __name__ == "__main__":
    unittest.main()
