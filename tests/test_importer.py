import csv
import io
import json
import unittest
import zipfile

from app.importer import exercise_label, exercise_overrides, iter_health_zip


class ImporterTest(unittest.TestCase):
    def test_reads_core_metrics_sleep_and_workouts(self):
        fitness = io.StringIO()
        writer = csv.DictWriter(fitness, fieldnames=["Uid", "Sid", "Key", "Time", "Value", "UpdateTime"])
        writer.writeheader()
        writer.writerows([
            {"Key": "steps", "Time": "1736000000", "Value": json.dumps({"time": 1736000000, "steps": 42})},
            {"Key": "heart_rate", "Time": "1736000000", "Value": json.dumps({"time": 1736000000, "bpm": 81})},
            {"Key": "intensity", "Time": "1736000060", "Value": json.dumps({"time": 1736000060})},
            {"Key": "sleep", "Time": "1736000000", "Value": json.dumps({"bedtime": 1735970000, "wake_up_time": 1736000000, "bed_duration": 18000, "sleep_deep_duration": 80, "avg_hr": 56, "min_hr": 48})},
        ])
        sport = io.StringIO()
        sport_writer = csv.DictWriter(sport, fieldnames=["Uid", "Sid", "Key", "Time", "Category", "Value", "UpdateTime"])
        sport_writer.writeheader()
        sport_writer.writerow({"Key": "running", "Category": "running", "Time": "1736001000", "Value": json.dumps({"start_time": 1736001000, "end_time": 1736001600, "duration": 600, "calories": 55, "avg_hrm": 125})})
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("x_hlth_center_fitness_data.csv", fitness.getvalue())
            z.writestr("x_hlth_center_sport_record.csv", sport.getvalue())
        archive.seek(0)

        rows = list(iter_health_zip(archive, "not-needed-for-plain-zip"))
        metrics = [row for kind, row in rows if kind == "metric"]
        workouts = [row for kind, row in rows if kind == "workout"]

        self.assertEqual({m["key"] for m in metrics}, {"steps", "heart_rate", "intensity", "sleep_minutes", "sleep_deep", "sleep_light", "sleep_rem", "sleep_bedtime", "sleep_waketime", "sleep_hr", "sleep_min_hr"})
        self.assertEqual(next(m["value"] for m in metrics if m["key"] == "steps"), 42)
        self.assertEqual(next(m["value"] for m in metrics if m["key"] == "intensity"), 1.0)
        self.assertEqual(next(m["value"] for m in metrics if m["key"] == "sleep_hr"), 56.0)
        self.assertEqual(next(m["value"] for m in metrics if m["key"] == "sleep_min_hr"), 48.0)
        self.assertTrue(any(m["key"] == "sleep_bedtime" and 8.8 < m["value"] < 8.9 for m in metrics))
        self.assertTrue(any(m["key"] == "sleep_waketime" and 17.2 < m["value"] < 17.3 for m in metrics))
        self.assertEqual(len(workouts), 1)
        self.assertEqual(workouts[0]["calories"], 55)
        self.assertEqual(workouts[0]["avg_hr"], 125)
        self.assertEqual(workouts[0]["duration_s"], 600)

    def test_since_ts_skips_older_records_and_keeps_from_cutoff(self):
        fitness = io.StringIO()
        writer = csv.DictWriter(fitness, fieldnames=["Uid", "Sid", "Key", "Time", "Value", "UpdateTime"])
        writer.writeheader()
        writer.writerows([
            {"Key": "steps", "Time": "1736000000", "Value": json.dumps({"time": 1736000000, "steps": 10})},
            {"Key": "steps", "Time": "1736001000", "Value": json.dumps({"time": 1736001000, "steps": 25})},
            {"Key": "heart_rate", "Time": "1736002000", "Value": json.dumps({"time": 1736002000, "bpm": 90})},
            {"Key": "sleep", "Time": "1735990000", "Value": json.dumps({"bedtime": 1735970000, "wake_up_time": 1735990000, "bed_duration": 18000})},
            {"Key": "sleep", "Time": "1735995000", "Value": json.dumps({"bedtime": 1735975000, "wake_up_time": 1736003000, "bed_duration": 18000})},
        ])
        sport = io.StringIO()
        sport_writer = csv.DictWriter(sport, fieldnames=["Uid", "Sid", "Key", "Time", "Category", "Value", "UpdateTime"])
        sport_writer.writeheader()
        sport_writer.writerows([
            {"Key": "running", "Category": "running", "Time": "1735999000", "Value": json.dumps({"start_time": 1735999000, "end_time": 1735999600, "duration": 600})},
            {"Key": "swimming", "Category": "swimming", "Time": "1736000999", "Value": json.dumps({"start_time": 1736001000, "end_time": 1736002000, "duration": 1000})},
            {"Key": "tennis", "Category": "tennis", "Time": "1736005000", "Value": json.dumps({"start_time": 1736005000, "end_time": 1736008000, "duration": 3000})},
        ])
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("x_hlth_center_fitness_data.csv", fitness.getvalue())
            z.writestr("x_hlth_center_sport_record.csv", sport.getvalue())
        archive.seek(0)

        stats = {"seen": 0}
        rows = list(iter_health_zip(archive, "pwd", since_ts=1736001000, stats=stats))
        metrics = [row for kind, row in rows if kind == "metric"]
        workouts = [row for kind, row in rows if kind == "workout"]

        self.assertEqual(stats["seen"], 8)
        self.assertEqual([w["start_ts"] for w in workouts], [1736001000, 1736005000])
        self.assertEqual({(m["key"], m["timestamp"]) for m in metrics if m["key"] in {"steps", "heart_rate", "sleep_minutes"}}, {
            ("steps", 1736001000),
            ("heart_rate", 1736002000),
            ("sleep_minutes", 1736003000),
        })

    def test_exercise_labels_use_russian_catalog_and_overrides(self):
        overrides = exercise_overrides({
            "customEx": [{"id": "custom", "n": "Своё упражнение"}],
            "exShownName": {"0085": "Моя тяга"},
            "routines": [{"ex": [{"id": "0047", "n": "Жим из плана"}]}],
        })
        self.assertEqual(exercise_label("2259", "2259", overrides), ("ходьба на беговой дорожке", "walking on treadmill"))
        self.assertEqual(exercise_label("0085", "0085", overrides), ("Моя тяга", None))
        self.assertEqual(exercise_label("custom", "custom", overrides), ("Своё упражнение", None))
        self.assertEqual(exercise_label("0047", "0047", overrides), ("Жим из плана", None))


if __name__ == "__main__":
    unittest.main()
