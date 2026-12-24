"""Mi Fitness (Xiaomi cloud) sync helpers.

The Xiaomi Health cloud has no public API, so this module wraps the unofficial
``mifit`` client: QR login, session renewal, region probing and mapping the
returned records onto the rows ``ogd`` already stores for ZIP imports.

``mifit`` is imported lazily so the rest of the app (and the pure mapping
helpers below) work without it installed.
"""

from __future__ import annotations

import dataclasses
import hashlib
import json
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Moscow")
REGIONS = ("cn", "ru", "de", "sg", "us", "i2")
DOMAINS = ("steps", "consumption", "activity_daily", "sleep", "heart_rate_daily", "stress_daily", "spo2_daily", "weight")
DOMAIN_KEYS = {
    "steps": ("steps",),
    "consumption": ("calories",),
    "activity_daily": ("intensity",),
    "sleep": ("sleep_minutes", "sleep_deep", "sleep_light", "sleep_rem", "sleep_hr", "sleep_min_hr", "sleep_bedtime", "sleep_waketime"),
    "heart_rate_daily": ("heart_rate", "rhr"),
    "stress_daily": ("stress",),
    "spo2_daily": ("spo2",),
    "weight": ("weight",),
}
RETRY_ATTEMPTS = 4
RETRY_DELAY_S = 2.0
BACKFILL_DAYS = 365
INCREMENTAL_DAYS = 14
REFRESH_DAYS = 3
RAW_FALLBACK_DAYS = 7
RAW_FALLBACK_KEYS = ("steps", "calories", "intensity")
LOGIN_TIMEOUT_S = 300
QR_TIMEOUT_S = 300


class XiaomiError(RuntimeError):
    """A user-facing sync failure that carries no credentials."""


def _today(tz: ZoneInfo = TZ) -> date:
    return datetime.now(tz).date()


def session_to_json(session) -> str:
    return json.dumps({item.name: getattr(session, item.name) for item in dataclasses.fields(session)}, sort_keys=True)


def session_from_json(raw: str):
    from mifit.auth.session import Session

    data = json.loads(raw)
    known = {item.name for item in dataclasses.fields(Session)}
    return Session(**{key: value for key, value in data.items() if key in known})


def new_login():
    """Start a QR login and return ``(http, device_id, challenge)``."""
    import requests
    from mifit.auth.qr import new_device_id, request_qr_login

    http = requests.Session()
    device_id = new_device_id()
    challenge = request_qr_login(http, device_id=device_id)
    return http, device_id, challenge


def wait_for_login(http, challenge, device_id, timeout_s: float = LOGIN_TIMEOUT_S):
    """Wait for the QR approval and exchange it for a ``Session``.

    The account service sometimes answers the long poll with 204/5xx before the
    user has approved, so those answers are retried until ``timeout_s``.
    """
    from mifit.auth.qr import exchange_sts, poll_qr_login
    from mifit.errors import ApiError, NotificationRequiredError
    from mifit.region import SID

    deadline = time.monotonic() + timeout_s
    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise XiaomiError("Вход не подтверждён. Начните подключение заново.")
        try:
            result = poll_qr_login(challenge, http, device_id=device_id, timeout_s=min(60.0, max(5.0, remaining)))
            break
        except NotificationRequiredError as exc:
            url = getattr(exc, "notification_url", None) or ""
            raise XiaomiError(f"Xiaomi требует дополнительное подтверждение входа: {url}".strip()) from exc
        except ApiError as exc:
            status = (getattr(exc, "payload", None) or {}).get("http_status") if isinstance(getattr(exc, "payload", None), dict) else None
            if status in (204, 408, 429, 500, 502, 503, 504):
                time.sleep(1.5)
                continue
            raise XiaomiError("Не удалось подтвердить вход в Xiaomi. Повторите попытку.") from exc
        except OSError as exc:
            if time.monotonic() >= deadline:
                raise XiaomiError("Сеть недоступна. Повторите попытку.") from exc
            time.sleep(1.5)

    try:
        return exchange_sts(result, SID, http, device_id=device_id)
    except ApiError:
        return _renew_login_result(result, http, device_id)


