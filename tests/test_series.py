import unittest

from app.series import aggregate_workout_series, hr_summary


class SeriesTest(unittest.TestCase):
    def test_aggregates_sum_and_avg_keys_chronologically(self):
        rows = [
            ("steps", 1736000120, 18),
            ("steps", 1736000060, 12),
            ("steps", 1736000060, 8),
            ("heart_rate", 1736000120, 142),
            ("heart_rate", 1736000060, 120),
            ("heart_rate", 1736000060, 130),
            ("calories", 1736000060, 4.5),
            ("calories", 1736000060, 2.5),
            ("heart_rate", 1736000180, None),
            ("heart_rate", 1736000240, -5),
            ("unknown_key", 1736000060, 99),
        ]
        series = aggregate_workout_series(rows)
        self.assertEqual(
            series["steps"],
            [{"ts": 1736000060, "value": 20.0}, {"ts": 1736000120, "value": 18.0}],
        )
        self.assertEqual(
            series["heart_rate"],
            [{"ts": 1736000060, "value": 125.0}, {"ts": 1736000120, "value": 142.0}],
        )
        self.assertEqual(series["calories"], [{"ts": 1736000060, "value": 7.0}])
        self.assertNotIn("unknown_key", series)

    def test_downsamples_long_series_preserving_bounds(self):
        rows = [("heart_rate", 1736000000 + i * 10, 100 + (i % 50)) for i in range(600)]
        rows += [("steps", 1736000000 + i * 10, 5) for i in range(600)]
        series = aggregate_workout_series(rows, max_points=120)
        self.assertLessEqual(len(series["heart_rate"]), 120)
        self.assertLessEqual(len(series["steps"]), 120)
        self.assertEqual(sum(p["value"] for p in series["steps"]), 3000.0)
        self.assertTrue(
            all(
                series["heart_rate"][i]["ts"] <= series["heart_rate"][i + 1]["ts"]
                for i in range(len(series["heart_rate"]) - 1)
            )
        )

    def test_hr_summary(self):
        self.assertEqual(hr_summary({}), (None, None, None))
        avg_hr, min_hr, max_hr = hr_summary(
            {"heart_rate": [{"ts": 1, "value": 110}, {"ts": 2, "value": 150}, {"ts": 3, "value": 130}]}
        )
        self.assertEqual((avg_hr, min_hr, max_hr), (130.0, 110.0, 150.0))


if __name__ == "__main__":
    unittest.main()
