"""Pair Open Gym workouts with the Mi Band records that describe the same session."""
from bisect import bisect_left, bisect_right

DEFAULT_WINDOW_MINUTES = 60
MIN_WINDOW_MINUTES = 5
MAX_WINDOW_MINUTES = 240


def window_seconds(minutes):
    minutes = DEFAULT_WINDOW_MINUTES if minutes is None else int(minutes)
    return max(MIN_WINDOW_MINUTES, min(MAX_WINDOW_MINUTES, minutes)) * 60


def pair_workouts(imported, gyms, window):
    """Map each paired Mi Band workout id to its matching Open Gym workout.

    Multiple Mi Band workouts can belong to the same Open Gym session:
    - Any Mi Band workout whose ``start_ts`` falls inside ``[gym.start_ts, gym.end_ts]``
      is paired with that Open Gym session (even if the Mi Band workout ends later).
    - A Mi Band workout that starts up to ``window`` seconds before ``gym.start_ts``
      (or within ``window`` when ``gym`` has no positive duration) also pairs with it.

    Each Mi Band workout is assigned to at most one Open Gym session (preferring
    direct containment inside ``[gym.start_ts, gym.end_ts]``, then nearest start).
    """
    if not imported or not gyms:
        return {}

    pairs = {}
    ordered_gyms = sorted(gyms, key=lambda g: (g.start_ts, g.id))
    gym_starts = [g.start_ts for g in ordered_gyms]
    max_gym_dur = max(max(0, (g.end_ts or g.start_ts) - g.start_ts) for g in ordered_gyms)

    for workout in sorted(imported, key=lambda w: (w.start_ts, w.id)):
        lo = bisect_left(gym_starts, workout.start_ts - max(window, max_gym_dur))
        hi = bisect_right(gym_starts, workout.start_ts + window)
        best = None
        for gym in ordered_gyms[lo:hi]:
            gym_end = gym.end_ts if gym.end_ts and gym.end_ts > gym.start_ts else gym.start_ts
            inside = gym.start_ts <= workout.start_ts <= gym_end
            near_start = (
                abs(workout.start_ts - gym.start_ts) <= window
                and (workout.start_ts <= gym_end or gym_end == gym.start_ts)
            )
            if not (inside or near_start):
                continue
            score = (0 if inside else 1, abs(workout.start_ts - gym.start_ts), gym.start_ts, gym.id)
            if best is None or score < best[0]:
                best = (score, gym)
        if best is not None:
            pairs[workout.id] = best[1]
    return pairs
