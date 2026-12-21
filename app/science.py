"""Scientific readiness, training load, sleep debt, autonomic baseline and muscle fatigue models."""

from __future__ import annotations

import json
import math
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

_MUSCLE_DATA = json.loads((Path(__file__).with_name("exercise_muscles.json")).read_text(encoding="utf-8"))
EX_META: dict[str, dict] = _MUSCLE_DATA.get("exercises", {})
EX_ALIASES: dict[str, str] = _MUSCLE_DATA.get("aliases", {})

MUSCLES: list[str] = [
    "trapezius", "front-delts", "side-delts", "rear-delts", "chest", "lats", "upper-back", "serratus",
    "biceps", "triceps", "forearm",
    "abs", "obliques", "lower-back",
    "gluteal", "quadriceps", "hamstring", "adductors", "hip-flexors",
    "calves", "tibialis",
]
MUSCLES_SET = set(MUSCLES)

MUSCLE_NAMES_RU: dict[str, str] = {
    "trapezius": "Трапеции",
    "front-delts": "Передние дельты",
    "side-delts": "Средние дельты",
    "rear-delts": "Задние дельты",
    "chest": "Грудные",
    "lats": "Широчайшие",
    "upper-back": "Верх спины",
    "serratus": "Зубчатые",
    "biceps": "Бицепсы",
    "triceps": "Трицепсы",
    "forearm": "Предплечья",
    "abs": "Пресс",
    "obliques": "Косые мышцы",
    "lower-back": "Поясница",
    "gluteal": "Ягодицы",
    "quadriceps": "Квадрицепсы",
    "hamstring": "Бицепс бедра",
    "adductors": "Приводящие",
    "hip-flexors": "Сгибатели бедра",
    "calves": "Икры",
    "tibialis": "Голень",
}

GENERIC_MUSCLES: dict[str, dict[str, float]] = {
    "deltoids": {"front-delts": 1.0, "side-delts": 0.6, "rear-delts": 0.4},
}

MUSCLE_ALIAS: dict[str, str | None] = {
    "abs": "abs", "pectorals": "chest", "biceps": "biceps", "glutes": "gluteal", "delts": "deltoids",
    "front delts": "front-delts", "side delts": "side-delts", "rear delts": "rear-delts",
    "triceps": "triceps", "upper back": "upper-back", "lats": "lats", "calves": "calves",
    "quads": "quadriceps", "forearms": "forearm", "hamstrings": "hamstring", "spine": "lower-back",
    "traps": "trapezius", "adductors": "adductors", "serratus anterior": "serratus",
    "abductors": "gluteal", "levator scapulae": "trapezius",
    "shoulders": "deltoids", "deltoids": "deltoids", "rear deltoids": "rear-delts",
    "rotator cuff": "rear-delts", "quadriceps": "quadriceps", "core": "abs", "abdominals": "abs",
    "lower abs": "abs", "chest": "chest", "upper chest": "chest", "hip flexors": "hip-flexors",
    "obliques": "obliques", "lower back": "lower-back", "rhomboids": "upper-back",
    "trapezius": "trapezius", "back": "upper-back", "latissimus dorsi": "lats",
    "brachialis": "biceps", "soleus": "calves", "shins": "tibialis", "wrists": "forearm",
    "wrist flexors": "forearm", "wrist extensors": "forearm", "grip muscles": "forearm",
    "groin": "adductors", "inner thighs": "adductors",
    "ankles": None, "feet": None, "hands": None, "ankle stabilizers": None,
    "sternocleidomastoid": None, "cardiovascular system": None,
}

BY_BODYPART: dict[str, dict[str, float]] = {
    "chest": {"chest": 1.0},
    "back": {"lats": 0.4, "upper-back": 0.4, "lower-back": 0.2},
    "shoulders": {"front-delts": 0.4, "side-delts": 0.4, "rear-delts": 0.2},
    "upper arms": {"biceps": 0.5, "triceps": 0.5},
    "lower arms": {"forearm": 1.0},
    "waist": {"abs": 0.7, "obliques": 0.3},
    "upper legs": {"quadriceps": 0.4, "hamstring": 0.35, "gluteal": 0.25},
    "lower legs": {"calves": 0.8, "tibialis": 0.2},
    "neck": {"trapezius": 1.0},
    "full body": {"chest": 0.2, "lats": 0.1, "upper-back": 0.1, "gluteal": 0.2, "quadriceps": 0.2, "hamstring": 0.1, "abs": 0.1},
    "cardio": {},
}

HALF_LIFE_HOURS: dict[str, float] = {
    "trapezius": 30.0, "front-delts": 24.0, "side-delts": 24.0, "rear-delts": 24.0,
    "chest": 30.0, "lats": 30.0, "upper-back": 30.0, "serratus": 24.0,
    "biceps": 24.0, "triceps": 24.0, "forearm": 24.0,
    "abs": 24.0, "obliques": 24.0, "lower-back": 48.0,
    "gluteal": 48.0, "quadriceps": 48.0, "hamstring": 48.0,
    "adductors": 48.0, "hip-flexors": 24.0,
    "calves": 48.0, "tibialis": 24.0,
}

# Non-strength sports load per 30 active minutes (openGym activities.js + snowboarding/rope refinement)
SPORT_LOAD: dict[str, tuple[float, dict[str, float]]] = {
    "swimming": (2.0, {"lats": 0.7, "front-delts": 0.4, "side-delts": 0.3, "triceps": 0.3, "upper-back": 0.3}),
    "snowboarding": (2.5, {"quadriceps": 0.9, "gluteal": 0.5, "calves": 0.5, "adductors": 0.4, "tibialis": 0.4, "obliques": 0.3, "abs": 0.2}),
    "running": (3.0, {"calves": 0.8, "quadriceps": 0.6, "hamstring": 0.5, "gluteal": 0.5, "hip-flexors": 0.3}),
    "cycling": (2.5, {"quadriceps": 0.9, "gluteal": 0.5, "hamstring": 0.3, "calves": 0.3}),
    "tennis": (2.0, {"calves": 0.5, "quadriceps": 0.5, "forearm": 0.5, "front-delts": 0.3, "obliques": 0.3, "adductors": 0.3}),
    "rope": (2.5, {"calves": 0.8, "forearm": 0.3, "front-delts": 0.2, "quadriceps": 0.2}),
    "walking": (0.8, {"calves": 0.5, "quadriceps": 0.4, "gluteal": 0.4, "hamstring": 0.3}),
    "other": (1.2, {"quadriceps": 0.35, "calves": 0.35, "gluteal": 0.25}),
}

SPORT_LABELS_RU: dict[str, str] = {
    "swimming": "Плавание",
    "snowboarding": "Сноуборд",
    "running": "Бег",
    "cycling": "Велосипед",
    "tennis": "Теннис",
    "rope": "Скакалка",
    "walking": "Ходьба",
    "strength": "Зал",
    "other": "Спорт",
}

