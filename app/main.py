import hashlib
import hmac
import json
import logging
import os
import secrets
import tempfile
import threading
import time
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, Column, Date, DateTime, Float, ForeignKey, Index, Integer, JSON, MetaData, String, Table, Text, UniqueConstraint, create_engine, delete, func, or_, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import DeclarativeBase, Session, mapped_column, sessionmaker

from .importer import archive_digest, exercise_aliases, exercise_label, exercise_overrides, iter_health_zip
from .merging import DEFAULT_WINDOW_MINUTES, MAX_WINDOW_MINUTES, MIN_WINDOW_MINUTES, pair_workouts, window_seconds
from .science import compute_recovery_dashboard, is_valid_sleep_minutes, sport_category
from .series import SERIES_KEYS, aggregate_workout_series, hr_summary

BASE = Path(__file__).parent
TZ = ZoneInfo("Europe/Moscow")
INVITE_DAYS = 7
DB_URL = os.environ["DATABASE_URL"]
engine = create_engine(DB_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)
app = FastAPI(title="ogd — openGym dashboard", docs_url=None, redoc_url=None)
app.add_middleware(GZipMiddleware, minimum_size=800)
AUTH_ATTEMPTS = {}
XIAOMI_LOGINS = {}
XIAOMI_SYNCING = set()
XIAOMI_LOGIN_TTL = 300


class BaseModelDB(DeclarativeBase):
    pass


_metric_daily_meta = MetaData()
metric_daily = Table(
    "metric_daily", _metric_daily_meta,
    Column("user_id", Integer), Column("local_date", Date), Column("key", String), Column("source", String),
    Column("total", Float), Column("avg_value", Float), Column("low", Float), Column("high", Float), Column("cnt", BigInteger),
)


class User(BaseModelDB):
    __tablename__ = "users"
    id = mapped_column(Integer, primary_key=True)
    username = mapped_column(String(40), unique=True, nullable=False)
    password_hash = mapped_column(String(180), nullable=False)
    is_admin = mapped_column(Boolean, default=False, nullable=False)
    share_comparison = mapped_column(Boolean, default=False, nullable=False)
    merge_window_minutes = mapped_column(Integer, default=DEFAULT_WINDOW_MINUTES, server_default=str(DEFAULT_WINDOW_MINUTES), nullable=False)
    xiaomi_sync_days = mapped_column(Integer, default=3, server_default="3", nullable=False)
    timezone = mapped_column(String(64), default="Europe/Moscow", server_default="Europe/Moscow", nullable=False)
    goal_steps = mapped_column(Integer, default=10000, server_default="10000", nullable=False)
    goal_calories = mapped_column(Integer, default=500, server_default="500", nullable=False)
    goal_sleep_minutes = mapped_column(Integer, default=480, server_default="480", nullable=False)
    goal_intensity_minutes = mapped_column(Integer, default=30, server_default="30", nullable=False)
    goal_weekly_steps = mapped_column(Integer, default=70000, server_default="70000", nullable=False)
    goal_weekly_intensity_minutes = mapped_column(Integer, default=210, server_default="210", nullable=False)
    goal_weekly_workouts = mapped_column(Integer, default=4, server_default="4", nullable=False)
    age = mapped_column(Integer, nullable=True)
    sex = mapped_column(String(12), default="male", server_default="male", nullable=False)
    height_cm = mapped_column(Float, nullable=True)
    weight_kg = mapped_column(Float, nullable=True)
    hr_max = mapped_column(Integer, nullable=True)
    sleep_need_minutes = mapped_column(Integer, nullable=True)
    training_level = mapped_column(String(16), default="intermediate", server_default="intermediate", nullable=False)
    include_sport_fatigue = mapped_column(Boolean, default=True, server_default="true", nullable=False)
    created_at = mapped_column(DateTime(timezone=True), server_default=func.now())


class Invite(BaseModelDB):
    __tablename__ = "invites"
    id = mapped_column(Integer, primary_key=True)
    code_hash = mapped_column(String(64), unique=True, nullable=False)
    created_by = mapped_column(Integer, ForeignKey("users.id"))
    used_by = mapped_column(Integer, ForeignKey("users.id"))
    created_at = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at = mapped_column(DateTime(timezone=True))


