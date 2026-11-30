"""Pair Open Gym workouts with the Mi Band records that describe the same session."""
from bisect import bisect_left, bisect_right

DEFAULT_WINDOW_MINUTES = 60
MIN_WINDOW_MINUTES = 5
MAX_WINDOW_MINUTES = 240


def window_seconds(minutes):
    minutes = DEFAULT_WINDOW_MINUTES if minutes is None else int(minutes)
    return max(MIN_WINDOW_MINUTES, min(MAX_WINDOW_MINUTES, minutes)) * 60


def pair_workouts(imported, gyms, window):
    """Map imported workout id to the Open Gym workout with the closest start time.

    A pair is only possible when the start times differ by at most ``window``
    seconds. Each workout is used once, so two Mi Band records cannot both
    consume the same Open Gym session.
    """
    if not imported or not gyms:
        return {}
    ordered = sorted(imported, key=lambda row: row.start_ts)
    starts = [row.start_ts for row in ordered]
    candidates = []
    for gym in gyms:
        lo = bisect_left(starts, gym.start_ts - window)
        hi = bisect_right(starts, gym.start_ts + window)
        for workout in ordered[lo:hi]:
            candidates.append((abs(workout.start_ts - gym.start_ts), workout.start_ts, workout.id, gym.start_ts, gym.id, gym, workout))
    candidates.sort(key=lambda item: item[:5])
    pairs = {}
    used = set()
    for *_, gym, workout in candidates:
        if gym.id in used or workout.id in pairs:
            continue
        pairs[workout.id] = gym
        used.add(gym.id)
    return pairs