SECONDARY_WEIGHT = 0.4
FATIGUE_SETS_PER_UNIT = 8.0
FATIGUE_MAX_SETS_PER_SESSION = 12.0
FATIGUE_RIR_FLOOR = 0.3
FATIGUE_HARD_RIR = 2.0
FATIGUE_NOVICE_WEEKLY_SETS = 4.0
FATIGUE_READY_BELOW = 0.25
FATIGUE_RECOVERING_BELOW = 0.50
REP_CAP = 30
BODYWEIGHT_REF_KG = 75.0


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


MAX_SLEEP_MINUTES = 960


def is_valid_sleep_minutes(value) -> bool:
    """Reject missing/zero and physically implausible daily sleep totals (>16 h)."""
    try:
        minutes = float(value)
    except (TypeError, ValueError):
        return False
    return 0.0 < minutes <= MAX_SLEEP_MINUTES


def estimate_hr_max(age: int | None, hr_max_override: int | None = None, observed_peak: float | None = None) -> int:
    """Tanaka (2001): 208 - 0.7 * age, bounded by observed peak HR unless explicitly overridden."""
    if hr_max_override is not None and hr_max_override > 0:
        return int(hr_max_override)
    predicted = round(208 - 0.7 * age) if age is not None and age > 0 else 190
    if observed_peak is not None and 120 <= observed_peak <= 230:
        return int(max(predicted, round(observed_peak)))
    return int(predicted)


def trimp_constants(sex: str | None) -> tuple[float, float]:
    """Morton, Fitz-Clarke & Banister (1990) constants (y, k) by biological sex."""
    if (sex or "").lower() == "female":
        return 0.86, 1.67
    return 0.64, 1.92


def banister_trimp(duration_s: float, avg_hr: float | None, rhr: float, hr_max: int, sex: str | None = "male") -> float:
    """Banister exponential TRIMP from session duration, average HR, RHR and HRmax."""
    if not duration_s or duration_s <= 0 or avg_hr is None or avg_hr <= rhr or hr_max <= rhr:
        return 0.0
    hrr_f = clamp((avg_hr - rhr) / (hr_max - rhr), 0.0, 1.1)
    if hrr_f <= 0:
        return 0.0
    y, k = trimp_constants(sex)
    dur_min = duration_s / 60.0
    return round(dur_min * hrr_f * y * math.exp(k * hrr_f), 2)


def edwards_trimp(zones_min: list[float] | None) -> float:
    """Edwards zone-weighted TRIMP across 5 HR zones (multipliers 1..5)."""
    if not zones_min or len(zones_min) != 5:
        return 0.0
    return round(sum(max(0.0, float(t or 0)) * (idx + 1) for idx, t in enumerate(zones_min)), 2)


def sport_category(kind: str | None, name: str | None = None) -> str:
    s = f"{kind or ''} {name or ''}".lower()
    if "swim" in s or "плав" in s:
        return "swimming"
    if "rope" in s or "скакал" in s:
        return "rope"
    if "tennis" in s or "badminton" in s or "теннис" in s or "бадминтон" in s:
        return "tennis"
    if "snow" in s or "сноуборд" in s or "лыж" in s or re.search(r"\bski", s):
        return "snowboarding"
    if "run" in s or "бег" in s:
        return "running"
    if "walk" in s or "ходьб" in s or "hike" in s:
        return "walking"
    if "cycl" in s or "rid" in s or "bike" in s or "велос" in s:
        return "cycling"
    if any(k in s for k in ("strength", "opengym", "physical", "core", "upper_limb", "силов")):
        return "strength"
    return "other"


def snowboard_active_seconds(duration_s: float, avg_hr: float | None, hr_pts: list[tuple[int, float]] | None) -> float:
    """Estimate active downhill snowboarding time from HR points >= session average (excluding lift rests)."""
    if not hr_pts or len(hr_pts) < 6:
        return max(0.0, duration_s * 0.42)
    pts = sorted((int(ts), float(v)) for ts, v in hr_pts if v > 0)
    if len(pts) < 6:
        return max(0.0, duration_s * 0.42)
    threshold = float(avg_hr) if avg_hr and avg_hr > 0 else sum(v for _, v in pts) / len(pts)
    raw_runs: list[list[float]] = []
    cur: list[float] | None = None
    for ts, v in pts:
        if v >= threshold:
            if cur is None:
                cur = [ts, ts, 1]
            else:
                cur[1] = ts
                cur[2] += 1
        elif cur is not None:
            raw_runs.append(cur)
            cur = None
    if cur is not None:
        raw_runs.append(cur)
    merged: list[list[float]] = []
    for r in raw_runs:
        if merged and r[0] - merged[-1][1] <= 90:
            merged[-1][1] = r[1]
            merged[-1][2] += r[2]
        else:
            merged.append(list(r))
    runs = [r for r in merged if r[2] >= 2 or (r[1] - r[0]) >= 90]
    if not runs:
        return max(0.0, duration_s * 0.35)
    return float(sum(max(60.0, r[1] - r[0] + 60.0) for r in runs))


def canonical_muscle(name: str | None) -> str | None:
    if not name:
        return None
    key = str(name).lower().strip()
    if key in MUSCLES_SET or key in GENERIC_MUSCLES:
        return key
    return MUSCLE_ALIAS.get(key)


def _add_muscle_weight(out: dict[str, float], name: str | None, w: float) -> None:
    slug = canonical_muscle(name)
    if not slug:
        return
    if slug in GENERIC_MUSCLES:
        for head, share in GENERIC_MUSCLES[slug].items():
            out[head] = max(out.get(head, 0.0), round(w * share, 2))
    elif slug in MUSCLES_SET:
        out[slug] = max(out.get(slug, 0.0), w)


