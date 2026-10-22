import json
import threading
from datetime import datetime, timezone

from bot.config import ROOT

_LOCK = threading.Lock()
_PATH = ROOT / "data" / "analytics.jsonl"


def append_event(**fields) -> None:
    event = {"ts": datetime.now(timezone.utc).isoformat(), **fields}
    _PATH.parent.mkdir(parents=True, exist_ok=True)
    line = json.dumps(event, ensure_ascii=False) + "\n"
    with _LOCK:
        with _PATH.open("a", encoding="utf-8") as handle:
            handle.write(line)


def read_events() -> list[dict]:
    if not _PATH.exists():
        return []
    events: list[dict] = []
    with _LOCK:
        text = _PATH.read_text(encoding="utf-8")
    for line in text.splitlines():
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(item, dict):
            events.append(item)
    return events


def has_order(tryon_id: str) -> bool:
    for event in read_events():
        if event.get("type") == "order" and event.get("tryon_id") == tryon_id:
            return True
    return False