def _renew_login_result(result, http, device_id):
    from mifit.auth.renew import renew_session
    from mifit.auth.session import Session
    from mifit.region import SID

    stub = Session(
        user_id=str(result.user_id),
        c_user_id=str(result.c_user_id),
        service_token="",
        ssecurity=result.ssecurity,
        region="cn",
        created_at="",
        pass_token=result.pass_token,
        device_id=device_id,
    )
    return renew_session(stub, http, sid=SID)


class Client:
    """A ``Mifit`` client with retries and manual session renewal.

    Auto-renewal is disabled because ``mifit`` would write the renewed session to
    ``~/.mifit/session.json``; ``ogd`` keeps the encrypted session in its database
    instead, so renewal is done here and returned via ``session``.
    """

    def __init__(self, session, http=None):
        self.session = session
        self.http = http
        self._make()

    def _make(self):
        from mifit import MiFit

        self._api = MiFit(self.session, http=self.http, auto_renew=False)

    def call(self, name, *args, attempts: int = RETRY_ATTEMPTS):
        from mifit.errors import AuthError

        error = None
        renewed = False
        for attempt in range(attempts):
            try:
                return getattr(self._api, name)(*args)
            except AuthError as exc:
                error = exc
                if renewed:
                    break
                try:
                    self._renew()
                except OSError:
                    pass
                renewed = True
            except OSError as exc:
                error = exc
                if attempt < attempts - 1:
                    time.sleep(RETRY_DELAY_S * (attempt + 1))
        raise error

    def _renew(self):
        from mifit.auth.renew import renew_session

        self.session = renew_session(self.session, self.http)
        self._make()


def pick_region(session, http=None, days: int = 30, tz: ZoneInfo = TZ):
    """Probe regions and return the session pointed at the account's data host."""
    end = _today(tz)
    start = end - timedelta(days=days - 1)
    from mifit import MiFit

    candidates = []
    for region in (session.region, *REGIONS):
        if region and region not in candidates:
            candidates.append(region)
    for region in candidates:
        probe = MiFit(dataclasses.replace(session, region=region), http=http, auto_renew=False)
        for attempt in range(3):
            try:
                result = probe.steps(start.isoformat(), end.isoformat())
                if result.records:
                    return dataclasses.replace(session, region=region)
                break
            except OSError:
                time.sleep(RETRY_DELAY_S * (attempt + 1))
            except Exception:
                break
    return session


@dataclass
class Collected:
    metrics: list[dict] = field(default_factory=list)
    workouts: list[dict] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    session: object | None = None
    start: date | None = None
    end: date | None = None
    metric_keys: set[str] = field(default_factory=set)
    workouts_ok: bool = False


def collect(session, http=None, days: int = INCREMENTAL_DAYS, tz: ZoneInfo = TZ) -> Collected:
    """Read the last ``days`` days and map them onto ``ogd`` rows."""
    end = _today(tz)
    start = end - timedelta(days=days - 1)
    client = Client(session, http)
    results: dict[str, object] = {}
    notes: list[str] = []
    failures = 0
    for name in DOMAINS:
        try:
            results[name] = client.call(name, start.isoformat(), end.isoformat())
        except Exception as exc:  # one unavailable domain must not abort the rest
            results[name] = None
            failures += 1
            notes.append(f"{name}: {type(exc).__name__}")
    try:
        workout_result = client.call("workouts", start.isoformat(), end.isoformat())
    except Exception as exc:
        workout_result = None
        failures += 1
        notes.append(f"workouts: {type(exc).__name__}")
    raw_heart = None
    try:
        raw_start = end - timedelta(days=min(days, 3) - 1)
        raw_heart = client.call("heart_rate", raw_start.isoformat(), end.isoformat())
    except Exception as exc:
        notes.append(f"heart_rate: {type(exc).__name__}")
    if failures >= len(DOMAINS) + 1:
        raise XiaomiError("Не удалось получить данные Mi Fitness. Проверьте подключение.")
    metric_keys = set()
    for name, keys in DOMAIN_KEYS.items():
        if results.get(name) is not None:
            metric_keys.update(keys)
    if raw_heart is not None:
        metric_keys.add("heart_rate")
    metrics = metric_rows(tz=tz, heart_rate_raw=raw_heart, **results)
    # Xiaomi's daily-report endpoint can stay stale for days while the raw
    # fitness endpoint still receives samples. Fill recent steps/calories/
    # intensity from raw rows when the daily report has gaps.
    fallback_start = max(start, end - timedelta(days=min(days, RAW_FALLBACK_DAYS) - 1))
    report_days = {_as_day(record.date, record.epoch_s, tz) for record in _records(results.get("steps"))}
    missing_days = [day for day in (fallback_start + timedelta(days=offset) for offset in range((end - fallback_start).days + 1)) if day not in report_days]
    if missing_days:
        raw_start = min(max(report_days), min(missing_days)) if report_days else fallback_start
        fallback_rows = []
        for raw_key in RAW_FALLBACK_KEYS:
            try:
                raw_result = client.call("raw_window", raw_key, raw_start.isoformat(), end.isoformat())
            except Exception as exc:
                notes.append(f"raw {raw_key}: {type(exc).__name__}")
                continue
            rows = raw_metric_rows(getattr(raw_result, "raw", None), raw_key, tz)
            if rows:
                metric_keys.add(raw_key)
                fallback_rows.extend(rows)
        metrics = merge_raw_fallback(metrics, fallback_rows)
    return Collected(
        metrics=metrics,
        workouts=workout_rows(workout_result),
        notes=notes,
        session=client.session,
        start=start,
        end=end,
        metric_keys=metric_keys,
        workouts_ok=workout_result is not None,
    )