def _fallback_muscles_by_name(name: str | None) -> dict[str, float]:
    n = (name or "").lower()
    if re.search(r"присед|squat|выпад|lunge|разгибан.*ног|leg press|жим ногами", n):
        return {"quadriceps": 1.0, "gluteal": 0.4, "hamstring": 0.4}
    if re.search(r"румын|становая|deadlift|сгибан.*ног|leg curl|ягодиц|hip thrust", n):
        return {"hamstring": 1.0, "gluteal": 0.4, "lower-back": 0.4}
    if re.search(r"икр|голен|calf", n):
        return {"calves": 1.0}
    if re.search(r"жим.*лёжа|жим.*груд|bench press|отжим|push.?up|сведен|развод.*груд|chest|fly", n):
        return {"chest": 1.0, "front-delts": 0.4, "triceps": 0.4}
    if re.search(r"подтяг|тяга верх|lat pulldown|pull.?up|chin.?up|пуловер", n):
        return {"lats": 1.0, "upper-back": 0.4, "biceps": 0.4}
    if re.search(r"тяга|row|спин|шраг|shrug", n):
        return {"upper-back": 1.0, "lats": 0.4, "rear-delts": 0.4, "biceps": 0.4}
    if re.search(r"махи|боков|lateral raise|средн.*дельт", n):
        return {"side-delts": 1.0, "front-delts": 0.4}
    if re.search(r"задн.*дельт|rear delt|face pull|обратн.*развод", n):
        return {"rear-delts": 1.0, "upper-back": 0.4}
    if re.search(r"жим стоя|армейск|overhead press|shoulder press|плеч|дельт", n):
        return {"front-delts": 1.0, "side-delts": 0.4, "triceps": 0.4}
    if re.search(r"бицепс|bicep|молот|hammer curl|сгибан.*рук", n):
        return {"biceps": 1.0, "forearm": 0.4}
    if re.search(r"трицепс|tricep|француз|разгибан.*рук|skull|pushdown|брусь", n):
        return {"triceps": 1.0}
    if re.search(r"пресс|скручив|планк|crunch|sit.?up|abs|подъём ног", n):
        return {"abs": 1.0, "obliques": 0.4}
    return {}


def exercise_meta(entry: dict) -> dict:
    raw_id = str(entry.get("canonical_id") or entry.get("id") or "")
    cid = EX_ALIASES.get(raw_id, raw_id)
    meta = EX_META.get(cid) or EX_META.get(raw_id)
    if meta:
        return meta
    return entry


def entry_muscle_weights(entry: dict) -> dict[str, float]:
    """Return {muscle_slug: weight} for an Open Gym entry (primary=1.0, secondary=0.4)."""
    if isinstance(entry.get("muscleWeights"), dict) and entry["muscleWeights"]:
        out: dict[str, float] = {}
        for k, v in entry["muscleWeights"].items():
            try:
                w = float(v)
            except (TypeError, ValueError):
                continue
            if 0 < w <= 1.0:
                _add_muscle_weight(out, k, w)
        if out:
            return out

    meta = exercise_meta(entry)
    out = {}
    primaries = meta.get("primaryMuscles") or meta.get("primaries") or meta.get("primary")
    secondaries = meta.get("secondaryMuscles") or meta.get("secondaries") or meta.get("secondary")
    if primaries or secondaries:
        for m in (primaries if isinstance(primaries, list) else [primaries]):
            _add_muscle_weight(out, m, 1.0)
        for m in (secondaries if isinstance(secondaries, list) else [secondaries]):
            _add_muscle_weight(out, m, SECONDARY_WEIGHT)
    else:
        _add_muscle_weight(out, meta.get("tg"), 1.0)
        _add_muscle_weight(out, meta.get("mg"), SECONDARY_WEIGHT)
        sm = meta.get("sm")
        if isinstance(sm, list):
            for m in sm:
                _add_muscle_weight(out, m, SECONDARY_WEIGHT)

    if not out and meta.get("bp"):
        out.update(BY_BODYPART.get(str(meta["bp"]).lower(), {}))
    if not out:
        out = _fallback_muscles_by_name(entry.get("exercise_name") or entry.get("name"))
    return out


def bodyweight_load_factor(entry: dict, meta: dict) -> float:
    """Biomechanical bodyweight multiplier: push-ups ~0.64 (Suprak 2011), others ~1.0."""
    eq = str(meta.get("eq") or "").lower()
    if eq != "body weight" and not entry.get("bodyweight"):
        return 0.0
    name = f"{entry.get('exercise_name_en') or ''} {entry.get('exercise_name') or ''} {entry.get('name') or ''}".lower()
    if "push-up" in name or "push up" in name or "отжим" in name:
        return 0.49 if "knee" in name or "колен" in name else 0.64
    if "plank" in name or "планк" in name:
        return 0.50
    return 1.0


def set_effective_weight_kg(entry: dict, set_row: dict, body_weight_kg: float) -> float:
    meta = exercise_meta(entry)
    added = max(0.0, float(set_row.get("w") or 0))
    bw_factor = bodyweight_load_factor(entry, meta)
    if bw_factor > 0:
        return body_weight_kg * bw_factor + added
    return added


def epley_1rm(weight_kg: float, reps: float) -> float | None:
    if weight_kg <= 0 or reps < 1 or reps > REP_CAP:
        return None
    if reps == 1:
        return weight_kg
    return weight_kg * (1.0 + reps / 30.0)


def rir_weight(rir: float | None) -> float:
    if rir is None:
        return 1.0
    if rir <= FATIGUE_HARD_RIR:
        return 1.0
    if rir >= 6.0:
        return FATIGUE_RIR_FLOOR
    return 1.0 - (1.0 - FATIGUE_RIR_FLOOR) * (rir - FATIGUE_HARD_RIR) / (6.0 - FATIGUE_HARD_RIR)


def _extract_rir(row: dict) -> float | None:
    if isinstance(row.get("rir"), (int, float)):
        return clamp(float(row["rir"]), 0.0, 10.0)
    if isinstance(row.get("rpe"), (int, float)):
        return clamp(10.0 - float(row["rpe"]), 0.0, 10.0)
    return None


def _estimate_set_rir(w_kg: float, reps: float, anchor_kg: float | None) -> float | None:
    if not anchor_kg or anchor_kg <= 0 or w_kg <= 0 or reps < 1 or reps > REP_CAP:
        return None
    max_reps = 30.0 * (anchor_kg / w_kg - 1.0)
    return clamp(max_reps - reps, 0.0, 10.0)


def strength_session_inol(gym_detail: dict, body_weight_kg: float, anchors: dict[str, float]) -> tuple[float, int]:
    """Compute session INOL (Hristov 2005) and completed set count from an Open Gym workout."""
    total_inol = 0.0
    total_sets = 0
    for entry in gym_detail.get("entries") or []:
        if not isinstance(entry, dict):
            continue
        ex_id = str(entry.get("canonical_id") or entry.get("id") or entry.get("exercise_name") or "")
        anchor = anchors.get(ex_id)
        for s in entry.get("sets") or []:
            if not isinstance(s, dict) or s.get("done") is False:
                continue
            total_sets += 1
            reps = float(s.get("r") or 0)
            w_kg = set_effective_weight_kg(entry, s, body_weight_kg)
            if reps >= 1 and w_kg > 0:
                ref_1rm = anchor if anchor and anchor >= w_kg else epley_1rm(w_kg, reps)
                if ref_1rm and ref_1rm > 0:
                    pct = clamp(100.0 * w_kg / ref_1rm, 30.0, 95.0)
                    total_inol += reps / (100.0 - pct)
                    continue
            total_inol += 0.15
    return round(total_inol, 2), total_sets


