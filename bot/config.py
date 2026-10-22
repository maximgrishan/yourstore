import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")


def _int_env(name: str, default: int) -> int:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    return int(raw)


def _optional_int(name: str) -> int | None:
    raw = os.getenv(name, "").strip()
    if not raw:
        return None
    return int(raw)


def _float_env(name: str, default: float) -> float:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    return float(raw)


@dataclass(frozen=True)
class Settings:
    bot_token: str
    replicate_token: str
    manager_chat_id: int | None
    owner_chat_id: int | None
    daily_limit: int
    photo_ttl_hours: int
    tryon_timeout_sec: int
    usd_per_run: float


settings = Settings(
    bot_token=os.getenv("BOT_TOKEN", "").strip(),
    replicate_token=os.getenv("REPLICATE_API_TOKEN", "").strip(),
    manager_chat_id=_optional_int("MANAGER_CHAT_ID"),
    owner_chat_id=_optional_int("OWNER_CHAT_ID"),
    daily_limit=_int_env("TRYON_DAILY_LIMIT", 5),
    photo_ttl_hours=_int_env("PHOTO_TTL_HOURS", 24),
    tryon_timeout_sec=_int_env("TRYON_TIMEOUT_SEC", 55),
    usd_per_run=_float_env("USD_PER_RUN", 0.015),
)


def ensure_dirs() -> None:
    for folder in (
        "data/garments",
        "data/photos",
        "data/results",
        "data/cache",
        "tryon/models",
    ):
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
