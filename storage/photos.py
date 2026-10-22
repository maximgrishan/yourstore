import hashlib
import json
import logging
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from bot.config import ROOT, settings
from storage import limits
from tryon.cache import purge

logger = logging.getLogger(__name__)

_LOCK = threading.Lock()
_USERS = ROOT / "data" / "users.json"
_PHOTOS = ROOT / "data" / "photos"
PHOTOS_DIR = _PHOTOS
_RESULTS = ROOT / "data" / "results"


def has_consent(user_id: int) -> bool:
    return bool(_user(user_id).get("consent_at"))


def set_consent(user_id: int) -> None:
    def change(record: dict) -> None:
        record["consent_at"] = datetime.now(timezone.utc).isoformat()

    _update(user_id, change)


def active_photo(user_id: int) -> Path | None:
    record = _user(user_id)
    expires = record.get("photo_expires")
    relative = record.get("photo_path")
    if not expires or not relative:
        return None
    try:
        moment = datetime.fromisoformat(expires)
    except ValueError:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    path = _safe_photo(relative)
    if moment <= datetime.now(timezone.utc) or path is None or not path.is_file():
        clear_photo(user_id)
        return None
    return path


def save_photo(user_id: int, source: Path) -> Path:
    _PHOTOS.mkdir(parents=True, exist_ok=True)
    dest = _PHOTOS / f"{user_id}.jpg"
    if source.resolve() != dest.resolve():
        dest.write_bytes(source.read_bytes())
        source.unlink(missing_ok=True)
    digest = hashlib.sha256(dest.read_bytes()).hexdigest()
    expires = datetime.now(timezone.utc) + timedelta(hours=settings.photo_ttl_hours)

    def change(record: dict) -> None:
        record["photo_path"] = dest.relative_to(ROOT).as_posix()
        record["photo_sha"] = digest
        record["photo_expires"] = expires.isoformat()

    _update(user_id, change)
    return dest


def clear_photo(user_id: int) -> None:
    record = _user(user_id)
    path = _safe_photo(record.get("photo_path") or "")

    def change(current: dict) -> None:
        current["photo_path"] = None
        current["photo_sha"] = None
        current["photo_expires"] = None

    _update(user_id, change)
    if path is not None:
        path.unlink(missing_ok=True)


def save_result(tryon_id: str, user_id: int, garment_id: str, size: str, image: Path) -> Path:
    if not _safe_tryon_id(tryon_id):
        raise ValueError(tryon_id)
    _RESULTS.mkdir(parents=True, exist_ok=True)
    dest = _RESULTS / f"{tryon_id}.jpg"
    dest.write_bytes(image.read_bytes())
    meta = {
        "tryon_id": tryon_id,
        "user_id": user_id,
        "garment_id": garment_id,
        "size": size,
        "created": datetime.now(timezone.utc).isoformat(),
    }
    (_RESULTS / f"{tryon_id}.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return dest


def load_result(tryon_id: str) -> dict | None:
    if not _safe_tryon_id(tryon_id):
        return None
    path = _RESULTS / f"{tryon_id}.json"
    image = _RESULTS / f"{tryon_id}.jpg"
    if not path.is_file() or not image.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict):
        return None
    data["image"] = image
    return data


def cleanup_expired() -> None:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=settings.photo_ttl_hours)
    with _LOCK:
        users = _read_users()
        for record in users.values():
            expires = record.get("photo_expires")
            if not expires:
                continue
            try:
                moment = datetime.fromisoformat(expires)
            except ValueError:
                moment = cutoff
            if moment.tzinfo is None:
                moment = moment.replace(tzinfo=timezone.utc)
            if moment <= datetime.now(timezone.utc):
                path = _safe_photo(record.get("photo_path") or "")
                if path is not None:
                    path.unlink(missing_ok=True)
                record["photo_path"] = None
                record["photo_sha"] = None
                record["photo_expires"] = None
        _write_users(users)
    _purge_incoming()
    _purge_results(cutoff)
    purge(settings.photo_ttl_hours)
    limits.prune()


def _purge_incoming() -> None:
    if not _PHOTOS.exists():
        return
    cutoff = datetime.now(timezone.utc).timestamp() - 3600
    for path in _PHOTOS.glob("incoming-*"):
        if path.stat().st_mtime < cutoff:
            path.unlink(missing_ok=True)


def _purge_results(cutoff: datetime) -> None:
    if not _RESULTS.exists():
        return
    for image in _RESULTS.glob("*.jpg"):
        meta_path = image.with_suffix(".json")
        created = datetime.fromtimestamp(image.stat().st_mtime, timezone.utc)
        if meta_path.is_file():
            try:
                meta = json.loads(meta_path.read_text(encoding="utf-8"))
                created = datetime.fromisoformat(meta["created"])
                if created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
            except (OSError, json.JSONDecodeError, KeyError, ValueError):
                pass
        if created <= cutoff:
            image.unlink(missing_ok=True)
            meta_path.unlink(missing_ok=True)


def _user(user_id: int) -> dict:
    with _LOCK:
        return dict(_read_users().get(str(user_id), {}))


def _update(user_id: int, change) -> None:
    with _LOCK:
        users = _read_users()
        record = users.setdefault(str(user_id), {})
        change(record)
        _write_users(users)


def _read_users() -> dict:
    if not _USERS.exists():
        return {}
    try:
        data = json.loads(_USERS.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def _write_users(data: dict) -> None:
    _USERS.parent.mkdir(parents=True, exist_ok=True)
    tmp = _USERS.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(_USERS)


def _safe_photo(relative: str) -> Path | None:
    if not relative:
        return None
    path = (ROOT / relative).resolve()
    if not path.is_relative_to(_PHOTOS.resolve()):
        return None
    return path


def _safe_tryon_id(tryon_id: str) -> bool:
    return len(tryon_id) == 32 and all(char in "0123456789abcdef" for char in tryon_id)