def _as_day(value, epoch_s: int, tz: ZoneInfo = TZ) -> date:
    if isinstance(value, date):
        return value
    if isinstance(value, str) and value:
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass
    return datetime.fromtimestamp(int(epoch_s), tz).date()


def _local_day(value, tz: ZoneInfo = TZ) -> date:
    return datetime.fromtimestamp(int(value), tz).date()


def metric_rows(
    steps=None,
    consumption=None,
    activity_daily=None,
    sleep=None,
    heart_rate_daily=None,
    stress_daily=None,
    spo2_daily=None,
    weight=None,
    heart_rate_raw=None,
    tz: ZoneInfo = TZ,
) -> list[dict]:
    """Map mifit's normalized records onto ``metrics`` rows.

    Keys and units match ``app.importer``: ``sleep_*`` in minutes, bedtime and
    wake time as local hours, ``rhr`` as resting heart rate.
    """
    rows: list[dict] = []

    def add(key: str, timestamp: int, day, value):
        if value is None:
            return
        rows.append({"key": key, "timestamp": int(timestamp), "date": _as_day(day, timestamp, tz), "value": float(value)})

    for record in _records(steps):
        add("steps", record.epoch_s, record.date, getattr(record, "steps", None))
    for record in _records(consumption):
        add("calories", record.epoch_s, record.date, getattr(record, "active_kcal", None))
    for record in _records(activity_daily):
        add("intensity", record.epoch_s, record.date, getattr(record, "activity_min", None))
    raw_heart_days = set()
    for point in _records(heart_rate_raw):
        epoch = int(point.epoch_s)
        day = _local_day(epoch, tz)
        raw_heart_days.add(day)
        add("heart_rate", epoch, day, getattr(point, "bpm", None))
    for record in _records(heart_rate_daily):
        day = _as_day(record.date, record.epoch_s, tz)
        if day not in raw_heart_days:
            add("heart_rate", record.epoch_s, record.date, getattr(record, "avg_bpm", None))
        add("rhr", record.epoch_s, record.date, getattr(record, "resting_bpm", None))
    for record in _records(stress_daily):
        add("stress", record.epoch_s, record.date, getattr(record, "avg_stress_level", None))
    for record in _records(spo2_daily):
        add("spo2", record.epoch_s, record.date, getattr(record, "avg_spo2_pct", None))
    for record in _records(weight):
        epoch = int(record.epoch_s)
        add("weight", epoch, _local_day(epoch, tz), getattr(record, "weight_kg", None))
    for record in _records(sleep):
        sessions = list(getattr(record, "sessions", None) or [])
        wake = int(sessions[-1].end_epoch_s) if sessions else int(record.epoch_s)
        add("sleep_minutes", wake, record.date, getattr(record, "asleep_min", None))
        add("sleep_deep", wake, record.date, getattr(record, "deep_min", None))
        add("sleep_light", wake, record.date, getattr(record, "light_min", None))
        add("sleep_rem", wake, record.date, getattr(record, "rem_min", None))
        add("sleep_hr", wake, record.date, getattr(record, "avg_hr_bpm", None))
        add("sleep_min_hr", wake, record.date, getattr(record, "min_hr_bpm", None))
        if sessions:
            bed = datetime.fromtimestamp(int(sessions[0].start_epoch_s), tz)
            up = datetime.fromtimestamp(int(sessions[-1].end_epoch_s), tz)
            add("sleep_bedtime", wake, record.date, bed.hour + bed.minute / 60)
            add("sleep_waketime", wake, record.date, up.hour + up.minute / 60)
    return rows