def _midpoint_hours(bedtime_h: float | None, waketime_h: float | None) -> float | None:
    if bedtime_h is None or waketime_h is None:
        return None
    bed = float(bedtime_h) % 24.0
    wake = float(waketime_h) % 24.0
    dur = (wake - bed) % 24.0
    if dur <= 0:
        return None
    return (bed + dur / 2.0) % 24.0


def _circular_diff_hours(a: float, b: float) -> float:
    d = abs(a - b) % 24.0
    return min(d, 24.0 - d)


def _circular_mean_hours(hours: list[float]) -> float | None:
    if not hours:
        return None
    angles = [h / 24.0 * 2.0 * math.pi for h in hours]
    sin_s = sum(math.sin(a) for a in angles)
    cos_s = sum(math.cos(a) for a in angles)
    if abs(sin_s) < 1e-9 and abs(cos_s) < 1e-9:
        return sum(hours) / len(hours)
    ang = math.atan2(sin_s, cos_s) % (2.0 * math.pi)
    return ang / (2.0 * math.pi) * 24.0


def _mean_std(vals: list[float]) -> tuple[float | None, float | None]:
    if not vals:
        return None, None
    mu = sum(vals) / len(vals)
    if len(vals) < 2:
        return mu, 0.0
    var = sum((v - mu) ** 2 for v in vals) / len(vals)
    return mu, math.sqrt(var)


def _fatigue_state(val: float) -> str:
    if val > FATIGUE_RECOVERING_BELOW:
        return "fatigued"
    if val >= FATIGUE_READY_BELOW:
        return "recovering"
    return "ready"


def _ready_eta_seconds(val: float, half_life_s: float) -> float | None:
    if val < FATIGUE_READY_BELOW or half_life_s <= 0:
        return None
    v0 = -math.log(1.0 - min(val, 1.0 - 1e-9))
    target_v = -math.log(1.0 - FATIGUE_READY_BELOW)
    if v0 <= target_v:
        return None
    return max(0.0, half_life_s * math.log2(v0 / target_v))


def _format_eta_short(sec: float | None) -> str | None:
    if sec is None or sec <= 0:
        return None
    hours = sec / 3600.0
    if hours < 1.0:
        return f"~{max(1, round(sec / 60))} мин"
    if hours < 48.0:
        return f"~{max(1, round(hours))} ч"
    return f"~{max(2, round(hours / 24))} дн"


