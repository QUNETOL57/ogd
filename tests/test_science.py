import unittest
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.science import (
    banister_trimp,
    compute_muscle_fatigue,
    compute_recovery_dashboard,
    edwards_trimp,
    entry_muscle_weights,
    estimate_hr_max,
    is_valid_sleep_minutes,
    snowboard_active_seconds,
    sport_category,
    strength_session_inol,
)

MSK = ZoneInfo("Europe/Moscow")


class ScienceFormulasTest(unittest.TestCase):
    def test_hr_max_tanaka_and_override(self):
        self.assertEqual(estimate_hr_max(30), 187)
        self.assertEqual(estimate_hr_max(30, hr_max_override=195), 195)
        self.assertEqual(estimate_hr_max(30, observed_peak=192), 192)
        self.assertEqual(estimate_hr_max(None), 190)

    def test_valid_sleep_minutes_filter(self):
        self.assertTrue(is_valid_sleep_minutes(420))
        self.assertTrue(is_valid_sleep_minutes(960))
        self.assertFalse(is_valid_sleep_minutes(0))
        self.assertFalse(is_valid_sleep_minutes(-5))
        self.assertFalse(is_valid_sleep_minutes(13393))
        self.assertFalse(is_valid_sleep_minutes(None))

    def test_banister_trimp_sex_constants(self):
        m = banister_trimp(3600, 150, 55, 190, "male")
        f = banister_trimp(3600, 150, 55, 190, "female")
        self.assertGreater(m, 0)
        self.assertGreater(f, 0)
        self.assertNotEqual(m, f)
        self.assertEqual(banister_trimp(0, 150, 55, 190, "male"), 0.0)
        self.assertEqual(banister_trimp(1800, 50, 55, 190, "male"), 0.0)

    def test_edwards_trimp(self):
        self.assertAlmostEqual(edwards_trimp([10, 20, 10, 5, 0]), 10 + 40 + 30 + 20)
        self.assertEqual(edwards_trimp(None), 0.0)

    def test_sport_category(self):
        self.assertEqual(sport_category("pool_swimming", "Плавание"), "swimming")
        self.assertEqual(sport_category("snowboarding", "Сноуборд"), "snowboarding")
        self.assertEqual(sport_category("tennis", "Tennis"), "tennis")
        self.assertEqual(sport_category("rope_skipping", ""), "rope")
        self.assertEqual(sport_category("strength_training", "Open Gym"), "strength")

    def test_snowboard_active_seconds_excludes_lift_rest(self):
        base = 1797000000
        # 2 active runs (~4 min each above 140) separated by a 10 min lift ride (~95 bpm)
        pts = [
            (base + 0, 150), (base + 60, 155), (base + 120, 152), (base + 180, 148),
            (base + 240, 100), (base + 480, 95), (base + 720, 98),
            (base + 840, 149), (base + 900, 158), (base + 960, 151),
        ]
        active = snowboard_active_seconds(1200, 130, pts)
        self.assertGreater(active, 300)
        self.assertLess(active, 700)

    def test_entry_muscle_weights_from_exercisedb_id(self):
        # 0025 = barbell bench press
        weights = entry_muscle_weights({"canonical_id": "0025", "exercise_name": "Жим штанги лёжа"})
        self.assertEqual(weights.get("chest"), 1.0)
        self.assertIn("triceps", weights)
        self.assertAlmostEqual(weights["triceps"], 0.4)

    def test_strength_inol_bodyweight_pushup(self):
        detail = {
            "entries": [
                {"id": "0662", "exercise_name": "push-up", "exercise_name_en": "push-up", "sets": [{"w": 0, "r": 15, "done": True}] * 3}
            ]
        }
        inol, sets = strength_session_inol(detail, 80.0, {})
        self.assertEqual(sets, 3)
        self.assertGreater(inol, 0.5)

    def test_muscle_fatigue_combines_gym_and_sports(self):
        now = 1797500000
        gym = [{
            "id": 1, "name": "Грудь", "start_ts": now - 7200, "end_ts": now - 3600,
            "detail": {"entries": [{"canonical_id": "0025", "exercise_name": "Жим лёжа", "sets": [{"w": 80, "r": 8, "done": True}] * 4}]},
        }]
        sports = [
            {"start_ts": now - 10800, "end_ts": now - 8100, "kind": "pool_swimming", "name": "Плавание", "duration_s": 2700, "avg_hr": 140},
            {"start_ts": now - 18000, "end_ts": now - 10800, "kind": "snowboarding", "name": "Сноуборд", "duration_s": 7200, "avg_hr": 145},
        ]
        res = compute_muscle_fatigue(gym, sports, now, 78.0, 55.0, 190, include_sport=True, tz=MSK)
        self.assertGreater(res["gym"]["values"]["chest"], 0.3)
        self.assertEqual(res["gym"]["values"]["quadriceps"], 0.0)
        self.assertGreater(res["sport"]["values"]["lats"], 0.15)
        self.assertGreater(res["sport"]["values"]["quadriceps"], 0.2)
        self.assertGreater(res["all"]["values"]["chest"], 0.3)
        self.assertGreater(len(res["all"]["etas"]), 0)

    def test_compute_recovery_dashboard_full_pipeline(self):
        today = date(2026, 12, 18)
        daily = []
        for i in range(40):
            d = today - timedelta(days=39 - i)
            daily.append({
                "date": d,
                "rhr": 54 + (i % 3),
                "sleep_min": 420 if i % 4 else 480,
                "sleep_hr": 47 + (i % 2),
                "sleep_min_hr": 44,
                "sleep_bedtime": 23.5,
                "sleep_waketime": 7.0,
                "stress_avg": 30,
                "spo2_avg": 97.5,
            })
        ts_today = int(datetime.combine(today, datetime.min.time(), MSK).timestamp()) + 10 * 3600
        workouts = [{
            "start_ts": ts_today - 86400, "end_ts": ts_today - 86400 + 2700,
            "kind": "pool_swimming", "name": "Бассейн", "duration_s": 2700, "avg_hr": 138, "max_hr": 162,
        }]
        out = compute_recovery_dashboard(
            daily_rows=daily,
            workouts=workouts,
            gym_workouts=[],
            user_profile={"age": 29, "sex": "male", "effective_weight_kg": 78.4, "sleep_need_minutes": 450},
            selected_date=today,
            window_days=30,
            now_ts=ts_today,
            tz=MSK,
        )
        self.assertFalse(out["empty"])
        self.assertEqual(len(out["series"]), 30)
        self.assertIsNotNone(out["readiness"]["score"])
        self.assertIn("muscles", out)
        self.assertGreater(len(out["hints"]), 0)
        last = out["series"][-1]
        self.assertAlmostEqual(last["tsb"], last["ctl"] - last["atl"], delta=0.11)
        self.assertAlmostEqual(out["summary"]["tsb"], last["tsb"])
        self.assertAlmostEqual(out["summary"]["ctl"], last["ctl"])
        self.assertAlmostEqual(out["summary"]["atl"], last["atl"])
        light = compute_recovery_dashboard(
            daily_rows=daily,
            workouts=workouts,
            gym_workouts=[],
            user_profile={"age": 29, "sex": "male", "effective_weight_kg": 78.4, "sleep_need_minutes": 450},
            selected_date=today,
            window_days=30,
            now_ts=ts_today,
            tz=MSK,
            include_muscles=False,
            include_hints=False,
            include_series=False,
        )
        self.assertEqual(light["series"], [])
        self.assertEqual(light["hints"], [])
        self.assertEqual(light["muscles"]["all"]["etas"], [])
        self.assertEqual(light["readiness"]["score"], out["readiness"]["score"])
        self.assertEqual(light["summary"]["sleep_debt_min"], out["summary"]["sleep_debt_min"])


if __name__ == "__main__":
    unittest.main()
