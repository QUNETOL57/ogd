import unittest
from types import SimpleNamespace

from app.merging import DEFAULT_WINDOW_MINUTES, MAX_WINDOW_MINUTES, MIN_WINDOW_MINUTES, pair_workouts, window_seconds


def record(id, start_ts, end_ts=None):
    return SimpleNamespace(id=id, start_ts=start_ts, end_ts=end_ts if end_ts is not None else start_ts + 3600)


class MergingTest(unittest.TestCase):
    def test_same_session_within_default_hour_is_paired(self):
        gym = record(1, 10 * 3600)
        mi = record(7, 10 * 3600 + 5 * 60)

        pairs = pair_workouts([mi], [gym], window_seconds(DEFAULT_WINDOW_MINUTES))

        self.assertIs(pairs[mi.id], gym)

    def test_start_outside_window_stays_separate(self):
        gym = record(1, 10 * 3600)
        mi = record(7, 11 * 3600 + 30 * 60)

        self.assertEqual(pair_workouts([mi], [gym], window_seconds(60)), {})

    def test_nearest_workout_wins(self):
        gym = record(1, 10 * 3600)
        near = record(7, 10 * 3600 + 5 * 60)
        far = record(8, 10 * 3600 + 20 * 60)

        pairs = pair_workouts([far, near], [gym], window_seconds(60))

        self.assertIs(pairs[near.id], gym)
        self.assertNotIn(far.id, pairs)

    def test_each_open_gym_workout_is_used_once(self):
        gym = record(1, 10 * 3600)
        first = record(7, 10 * 3600)
        second = record(8, 10 * 3600 + 60)

        pairs = pair_workouts([first, second], [gym], window_seconds(60))

        self.assertEqual(len(pairs), 1)

    def test_window_is_bounded(self):
        self.assertEqual(window_seconds(None), DEFAULT_WINDOW_MINUTES * 60)
        self.assertEqual(window_seconds(0), MIN_WINDOW_MINUTES * 60)
        self.assertEqual(window_seconds(9999), MAX_WINDOW_MINUTES * 60)


if __name__ == "__main__":
    unittest.main()