def raw_metric_rows(rows, key: str, tz: ZoneInfo = TZ) -> list[dict]:
    """Aggregate raw ``steps``/``calories``/``intensity`` rows per local day."""
    totals: dict[date, float] = {}
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        value = row.get("value") if isinstance(row.get("value"), dict) else row
        stamp = value.get("time") if isinstance(value, dict) else None
        if stamp is None:
            stamp = row.get("time")
        if stamp is None:
            continue
        try:
            day = _local_day(stamp, tz)
        except (TypeError, ValueError, OverflowError, OSError):
            continue
        if key == "intensity":
            totals[day] = totals.get(day, 0.0) + 1.0
            continue
        amount = value.get(key) if isinstance(value, dict) else None
        try:
            amount = float(amount)
        except (TypeError, ValueError):
            continue
        totals[day] = totals.get(day, 0.0) + amount
    return [
        {"key": key, "timestamp": int(datetime.combine(day, datetime.min.time(), tz).timestamp()), "date": day, "value": total}
        for day, total in sorted(totals.items())
    ]


def merge_raw_fallback(metrics: list[dict], fallback: list[dict]) -> list[dict]:
    """Replace metric rows with raw-derived fallbacks for the same key and day."""
    if not fallback:
        return metrics
    overridden = {(row["key"], row["date"]) for row in fallback}
    return [row for row in metrics if (row["key"], row["date"]) not in overridden] + list(fallback)


def _records(result) -> list:
    return list(getattr(result, "records", None) or []) if result is not None else []


# Extended Xiaomi sport types that mifit has no name for yet. Add a code only
# after checking the matching sport in the Mi Fitness app / export CSV.
SPORT_CODES = {
    2: "outdoor_walking",
    3: "indoor_running",
    7: "indoor_riding",
    9: "pool_swimming",
    14: "rope_skipping",
    303: "core_training",
    311: "physical_training",
    320: "upper_limb_training",
    609: "tennis",
    708: "snowboarding",
}


def workout_rows(result) -> list[dict]:
    """Map mifit workout records (plus their raw payloads) onto ``workouts`` rows."""
    if result is None:
        return []
    records = list(getattr(result, "records", None) or [])
    raws = list(getattr(result, "raw", None) or [])
    rows = []
    for index, record in enumerate(records):
        raw = raws[index] if index < len(raws) and isinstance(raws[index], dict) else {}
        start = int(record.start_epoch_s)
        duration = getattr(record, "duration_s", None)
        end = getattr(record, "end_epoch_s", None)
        if end is None:
            end = start + (int(duration) if duration else 0)
        code = getattr(record, "source_sport_code", None)
        kind = (getattr(record, "sport", None) or SPORT_CODES.get(code) or f"sport_{code or 0}")[:80]
        rows.append({
            "start_ts": start,
            "end_ts": int(end),
            "kind": kind,
            "name": kind[:120],
            "duration_s": int(duration) if duration else max(0, int(end) - start),
            "calories": _number(getattr(record, "active_kcal", None)),
            "distance_m": _number(getattr(record, "distance_m", None)),
            "avg_hr": _number(getattr(record, "avg_hr_bpm", None)),
            "min_hr": _number(raw.get("min_hrm")),
            "max_hr": _number(getattr(record, "max_hr_bpm", None)),
            "swolf": None,
            "raw": raw,
        })
    return rows


def _number(value):
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def workout_key(row: dict) -> str:
    did = row.get("raw", {}).get("did") if isinstance(row.get("raw"), dict) else None
    # The device id is shared by every workout from that device, so it cannot be
    # the whole identity; without the start time each new workout overwrites the
    # previous one on the (user_id, source_hash) unique key.
    identity = f"did:{did}:{row['start_ts']}" if did else f"{row['start_ts']}:{row['kind']}"
    return hashlib.sha256(f"xiaomi:{identity}".encode()).hexdigest()
