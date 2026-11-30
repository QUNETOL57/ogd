"""Aggregate and downsample intra-workout metric samples for workout detail charts."""
import math
from collections import defaultdict

SERIES_KEYS = ("heart_rate", "steps", "calories", "intensity", "stress", "spo2")
SUM_KEYS = {"steps", "calories", "intensity"}


def aggregate_workout_series(rows, max_points=240):
    """Build clean chronological series per metric key from (key, sample_ts, value) rows."""
    grouped = {key: defaultdict(list) for key in SERIES_KEYS}
    for key, sample_ts, value in rows:
        if key not in grouped or value is None:
            continue
        val = float(value)
        if not math.isfinite(val) or val < 0:
            continue
        grouped[key][int(sample_ts)].append(val)

    result = {}
    for key, by_ts in grouped.items():
        if not by_ts:
            continue
        is_sum = key in SUM_KEYS
        points = []
        for ts in sorted(by_ts):
            vals = by_ts[ts]
            agg = sum(vals) if is_sum else (sum(vals) / len(vals))
            points.append((ts, agg))
        if max_points and len(points) > max_points:
            points = _downsample(points, max_points, is_sum)
        result[key] = [{"ts": ts, "value": round(val, 1)} for ts, val in points]
    return result


def _downsample(points, max_points, is_sum):
    start_ts = points[0][0]
    end_ts = points[-1][0]
    span = max(1, end_ts - start_ts)
    buckets = defaultdict(list)
    for ts, val in points:
        idx = min(max_points - 1, int(((ts - start_ts) / span) * max_points))
        buckets[idx].append((ts, val))
    out = []
    for idx in sorted(buckets):
        items = buckets[idx]
        avg_ts = round(sum(ts for ts, _ in items) / len(items))
        vals = [val for _, val in items]
        agg = sum(vals) if is_sum else (sum(vals) / len(vals))
        out.append((avg_ts, agg))
    return out


def hr_summary(series):
    """Return (avg_hr, min_hr, max_hr) derived from heart_rate series points."""
    pts = series.get("heart_rate") or []
    if not pts:
        return None, None, None
    vals = [float(p["value"]) for p in pts]
    return round(sum(vals) / len(vals), 1), round(min(vals), 1), round(max(vals), 1)
