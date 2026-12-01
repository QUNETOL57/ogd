import hashlib
import hmac
import json
import logging
import os
import secrets
import tempfile
import time
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint, create_engine, func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import DeclarativeBase, Session, mapped_column, sessionmaker

from .importer import archive_digest, exercise_aliases, exercise_label, exercise_overrides, iter_health_zip
from .merging import DEFAULT_WINDOW_MINUTES, MAX_WINDOW_MINUTES, MIN_WINDOW_MINUTES, pair_workouts, window_seconds
from .series import SERIES_KEYS, aggregate_workout_series, hr_summary

BASE = Path(__file__).parent
TZ = ZoneInfo("Europe/Moscow")
INVITE_DAYS = 7
DB_URL = os.environ["DATABASE_URL"]
engine = create_engine(DB_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)
app = FastAPI(title="ogd — openGym dashboard", docs_url=None, redoc_url=None)
AUTH_ATTEMPTS = {}


class BaseModelDB(DeclarativeBase):
    pass


class User(BaseModelDB):
    __tablename__ = "users"
    id = mapped_column(Integer, primary_key=True)
    username = mapped_column(String(40), unique=True, nullable=False)
    password_hash = mapped_column(String(180), nullable=False)
    is_admin = mapped_column(Boolean, default=False, nullable=False)
    share_comparison = mapped_column(Boolean, default=False, nullable=False)
    merge_window_minutes = mapped_column(Integer, default=DEFAULT_WINDOW_MINUTES, server_default=str(DEFAULT_WINDOW_MINUTES), nullable=False)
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


