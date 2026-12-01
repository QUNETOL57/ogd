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

    def test_multiple_mi_workouts_inside_open_gym_span_all_pair(self):
        # Full Body B scenario: Open Gym 08:06:15..09:03:08, Mi Band treadmill 08:06:23..08:55:04
        # and Mi Band strength 08:55:13..09:04:18 (started inside Open Gym, ended 1 min later).
        gym = record(1, 8 * 3600 + 6 * 60 + 15, 9 * 3600 + 3 * 60 + 8)
        treadmill = record(584, 8 * 3600 + 6 * 60 + 23, 8 * 3600 + 55 * 60 + 4)
        strength = record(585, 8 * 3600 + 55 * 60 + 13, 9 * 3600 + 4 * 60 + 18)
        later = record(586, 9 * 3600 + 15 * 60, 9 * 3600 + 45 * 60)

        pairs = pair_workouts([treadmill, strength, later], [gym], window_seconds(60))

        self.assertIs(pairs[treadmill.id], gym)
        self.assertIs(pairs[strength.id], gym)
        self.assertNotIn(later.id, pairs)

    def test_mi_workout_starting_inside_long_open_gym_pairs_even_past_window(self):
        gym = record(1, 10 * 3600, 12 * 3600)
        late_segment = record(9, 11 * 3600 + 40 * 60, 12 * 3600 + 10 * 60)

        pairs = pair_workouts([late_segment], [gym], window_seconds(30))

        self.assertIs(pairs[late_segment.id], gym)

    def test_mi_workout_before_open_gym_within_window_pairs(self):
        gym = record(2, 12 * 3600 + 40 * 60, 13 * 3600 + 10 * 60)
        mi = record(587, 12 * 3600 + 34 * 60, 13 * 3600 + 23 * 60)

        pairs = pair_workouts([mi], [gym], window_seconds(60))

        self.assertIs(pairs[mi.id], gym)

    def test_mi_workout_picks_containing_open_gym_over_earlier_neighbor(self):
        gym_early = record(1, 10 * 3600, 10 * 3600 + 30 * 60)
        gym_late = record(2, 10 * 3600 + 40 * 60, 11 * 3600 + 30 * 60)
        mi = record(7, 10 * 3600 + 45 * 60, 11 * 3600 + 20 * 60)

        pairs = pair_workouts([mi], [gym_early, gym_late], window_seconds(60))

        self.assertIs(pairs[mi.id], gym_late)

    def test_window_is_bounded(self):
        self.assertEqual(window_seconds(None), DEFAULT_WINDOW_MINUTES * 60)
        self.assertEqual(window_seconds(0), MIN_WINDOW_MINUTES * 60)
        self.assertEqual(window_seconds(9999), MAX_WINDOW_MINUTES * 60)


if __name__ == "__main__":
    unittest.main()