class LoginSession(BaseModelDB):
    __tablename__ = "sessions"
    id = mapped_column(Integer, primary_key=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = mapped_column(String(64), unique=True, nullable=False)
    expires_at = mapped_column(DateTime(timezone=True), nullable=False)


class ImportBatch(BaseModelDB):
    __tablename__ = "imports"
    id = mapped_column(Integer, primary_key=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    digest = mapped_column(String(64), nullable=False)
    file_name = mapped_column(String(255), nullable=False)
    status = mapped_column(String(16), nullable=False, default="done", server_default="done")
    metrics = mapped_column(Integer, nullable=False, default=0, server_default="0")
    workouts = mapped_column(Integer, nullable=False, default=0, server_default="0")
    error_message = mapped_column(String(500))
    imported_at = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at = mapped_column(DateTime(timezone=True))
    __table_args__ = (Index("ix_imports_user_digest", "user_id", "digest"),)


class Metric(BaseModelDB):
    __tablename__ = "metrics"
    id = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    key = mapped_column(String(32), nullable=False)
    sample_ts = mapped_column(BigInteger, nullable=False)
    local_date = mapped_column(Date, nullable=False)
    value = mapped_column(Float, nullable=False)
    payload_hash = mapped_column(String(64), nullable=False)
    source = mapped_column(String(16), nullable=False, default="import", server_default="import")
    __table_args__ = (
        UniqueConstraint("user_id", "key", "sample_ts", "payload_hash", name="uq_metrics_user_key_sample_ts_payload_hash"),
        Index("ix_metrics_user_date_key", "user_id", "local_date", "key"),
    )


class Workout(BaseModelDB):
    __tablename__ = "workouts"
    id = mapped_column(Integer, primary_key=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    source_hash = mapped_column(String(64), nullable=False)
    start_ts = mapped_column(BigInteger, nullable=False)
    end_ts = mapped_column(BigInteger, nullable=False)
    kind = mapped_column(String(80), nullable=False)
    name = mapped_column(String(120), nullable=False)
    duration_s = mapped_column(Integer, nullable=False)
    calories = mapped_column(Float)
    distance_m = mapped_column(Float)
    avg_hr = mapped_column(Float)
    min_hr = mapped_column(Float)
    max_hr = mapped_column(Float)
    swolf = mapped_column(Float)
    raw = mapped_column(JSON, nullable=False)
    source = mapped_column(String(16), nullable=False, default="import", server_default="import")
    __table_args__ = (UniqueConstraint("user_id", "source_hash", name="uq_workouts_user_source_hash"), Index("ix_workouts_user_start", "user_id", "start_ts"))


class GymConnection(BaseModelDB):
    __tablename__ = "gym_connections"
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    token_cipher = mapped_column(Text, nullable=False)
    base_url = mapped_column(String(255), nullable=False)


class GymWorkout(BaseModelDB):
    __tablename__ = "gym_workouts"
    id = mapped_column(Integer, primary_key=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    external_id = mapped_column(String(120), nullable=False)
    start_ts = mapped_column(BigInteger, nullable=False)
    end_ts = mapped_column(BigInteger, nullable=False)
    name = mapped_column(String(120), nullable=False)
    detail = mapped_column(JSON, nullable=False)
    __table_args__ = (UniqueConstraint("user_id", "external_id", name="uq_gym_workouts_user_external_id"), Index("ix_gym_workouts_user_start", "user_id", "start_ts"))


class XiaomiConnection(BaseModelDB):
    __tablename__ = "xiaomi_connections"
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    session_cipher = mapped_column(Text, nullable=False)
    region = mapped_column(String(8), nullable=False, default="ru", server_default="ru")
    sync_enabled = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    connected_at = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_sync_at = mapped_column(DateTime(timezone=True))
    last_error = mapped_column(String(300))


def get_db():
    with SessionLocal() as db:
        yield db


def _hash_secret(value: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(value.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt.hex() + ":" + digest.hex()


def _verify_secret(value: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split(":", 1)
        digest = hashlib.scrypt(value.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def _invite_hash(code: str) -> str:
    return hashlib.sha256(code.strip().upper().encode()).hexdigest()


def _require_origin(request: Request):
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    expected = {item.strip().rstrip("/") for item in os.getenv("APP_ORIGIN", "").split(",") if item.strip()}
    origin = request.headers.get("origin")
    if origin and expected and origin.rstrip("/") not in expected:
        raise HTTPException(403, "Запрос с другого сайта отклонён")
    if request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(403, "Запрос с другого сайта отклонён")


def _auth_gate(request: Request):
    address = request.client.host if request.client else "unknown"
    now = time.monotonic()
    attempts = [stamp for stamp in AUTH_ATTEMPTS.get(address, []) if now - stamp < 300]
    if len(attempts) >= 20:
        raise HTTPException(429, "Слишком много попыток. Повторите через несколько минут.")
    attempts.append(now)
    if address not in AUTH_ATTEMPTS and len(AUTH_ATTEMPTS) >= 10000:
        AUTH_ATTEMPTS.clear()
    AUTH_ATTEMPTS[address] = attempts


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get("ogd_session")
    if not token:
        raise HTTPException(401, "Войдите в аккаунт")
    row = db.scalar(select(LoginSession).where(LoginSession.token_hash == hashlib.sha256(token.encode()).hexdigest()))
    if not row or row.expires_at < datetime.now(timezone.utc):
        raise HTTPException(401, "Сессия завершена")
    user = db.get(User, row.user_id)
    if not user:
        raise HTTPException(401, "Сессия завершена")
    return user


def _cookie(response, token):
    response.set_cookie("ogd_session", token, httponly=True, secure=os.getenv("COOKIE_SECURE", "0") == "1", samesite="lax", max_age=30 * 86400, path="/")


class LoginInput(BaseModel):
    username: str = Field(min_length=2, max_length=40)
    password: str = Field(min_length=1, max_length=200)


class RegisterInput(BaseModel):
    username: str = Field(min_length=2, max_length=40)
    password: str = Field(min_length=12, max_length=200)
    confirm: str = Field(min_length=12, max_length=200)
    invite: str = Field(min_length=1, max_length=64)


class ShareChoice(BaseModel):
    enabled: bool


class MergeWindowChoice(BaseModel):
    minutes: int = Field(ge=MIN_WINDOW_MINUTES, le=MAX_WINDOW_MINUTES)


class XiaomiSyncDaysChoice(BaseModel):
    days: int = Field(ge=1, le=365)


class TimezoneChoice(BaseModel):
    timezone: str = Field(min_length=1, max_length=64)


class GoalsChoice(BaseModel):
    steps: int = Field(ge=0, le=100000)
    calories: int = Field(ge=0, le=20000)
    sleep_minutes: int = Field(ge=0, le=1440)
    intensity_minutes: int = Field(ge=0, le=1440)
    weekly_steps: int | None = Field(default=None, ge=0, le=700000)
    weekly_intensity_minutes: int | None = Field(default=None, ge=0, le=10080)
    weekly_workouts: int | None = Field(default=None, ge=0, le=50)


class GymInput(BaseModel):
    base_url: str = "https://opengym.qbav.online"
    token: str = Field(min_length=20, max_length=3000, pattern=r"^ogt_[A-Za-z0-9_-]+$")


class PhysiologyChoice(BaseModel):
    age: int | None = Field(default=None, ge=12, le=100)
    sex: str = Field(default="male", pattern=r"^(male|female)$")
    height_cm: float | None = Field(default=None, ge=100, le=240)
    weight_kg: float | None = Field(default=None, ge=30, le=300)
    hr_max: int | None = Field(default=None, ge=110, le=230)
    sleep_need_minutes: int | None = Field(default=None, ge=240, le=720)
    training_level: str = Field(default="intermediate", pattern=r"^(beginner|intermediate|advanced)$")
    include_sport_fatigue: bool = True


def _refresh_metric_daily():
    try:
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            conn.execute(text("REFRESH MATERIALIZED VIEW CONCURRENTLY metric_daily"))
    except Exception:
        logging.exception("Failed to refresh metric_daily materialized view")


@app.on_event("startup")
def startup():
    BaseModelDB.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE invites ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ"))
        conn.execute(text("UPDATE invites SET expires_at = created_at + interval '7 days' WHERE expires_at IS NULL"))
        conn.execute(text("ALTER TABLE imports ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'done'"))
        conn.execute(text("ALTER TABLE imports ADD COLUMN IF NOT EXISTS metrics INTEGER NOT NULL DEFAULT 0"))
        conn.execute(text("ALTER TABLE imports ADD COLUMN IF NOT EXISTS workouts INTEGER NOT NULL DEFAULT 0"))
        conn.execute(text("ALTER TABLE imports ADD COLUMN IF NOT EXISTS error_message VARCHAR(500)"))
        conn.execute(text("ALTER TABLE imports ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ"))
        conn.execute(text(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS merge_window_minutes INTEGER NOT NULL DEFAULT {DEFAULT_WINDOW_MINUTES}"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS xiaomi_sync_days INTEGER NOT NULL DEFAULT 3"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'Europe/Moscow'"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_steps INTEGER NOT NULL DEFAULT 10000"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_calories INTEGER NOT NULL DEFAULT 500"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_sleep_minutes INTEGER NOT NULL DEFAULT 480"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_intensity_minutes INTEGER NOT NULL DEFAULT 30"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_weekly_steps INTEGER NOT NULL DEFAULT 70000"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_weekly_intensity_minutes INTEGER NOT NULL DEFAULT 210"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS goal_weekly_workouts INTEGER NOT NULL DEFAULT 4"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS age INTEGER"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sex VARCHAR(12) NOT NULL DEFAULT 'male'"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS height_cm DOUBLE PRECISION"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS weight_kg DOUBLE PRECISION"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS hr_max INTEGER"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS sleep_need_minutes INTEGER"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS training_level VARCHAR(16) NOT NULL DEFAULT 'intermediate'"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS include_sport_fatigue BOOLEAN NOT NULL DEFAULT true"))
        conn.execute(text("ALTER TABLE metrics ADD COLUMN IF NOT EXISTS source VARCHAR(16) NOT NULL DEFAULT 'import'"))
        conn.execute(text("ALTER TABLE workouts ADD COLUMN IF NOT EXISTS source VARCHAR(16) NOT NULL DEFAULT 'import'"))
        conn.execute(text("""CREATE MATERIALIZED VIEW IF NOT EXISTS metric_daily AS
            SELECT user_id, local_date, key, source,
                   sum(value) AS total, avg(value) AS avg_value, min(value) AS low, max(value) AS high, count(*) AS cnt
            FROM metrics GROUP BY user_id, local_date, key, source"""))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ux_metric_daily_user_date_key_source ON metric_daily (user_id, local_date, key, source)"))
        conn.execute(text("ALTER TABLE imports DROP CONSTRAINT IF EXISTS imports_user_id_digest_key"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_imports_user_digest ON imports (user_id, digest)"))
        conn.execute(text("UPDATE imports SET status = 'done' WHERE status IS NULL"))
        conn.execute(text("UPDATE imports SET status = 'error', error_message = COALESCE(error_message, 'Импорт прерван. Повторите загрузку.'), finished_at = COALESCE(finished_at, now()) WHERE status = 'processing'"))
        from .xiaomi import SPORT_CODES
        for code, label in SPORT_CODES.items():
            old = f"sport_{code}"
            conn.execute(
                text("UPDATE workouts SET kind = :label, name = CASE WHEN name = :old THEN :label ELSE name END WHERE kind = :old"),
                {"label": label, "old": old},
            )
    bootstrap = os.getenv("BOOTSTRAP_INVITE", "").strip()
    if bootstrap:
        with SessionLocal() as db:
            if not db.scalar(select(Invite.id).where(Invite.code_hash == _invite_hash(bootstrap))):
                db.add(Invite(code_hash=_invite_hash(bootstrap), expires_at=datetime.now(timezone.utc) + timedelta(days=INVITE_DAYS)))
                db.commit()
    threading.Thread(target=_sync_scheduler, name="ogd-sync", daemon=True).start()


@app.middleware("http")
async def same_origin(request: Request, call_next):
    length = request.headers.get("content-length")
    if length and length.isdigit() and request.url.path == "/api/import" and int(length) > 510 * 1024 * 1024:
        return JSONResponse({"detail": "Максимальный размер архива — 500 МБ"}, status_code=413)
    try:
        _require_origin(request)
    except HTTPException as exc:
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.get("/api/health")
def health():
    with engine.connect() as conn:
        conn.execute(select(1))
    return {"ok": True}


@app.post("/api/register")
def register(body: RegisterInput, request: Request, db: Session = Depends(get_db)):
    _auth_gate(request)
    if body.password != body.confirm:
        raise HTTPException(400, "Пароли не совпадают")
    username = body.username.strip()
    if not username or any(ord(c) < 32 for c in username):
        raise HTTPException(400, "Укажите корректное имя")
    now = datetime.now(timezone.utc)
    invite = db.scalar(select(Invite).where(
        Invite.code_hash == _invite_hash(body.invite),
        Invite.used_by.is_(None),
        Invite.expires_at > now,
    ).with_for_update())
    if not invite:
        raise HTTPException(403, "Приглашение недействительно, уже использовано или истекло")
    if db.scalar(select(User.id).where(func.lower(User.username) == username.lower())):
        raise HTTPException(409, "Это имя уже занято")
    admin = db.scalar(select(User.id)) is None
    user = User(username=username, password_hash=_hash_secret(body.password), is_admin=admin)
    db.add(user)
    db.flush()
    db.query(LoginSession).filter(LoginSession.expires_at < now).delete()
    invite.used_by = user.id
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(user_id=user.id, token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=now + timedelta(days=30)))
    db.commit()
    result = JSONResponse({"id": user.id, "username": user.username, "is_admin": user.is_admin})
    _cookie(result, token)
    return result


@app.post("/api/login")
def login(body: LoginInput, request: Request, db: Session = Depends(get_db)):
    _auth_gate(request)
    user = db.scalar(select(User).where(func.lower(User.username) == body.username.strip().lower()))
    if not user or not _verify_secret(body.password, user.password_hash):
        raise HTTPException(401, "Неверное имя или пароль")
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    db.query(LoginSession).filter(LoginSession.expires_at < now).delete()
    db.add(LoginSession(user_id=user.id, token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=now + timedelta(days=30)))
    db.commit()
    result = JSONResponse({"id": user.id, "username": user.username, "is_admin": user.is_admin, "share_comparison": user.share_comparison})
    _cookie(result, token)
    return result


@app.post("/api/logout")
def logout(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get("ogd_session")
    if token:
        db.query(LoginSession).filter_by(token_hash=hashlib.sha256(token.encode()).hexdigest()).delete()
        db.commit()
    result = JSONResponse({"ok": True})
    result.delete_cookie("ogd_session", path="/")
    return result


@app.get("/api/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    latest = db.scalar(select(func.max(Metric.local_date)).where(Metric.user_id == user.id))
    return {"id": user.id, "username": user.username, "is_admin": user.is_admin, "share_comparison": user.share_comparison, "merge_window_minutes": user.merge_window_minutes, "timezone": user.timezone, "goals": _goals(user), "physiology": _physiology(user, db), "last_date": latest.isoformat() if latest else None}


def _physiology(user: User, db: Session | None = None):
    latest_weight = None
    if db is not None:
        latest_weight = db.scalar(
            select(Metric.value)
            .where(Metric.user_id == user.id, Metric.key == "weight")
            .order_by(Metric.sample_ts.desc())
            .limit(1)
        )
    effective_weight = float(latest_weight) if latest_weight and latest_weight > 0 else user.weight_kg
    return {
        "age": user.age,
        "sex": user.sex or "male",
        "height_cm": user.height_cm,
        "weight_kg": user.weight_kg,
        "effective_weight_kg": round(float(effective_weight), 1) if effective_weight else None,
        "measured_weight_kg": round(float(latest_weight), 1) if latest_weight else None,
        "hr_max": user.hr_max,
        "sleep_need_minutes": user.sleep_need_minutes,
        "training_level": user.training_level or "intermediate",
        "include_sport_fatigue": bool(getattr(user, "include_sport_fatigue", True)),
    }


def _user_tz(user) -> ZoneInfo:
    name = getattr(user, "timezone", None) or "Europe/Moscow"
    try:
        return ZoneInfo(name)
    except Exception:
        return TZ


def _goals(user):
    return {
        "steps": user.goal_steps,
        "calories": user.goal_calories,
        "sleep_minutes": user.goal_sleep_minutes,
        "intensity_minutes": user.goal_intensity_minutes,
        "weekly_steps": user.goal_weekly_steps,
        "weekly_intensity_minutes": user.goal_weekly_intensity_minutes,
        "weekly_workouts": user.goal_weekly_workouts,
    }


def _public_origin(request: Request):
    origins = [item.strip().rstrip("/") for item in os.getenv("APP_ORIGIN", "").split(",") if item.strip()]
    return origins[0] if origins else str(request.base_url).rstrip("/")


@app.get("/api/invites")
def list_invites(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.is_admin:
        raise HTTPException(403, "Только администратор может управлять приглашениями")
    now = datetime.now(timezone.utc)
    return {"invites": [{
        "created_at": row.created_at.isoformat(),
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        "used": row.used_by is not None,
        "expired": not row.expires_at or row.expires_at <= now,
    } for row in db.scalars(select(Invite).order_by(Invite.id.desc()).limit(30))]}


@app.get("/api/invites/{code}")
def invite_status(code: str, db: Session = Depends(get_db)):
    invite = db.scalar(select(Invite).where(Invite.code_hash == _invite_hash(code)))
    now = datetime.now(timezone.utc)
    return {
        "valid": bool(invite and invite.used_by is None and invite.expires_at and invite.expires_at > now),
        "expires_at": invite.expires_at.isoformat() if invite and invite.expires_at else None,
    }


@app.post("/api/invites")
def create_invite(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.is_admin:
        raise HTTPException(403, "Недостаточно прав")
    code = secrets.token_hex(8).upper()
    expires_at = datetime.now(timezone.utc) + timedelta(days=INVITE_DAYS)
    db.add(Invite(code_hash=_invite_hash(code), created_by=user.id, expires_at=expires_at))
    db.commit()
    return {"code": code, "url": f"{_public_origin(request)}/join/{code}", "expires_at": expires_at.isoformat()}


@app.put("/api/preferences/sharing")
def share(body: ShareChoice, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.share_comparison = body.enabled
    db.commit()
    return {"share_comparison": user.share_comparison}


@app.put("/api/preferences/merge-window")
def merge_window(body: MergeWindowChoice, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.merge_window_minutes = body.minutes
    db.commit()
    return {"merge_window_minutes": user.merge_window_minutes}


@app.put("/api/preferences/timezone")
def set_timezone(body: TimezoneChoice, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        ZoneInfo(body.timezone)
    except Exception as exc:
        raise HTTPException(400, "Неизвестный часовой пояс") from exc
    user.timezone = body.timezone
    db.commit()
    return {"timezone": user.timezone}


@app.put("/api/preferences/goals")
def set_goals(body: GoalsChoice, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.goal_steps = body.steps
    user.goal_calories = body.calories
    user.goal_sleep_minutes = body.sleep_minutes
    user.goal_intensity_minutes = body.intensity_minutes
    if body.weekly_steps is not None:
        user.goal_weekly_steps = body.weekly_steps
    if body.weekly_intensity_minutes is not None:
        user.goal_weekly_intensity_minutes = body.weekly_intensity_minutes
    if body.weekly_workouts is not None:
        user.goal_weekly_workouts = body.weekly_workouts
    db.commit()
    return {"goals": _goals(user)}


@app.put("/api/preferences/physiology")
def set_physiology(body: PhysiologyChoice, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.age = body.age
    user.sex = body.sex
    user.height_cm = body.height_cm
    user.weight_kg = body.weight_kg
    user.hr_max = body.hr_max
    user.sleep_need_minutes = body.sleep_need_minutes
    user.training_level = body.training_level
    user.include_sport_fatigue = body.include_sport_fatigue
    db.commit()
    return {"physiology": _physiology(user, db)}


def _import_payload(row: ImportBatch):
    return {
        "id": row.id,
        "file_name": row.file_name,
        "status": row.status or "done",
        "metrics": row.metrics or 0,
        "workouts": row.workouts or 0,
        "error": row.error_message,
        "created_at": row.imported_at.isoformat() if row.imported_at else None,
        "finished_at": row.finished_at.isoformat() if row.finished_at else None,
    }


def _update_import_progress(job_id: int, metrics: int, workouts: int):
    with SessionLocal() as db:
        db.execute(text("UPDATE imports SET metrics = :metrics, workouts = :workouts WHERE id = :job_id").bindparams(metrics=metrics, workouts=workouts, job_id=job_id))
        db.commit()


def _fail_import(job_id: int, message: str):
    with SessionLocal() as db:
        db.execute(text(
            "UPDATE imports SET status = 'error', error_message = :message, finished_at = now() WHERE id = :job_id"
        ).bindparams(message=message[:500], job_id=job_id))
        db.commit()


def _import_since_ts(db: Session, user_id: int) -> int | None:
    last_workout_ts = db.scalar(select(func.max(Workout.start_ts)).where(Workout.user_id == user_id))
    if last_workout_ts is not None:
        return int(last_workout_ts)
    last_metric_ts = db.scalar(select(func.max(Metric.sample_ts)).where(Metric.user_id == user_id))
    return int(last_metric_ts) if last_metric_ts is not None else None


def _run_import_job(job_id: int, path: str, password: str, user_id: int):
    db = SessionLocal()
    metric_count = workout_count = processed_workouts = 0
    metric_batch = []
    try:
        since_ts = _import_since_ts(db, user_id)
        tz = _user_tz(db.get(User, user_id))
        stats = {"seen": 0}
        with open(path, "rb") as archive:
            for kind, item in iter_health_zip(archive, password, since_ts=since_ts, stats=stats, tz=tz):
                if kind == "metric":
                    metric_batch.append({
                        "user_id": user_id, "key": item["key"], "sample_ts": item["timestamp"],
                        "local_date": item["date"], "value": item["value"], "payload_hash": item["payload_hash"],
                    })
                    if len(metric_batch) >= 3000:
                        res = db.execute(insert(Metric).values(metric_batch).on_conflict_do_nothing(constraint="uq_metrics_user_key_sample_ts_payload_hash"))
                        metric_count += max(0, res.rowcount or 0)
                        metric_batch.clear()
                        _update_import_progress(job_id, metric_count, workout_count)
                else:
                    raw_for_hash = json.dumps(item["raw"], sort_keys=True, separators=(",", ":"))
                    source_hash = hashlib.sha256(f'{item["start_ts"]}:{item["kind"]}:{raw_for_hash}'.encode()).hexdigest()
                    values = {key: value for key, value in item.items() if key != "raw"}
                    values.update(user_id=user_id, source_hash=source_hash, raw=item["raw"])
                    res = db.execute(insert(Workout).values(**values).on_conflict_do_nothing(constraint="uq_workouts_user_source_hash"))
                    workout_count += max(0, res.rowcount or 0)
                    processed_workouts += 1
                    if processed_workouts % 25 == 0:
                        _update_import_progress(job_id, metric_count, workout_count)
        if metric_batch:
            res = db.execute(insert(Metric).values(metric_batch).on_conflict_do_nothing(constraint="uq_metrics_user_key_sample_ts_payload_hash"))
            metric_count += max(0, res.rowcount or 0)
        if not stats["seen"]:
            raise ValueError("В архиве не найдены данные здоровья")
        db.execute(text(
            "UPDATE imports SET status = 'done', metrics = :metrics, workouts = :workouts, error_message = NULL, finished_at = now() WHERE id = :job_id"
        ).bindparams(metrics=metric_count, workouts=workout_count, job_id=job_id))
        db.commit()
        _refresh_metric_daily()
    except (RuntimeError, zipfile.BadZipFile, zipfile.LargeZipFile, OSError) as exc:
        db.rollback()
        _fail_import(job_id, "Не удалось открыть архив: проверьте пароль и формат файла")
    except ValueError as exc:
        db.rollback()
        _fail_import(job_id, str(exc) or "Импорт не завершён")
    except Exception:
        db.rollback()
        logging.exception("Import job %s failed", job_id)
        _fail_import(job_id, "Импорт не завершён; данные не были сохранены")
    finally:
        db.close()
        Path(path).unlink(missing_ok=True)


@app.get("/api/imports")
def list_imports(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(ImportBatch).where(ImportBatch.user_id == user.id).order_by(ImportBatch.id.desc()).limit(30))
    return {"items": [_import_payload(row) for row in rows]}


@app.post("/api/import", status_code=202)
def import_zip(request: Request, background_tasks: BackgroundTasks, file: UploadFile = File(...), password: str = Form(...), user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(400, "Загрузите ZIP-архив с данными")
    if file.size and file.size > 500 * 1024 * 1024:
        raise HTTPException(413, "Максимальный размер архива — 500 МБ")
    path = None
    try:
        upload = tempfile.NamedTemporaryFile(prefix="ogd-import-", suffix=".zip", delete=False)
        path = Path(upload.name)
        with upload:
            while chunk := file.file.read(1024 * 1024):
                upload.write(chunk)
        with path.open("rb") as saved:
            digest = archive_digest(saved)
        existing = db.scalar(select(ImportBatch).where(
            ImportBatch.user_id == user.id,
            ImportBatch.digest == digest,
            ImportBatch.status.in_(("processing", "done")),
        ).order_by(ImportBatch.id.desc()))
        if existing:
            path.unlink(missing_ok=True)
            path = None
            payload = _import_payload(existing)
            payload["duplicate"] = existing.status == "done"
            return JSONResponse(payload, status_code=200)
        job = ImportBatch(
            user_id=user.id,
            digest=digest,
            file_name=Path(file.filename).name[:255],
            status="processing",
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        background_tasks.add_task(_run_import_job, job.id, str(path), password, user.id)
        path = None
        return JSONResponse(_import_payload(job), status_code=202)
    except HTTPException:
        raise
    except (RuntimeError, zipfile.BadZipFile, zipfile.LargeZipFile, OSError) as exc:
        raise HTTPException(400, "Не удалось открыть архив: проверьте пароль и формат файла") from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        logging.exception("Unable to start import")
        raise HTTPException(500, "Не удалось начать импорт; повторите загрузку") from exc
    finally:
        if path:
            path.unlink(missing_ok=True)


def _period_start(period, last_date):
    if not last_date or period == "all":
        return None
    days = {"day": 1, "week": 7, "month": 30, "year": 365}.get(period)
    if not days:
        raise HTTPException(400, "Неизвестный период")
    return last_date - timedelta(days=days - 1)


@app.get("/api/dashboard")
def dashboard(period: str = "all", user: User = Depends(current_user), db: Session = Depends(get_db)):
    last_date = db.scalar(select(func.max(Metric.local_date)).where(Metric.user_id == user.id))
    start = _period_start(period, last_date)
    query = select(metric_daily.c.local_date, metric_daily.c.key, metric_daily.c.source, metric_daily.c.total, metric_daily.c.avg_value, metric_daily.c.low, metric_daily.c.high).where(metric_daily.c.user_id == user.id)
    if start:
        query = query.where(metric_daily.c.local_date >= start)
    rows = db.execute(query.order_by(metric_daily.c.local_date)).all()
    aggregated = {}
    for day, key, source, total, avg, low, high in rows:
        aggregated.setdefault((day, key), {})[source] = (total, avg, low, high)
    daily = {}
    for (day, key), by_source in aggregated.items():
        total, avg, low, high = by_source.get("import") or by_source.get("xiaomi")
        row = daily.setdefault(day.isoformat(), {"date": day.isoformat()})
        if key in {"steps", "calories", "intensity"}:
            row[key] = round(float(total))
        elif key == "heart_rate":
            row.update(hr_avg=round(float(avg)), hr_min=round(float(low)), hr_max=round(float(high)))
        elif key == "stress": row["stress_avg"] = round(float(avg))
        elif key == "spo2": row["spo2_avg"] = round(float(avg), 1)
        elif key == "sleep_minutes":
            if is_valid_sleep_minutes(total):
                row["sleep_min"] = round(float(total))
        elif key in {"sleep_deep", "sleep_light", "sleep_rem"}: row[key] = round(float(total))
        elif key in {"sleep_bedtime", "sleep_waketime"}: row[key] = round(float(avg), 2)
        elif key == "rhr": row["rhr"] = round(float(avg))
        elif key == "sleep_hr": row["sleep_hr"] = round(float(avg))
        elif key == "sleep_min_hr": row["sleep_min_hr"] = round(float(low))
        elif key == "weight": row["weight"] = round(float(avg), 1)
    last = max(daily) if daily else None
    return {"daily": list(daily.values()), "last_date": last, "timezone": user.timezone or "Europe/Moscow"}


@app.get("/api/recovery")
def recovery_telemetry(
    day: str | None = None,
    window: int = 30,
    light: bool = False,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    tz = _user_tz(user)
    win = max(7, min(90, int(window or 30)))
    selected_date = None
    if day:
        try:
            selected_date = date.fromisoformat(day)
        except ValueError as exc:
            raise HTTPException(400, "Неизвестная дата") from exc

    last_date = db.scalar(select(func.max(Metric.local_date)).where(Metric.user_id == user.id))
    anchor = selected_date or last_date or datetime.now(tz).date()
    since_date = anchor - timedelta(days=max(win + 60, 140))
    since_ts = int(datetime.combine(since_date, datetime.min.time(), tz).timestamp())
    end_ts = int(datetime.combine(anchor + timedelta(days=1), datetime.min.time(), tz).timestamp())

    m_rows = db.execute(
        select(
            metric_daily.c.local_date, metric_daily.c.key, metric_daily.c.source,
            metric_daily.c.total, metric_daily.c.avg_value, metric_daily.c.low, metric_daily.c.high,
        )
        .where(
            metric_daily.c.user_id == user.id,
            metric_daily.c.local_date >= since_date,
            metric_daily.c.local_date <= anchor,
            metric_daily.c.key.in_((
                "sleep_minutes", "sleep_bedtime", "sleep_waketime", "rhr",
                "sleep_hr", "sleep_min_hr", "stress", "spo2",
            )),
        )
        .order_by(metric_daily.c.local_date)
    ).all()
    aggregated = {}
    for d, key, source, total, avg, low, high in m_rows:
        aggregated.setdefault((d, key), {})[source] = (total, avg, low, high)
    daily_map = {}
    for (d, key), by_source in aggregated.items():
        total, avg, low, high = by_source.get("import") or by_source.get("xiaomi")
        row = daily_map.setdefault(d, {"date": d})
        if key == "sleep_minutes":
            if is_valid_sleep_minutes(total):
                row["sleep_min"] = float(total)
        elif key in {"sleep_bedtime", "sleep_waketime", "rhr", "sleep_hr"}:
            row[key] = float(avg)
        elif key == "sleep_min_hr":
            row["sleep_min_hr"] = float(low)
        elif key == "stress":
            row["stress_avg"] = float(avg)
        elif key == "spo2":
            row["spo2_avg"] = float(avg)

    w_rows = db.scalars(
        select(Workout).where(Workout.user_id == user.id, Workout.start_ts >= since_ts, Workout.start_ts < end_ts)
    ).all()
    workouts_data = []
    snow_cutoff = end_ts - 35 * 86400
    for w in w_rows:
        hr_pts = None
        if not light and w.start_ts >= snow_cutoff and sport_category(w.kind, w.name) == "snowboarding":
            pts_rows = db.execute(
                select(Metric.source, Metric.sample_ts, Metric.value)
                .where(Metric.user_id == user.id, Metric.key == "heart_rate", Metric.sample_ts.between(w.start_ts, w.end_ts))
                .order_by(Metric.sample_ts)
            ).all()
            by_src = {}
            for src, ts_val, v in pts_rows:
                by_src.setdefault(src, []).append((int(ts_val), float(v)))
            hr_pts = by_src.get("import") or by_src.get("xiaomi") or []
        workouts_data.append({
            "start_ts": w.start_ts,
            "end_ts": w.end_ts,
            "kind": w.kind,
            "name": w.name,
            "duration_s": _active_duration(w),
            "avg_hr": w.avg_hr,
            "max_hr": w.max_hr,
            "zones": _workout_zones(w.raw),
            "train_load": _raw_number(w.raw, "train_load") or _raw_number(w.raw, "training_load"),
            "hr_pts": hr_pts,
        })

    g_rows = db.scalars(
        select(GymWorkout).where(GymWorkout.user_id == user.id, GymWorkout.start_ts >= since_ts, GymWorkout.start_ts < end_ts)
    ).all()
    gym_data = [
        {"id": g.id, "name": g.name, "start_ts": g.start_ts, "end_ts": g.end_ts, "detail": g.detail}
        for g in g_rows
    ]

    today_local = datetime.now(tz).date()
    now_ts = int(time.time()) if anchor >= today_local else (end_ts - 1)
    profile = _physiology(user, db)
    profile["goal_sleep_minutes"] = user.goal_sleep_minutes

    return compute_recovery_dashboard(
        daily_rows=list(daily_map.values()),
        workouts=workouts_data,
        gym_workouts=gym_data,
        user_profile=profile,
        selected_date=anchor,
        window_days=win,
        now_ts=now_ts,
        tz=tz,
        include_muscles=not light,
        include_hints=not light,
        include_series=not light,
    )


@app.get("/api/day/series")
def day_series(day: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        local_date = date.fromisoformat(day)
    except ValueError as exc:
        raise HTTPException(400, "Неизвестная дата") from exc
    rows = db.execute(select(Metric.source, Metric.sample_ts, Metric.value).where(
        Metric.user_id == user.id,
        Metric.local_date == local_date,
        Metric.key == "heart_rate",
    ).order_by(Metric.sample_ts)).all()
    by_source = {}
    for source, sample_ts, value in rows:
        by_source.setdefault(source, []).append((int(sample_ts), float(value)))
    points = by_source.get("import") or by_source.get("xiaomi") or []
    buckets = {}
    for sample_ts, value in points:
        bucket = sample_ts // 300 * 300
        buckets.setdefault(bucket, []).append(value)
    series = [{"ts": bucket, "value": round(sum(values) / len(values), 1)} for bucket, values in sorted(buckets.items())]
    source = "import" if "import" in by_source else "xiaomi" if "xiaomi" in by_source else None
    return {"date": local_date.isoformat(), "heart_rate": series, "source": source}


def _raw_number(raw, key):
    value = raw.get(key) if isinstance(raw, dict) else None
    return float(value) if isinstance(value, (int, float)) else None


def _active_duration(workout):
    raw_dur = _raw_number(workout.raw, "duration")
    if raw_dur is not None and raw_dur > 0:
        return int(round(raw_dur))
    return workout.duration_s


def _workout_zones(raw):
    if not isinstance(raw, dict):
        return None
    keys = ("hrm_warm_up_duration", "hrm_fat_burning_duration", "hrm_aerobic_duration", "hrm_anaerobic_duration", "hrm_extreme_duration")
    if not any(raw.get(key) is not None for key in keys):
        return None
    return [round(float(raw.get(key) or 0) / 60, 1) for key in keys]


def _merge_raw(workouts):
    if len(workouts) == 1:
        return dict(workouts[0].raw or {}) if isinstance(workouts[0].raw, dict) else {}
    merged = {}
    sum_keys = (
        "calories", "distance", "steps", "train_load", "training_load",
        "hrm_warm_up_duration", "hrm_fat_burning_duration", "hrm_aerobic_duration",
        "hrm_anaerobic_duration", "hrm_extreme_duration",
    )
    max_keys = ("train_effect", "aerobic_effect", "anaerobic_effect", "anaerobic_train_effect", "vitality", "vo2_max", "max_hrm", "max_cadence")
    keep_keys = ("avg_cadence", "avg_stride", "avg_pace", "max_pace", "min_pace", "recover_time", "recovery_time")
    raws = [w.raw for w in workouts if isinstance(w.raw, dict)]
    total_cals = [v for v in (_raw_number(r, "total_cal") or _raw_number(r, "total_calories") for r in raws) if v is not None]
    if total_cals:
        merged["total_cal"] = round(sum(total_cals))
    for k in sum_keys:
        vals = [v for v in (_raw_number(r, k) for r in raws) if v is not None]
        if vals:
            merged[k] = round(sum(vals), 2) if any(v != int(v) for v in vals) else int(sum(vals))
    for k in max_keys:
        vals = [v for v in (_raw_number(r, k) for r in raws) if v is not None and v > 0]
        if vals:
            merged[k] = max(vals)
    min_hrs = [v for v in (_raw_number(r, "min_hrm") for r in raws) if v is not None and v > 0]
    if min_hrs:
        merged["min_hrm"] = min(min_hrs)
    for k in keep_keys:
        for r in raws:
            v = _raw_number(r, k)
            if v is not None and v > 0:
                merged[k] = v
                break
    return merged


def _gym_summary(detail):
    entries = (detail or {}).get("entries") if isinstance(detail, dict) else None
    sets = reps = exercises = 0
    volume = 0.0
    for entry in entries or []:
        if not isinstance(entry, dict):
            continue
        done = [st for st in (entry.get("sets") or []) if isinstance(st, dict) and st.get("done") is not False]
        if not done:
            continue
        exercises += 1
        sets += len(done)
        for st in done:
            r = float(st.get("r") or 0)
            w = float(st.get("w") or 0)
            reps += r
            volume += w * r
    return {"sets": sets, "reps": round(reps, 1), "volume_kg": round(volume, 1), "exercises": exercises}


def _gym_payload(gym, include_gym_detail=True):
    gym_info = {"id": gym.id, "name": gym.name, "start_ts": gym.start_ts, "end_ts": gym.end_ts}
    if include_gym_detail:
        gym_info["detail"] = gym.detail
    else:
        gym_info["summary"] = _gym_summary(gym.detail)
    return {"id": f"gym:{gym.id}", "name": gym.name, "kind": "opengym", "source": "opengym", "start_ts": gym.start_ts, "end_ts": gym.end_ts, "duration_s": max(0, gym.end_ts - gym.start_ts), "calories": None, "distance_m": None, "avg_hr": None, "min_hr": None, "max_hr": None, "swolf": None, "zones": None, "load": None, "vit": None, "gym": gym_info, "merged": False, "mi_count": 0}


def _workout_payload(workouts_or_one, gym=None, include_gym_detail=True):
    """Open Gym is the primary record; one or more Mi Band records fill in pulse, calories and distance."""
    if isinstance(workouts_or_one, (list, tuple)):
        items = sorted(workouts_or_one, key=lambda w: (w.start_ts, w.id))
    else:
        items = [workouts_or_one]
    primary = items[0]
    if gym:
        primary = min(items, key=lambda w: (abs(w.start_ts - gym.start_ts), w.start_ts, w.id))
        start_ts = min(gym.start_ts, *(w.start_ts for w in items))
        end_ts = max(gym.end_ts, *(w.end_ts for w in items))
        cals = [w.calories for w in items if w.calories is not None]
        dists = [w.distance_m for w in items if w.distance_m is not None]
        hr_pairs = [(w.avg_hr, max(1, _active_duration(w) or 0)) for w in items if w.avg_hr is not None]
        avg_hr = round(sum(hr * dur for hr, dur in hr_pairs) / sum(dur for _, dur in hr_pairs), 1) if hr_pairs else None
        min_hrs = [w.min_hr for w in items if w.min_hr is not None]
        max_hrs = [w.max_hr for w in items if w.max_hr is not None]
        swolf = next((w.swolf if w.swolf is not None else _raw_number(w.raw, "avg_swolf") for w in items if (w.swolf is not None or _raw_number(w.raw, "avg_swolf") is not None)), None)
        zone_lists = [_workout_zones(w.raw) for w in items]
        zone_lists = [z for z in zone_lists if z is not None]
        zones = [round(sum(z[i] for z in zone_lists), 1) for i in range(5)] if zone_lists else None
        loads = [v for v in (_raw_number(w.raw, "train_load") for w in items) if v is not None]
        vits = [v for v in (_raw_number(w.raw, "vitality") for w in items) if v is not None]
        kind = primary.kind
        if len(items) > 1:
            if any(w.kind == "strength_training" for w in items):
                kind = "strength_training"
            elif any(w.kind == "physical_training" for w in items):
                kind = "physical_training"
        return {
            "id": primary.id, "name": gym.name, "kind": kind, "source": "opengym",
            "start_ts": start_ts, "end_ts": end_ts, "duration_s": max(0, end_ts - start_ts),
            "calories": round(sum(cals), 1) if cals else None,
            "distance_m": round(sum(dists), 1) if dists else None,
            "distance_duration_s": sum(_active_duration(w) or 0 for w in items if w.distance_m),
            "avg_hr": avg_hr,
            "min_hr": min(min_hrs) if min_hrs else None,
            "max_hr": max(max_hrs) if max_hrs else None,
            "swolf": swolf, "zones": zones,
            "load": round(sum(loads), 1) if loads else None,
            "vit": max(vits) if vits else None,
            "gym": ({"id": gym.id, "name": gym.name, "start_ts": gym.start_ts, "end_ts": gym.end_ts, "detail": gym.detail}
                    if include_gym_detail else
                    {"id": gym.id, "name": gym.name, "start_ts": gym.start_ts, "end_ts": gym.end_ts, "summary": _gym_summary(gym.detail)}),
            "merged": True, "mi_count": len(items),
        }
    return {"id": primary.id, "name": primary.name, "kind": primary.kind, "source": "import", "start_ts": primary.start_ts, "end_ts": primary.end_ts, "duration_s": _active_duration(primary), "calories": primary.calories, "distance_m": primary.distance_m, "avg_hr": primary.avg_hr, "min_hr": primary.min_hr, "max_hr": primary.max_hr, "swolf": primary.swolf if primary.swolf is not None else _raw_number(primary.raw, "avg_swolf"), "zones": _workout_zones(primary.raw), "load": _raw_number(primary.raw, "train_load"), "vit": _raw_number(primary.raw, "vitality"), "avg_pace": _raw_number(primary.raw, "avg_pace"), "stroke_count": _raw_number(primary.raw, "stroke_count"), "avg_stroke_freq": _raw_number(primary.raw, "avg_stroke_frequency"), "max_stroke_freq": _raw_number(primary.raw, "max_stroke_freq"), "main_posture": _raw_number(primary.raw, "main_posture"), "gym": None, "merged": False, "mi_count": 1}


@app.get("/api/workouts")
def workouts(period: str = "all", user: User = Depends(current_user), db: Session = Depends(get_db)):
    latest = max(filter(None, [
        db.scalar(select(func.max(Workout.start_ts)).where(Workout.user_id == user.id)),
        db.scalar(select(func.max(GymWorkout.start_ts)).where(GymWorkout.user_id == user.id)),
    ]), default=None)
    if period != "all" and latest:
        day_count = {"day": 1, "week": 7, "month": 30, "year": 365}.get(period)
        if not day_count:
            raise HTTPException(400, "Неизвестный период")
        start_ts = latest - day_count * 86400
        query = select(Workout).where(Workout.user_id == user.id, Workout.start_ts >= start_ts)
    else:
        query = select(Workout).where(Workout.user_id == user.id)
    rows = db.scalars(query.order_by(Workout.start_ts.desc()).limit(1000)).all()
    gym_query = select(GymWorkout).where(GymWorkout.user_id == user.id)
    if period != "all" and latest:
        gym_query = gym_query.where(GymWorkout.start_ts >= start_ts)
    gym_rows = db.scalars(gym_query.order_by(GymWorkout.start_ts.desc()).limit(1000)).all()
    pairs = pair_workouts(rows, gym_rows, window_seconds(user.merge_window_minutes))
    grouped = {}
    gym_by_id = {}
    result = []
    for workout in rows:
        gym = pairs.get(workout.id)
        if gym:
            gym_by_id[gym.id] = gym
            grouped.setdefault(gym.id, []).append(workout)
        else:
            result.append(_workout_payload(workout))
    for gid, items in grouped.items():
        result.append(_workout_payload(items, gym_by_id[gid], include_gym_detail=False))
    result.extend(_gym_payload(gym, include_gym_detail=False) for gym in gym_rows if gym.id not in grouped)
    result.sort(key=lambda w: w["start_ts"], reverse=True)
    return {"workouts": result[:1000]}


def _workout_series(db: Session, user_id: int, start_ts: int, end_ts: int, tz: ZoneInfo = TZ):
    if not start_ts or not end_ts or end_ts < start_ts:
        return {}
    capped_end = min(end_ts, start_ts + 12 * 3600)
    start_date = datetime.fromtimestamp(start_ts, tz).date()
    end_date = datetime.fromtimestamp(capped_end, tz).date()
    rows = db.execute(
        select(Metric.key, Metric.sample_ts, Metric.value)
        .where(
            Metric.user_id == user_id,
            Metric.local_date.between(start_date, end_date),
            Metric.sample_ts.between(start_ts, capped_end),
            Metric.key.in_(SERIES_KEYS),
        )
        .order_by(Metric.sample_ts.asc())
    ).all()
    return aggregate_workout_series(rows)


@app.get("/api/workouts/{workout_id}")
def workout_detail(workout_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(Workout).where(Workout.user_id == user.id, Workout.id == workout_id))
    if not row:
        raise HTTPException(404, "Тренировка не найдена")
    window_minutes = user.merge_window_minutes
    span = 12 * 3600
    nearby_workouts = db.scalars(select(Workout).where(
        Workout.user_id == user.id,
        Workout.start_ts.between(row.start_ts - span, row.start_ts + span),
    )).all()
    nearby_gyms = db.scalars(select(GymWorkout).where(
        GymWorkout.user_id == user.id,
        GymWorkout.start_ts.between(row.start_ts - span, row.start_ts + span),
    )).all()
    pairs = pair_workouts(nearby_workouts, nearby_gyms, window_seconds(window_minutes))
    gym = pairs.get(row.id)
    if gym:
        merged_items = sorted(
            [w for w in nearby_workouts if pairs.get(w.id) and pairs[w.id].id == gym.id],
            key=lambda w: (w.start_ts, w.id),
        )
        payload = _workout_payload(merged_items, gym)
        payload["raw"] = _merge_raw(merged_items)
        payload["mi_workouts"] = [
            {
                "id": w.id, "name": w.name, "kind": w.kind,
                "start_ts": w.start_ts, "end_ts": w.end_ts, "duration_s": _active_duration(w),
                "calories": w.calories, "distance_m": w.distance_m,
                "avg_hr": w.avg_hr, "min_hr": w.min_hr, "max_hr": w.max_hr,
            }
            for w in merged_items
        ]
    else:
        payload = _workout_payload(row)
        payload["raw"] = row.raw
        payload["mi_workouts"] = []
    end_ts = payload["end_ts"]
    series = _workout_series(db, user.id, payload["start_ts"], end_ts, _user_tz(user))
    if payload.get("avg_hr") is None:
        avg_hr, min_hr, max_hr = hr_summary(series)
        if avg_hr is not None:
            payload["avg_hr"] = avg_hr
            payload["min_hr"] = min_hr
            payload["max_hr"] = max_hr
    payload["series"] = series
    payload["merge_window_minutes"] = window_minutes
    return payload


@app.get("/api/workouts/gym/{gym_id}")
def gym_workout_detail(gym_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(GymWorkout).where(GymWorkout.user_id == user.id, GymWorkout.id == gym_id))
    if not row:
        raise HTTPException(404, "Тренировка Open Gym не найдена")
    window_minutes = user.merge_window_minutes
    span = 12 * 3600
    nearby_workouts = db.scalars(select(Workout).where(
        Workout.user_id == user.id,
        Workout.start_ts.between(row.start_ts - span, row.start_ts + span),
    )).all()
    nearby_gyms = db.scalars(select(GymWorkout).where(
        GymWorkout.user_id == user.id,
        GymWorkout.start_ts.between(row.start_ts - span, row.start_ts + span),
    )).all()
    pairs = pair_workouts(nearby_workouts, nearby_gyms, window_seconds(window_minutes))
    merged_items = sorted(
        [w for w in nearby_workouts if pairs.get(w.id) and pairs[w.id].id == row.id],
        key=lambda w: (w.start_ts, w.id),
    )
    if merged_items:
        payload = _workout_payload(merged_items, row)
        payload["id"] = f"gym:{row.id}"
        payload["raw"] = _merge_raw(merged_items)
        payload["mi_workouts"] = [
            {
                "id": w.id, "name": w.name, "kind": w.kind,
                "start_ts": w.start_ts, "end_ts": w.end_ts, "duration_s": _active_duration(w),
                "calories": w.calories, "distance_m": w.distance_m,
                "avg_hr": w.avg_hr, "min_hr": w.min_hr, "max_hr": w.max_hr,
            }
            for w in merged_items
        ]
    else:
        payload = {
            "id": f"gym:{row.id}",
            "name": row.name,
            "kind": "opengym",
            "source": "opengym",
            "merged": False,
            "start_ts": row.start_ts,
            "end_ts": row.end_ts,
            "duration_s": max(0, row.end_ts - row.start_ts),
            "avg_hr": None,
            "min_hr": None,
            "max_hr": None,
            "gym": {"id": row.id, "name": row.name, "start_ts": row.start_ts, "end_ts": row.end_ts, "detail": row.detail},
        }
    series = _workout_series(db, user.id, payload["start_ts"], payload["end_ts"], _user_tz(user))
    if payload.get("avg_hr") is None:
        avg_hr, min_hr, max_hr = hr_summary(series)
        payload["avg_hr"] = avg_hr
        payload["min_hr"] = min_hr
        payload["max_hr"] = max_hr
    payload["series"] = series
    payload["merge_window_minutes"] = window_minutes
    return payload


def _fernet_optional():
    key = os.getenv("FERNET_KEY", "")
    if not key:
        return None
    try:
        return Fernet(key.encode())
    except (ValueError, TypeError):
        return None


def _fernet():
    cipher = _fernet_optional()
    if cipher is not None:
        return cipher
    if not os.getenv("FERNET_KEY", ""):
        raise HTTPException(503, "Интеграция не настроена на сервере")
    raise HTTPException(503, "Некорректный FERNET_KEY на сервере")


@app.post("/api/opengym/connect")
def connect_gym(body: GymInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    base = body.base_url.rstrip("/")
    parsed = urlparse(base)
    allowed_hosts = {host.strip().lower() for host in os.getenv("OPENGYM_ALLOWED_HOSTS", "opengym.qbav.online").split(",") if host.strip()}
    if parsed.scheme != "https" or parsed.hostname not in allowed_hosts or parsed.port not in (None, 443) or parsed.path:
        raise HTTPException(400, "Open Gym должен использовать HTTPS")
    try:
        response = httpx.get(base + "/api/token/me", headers={"Authorization": f"Bearer {body.token}"}, timeout=15)
        response.raise_for_status()
        profile = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(400, "Не удалось проверить токен Open Gym") from exc
    if profile.get("token", {}).get("scopes", {}).get("workouts") not in {"view", "apply"}:
        raise HTTPException(403, "Для токена Open Gym нужно разрешение чтения тренировок")
    cipher = _fernet().encrypt(body.token.encode()).decode()
    existing = db.get(GymConnection, user.id)
    if existing:
        existing.token_cipher, existing.base_url = cipher, base
    else:
        db.add(GymConnection(user_id=user.id, token_cipher=cipher, base_url=base))
    db.commit()
    return {"ok": True, "profile": profile.get("user", {}).get("name", "Open Gym")}


@app.get("/api/opengym/status")
def gym_status(user: User = Depends(current_user), db: Session = Depends(get_db)):
    connection = db.get(GymConnection, user.id)
    count = db.scalar(select(func.count(GymWorkout.id)).where(GymWorkout.user_id == user.id)) or 0
    return {"connected": bool(connection), "base_url": connection.base_url if connection else None, "workouts": count, "interval_hours": _sync_interval_hours(), "auto_sync": _auto_sync_enabled()}


@app.post("/api/opengym/sync")
def sync_gym(user: User = Depends(current_user), db: Session = Depends(get_db)):
    connection = db.get(GymConnection, user.id)
    if not connection:
        raise HTTPException(400, "Сначала подключите Open Gym")
    try:
        imported = _sync_gym_connection(db, connection)
    except (httpx.HTTPError, InvalidToken, ValueError) as exc:
        raise HTTPException(502, "Не удалось получить данные Open Gym") from exc
    db.commit()
    return {"ok": True, "workouts": imported}


def _sync_gym_connection(db: Session, connection: GymConnection) -> int:
    cipher = _fernet_optional()
    if cipher is None:
        raise ValueError("Интеграция не настроена на сервере")
    token = cipher.decrypt(connection.token_cipher.encode()).decode()
    response = httpx.get(connection.base_url + "/api/token/data", headers={"Authorization": f"Bearer {token}"}, timeout=30)
    response.raise_for_status()
    state = response.json().get("state") or {}
    overrides = exercise_overrides(state)
    aliases = exercise_aliases(state)
    routines = {item.get("id"): item.get("name") for item in state.get("routines", []) if isinstance(item, dict)}
    imported = 0
    for item in state.get("workouts", []):
        if not isinstance(item, dict) or not item.get("start"):
            continue
        try:
            start_ts = int(float(item["start"]) / 1000)
            end_ts = int(float(item.get("end") or item["start"]) / 1000)
        except (ValueError, TypeError, OverflowError):
            continue
        detail = dict(item)
        custom_meta = {
            str(c.get("id")): c
            for c in (state.get("customEx") or [])
            if isinstance(c, dict) and c.get("id")
        }
        for entry in detail.get("entries", []):
            if isinstance(entry, dict):
                raw_id = str(entry.get("id") or "")
                canonical_id = aliases.get(raw_id, raw_id)
                label, english = exercise_label(raw_id, canonical_id, overrides)
                entry["canonical_id"] = canonical_id
                entry["exercise_name"] = entry.get("name") or label
                if english:
                    entry["exercise_name_en"] = english
                cmeta = custom_meta.get(raw_id) or custom_meta.get(canonical_id)
                if cmeta:
                    for key in ("bp", "eq", "tg", "mg", "sm", "primaryMuscles", "secondaryMuscles", "muscleWeights", "muscleGroups"):
                        if key in cmeta and key not in entry:
                            entry[key] = cmeta[key]
        external_id = str(item.get("id") or f'{start_ts}:{item.get("name", "")}')[:120]
        name = str(item.get("name") or routines.get(item.get("routineId")) or "Тренировка Open Gym")[:120]
        values = {"user_id": connection.user_id, "external_id": external_id, "start_ts": start_ts, "end_ts": end_ts, "name": name, "detail": detail}
        stmt = insert(GymWorkout).values(**values).on_conflict_do_update(constraint="uq_gym_workouts_user_external_id", set_={k: v for k, v in values.items() if k != "user_id" and k != "external_id"})
        db.execute(stmt)
        imported += 1
    return imported


@app.delete("/api/opengym/connect")
def disconnect_gym(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.query(GymConnection).filter_by(user_id=user.id).delete()
    db.query(GymWorkout).filter_by(user_id=user.id).delete()
    db.commit()
    return {"ok": True}


XIAOMI_SYNC_LOCK = 915721


def _xiaomi_state(user_id: int):
    current = XIAOMI_LOGINS.get(user_id)
    if not current:
        return None
    if current["state"] == "waiting" and current["expires"] < time.monotonic():
        current["state"] = "error"
        current["error"] = "Срок действия ссылки истёк. Начните подключение заново."
    return {
        "state": current["state"],
        "login_url": current.get("login_url"),
        "error": current.get("error"),
    }


@app.get("/api/xiaomi/status")
def xiaomi_status(user: User = Depends(current_user), db: Session = Depends(get_db)):
    from . import xiaomi

    connection = db.get(XiaomiConnection, user.id)
    metrics = db.scalar(select(func.count(Metric.id)).where(Metric.user_id == user.id, Metric.source == "xiaomi")) or 0
    workouts = db.scalar(select(func.count(Workout.id)).where(Workout.user_id == user.id, Workout.source == "xiaomi")) or 0
    return {
        "connected": bool(connection),
        "region": connection.region if connection else None,
        "last_sync_at": connection.last_sync_at.isoformat() if connection and connection.last_sync_at else None,
        "last_error": connection.last_error if connection else None,
        "syncing": user.id in XIAOMI_SYNCING,
        "metrics": metrics,
        "workouts": workouts,
        "login": _xiaomi_state(user.id),
        "interval_hours": _sync_interval_hours(),
        "window_days": user.xiaomi_sync_days or xiaomi.REFRESH_DAYS,
        "auto_sync": _auto_sync_enabled(),
    }


@app.post("/api/xiaomi/login")
def xiaomi_login(user: User = Depends(current_user)):
    from . import xiaomi

    cipher = _fernet()
    current = _xiaomi_state(user.id)
    if current and current["state"] == "waiting":
        return current
    try:
        http, device_id, challenge = xiaomi.new_login()
    except Exception as exc:
        logging.exception("Xiaomi login request failed")
        raise HTTPException(502, "Не удалось получить ссылку для входа Xiaomi. Попробуйте позже.") from exc
    XIAOMI_LOGINS[user.id] = {
        "state": "waiting",
        "login_url": challenge.login_url,
        "expires": time.monotonic() + XIAOMI_LOGIN_TTL,
        "error": None,
    }
    threading.Thread(
        target=_xiaomi_login_worker,
        args=(user.id, http, device_id, challenge, cipher),
        name=f"ogd-xiaomi-login-{user.id}",
        daemon=True,
    ).start()
    return _xiaomi_state(user.id)


def _xiaomi_login_worker(user_id: int, http, device_id, challenge, cipher):
    from . import xiaomi

    try:
        session = xiaomi.wait_for_login(http, challenge, device_id)
        with SessionLocal() as db:
            tz = _user_tz(db.get(User, user_id))
        session = xiaomi.pick_region(session, http, tz=tz)
        payload = cipher.encrypt(xiaomi.session_to_json(session).encode()).decode()
        with SessionLocal() as db:
            connection = db.get(XiaomiConnection, user_id)
            if connection:
                connection.session_cipher = payload
                connection.region = session.region
                connection.last_error = None
            else:
                db.add(XiaomiConnection(user_id=user_id, session_cipher=payload, region=session.region))
            db.commit()
        current = XIAOMI_LOGINS.get(user_id) or {}
        current.update(state="connected", error=None)
        XIAOMI_LOGINS[user_id] = current
        XIAOMI_SYNCING.add(user_id)
        _run_xiaomi_sync(user_id)
    except Exception as exc:
        logging.exception("Xiaomi login failed for user %s", user_id)
        current = XIAOMI_LOGINS.get(user_id) or {"login_url": None, "expires": time.monotonic()}
        current.update(state="error", error=(str(exc) or "Не удалось подключить Mi Fitness")[:300])
        XIAOMI_LOGINS[user_id] = current
        XIAOMI_SYNCING.discard(user_id)


@app.put("/api/xiaomi/sync-days")
def set_xiaomi_sync_days(body: XiaomiSyncDaysChoice, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.xiaomi_sync_days = body.days
    db.commit()
    return {"window_days": user.xiaomi_sync_days}


@app.post("/api/xiaomi/sync", status_code=202)
def xiaomi_sync(user: User = Depends(current_user), db: Session = Depends(get_db)):
    connection = db.get(XiaomiConnection, user.id)
    if not connection:
        raise HTTPException(400, "Сначала подключите Mi Fitness")
    if user.id not in XIAOMI_SYNCING:
        XIAOMI_SYNCING.add(user.id)
        threading.Thread(target=_run_xiaomi_sync, args=(user.id,), name=f"ogd-xiaomi-sync-{user.id}", daemon=True).start()
    return {"ok": True, "syncing": True}


@app.delete("/api/xiaomi/connect")
def xiaomi_disconnect(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Metric).where(Metric.user_id == user.id, Metric.source == "xiaomi"))
    db.execute(delete(Workout).where(Workout.user_id == user.id, Workout.source == "xiaomi"))
    db.query(XiaomiConnection).filter_by(user_id=user.id).delete()
    db.commit()
    _refresh_metric_daily()
    XIAOMI_LOGINS.pop(user.id, None)
    XIAOMI_SYNCING.discard(user.id)
    return {"ok": True}


def _save_xiaomi(db: Session, user_id: int, collected, tz: ZoneInfo = TZ):
    from . import xiaomi

    if collected.start and collected.end:
        if collected.metric_keys:
            db.execute(delete(Metric).where(
                Metric.user_id == user_id,
                Metric.source == "xiaomi",
                Metric.local_date.between(collected.start, collected.end),
                Metric.key.in_(sorted(collected.metric_keys)),
            ))
        if collected.workouts_ok:
            start_ts = int(datetime.combine(collected.start, datetime.min.time(), tz).timestamp())
            end_ts = int(datetime.combine(collected.end + timedelta(days=1), datetime.min.time(), tz).timestamp())
            db.execute(delete(Workout).where(
                Workout.user_id == user_id,
                Workout.source == "xiaomi",
                Workout.start_ts.between(start_ts, end_ts),
            ))
    batch = []
    for row in collected.metrics:
        payload_hash = hashlib.sha256(json.dumps(
            {"source": "xiaomi", "key": row["key"], "ts": row["timestamp"], "value": row["value"]},
            sort_keys=True,
        ).encode()).hexdigest()
        batch.append({
            "user_id": user_id, "key": row["key"], "sample_ts": row["timestamp"],
            "local_date": row["date"], "value": row["value"], "payload_hash": payload_hash,
            "source": "xiaomi",
        })
        if len(batch) >= 2000:
            db.execute(insert(Metric).values(batch).on_conflict_do_nothing(constraint="uq_metrics_user_key_sample_ts_payload_hash"))
            batch.clear()
    if batch:
        db.execute(insert(Metric).values(batch).on_conflict_do_nothing(constraint="uq_metrics_user_key_sample_ts_payload_hash"))
    for row in collected.workouts:
        duplicate = db.scalar(select(Workout.id).where(
            Workout.user_id == user_id,
            Workout.source == "import",
            Workout.start_ts.between(row["start_ts"] - 300, row["start_ts"] + 300),
        ))
        if duplicate:
            continue
        values = {key: value for key, value in row.items() if key != "raw"}
        values.update(user_id=user_id, source_hash=xiaomi.workout_key(row), raw=row["raw"], source="xiaomi")
        db.execute(insert(Workout).values(**values).on_conflict_do_update(
            constraint="uq_workouts_user_source_hash",
            set_={key: value for key, value in values.items() if key not in ("user_id", "source_hash")},
        ))


def _run_xiaomi_sync(user_id: int):
    from . import xiaomi

    try:
        cipher = _fernet_optional()
        with SessionLocal() as db:
            connection = db.get(XiaomiConnection, user_id)
            if not connection or cipher is None:
                return
            try:
                session = xiaomi.session_from_json(cipher.decrypt(connection.session_cipher.encode()).decode())
            except Exception:
                connection.last_error = "Сессия Mi Fitness повреждена. Подключите аккаунт заново."
                db.commit()
                return
            sync_user = db.get(User, user_id)
            if connection.last_sync_at:
                days = (sync_user.xiaomi_sync_days if sync_user else None) or xiaomi.REFRESH_DAYS
            else:
                days = xiaomi.BACKFILL_DAYS
                has_import = db.scalar(select(Metric.id).where(Metric.user_id == user_id, Metric.source == "import").limit(1)) is not None
                if has_import:
                    days = xiaomi.INCREMENTAL_DAYS
            tz = _user_tz(sync_user)
            try:
                collected = xiaomi.collect(session, days=days, tz=tz)
                if not db.scalar(select(XiaomiConnection.user_id).where(XiaomiConnection.user_id == user_id)):
                    return
                _save_xiaomi(db, user_id, collected, tz)
                connection.session_cipher = cipher.encrypt(xiaomi.session_to_json(collected.session).encode()).decode()
                connection.region = collected.session.region
                connection.last_sync_at = datetime.now(timezone.utc)
                connection.last_error = None
                db.commit()
                _refresh_metric_daily()
            except Exception as exc:
                db.rollback()
                logging.exception("Xiaomi sync failed for user %s", user_id)
                message = (str(exc) or "Синхронизация не завершена")[:300]
                with SessionLocal() as fresh:
                    row = fresh.get(XiaomiConnection, user_id)
                    if row:
                        row.last_error = message
                        fresh.commit()
    finally:
        XIAOMI_SYNCING.discard(user_id)


def _sync_interval_hours() -> int:
    try:
        return max(1, min(168, int(os.getenv("SYNC_INTERVAL_HOURS", "24"))))
    except ValueError:
        return 24


def _sync_due_xiaomi():
    cutoff = datetime.now(timezone.utc) - timedelta(hours=_sync_interval_hours())
    with engine.connect() as conn:
        if not conn.scalar(text("SELECT pg_try_advisory_lock(:key)").bindparams(key=XIAOMI_SYNC_LOCK)):
            return
        try:
            with SessionLocal() as db:
                user_ids = db.scalars(select(XiaomiConnection.user_id).where(
                    XiaomiConnection.sync_enabled.is_(True),
                    or_(XiaomiConnection.last_sync_at.is_(None), XiaomiConnection.last_sync_at < cutoff),
                )).all()
            for user_id in user_ids:
                XIAOMI_SYNCING.add(user_id)
                _run_xiaomi_sync(user_id)
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(:key)").bindparams(key=XIAOMI_SYNC_LOCK))


def _sync_all_gym():
    with SessionLocal() as db:
        user_ids = db.scalars(select(GymConnection.user_id)).all()
    for user_id in user_ids:
        with SessionLocal() as db:
            connection = db.get(GymConnection, user_id)
            if not connection:
                continue
            try:
                _sync_gym_connection(db, connection)
                db.commit()
            except Exception:
                db.rollback()
                logging.exception("Open Gym sync failed for user %s", user_id)


def _auto_sync_enabled():
    return os.getenv("AUTO_SYNC", os.getenv("XIAOMI_AUTO_SYNC", "1")) != "0"


def _sync_scheduler():
    if not _auto_sync_enabled():
        return
    last_gym = 0.0
    while True:
        try:
            _sync_due_xiaomi()
            now = time.monotonic()
            if now - last_gym >= _sync_interval_hours() * 3600:
                _sync_all_gym()
                last_gym = now
        except Exception:
            logging.exception("Sync scheduler cycle failed")
        time.sleep(600)


def _comparison_training(db: Session, user_id: int, start_ts: int, end_ts: int, merge_minutes: int, tz: ZoneInfo = TZ):
    rows = db.scalars(select(Workout).where(Workout.user_id == user_id, Workout.start_ts >= start_ts, Workout.start_ts < end_ts)).all()
    gym_rows = db.scalars(select(GymWorkout).where(GymWorkout.user_id == user_id, GymWorkout.start_ts >= start_ts, GymWorkout.start_ts < end_ts)).all()
    pairs = pair_workouts(rows, gym_rows, window_seconds(merge_minutes))
    count = len(gym_rows) + sum(1 for row in rows if row.id not in pairs)
    days = {datetime.fromtimestamp(stamp, tz).date().isoformat() for stamp in (row.start_ts for row in rows)}
    days.update(datetime.fromtimestamp(gym.start_ts, tz).date().isoformat() for gym in gym_rows)
    return count, days


@app.get("/api/compare")
def compare(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.share_comparison:
        return {"people": [], "needs_consent": True}
    shared = db.scalars(select(User).where(User.share_comparison.is_(True)).order_by(User.username)).all()
    anchor = db.scalar(select(func.max(Metric.local_date)).where(Metric.user_id == user.id)) or date.today()
    start = anchor - timedelta(days=29)
    tz = _user_tz(user)
    start_ts = int(datetime.combine(start, datetime.min.time(), tz).timestamp())
    end_ts = int(datetime.combine(anchor + timedelta(days=1), datetime.min.time(), tz).timestamp())
    shared_ids = [person.id for person in shared]
    metrics_by_user = {}
    workouts_by_user = {}
    gyms_by_user = {}
    if shared_ids:
        metric_rows = db.execute(
            select(
                metric_daily.c.user_id, metric_daily.c.key, metric_daily.c.source,
                func.sum(metric_daily.c.total), func.sum(metric_daily.c.avg_value * metric_daily.c.cnt), func.sum(metric_daily.c.cnt),
            )
            .where(
                metric_daily.c.user_id.in_(shared_ids),
                metric_daily.c.local_date >= start,
                metric_daily.c.local_date <= anchor,
            )
            .group_by(metric_daily.c.user_id, metric_daily.c.key, metric_daily.c.source)
        ).all()
        for uid, key, source, total, avg_sum, cnt in metric_rows:
            picked = metrics_by_user.setdefault(uid, {})
            if key not in picked or source == "import":
                if key in {"steps", "calories"}:
                    picked[key] = float(total or 0)
                else:
                    picked[key] = float(avg_sum or 0) / max(1.0, float(cnt or 0))
        for row in db.scalars(select(Workout).where(
            Workout.user_id.in_(shared_ids), Workout.start_ts >= start_ts, Workout.start_ts < end_ts,
        )).all():
            workouts_by_user.setdefault(row.user_id, []).append(row)
        for row in db.scalars(select(GymWorkout).where(
            GymWorkout.user_id.in_(shared_ids), GymWorkout.start_ts >= start_ts, GymWorkout.start_ts < end_ts,
        )).all():
            gyms_by_user.setdefault(row.user_id, []).append(row)

    def training_summary(person):
        rows = workouts_by_user.get(person.id, [])
        gym_rows = gyms_by_user.get(person.id, [])
        person_tz = _user_tz(person)
        pairs = pair_workouts(rows, gym_rows, window_seconds(person.merge_window_minutes))
        count = len(gym_rows) + sum(1 for row in rows if row.id not in pairs)
        days = {datetime.fromtimestamp(stamp, person_tz).date().isoformat() for stamp in (row.start_ts for row in rows)}
        days.update(datetime.fromtimestamp(gym.start_ts, person_tz).date().isoformat() for gym in gym_rows)
        return count, days

    _, own_days = training_summary(user)
    result = []
    for person in shared:
        picked = metrics_by_user.get(person.id, {})
        stats = {key: round(picked[key]) for key in ("steps", "calories", "heart_rate", "sleep_minutes") if key in picked}
        workout_count, workout_days = training_summary(person)
        result.append({"username": person.username, "is_me": person.id == user.id, "last_30_days": stats, "workouts": workout_count, "common_workout_days": len(workout_days & own_days)})
    return {"people": result, "needs_consent": False, "period_start": start.isoformat(), "period_end": anchor.isoformat()}


@app.get("/{path:path}")
def static(path: str, request: Request):
    if path.startswith("api/"):
        raise HTTPException(404, "Not found")
    candidate = (BASE / "static" / path).resolve()
    static_root = (BASE / "static").resolve()
    versioned = bool(request.query_params.get("v"))
    if candidate.parent == static_root and candidate.is_file():
        cache = "public, max-age=31536000, immutable" if versioned else "no-cache"
        return FileResponse(candidate, headers={"Cache-Control": cache})
    return FileResponse(static_root / "index.html", headers={"Cache-Control": "no-cache"})
