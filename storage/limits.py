import json
import threading
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from bot.config import ROOT, settings

_LOCK = threading.Lock()
_PATH = ROOT / "data" / "limits.json"
_TZ = ZoneInfo("Europe/Moscow")


def is_allowed(user_id: int, now: datetime | None = None, limit: int | None = None) -> bool:
    cap = settings.daily_limit if limit is None else limit
    return count(user_id, now) < cap


def count(user_id: int, now: datetime | None = None) -> int:
    day = _day(now)
    with _LOCK:
        data = _read()
    return int(data.get(str(user_id), {}).get(day, 0))


def increment(user_id: int, now: datetime | None = None) -> None:
    day = _day(now)
    key = str(user_id)
    with _LOCK:
        data = _read()
        bucket = data.setdefault(key, {})
        bucket[day] = int(bucket.get(day, 0)) + 1
        _write(data)


def prune(keep_days: int = 2) -> None:
    oldest = (_now().date() - timedelta(days=keep_days)).isoformat()
    with _LOCK:
        data = _read()
        changed = False
        for key, bucket in list(data.items()):
            if not isinstance(bucket, dict):
                del data[key]
                changed = True
                continue
            for day in list(bucket):
                if day < oldest:
                    del bucket[day]
                    changed = True
            if not bucket:
                del data[key]
                changed = True
        if changed:
            _write(data)


def _day(now: datetime | None) -> str:
    return _now(now).date().isoformat()


def _now(now: datetime | None = None) -> datetime:
    current = now or datetime.now(_TZ)
    if current.tzinfo is None:
        current = current.replace(tzinfo=_TZ)
    return current.astimezone(_TZ)


def _read() -> dict:
    if not _PATH.exists():
        return {}
    try:
        data = json.loads(_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def _write(data: dict) -> None:
    _PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = _PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(_PATH)
