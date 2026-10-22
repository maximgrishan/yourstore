import hashlib
import json
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from bot.config import ROOT, settings

_LOCK = threading.Lock()
_CACHE = ROOT / "data" / "cache"
_INDEX = _CACHE / "index.json"


def make_key(person_image: Path, garment_id: str) -> str:
    digest = hashlib.sha256(person_image.read_bytes()).hexdigest()
    return f"{digest}:{garment_id}"


def lookup(person_image: Path, garment_id: str) -> Path | None:
    return _path_for(make_key(person_image, garment_id))


def put(person_image: Path, garment_id: str, data: bytes) -> Path:
    key = make_key(person_image, garment_id)
    _CACHE.mkdir(parents=True, exist_ok=True)
    name = hashlib.sha256(key.encode()).hexdigest() + ".jpg"
    path = _CACHE / name
    path.write_bytes(data)
    with _LOCK:
        index = _read()
        index[key] = {
            "path": path.relative_to(ROOT).as_posix(),
            "created": datetime.now(timezone.utc).isoformat(),
        }
        _write(index)
    return path


def purge(ttl_hours: int | None = None) -> None:
    hours = settings.photo_ttl_hours if ttl_hours is None else ttl_hours
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    with _LOCK:
        index = _read()
        changed = False
        for key, record in list(index.items()):
            created = _created(record)
            if created <= cutoff:
                _unlink(record.get("path", ""))
                del index[key]
                changed = True
        if changed:
            _write(index)


def _path_for(key: str) -> Path | None:
    with _LOCK:
        record = _read().get(key)
    if not record:
        return None
    path = _safe(record.get("path", ""))
    if path is None or not path.is_file():
        return None
    return path


def _safe(relative: str) -> Path | None:
    if not relative:
        return None
    path = (ROOT / relative).resolve()
    if not path.is_relative_to(_CACHE.resolve()):
        return None
    return path


def _unlink(relative: str) -> None:
    path = _safe(relative)
    if path is not None:
        path.unlink(missing_ok=True)


def _created(record: dict) -> datetime:
    try:
        value = datetime.fromisoformat(record["created"])
    except (KeyError, TypeError, ValueError):
        return datetime.now(timezone.utc) - timedelta(days=365)
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value


def _read() -> dict:
    if not _INDEX.exists():
        return {}
    try:
        data = json.loads(_INDEX.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def _write(data: dict) -> None:
    _CACHE.mkdir(parents=True, exist_ok=True)
    tmp = _INDEX.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(_INDEX)