class GymInput(BaseModel):
    base_url: str = "https://opengym.qbav.online"
    token: str = Field(min_length=20, max_length=3000, pattern=r"^ogt_[A-Za-z0-9_-]+$")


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
        conn.execute(text("ALTER TABLE imports DROP CONSTRAINT IF EXISTS imports_user_id_digest_key"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_imports_user_digest ON imports (user_id, digest)"))
        conn.execute(text("UPDATE imports SET status = 'done' WHERE status IS NULL"))
        conn.execute(text("UPDATE imports SET status = 'error', error_message = COALESCE(error_message, 'Импорт прерван. Повторите загрузку.'), finished_at = COALESCE(finished_at, now()) WHERE status = 'processing'"))
    bootstrap = os.getenv("BOOTSTRAP_INVITE", "").strip()
    if bootstrap:
        with SessionLocal() as db:
            if not db.scalar(select(Invite.id).where(Invite.code_hash == _invite_hash(bootstrap))):
                db.add(Invite(code_hash=_invite_hash(bootstrap), expires_at=datetime.now(timezone.utc) + timedelta(days=INVITE_DAYS)))
                db.commit()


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
    return {"id": user.id, "username": user.username, "is_admin": user.is_admin, "share_comparison": user.share_comparison, "merge_window_minutes": user.merge_window_minutes, "last_date": latest.isoformat() if latest else None}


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
        stats = {"seen": 0}
        with open(path, "rb") as archive:
            for kind, item in iter_health_zip(archive, password, since_ts=since_ts, stats=stats):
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
    query = select(Metric.local_date, Metric.key, func.sum(Metric.value), func.avg(Metric.value), func.min(Metric.value), func.max(Metric.value)).where(Metric.user_id == user.id)
    if start:
        query = query.where(Metric.local_date >= start)
    rows = db.execute(query.group_by(Metric.local_date, Metric.key).order_by(Metric.local_date)).all()
    daily = {}
    for day, key, total, avg, low, high in rows:
        row = daily.setdefault(day.isoformat(), {"date": day.isoformat()})
        if key in {"steps", "calories", "intensity"}:
            row[key] = round(float(total))
        elif key == "heart_rate":
            row.update(hr_avg=round(float(avg)), hr_min=round(float(low)), hr_max=round(float(high)))
        elif key == "stress": row["stress_avg"] = round(float(avg))
        elif key == "spo2": row["spo2_avg"] = round(float(avg), 1)
        elif key == "sleep_minutes": row["sleep_min"] = round(float(total))
        elif key in {"sleep_deep", "sleep_light", "sleep_rem"}: row[key] = round(float(total))
        elif key in {"sleep_bedtime", "sleep_waketime"}: row[key] = round(float(avg), 2)
        elif key == "rhr": row["rhr"] = round(float(avg))
        elif key == "weight": row["weight"] = round(float(avg), 1)
    last = max(daily) if daily else None
    return {"daily": list(daily.values()), "last_date": last, "timezone": "Europe/Moscow"}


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


def _gym_payload(gym):
    return {"id": f"gym:{gym.id}", "name": gym.name, "kind": "opengym", "source": "opengym", "start_ts": gym.start_ts, "end_ts": gym.end_ts, "duration_s": max(0, gym.end_ts - gym.start_ts), "calories": None, "distance_m": None, "avg_hr": None, "min_hr": None, "max_hr": None, "swolf": None, "zones": None, "load": None, "vit": None, "gym": {"id": gym.id, "name": gym.name, "start_ts": gym.start_ts, "end_ts": gym.end_ts, "detail": gym.detail}, "merged": False, "mi_count": 0}


def _workout_payload(workouts_or_one, gym=None):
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
            "gym": {"id": gym.id, "name": gym.name, "start_ts": gym.start_ts, "end_ts": gym.end_ts, "detail": gym.detail},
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
        result.append(_workout_payload(items, gym_by_id[gid]))
    result.extend(_gym_payload(gym) for gym in gym_rows if gym.id not in grouped)
    result.sort(key=lambda w: w["start_ts"], reverse=True)
    return {"workouts": result[:1000]}


def _workout_series(db: Session, user_id: int, start_ts: int, end_ts: int):
    if not start_ts or not end_ts or end_ts < start_ts:
        return {}
    capped_end = min(end_ts, start_ts + 12 * 3600)
    start_date = datetime.fromtimestamp(start_ts, TZ).date()
    end_date = datetime.fromtimestamp(capped_end, TZ).date()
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
    series = _workout_series(db, user.id, payload["start_ts"], end_ts)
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
    series = _workout_series(db, user.id, row.start_ts, row.end_ts)
    avg_hr, min_hr, max_hr = hr_summary(series)
    return {
        "id": f"gym:{row.id}",
        "name": row.name,
        "kind": "opengym",
        "source": "opengym",
        "merged": False,
        "start_ts": row.start_ts,
        "end_ts": row.end_ts,
        "duration_s": max(0, row.end_ts - row.start_ts),
        "avg_hr": avg_hr,
        "min_hr": min_hr,
        "max_hr": max_hr,
        "series": series,
        "gym": {"id": row.id, "name": row.name, "start_ts": row.start_ts, "end_ts": row.end_ts, "detail": row.detail},
    }


def _fernet():
    key = os.getenv("FERNET_KEY", "")
    if not key:
        raise HTTPException(503, "Интеграция Open Gym не настроена на сервере")
    try:
        return Fernet(key.encode())
    except (ValueError, TypeError) as exc:
        raise HTTPException(503, "Некорректный FERNET_KEY на сервере") from exc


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
    return {"connected": bool(connection), "base_url": connection.base_url if connection else None, "workouts": count}


@app.post("/api/opengym/sync")
def sync_gym(user: User = Depends(current_user), db: Session = Depends(get_db)):
    connection = db.get(GymConnection, user.id)
    if not connection:
        raise HTTPException(400, "Сначала подключите Open Gym")
    try:
        token = _fernet().decrypt(connection.token_cipher.encode()).decode()
        response = httpx.get(connection.base_url + "/api/token/data", headers={"Authorization": f"Bearer {token}"}, timeout=30)
        response.raise_for_status()
        state = response.json().get("state") or {}
    except (httpx.HTTPError, InvalidToken, ValueError) as exc:
        raise HTTPException(502, "Не удалось получить данные Open Gym") from exc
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
        for entry in detail.get("entries", []):
            if isinstance(entry, dict):
                raw_id = str(entry.get("id") or "")
                canonical_id = aliases.get(raw_id, raw_id)
                label, english = exercise_label(raw_id, canonical_id, overrides)
                entry["exercise_name"] = entry.get("name") or label
                if english:
                    entry["exercise_name_en"] = english
        external_id = str(item.get("id") or f'{start_ts}:{item.get("name", "")}')[:120]
        name = str(item.get("name") or routines.get(item.get("routineId")) or "Тренировка Open Gym")[:120]
        values = {"user_id": user.id, "external_id": external_id, "start_ts": start_ts, "end_ts": end_ts, "name": name, "detail": detail}
        stmt = insert(GymWorkout).values(**values).on_conflict_do_update(constraint="uq_gym_workouts_user_external_id", set_={k: v for k, v in values.items() if k != "user_id" and k != "external_id"})
        db.execute(stmt)
        imported += 1
    db.commit()
    return {"ok": True, "workouts": imported}


@app.delete("/api/opengym/connect")
def disconnect_gym(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.query(GymConnection).filter_by(user_id=user.id).delete()
    db.query(GymWorkout).filter_by(user_id=user.id).delete()
    db.commit()
    return {"ok": True}


def _comparison_training(db: Session, user_id: int, start_ts: int, end_ts: int, merge_minutes: int):
    rows = db.scalars(select(Workout).where(Workout.user_id == user_id, Workout.start_ts >= start_ts, Workout.start_ts < end_ts)).all()
    gym_rows = db.scalars(select(GymWorkout).where(GymWorkout.user_id == user_id, GymWorkout.start_ts >= start_ts, GymWorkout.start_ts < end_ts)).all()
    pairs = pair_workouts(rows, gym_rows, window_seconds(merge_minutes))
    count = len(gym_rows) + sum(1 for row in rows if row.id not in pairs)
    days = {datetime.fromtimestamp(stamp, TZ).date().isoformat() for stamp in (row.start_ts for row in rows)}
    days.update(datetime.fromtimestamp(gym.start_ts, TZ).date().isoformat() for gym in gym_rows)
    return count, days


@app.get("/api/compare")
def compare(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.share_comparison:
        return {"people": [], "needs_consent": True}
    shared = db.scalars(select(User).where(User.share_comparison.is_(True)).order_by(User.username)).all()
    anchor = db.scalar(select(func.max(Metric.local_date)).where(Metric.user_id == user.id)) or date.today()
    start = anchor - timedelta(days=29)
    start_ts = int(datetime.combine(start, datetime.min.time(), TZ).timestamp())
    end_ts = int(datetime.combine(anchor + timedelta(days=1), datetime.min.time(), TZ).timestamp())
    _, own_days = _comparison_training(db, user.id, start_ts, end_ts, user.merge_window_minutes)
    result = []
    for person in shared:
        metrics = db.execute(select(Metric.key, func.sum(Metric.value), func.avg(Metric.value)).where(Metric.user_id == person.id, Metric.local_date >= start, Metric.local_date <= anchor).group_by(Metric.key)).all()
        stats = {key: round(float(total if key in {"steps", "calories"} else avg)) for key, total, avg in metrics if key in {"steps", "calories", "heart_rate", "sleep_minutes"}}
        workout_count, workout_days = _comparison_training(db, person.id, start_ts, end_ts, person.merge_window_minutes)
        result.append({"username": person.username, "is_me": person.id == user.id, "last_30_days": stats, "workouts": workout_count, "common_workout_days": len(workout_days & own_days)})
    return {"people": result, "needs_consent": False, "period_start": start.isoformat(), "period_end": anchor.isoformat()}


@app.get("/{path:path}")
def static(path: str):
    if path.startswith("api/"):
        raise HTTPException(404, "Not found")
    candidate = (BASE / "static" / path).resolve()
    static_root = (BASE / "static").resolve()
    if candidate.parent == static_root and candidate.is_file():
        return FileResponse(candidate, headers={"Cache-Control": "no-cache"})
    return FileResponse(static_root / "index.html", headers={"Cache-Control": "no-cache"})
