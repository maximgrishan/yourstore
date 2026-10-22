import logging
from collections import Counter
from datetime import datetime, timedelta, timezone
from html import escape

from analytics.log import read_events
from bot.config import settings
from bot.texts import REPORT_EMPTY
from catalog.store import titles

logger = logging.getLogger(__name__)


def build_report(events: list[dict], names: dict[str, str], now: datetime) -> str:
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    start = now - timedelta(days=7)
    window: list[tuple[datetime, dict]] = []
    history: list[tuple[datetime, dict]] = []
    for event in events:
        moment = _time(event.get("ts"))
        if moment is None:
            continue
        if event.get("type") == "tryon":
            history.append((moment, event))
        if start <= moment <= now:
            window.append((moment, event))
    tryons = [(moment, event) for moment, event in window if event.get("type") == "tryon"]
    if not tryons:
        return REPORT_EMPTY
    orders = [(moment, event) for moment, event in window if event.get("type") == "order"]
    matched = 0
    for moment, order in orders:
        user_id = _norm(order.get("user_id"))
        garment_id = order.get("garment_id")
        if any(
            earlier <= moment
            and _norm(event.get("user_id")) == user_id
            and event.get("garment_id") == garment_id
            for earlier, event in history
        ):
            matched += 1
    counts = Counter(event.get("garment_id") for _, event in tryons)
    lines = []
    for index, (garment_id, total) in enumerate(counts.most_common(5), start=1):
        title = escape(names.get(garment_id, str(garment_id)))
        lines.append(f"{index}. {title} — {total}")
    paid = [event for _, event in tryons if not event.get("cache_hit")]
    if paid:
        average = sum(float(event.get("cost_usd") or 0) for event in paid) / len(paid)
        cost_line = f"Средняя стоимость новой генерации: ${average:.4f}"
    else:
        cost_line = "Средняя стоимость новой генерации: нет новых генераций"
    return (
        "Отчёт за 7 дней\n\n"
        f"Примерок: {len(tryons)}\n"
        "Топ вещей:\n"
        + "\n".join(lines)
        + f"\nЗаказов после примерки: {matched}\n"
        + cost_line
    )


async def send_weekly_report(bot) -> None:
    if not settings.owner_chat_id:
        logger.warning("OWNER_CHAT_ID пуст, отчёт не отправлен")
        return
    try:
        text = build_report(read_events(), titles(), datetime.now(timezone.utc))
        await bot.send_message(settings.owner_chat_id, text)
    except Exception:
        logger.exception("weekly report failed")


def _time(value) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment


def _norm(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return value
