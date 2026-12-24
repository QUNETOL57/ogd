import unittest
from types import SimpleNamespace

from app.xiaomi import merge_raw_fallback, metric_rows, raw_metric_rows, workout_key, workout_rows


def record(**fields):
    return SimpleNamespace(**fields)


class MetricRowsTest(unittest.TestCase):
    def test_maps_daily_domains_to_import_keys(self):
        rows = metric_rows(
            steps=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, steps=8421)]),
            consumption=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, active_kcal=430.0)]),
            activity_daily=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, activity_min=37)]),
            heart_rate_daily=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, avg_bpm=71, resting_bpm=54)]),
            stress_daily=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, avg_stress_level=33)]),
            spo2_daily=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, avg_spo2_pct=97)]),
            weight=SimpleNamespace(records=[]),
            sleep=SimpleNamespace(records=[]),
        )
        values = {(row["key"], row["date"].isoformat()): row["value"] for row in rows}
        self.assertEqual(values[("steps", "2026-11-30")], 8421.0)
        self.assertEqual(values[("calories", "2026-11-30")], 430.0)
        self.assertEqual(values[("intensity", "2026-11-30")], 37.0)
        self.assertEqual(values[("heart_rate", "2026-11-30")], 71.0)
        self.assertEqual(values[("rhr", "2026-11-30")], 54.0)
        self.assertEqual(values[("stress", "2026-11-30")], 33.0)
        self.assertEqual(values[("spo2", "2026-11-30")], 97.0)

    def test_sleep_uses_minutes_and_local_clock(self):
        sessions = [
            SimpleNamespace(start_epoch_s=1795978800, end_epoch_s=1796007600),
        ]
        rows = metric_rows(sleep=SimpleNamespace(records=[record(
            date="2026-11-30", epoch_s=1795972800, asleep_min=420,
            deep_min=90, light_min=280, rem_min=50, avg_hr_bpm=55, min_hr_bpm=47,
            sessions=sessions,
        )]))
        values = {row["key"]: row["value"] for row in rows}
        self.assertEqual(values["sleep_minutes"], 420.0)
        self.assertEqual(values["sleep_deep"], 90.0)
        self.assertEqual(values["sleep_light"], 280.0)
        self.assertEqual(values["sleep_rem"], 50.0)
        self.assertEqual(values["sleep_hr"], 55.0)
        self.assertEqual(values["sleep_min_hr"], 47.0)
        self.assertEqual(values["sleep_bedtime"], 22.0)
        self.assertEqual(values["sleep_waketime"], 6.0)

    def test_missing_values_are_skipped(self):
        rows = metric_rows(steps=SimpleNamespace(records=[record(date="2026-11-30", epoch_s=1796000000, steps=None)]))
        self.assertEqual(rows, [])

    def test_raw_heart_rate_replaces_daily_average_for_covered_days(self):
        from datetime import datetime
        from zoneinfo import ZoneInfo

        zone = ZoneInfo("Europe/Moscow")
        epoch = int(datetime(2026, 12, 1, 10, 0, tzinfo=zone).timestamp())
        day = datetime.fromtimestamp(epoch, zone).date().isoformat()
        rows = metric_rows(
            heart_rate_daily=SimpleNamespace(records=[record(date=day, epoch_s=epoch, avg_bpm=70, resting_bpm=50)]),
            heart_rate_raw=SimpleNamespace(records=[record(epoch_s=epoch, bpm=80), record(epoch_s=epoch + 60, bpm=90)]),
            tz=zone,
        )
        heart = [row for row in rows if row["key"] == "heart_rate"]
        self.assertEqual([row["value"] for row in heart], [80.0, 90.0])
        self.assertEqual([row["value"] for row in rows if row["key"] == "rhr"], [50.0])

    def test_uses_requested_timezone_for_timestamp_buckets(self):
        from datetime import datetime
        from zoneinfo import ZoneInfo

        epoch = 1796000000
        zone = ZoneInfo("Asia/Vladivostok")
        rows = metric_rows(weight=SimpleNamespace(records=[record(epoch_s=epoch, weight_kg=70.0)]), tz=zone)
        self.assertEqual(rows[0]["date"], datetime.fromtimestamp(epoch, zone).date())