def _format_ready_clock(ready_ts: int, now_ts: int, tz: ZoneInfo) -> str:
    dt = datetime.fromtimestamp(ready_ts, tz)
    now_dt = datetime.fromtimestamp(now_ts, tz)
    # Round to nearest 15 minutes
    mins = dt.hour * 60 + dt.minute
    rounded = int(round(mins / 15.0) * 15)
    if rounded >= 1440:
        dt = (dt + timedelta(days=1)).replace(hour=0, minute=0)
    else:
        dt = dt.replace(hour=rounded // 60, minute=rounded % 60)
    clock = dt.strftime("%H:%M")
    delta_days = (dt.date() - now_dt.date()).days
    if delta_days == 0:
        return clock
    if delta_days == 1:
        return f"Завтра {clock}"
    weekdays = ("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс")
    return f"{weekdays[dt.weekday()]} {clock}"


def compute_muscle_fatigue(
    gym_workouts: list[dict],
    sport_workouts: list[dict],
    now_ts: int,
    body_weight_kg: float,
    rhr: float,
    hr_max: int,
    training_level: str = "intermediate",
    sleep_debt_min: float = 0.0,
    include_sport: bool = True,
    tz: ZoneInfo = ZoneInfo("Europe/Moscow"),
) -> dict:
    """Compute per-muscle fatigue across all/gym/sport channels, ETA to <25% ready, and source trace."""
    level_scale = {"beginner": 1.15, "intermediate": 1.0, "advanced": 0.9}.get(training_level or "intermediate", 1.0)
    sleep_slowdown = 1.15 if sleep_debt_min > 90 else (1.07 if sleep_debt_min > 45 else 1.0)
    hl_mult = level_scale * sleep_slowdown

    scan_cutoff = now_ts - 30 * 86400
    pool_cutoff = now_ts - 120 * 86400

    # 1. Gym workouts sorted chronologically for 90-day e1RM anchors and 7/28d ACWR gain
    ordered_gym = sorted(
        [w for w in gym_workouts if w.get("start_ts") and w["start_ts"] > pool_cutoff and w["start_ts"] <= now_ts],
        key=lambda w: w["start_ts"],
    )
    session_bests: list[dict[str, float]] = []
    for w in ordered_gym:
        best: dict[str, float] = {}
        for entry in (w.get("detail") or {}).get("entries") or []:
            if not isinstance(entry, dict):
                continue
            ex_id = str(entry.get("canonical_id") or entry.get("id") or entry.get("exercise_name") or "")
            for s in entry.get("sets") or []:
                if not isinstance(s, dict) or s.get("done") is False:
                    continue
                reps = float(s.get("r") or 0)
                logged = _extract_rir(s)
                eff_reps = reps + logged if (reps > 0 and logged is not None) else reps
                w_kg = set_effective_weight_kg(entry, s, body_weight_kg)
                est = epley_1rm(w_kg, eff_reps)
                if est and est > best.get(ex_id, 0.0):
                    best[ex_id] = est
        session_bests.append(best)

    session_eff_sets: list[dict[str, float]] = []
    for idx, w in enumerate(ordered_gym):
        ts = w["start_ts"]
        anchors: dict[str, float] = {}
        for j in range(idx + 1):
            if ordered_gym[j]["start_ts"] <= ts - 90 * 86400:
                continue
            for ex_id, est in session_bests[j].items():
                if est > anchors.get(ex_id, 0.0):
                    anchors[ex_id] = est
        sums: dict[str, float] = {m: 0.0 for m in MUSCLES}
        for entry in (w.get("detail") or {}).get("entries") or []:
            if not isinstance(entry, dict):
                continue
            weights = entry_muscle_weights(entry)
            if not weights:
                continue
            ex_id = str(entry.get("canonical_id") or entry.get("id") or entry.get("exercise_name") or "")
            anchor = anchors.get(ex_id)
            for s in entry.get("sets") or []:
                if not isinstance(s, dict) or s.get("done") is False:
                    continue
                logged = _extract_rir(s)
                if logged is not None:
                    rir = logged
                elif s.get("warmup"):
                    rir = 8.0
                else:
                    w_kg = set_effective_weight_kg(entry, s, body_weight_kg)
                    rir = _estimate_set_rir(w_kg, float(s.get("r") or 0), anchor)
                rw = FATIGUE_RIR_FLOOR if (logged is None and s.get("warmup")) else rir_weight(rir)
                for m, mw in weights.items():
                    if m in sums:
                        sums[m] += rw * mw
        for m in MUSCLES:
            sums[m] = min(sums[m], FATIGUE_MAX_SETS_PER_SESSION)
        session_eff_sets.append(sums)

    gym_events: dict[str, list[dict]] = {m: [] for m in MUSCLES}
    for i, w in enumerate(ordered_gym):
        ts = int(w.get("end_ts") or w["start_ts"])
        if w["start_ts"] <= scan_cutoff:
            continue
        acute = {m: 0.0 for m in MUSCLES}
        chronic = {m: 0.0 for m in MUSCLES}
        for j in range(i + 1):
            age = w["start_ts"] - ordered_gym[j]["start_ts"]
            if age <= 28 * 86400:
                for m in MUSCLES:
                    val = session_eff_sets[j][m]
                    if val > 0:
                        chronic[m] += val
                        if age <= 7 * 86400:
                            acute[m] += val
        for m in MUSCLES:
            stim_sets = session_eff_sets[i][m]
            if stim_sets <= 0:
                continue
            gain = clamp((acute[m] + FATIGUE_NOVICE_WEEKLY_SETS) / (chronic[m] / 4.0 + FATIGUE_NOVICE_WEEKLY_SETS), 0.5, 2.0)
            stim = (stim_sets / FATIGUE_SETS_PER_UNIT) * gain
            gym_events[m].append({
                "ts": ts,
                "stim": stim,
                "sets": round(stim_sets, 1),
                "kind": "strength",
                "title": w.get("name") or "Силовая Open Gym",
                "meta": f"{round(stim_sets, 1)} экв. подх.",
            })

    # 2. Non-strength sports (Mi Fitness: swimming, snowboarding, running, cycling, tennis, etc.)
    sport_events: dict[str, list[dict]] = {m: [] for m in MUSCLES}
    if include_sport:
        for w in sport_workouts:
            ts = int(w.get("end_ts") or w.get("start_ts") or 0)
            if ts <= scan_cutoff or ts > now_ts:
                continue
            cat = sport_category(w.get("kind"), w.get("name"))
            if cat == "strength" or cat not in SPORT_LOAD:
                continue
            dur_s = float(w.get("duration_s") or 0)
            if dur_s < 300:
                continue
            if cat == "snowboarding":
                active_s = snowboard_active_seconds(dur_s, w.get("avg_hr"), w.get("hr_pts"))
                active_min = active_s / 60.0
            else:
                active_min = dur_s / 60.0

            avg_hr = w.get("avg_hr")
            if avg_hr and avg_hr > rhr and hr_max > rhr:
                hrr_f = clamp((float(avg_hr) - rhr) / (hr_max - rhr), 0.0, 1.0)
                intensity_mult = clamp(0.65 + 1.15 * hrr_f, 0.6, 1.5)
            else:
                intensity_mult = 1.0

            base_sets, m_weights = SPORT_LOAD[cat]
            scale = (base_sets * (active_min / 30.0)) * intensity_mult
            label_ru = SPORT_LABELS_RU.get(cat, "Спорт")
            hr_note = f", ЧСС {round(avg_hr)}" if avg_hr else ""
            meta = f"{round(active_min)} акт. мин{hr_note}" if cat == "snowboarding" else f"{round(active_min)} мин{hr_note}"
            for m, mw in m_weights.items():
                if m not in sport_events or mw <= 0:
                    continue
                eq_sets = min(scale * mw, FATIGUE_MAX_SETS_PER_SESSION)
                stim = eq_sets / FATIGUE_SETS_PER_UNIT
                sport_events[m].append({
                    "ts": ts,
                    "stim": stim,
                    "sets": round(eq_sets, 1),
                    "kind": cat,
                    "title": w.get("name") or label_ru,
                    "meta": meta,
                })

    def evaluate_channel(events_map: dict[str, list[dict]]) -> dict:
        values: dict[str, float] = {}
        etas: list[dict] = []
        details: dict[str, dict] = {}
        for m in MUSCLES:
            evs = sorted(events_map.get(m, []), key=lambda e: e["ts"])
            hl_s = HALF_LIFE_HOURS.get(m, 30.0) * 3600.0 * hl_mult
            v = 0.0
            last_ts = evs[0]["ts"] if evs else now_ts
            for ev in evs:
                dt = max(0, ev["ts"] - last_ts)
                v *= math.pow(0.5, dt / hl_s)
                v += ev["stim"]
                last_ts = ev["ts"]
            if evs:
                v *= math.pow(0.5, max(0, now_ts - last_ts) / hl_s)
            fval = round(1.0 - math.exp(-v), 4) if evs else 0.0
            values[m] = fval
            st = _fatigue_state(fval)
            eta_s = _ready_eta_seconds(fval, hl_s)
            ready_ts = int(now_ts + eta_s) if eta_s is not None else None
            recent_evs = [
                {
                    "ts": e["ts"],
                    "kind": e["kind"],
                    "badge": SPORT_LABELS_RU.get(e["kind"], "Спорт"),
                    "title": e["title"],
                    "meta": e["meta"],
                    "dose": round(e["sets"], 1),
                }
                for e in reversed(evs[-4:])
                if now_ts - e["ts"] <= 10 * 86400
            ]
            if eta_s is not None and eta_s > 0:
                src_badges = list(dict.fromkeys(r["badge"] for r in recent_evs))
                etas.append({
                    "slug": m,
                    "name": MUSCLE_NAMES_RU[m],
                    "fatigue": fval,
                    "pct": round(fval * 100),
                    "state": st,
                    "seconds": round(eta_s),
                    "eta_short": _format_eta_short(eta_s),
                    "ready_ts": ready_ts,
                    "ready_clock": _format_ready_clock(ready_ts, now_ts, tz),
                    "sources_label": " + ".join(src_badges[:2]) if src_badges else "Нагрузка",
                })
            details[m] = {
                "slug": m,
                "name": MUSCLE_NAMES_RU[m],
                "fatigue": fval,
                "pct": round(fval * 100),
                "state": st,
                "half_life_h": round(hl_s / 3600.0, 1),
                "eta_short": _format_eta_short(eta_s),
                "ready_clock": _format_ready_clock(ready_ts, now_ts, tz) if ready_ts else None,
                "sources": recent_evs,
            }
        etas.sort(key=lambda x: (-x["fatigue"], x["seconds"]))
        return {"values": values, "etas": etas, "details": details}

    all_events = {m: gym_events[m] + sport_events[m] for m in MUSCLES}
    return {
        "all": evaluate_channel(all_events),
        "gym": evaluate_channel(gym_events),
        "sport": evaluate_channel(sport_events),
        "muscles_meta": {"names": MUSCLE_NAMES_RU, "half_life_h": HALF_LIFE_HOURS},
    }


def compute_recovery_dashboard(
    daily_rows: list[dict],
    workouts: list[dict],
    gym_workouts: list[dict],
    user_profile: dict,
    selected_date: date | None = None,
    window_days: int = 30,
    now_ts: int | None = None,
    tz: ZoneInfo = ZoneInfo("Europe/Moscow"),
    include_muscles: bool = True,
    include_hints: bool = True,
    include_series: bool = True,
) -> dict:
    """Calculate full scientific recovery, load, sleep debt, autonomic baseline, hints and muscle fatigue."""
    if not daily_rows and not workouts and not gym_workouts:
        return {"empty": True}

    all_dates = sorted({r["date"] for r in daily_rows if r.get("date")})
    if not all_dates:
        all_dates = [datetime.fromtimestamp(now_ts or int(datetime.now(tz).timestamp()), tz).date()]
    anchor_date = selected_date if selected_date else all_dates[-1]
    if now_ts is None:
        now_ts = int(datetime.combine(anchor_date, datetime.max.time().replace(microsecond=0), tz).timestamp())

    start_date = min(all_dates[0], anchor_date - timedelta(days=max(window_days + 42, 90)))
    by_day = {r["date"]: r for r in daily_rows}

    # Physiology parameters
    age = user_profile.get("age")
    sex = user_profile.get("sex") or "male"
    observed_peak = max((float(w["max_hr"]) for w in workouts if w.get("max_hr") and 120 <= w["max_hr"] <= 230), default=None)
    hr_max = estimate_hr_max(age, user_profile.get("hr_max"), observed_peak)
    rhr_vals = [float(r["rhr"]) for r in daily_rows if r.get("rhr")]
    default_rhr = sum(rhr_vals[-14:]) / len(rhr_vals[-14:]) if rhr_vals else 58.0
    body_weight_kg = float(user_profile.get("effective_weight_kg") or user_profile.get("weight_kg") or BODYWEIGHT_REF_KG)
    osd_min = float(user_profile.get("sleep_need_minutes") or user_profile.get("goal_sleep_minutes") or 450)
    training_level = user_profile.get("training_level") or "intermediate"
    include_sport = bool(user_profile.get("include_sport_fatigue", True))

    # Build day-by-day workout internal load (TRIMP + Strength INOL proxy)
    daily_load: dict[date, float] = {}
    daily_trimp: dict[date, float] = {}
    daily_strength: dict[date, float] = {}

    for w in workouts:
        w_date = datetime.fromtimestamp(w["start_ts"], tz).date()
        day_rhr = float(by_day.get(w_date, {}).get("rhr") or default_rhr)
        trimp = banister_trimp(w.get("duration_s") or 0, w.get("avg_hr"), day_rhr, hr_max, sex)
        if trimp <= 0 and w.get("zones"):
            trimp = 0.6 * edwards_trimp(w["zones"])
        if trimp <= 0 and w.get("train_load"):
            trimp = float(w["train_load"]) * 0.85
        daily_trimp[w_date] = daily_trimp.get(w_date, 0.0) + trimp

    # Strength load from Open Gym sessions
    ordered_gym = sorted([g for g in gym_workouts if g.get("start_ts")], key=lambda g: g["start_ts"])
    rolling_anchors: dict[str, float] = {}
    for g in ordered_gym:
        g_date = datetime.fromtimestamp(g["start_ts"], tz).date()
        inol, sets_count = strength_session_inol(g.get("detail") or {}, body_weight_kg, rolling_anchors)
        # Update anchors
        for entry in (g.get("detail") or {}).get("entries") or []:
            if not isinstance(entry, dict):
                continue
            ex_id = str(entry.get("canonical_id") or entry.get("id") or entry.get("exercise_name") or "")
            for s in entry.get("sets") or []:
                if not isinstance(s, dict) or s.get("done") is False:
                    continue
                est = epley_1rm(set_effective_weight_kg(entry, s, body_weight_kg), float(s.get("r") or 0))
                if est and est > rolling_anchors.get(ex_id, 0.0):
                    rolling_anchors[ex_id] = est
        strength_au = max(inol * 14.0, sets_count * 2.2)
        daily_strength[g_date] = daily_strength.get(g_date, 0.0) + strength_au

    # Walk calendar days from start_date to anchor_date
    n_days = (anchor_date - start_date).days + 1
    ctl = 0.0
    atl = 0.0
    ewma_a = 0.0
    ewma_c = 0.0
    k_ctl = 1.0 - math.exp(-1.0 / 42.0)
    k_atl = 1.0 - math.exp(-1.0 / 7.0)
    lam_a = 2.0 / (7.0 + 1.0)
    lam_c = 2.0 / (28.0 + 1.0)
    sleep_debt = 0.0
    debt_decay = math.exp(-1.0 / 4.0)  # Kitamura 2016: ~4 days per 1h debt

    series: list[dict] = []
    load_hist: list[float] = []

    for offset in range(n_days):
        d = start_date + timedelta(days=offset)
        row = by_day.get(d, {})
        trimp = daily_trimp.get(d, 0.0)
        str_load = daily_strength.get(d, 0.0)
        # If both Mi Band HR and Open Gym logged on the same day, avoid double counting HR portion
        if trimp > 0 and str_load > 0:
            load = trimp + str_load * 0.75
        else:
            load = trimp + str_load
        daily_load[d] = round(load, 1)
        load_hist.append(load)

        ctl = ctl + (load - ctl) * k_ctl
        atl = atl + (load - atl) * k_atl
        tsb = ctl - atl
        ewma_a = load * lam_a + ewma_a * (1.0 - lam_a)
        ewma_c = load * lam_c + ewma_c * (1.0 - lam_c)
        acwr = round(ewma_a / max(8.0, ewma_c), 2) if ewma_c >= 1.0 or ewma_a >= 1.0 else None

        # Foster (1998) 7-day Monotony & Strain
        w7 = load_hist[-7:]
        mu7, sd7 = _mean_std(w7)
        if mu7 and sum(w7) > 0:
            monotony = clamp(mu7 / max(sd7 or 0.0, mu7 * 0.25), 0.5, 4.0)
            strain = round(sum(w7) * monotony, 0)
            monotony = round(monotony, 2)
        else:
            monotony, strain = None, None

        # Kitamura cumulative sleep debt
        tst = row.get("sleep_min")
        if tst is not None:
            sleep_debt = max(0.0, sleep_debt * debt_decay + (osd_min - float(tst)))
        else:
            sleep_debt = max(0.0, sleep_debt * debt_decay)

        # Buchheit (2014) 28-day rolling autonomic baseline up to d-1
        prev_days = [by_day.get(d - timedelta(days=k), {}) for k in range(1, 29)]
        rhr_hist = [float(x["rhr"]) for x in prev_days if x.get("rhr")]
        shr_hist = [float(x["sleep_hr"]) for x in prev_days if x.get("sleep_hr")]
        str_hist = [float(x["stress_avg"]) for x in prev_days if x.get("stress_avg")]

        rhr_mu, rhr_sd = _mean_std(rhr_hist)
        shr_mu, shr_sd = _mean_std(shr_hist)
        st_mu, st_sd = _mean_std(str_hist)

        rhr_val = row.get("rhr")
        shr_val = row.get("sleep_hr")
        stress_val = row.get("stress_avg")
        z_rhr = round((float(rhr_val) - rhr_mu) / max(rhr_sd or 1.5, 1.5), 2) if (rhr_val and rhr_mu) else None
        z_shr = round((float(shr_val) - shr_mu) / max(shr_sd or 1.5, 1.5), 2) if (shr_val and shr_mu) else None
        z_stress = round((float(stress_val) - st_mu) / max(st_sd or 5.0, 5.0), 2) if (stress_val and st_mu) else None

        dip_pct = None
        if rhr_val and shr_val and float(rhr_val) > 0:
            dip_pct = round((float(rhr_val) - float(shr_val)) / float(rhr_val) * 100.0, 1)

        series.append({
            "date": d.isoformat(),
            "load": round(load, 1),
            "ctl": round(ctl, 1),
            "atl": round(atl, 1),
            "tsb": round(tsb, 1),
            "acwr": acwr,
            "monotony": monotony,
            "strain": strain,
            "sleep_min": round(float(tst), 1) if tst is not None else None,
            "sleep_debt_min": round(sleep_debt, 1),
            "rhr": round(float(rhr_val), 1) if rhr_val is not None else None,
            "rhr_mu": round(rhr_mu, 1) if rhr_mu is not None else None,
            "rhr_sd": round(rhr_sd, 1) if rhr_sd is not None else None,
            "sleep_hr": round(float(shr_val), 1) if shr_val is not None else None,
            "sleep_min_hr": round(float(row["sleep_min_hr"]), 1) if row.get("sleep_min_hr") is not None else None,
            "dip_pct": dip_pct,
            "stress_avg": round(float(stress_val), 1) if stress_val is not None else None,
            "spo2_avg": round(float(row["spo2_avg"]), 1) if row.get("spo2_avg") is not None else None,
            "z_rhr": z_rhr,
            "z_shr": z_shr,
            "z_stress": z_stress,
        })

    # Circadian regularity (last 14 days up to anchor_date)
    work_mids: list[float] = []
    free_mids: list[float] = []
    all_mids: list[float] = []
    for k in range(14):
        d = anchor_date - timedelta(days=k)
        r = by_day.get(d, {})
        mid = _midpoint_hours(r.get("sleep_bedtime"), r.get("sleep_waketime"))
        if mid is not None:
            all_mids.append(mid)
            if d.weekday() >= 5:
                free_mids.append(mid)
            else:
                work_mids.append(mid)
    sjl_min = None
    if work_mids and free_mids:
        mw = _circular_mean_hours(work_mids)
        mf = _circular_mean_hours(free_mids)
        if mw is not None and mf is not None:
            sjl_min = round(_circular_diff_hours(mw, mf) * 60.0)
    midpoint_sd_min = None
    if len(all_mids) >= 3:
        mc = _circular_mean_hours(all_mids)
        if mc is not None:
            diffs = [_circular_diff_hours(m, mc) * 60.0 for m in all_mids]
            midpoint_sd_min = round(math.sqrt(sum(x * x for x in diffs) / len(diffs)))

    # Anchor day readiness components
    cur = series[-1]
    autonomic_score = None
    if cur["rhr"] is not None or cur["sleep_hr"] is not None or cur["stress_avg"] is not None:
        sc = 88.0
        if cur["z_rhr"] is not None:
            sc -= max(0.0, cur["z_rhr"]) * 9.0
            sc += max(0.0, -cur["z_rhr"]) * 3.0
        if cur["z_shr"] is not None:
            sc -= max(0.0, cur["z_shr"]) * 10.0
        if cur["z_stress"] is not None:
            sc -= max(0.0, cur["z_stress"]) * 6.0
        if cur["dip_pct"] is not None:
            if cur["dip_pct"] < 10.0:
                sc -= (10.0 - cur["dip_pct"]) * 2.5
            elif cur["dip_pct"] >= 12.0:
                sc += 3.0
        if cur["spo2_avg"] is not None and cur["spo2_avg"] < 94.0:
            sc -= (94.0 - cur["spo2_avg"]) * 6.0
        autonomic_score = round(clamp(sc, 25.0, 100.0))

    sleep_score = None
    if cur["sleep_min"] is not None:
        ratio_score = clamp((cur["sleep_min"] / max(1.0, osd_min)) * 100.0, 20.0, 102.0)
        debt_penalty = min(30.0, (cur["sleep_debt_min"] / 180.0) * 22.0)
        reg_penalty = min(10.0, max(0.0, ((midpoint_sd_min or 0) - 30.0) / 6.0))
        sleep_score = round(clamp(ratio_score - debt_penalty - reg_penalty, 20.0, 100.0))

    load_score = None
    if cur["ctl"] > 0 or cur["atl"] > 0:
        lsc = 86.0
        if cur["acwr"] is not None:
            if cur["acwr"] > 1.5:
                lsc -= min(35.0, (cur["acwr"] - 1.5) * 45.0)
            elif cur["acwr"] > 1.3:
                lsc -= (cur["acwr"] - 1.3) * 30.0
            elif cur["acwr"] < 0.75:
                lsc -= (0.75 - cur["acwr"]) * 20.0
            else:
                lsc += 4.0
        if cur["tsb"] < -15.0:
            lsc -= min(25.0, (-15.0 - cur["tsb"]) * 1.1)
        elif -5.0 <= cur["tsb"] <= 15.0:
            lsc += 4.0
        if cur["monotony"] is not None and cur["monotony"] > 2.0:
            lsc -= min(18.0, (cur["monotony"] - 2.0) * 14.0)
        load_score = round(clamp(lsc, 25.0, 100.0))

    weighted_parts = [(autonomic_score, 0.35), (sleep_score, 0.35), (load_score, 0.30)]
    valid_parts = [(v, w) for v, w in weighted_parts if v is not None]
    readiness = round(sum(v * w for v, w in valid_parts) / sum(w for _, w in valid_parts)) if valid_parts else None

    # Muscle fatigue
    if include_muscles:
        muscles = compute_muscle_fatigue(
            gym_workouts=gym_workouts,
            sport_workouts=workouts,
            now_ts=now_ts,
            body_weight_kg=body_weight_kg,
            rhr=default_rhr,
            hr_max=hr_max,
            training_level=training_level,
            sleep_debt_min=cur["sleep_debt_min"],
            include_sport=include_sport,
            tz=tz,
        )
    else:
        empty_channel = {"values": {}, "etas": [], "details": {}}
        muscles = {
            "all": empty_channel, "gym": empty_channel, "sport": empty_channel,
            "muscles_meta": {"names": MUSCLE_NAMES_RU, "half_life_h": HALF_LIFE_HOURS},
        }

    # Actionable Scientific Hints
    hints: list[dict] = []
    if include_hints:
        if (cur["z_shr"] is not None and cur["z_shr"] > 1.5) or (cur["dip_pct"] is not None and cur["dip_pct"] < 10.0) or (cur["spo2_avg"] is not None and cur["spo2_avg"] < 94.0):
            hints.append({
                "tone": "bad",
                "title": "Признаки вегетативного перегруза или начала ОРВИ",
                "tag": f"Dip {cur['dip_pct'] or '—'}% · SleepHR z {cur['z_shr'] or '—'}",
                "body": "Симпатическая активность повышена (ночной провал ЧСС сглажен или пульс во сне выше +1.5 SD). Снизьте нагрузку до лёгкого Z1–Z2 или возьмите день отдыха.",
            })
        if cur["acwr"] is not None and cur["acwr"] > 1.5:
            hints.append({
                "tone": "bad",
                "title": "Резкий скачок тренировочной нагрузки",
                "tag": f"ACWR {cur['acwr']} · TSB {cur['tsb']:+.0f}",
                "body": "Острая нагрузка более чем на 50% выше хронической базы (порог Gabbett > 1.5). Не добавляйте объём и запланируйте 2–3 разгрузочных дня.",
            })
        elif cur["monotony"] is not None and cur["monotony"] > 2.0:
            hints.append({
                "tone": "warn",
                "title": "Высокая монотонность микроцикла",
                "tag": f"Monotony {cur['monotony']} · Strain {int(cur['strain'] or 0)}",
                "body": "По критерию Foster (1998) нагрузка распределена слишком ровно без контрастных лёгких дней. Добавьте полноценный день отдыха или восстановительное кардио.",
            })
        if cur["sleep_debt_min"] >= 60:
            rec_days = round((cur["sleep_debt_min"] / 60.0) * 4.0, 1)
            hints.append({
                "tone": "warn",
                "title": f"Накоплен долг сна {round(cur['sleep_debt_min'])} мин",
                "tag": f"Kitamura ~{rec_days:g} дн.",
                "body": "Хронический недосып подавляет синтез мышечного белка (~18%, Knowles 2018). Добавьте +25–30 мин ко сну сегодня и избегайте предельных отказных подходов.",
            })

        fatigued_etas = muscles["all"]["etas"]
        if fatigued_etas:
            top_names = ", ".join(f"{e['name'].lower()} ({e['pct']}%)" for e in fatigued_etas[:2])
            ready_groups = [MUSCLE_NAMES_RU[m].lower() for m, v in muscles["all"]["values"].items() if v < 0.15 and m in {"chest", "lats", "quadriceps", "hamstring", "gluteal", "front-delts", "biceps", "triceps"}]
            alt_text = f" Свободны для работы: {', '.join(ready_groups[:3])}." if ready_groups else ""
            hints.append({
                "tone": "warn" if fatigued_etas[0]["pct"] >= 50 else "good",
                "title": "Локальное восстановление мышц",
                "tag": f"{fatigued_etas[0]['name']} {fatigued_etas[0]['pct']}%",
                "body": f"Сейчас в восстановлении: {top_names}.{alt_text} Ближайшее полное восстановление ({fatigued_etas[-1]['name'].lower()}) — {fatigued_etas[-1]['ready_clock'].lower()}.",
            })

        if readiness is not None and readiness >= 80 and (cur["acwr"] is None or 0.8 <= cur["acwr"] <= 1.35) and cur["tsb"] >= -5:
            hints.insert(0, {
                "tone": "good",
                "title": "Оптимальное окно для высокой нагрузки",
                "tag": f"TSB {cur['tsb']:+.0f} · ACWR {cur['acwr'] or '—'}",
                "body": "Баланс фитнеса и усталости в целевом коридоре, вегетатика в норме. Можно планировать силовые с высоким %1ПМ или интервальную работу.",
            })

        if not hints:
            hints.append({
                "tone": "good",
                "title": "Ровный фон восстановления",
                "tag": f"Готовность {readiness if readiness is not None else '—'}",
                "body": "Выраженных перекосов по сну, вегетатике и объёму не выявлено. Продолжайте плановый тренировочный режим.",
            })
    trimmed_series = series[-window_days:] if include_series else []
    debt_recovery_days = round((cur["sleep_debt_min"] / 60.0) * 4.0, 1) if cur["sleep_debt_min"] > 0 else 0.0

    return {
        "empty": False,
        "date": anchor_date.isoformat(),
        "window_days": window_days,
        "physiology": {
            "hr_max": hr_max,
            "rhr_baseline": round(cur["rhr_mu"] or default_rhr, 1),
            "rhr_sd": cur["rhr_sd"],
            "weight_kg": round(body_weight_kg, 1),
            "osd_minutes": round(osd_min),
            "sex": sex,
            "age": age,
            "training_level": training_level,
            "include_sport_fatigue": include_sport,
            "trimp_y": trimp_constants(sex)[0],
            "trimp_k": trimp_constants(sex)[1],
        },
        "readiness": {
            "score": readiness,
            "autonomic": autonomic_score,
            "sleep": sleep_score,
            "load": load_score,
            "tone": "good" if (readiness or 0) >= 75 else "warn" if (readiness or 0) >= 55 else "bad",
            "label": "В форме" if (readiness or 0) >= 75 else "Умеренно" if (readiness or 0) >= 55 else "Восстановление",
        },
        "summary": {
            "ctl": cur["ctl"],
            "atl": cur["atl"],
            "tsb": cur["tsb"],
            "acwr": cur["acwr"],
            "monotony": cur["monotony"],
            "strain": cur["strain"],
            "sleep_min": cur["sleep_min"],
            "sleep_debt_min": round(cur["sleep_debt_min"]),
            "sleep_debt_recovery_days": debt_recovery_days,
            "sjl_min": sjl_min,
            "midpoint_sd_min": midpoint_sd_min,
            "rhr": cur["rhr"],
            "rhr_mu": cur["rhr_mu"],
            "z_rhr": cur["z_rhr"],
            "sleep_hr": cur["sleep_hr"],
            "sleep_min_hr": cur["sleep_min_hr"],
            "dip_pct": cur["dip_pct"],
            "spo2_avg": cur["spo2_avg"],
            "stress_avg": cur["stress_avg"],
        },
        "hints": hints[:4],
        "muscles": muscles,
        "series": trimmed_series,
    }