class RawFallbackTest(unittest.TestCase):
    def test_aggregates_raw_steps_calories_and_intensity_by_local_day(self):
        from datetime import date, datetime
        from zoneinfo import ZoneInfo

        zone = ZoneInfo("Europe/Moscow")
        stamp = int(datetime(2026, 12, 23, 10, 0, tzinfo=zone).timestamp())
        steps = raw_metric_rows([
            {"time": stamp, "value": {"time": stamp, "steps": 10, "calories": 2}},
            {"time": stamp + 60, "value": {"time": stamp + 60, "steps": 5, "calories": 3}},
        ], "steps", zone)
        self.assertEqual(len(steps), 1)
        self.assertEqual(steps[0]["date"], date(2026, 12, 23))
        self.assertEqual(steps[0]["value"], 15.0)
        calories = raw_metric_rows([
            {"time": stamp, "value": {"time": stamp, "calories": 2}},
            {"time": stamp + 60, "value": {"time": stamp + 60, "calories": 3}},
        ], "calories", zone)
        self.assertEqual(calories[0]["value"], 5.0)
        intensity = raw_metric_rows([
            {"time": stamp, "value": {"time": stamp}},
            {"time": stamp + 60, "value": {"time": stamp + 60}},
        ], "intensity", zone)
        self.assertEqual(intensity[0]["value"], 2.0)

    def test_merge_replaces_same_key_and_day(self):
        from datetime import date

        day = date(2026, 12, 23)
        metrics = [
            {"key": "steps", "date": day, "timestamp": 1, "value": 10.0},
            {"key": "sleep_minutes", "date": day, "timestamp": 1, "value": 420.0},
        ]
        fallback = [{"key": "steps", "date": day, "timestamp": 1, "value": 99.0}]
        merged = merge_raw_fallback(metrics, fallback)
        self.assertEqual({(row["key"], row["value"]) for row in merged}, {("steps", 99.0), ("sleep_minutes", 420.0)})


class WorkoutRowsTest(unittest.TestCase):
    def test_maps_record_and_raw_payload(self):
        raw = {"did": "2100313149", "sport_type": 308, "min_hrm": 73, "hrm_warm_up_duration": 100}
        result = SimpleNamespace(
            records=[record(
                start_epoch_s=1796016333, end_epoch_s=1796019306, duration_s=2972,
                sport="outdoor_running", source_sport_code=308, distance_m=5000,
                active_kcal=249, avg_hr_bpm=96, max_hr_bpm=124,
            )],
            raw=[raw],
        )
        rows = workout_rows(result)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["start_ts"], 1796016333)
        self.assertEqual(row["kind"], "outdoor_running")
        self.assertEqual(row["duration_s"], 2972)
        self.assertEqual(row["calories"], 249.0)
        self.assertEqual(row["distance_m"], 5000.0)
        self.assertEqual(row["min_hr"], 73.0)
        self.assertEqual(row["max_hr"], 124.0)
        self.assertEqual(row["raw"], raw)
        self.assertEqual(len(workout_key(row)), 64)

    def test_names_extended_sport_code(self):
        result = SimpleNamespace(
            records=[record(
                start_epoch_s=1796016333, end_epoch_s=1796019306, duration_s=2972,
                sport=None, source_sport_code=609, distance_m=None,
                active_kcal=249, avg_hr_bpm=96, max_hr_bpm=124,
            )],
            raw=[{"did": "2100313149", "sport_type": 609}],
        )
        self.assertEqual(workout_rows(result)[0]["kind"], "tennis")

    def test_names_pool_swimming_code(self):
        result = SimpleNamespace(
            records=[record(
                start_epoch_s=1796360564, end_epoch_s=1796364063, duration_s=3499,
                sport=None, source_sport_code=9, distance_m=None,
                active_kcal=300, avg_hr_bpm=120, max_hr_bpm=150,
            )],
            raw=[{"did": "2100313149", "sport_type": 9}],
        )
        self.assertEqual(workout_rows(result)[0]["kind"], "pool_swimming")

    def test_names_snowboarding_and_other_export_codes(self):
        expected = {
            2: "outdoor_walking",
            3: "indoor_running",
            7: "indoor_riding",
            14: "rope_skipping",
            303: "core_training",
            311: "physical_training",
            320: "upper_limb_training",
            708: "snowboarding",
        }
        result = SimpleNamespace(
            records=[
                record(
                    start_epoch_s=1797240649 + idx, end_epoch_s=1797256509 + idx, duration_s=100,
                    sport=None, source_sport_code=code, distance_m=None,
                    active_kcal=100, avg_hr_bpm=110, max_hr_bpm=140,
                )
                for idx, code in enumerate(expected)
            ],
            raw=[{"did": "2100313149", "sport_type": code} for code in expected],
        )
        mapped = {row["raw"]["sport_type"]: row["kind"] for row in workout_rows(result)}
        self.assertEqual(mapped, expected)

    def test_key_is_stable_for_the_same_workout(self):
        first = {"start_ts": 100, "kind": "running", "raw": {"did": "abc"}}
        second = {"start_ts": 100, "kind": "tennis", "raw": {"did": "abc"}}
        self.assertEqual(workout_key(first), workout_key(second))

    def test_different_workouts_on_one_device_get_different_keys(self):
        first = {"start_ts": 100, "kind": "running", "raw": {"did": "abc"}}
        second = {"start_ts": 200, "kind": "running", "raw": {"did": "abc"}}
        self.assertNotEqual(workout_key(first), workout_key(second))


if __name__ == "__main__":
    unittest.main()
