from dataclasses import dataclass
from pathlib import Path

from bot.config import ROOT


class CatalogError(Exception):
    pass


@dataclass(frozen=True)
class Item:
    id: str
    title: str
    gender: str
    category: str
    price: int
    sizes: tuple[str, ...]
    in_stock: bool
    tryon: bool
    showcase: Path
    garment: Path
    source: str


_ITEMS: list[Item] | None = None
_FIELDS = (
    "id",
    "title",
    "gender",
    "category",
    "price",
    "sizes",
    "in_stock",
    "tryon",
    "showcase",
    "garment",
    "source",
)
_CATEGORIES = {"top", "bottom", "dress", "outerwear"}
_GENDERS = {"men", "women", "unisex"}


def load_catalog() -> list[Item]:
    global _ITEMS
    if _ITEMS is not None:
        return _ITEMS
    path = ROOT / "data" / "catalog.json"
    if not path.exists():
        raise CatalogError(f"Нет файла каталога: {path}")
    import json

    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list) or not raw:
        raise CatalogError("Каталог должен быть непустым списком")
    items: list[Item] = []
    seen: set[str] = set()
    for entry in raw:
        missing = [name for name in _FIELDS if name not in entry]
        if missing:
            raise CatalogError(f"У вещи нет полей: {', '.join(missing)}")
        item_id = str(entry["id"])
        if item_id in seen:
            raise CatalogError(f"Повторяется id: {item_id}")
        seen.add(item_id)
        gender = str(entry["gender"])
        if gender not in _GENDERS:
            raise CatalogError(f"Неизвестный gender у {item_id}: {gender}")
        category = str(entry["category"])
        if category not in _CATEGORIES:
            raise CatalogError(f"Неизвестная категория у {item_id}: {category}")
        sizes = tuple(str(size) for size in entry["sizes"])
        if not sizes:
            raise CatalogError(f"У {item_id} нет размеров")
        showcase = _existing(entry["showcase"], item_id)
        garment = _existing(entry["garment"], item_id)
        items.append(
            Item(
                id=item_id,
                title=str(entry["title"]),
                gender=gender,
                category=category,
                price=int(entry["price"]),
                sizes=sizes,
                in_stock=bool(entry["in_stock"]),
                tryon=bool(entry["tryon"]),
                showcase=showcase,
                garment=garment,
                source=str(entry["source"]),
            )
        )
    _ITEMS = items
    return items


def tryon_tops() -> list[Item]:
    return [item for item in load_catalog() if item.tryon and item.in_stock]


def tryon_for_gender(gender: str) -> list[Item]:
    if gender not in {"men", "women"}:
        return []
    return [
        item
        for item in tryon_tops()
        if item.gender == gender or item.gender == "unisex"
    ]


def get_item(item_id: str) -> Item | None:
    for item in load_catalog():
        if item.id == item_id:
            return item
    return None


def titles() -> dict[str, str]:
    return {item.id: item.title for item in load_catalog()}


def _existing(relative: str, item_id: str) -> Path:
    path = (ROOT / relative).resolve()
    root = ROOT.resolve()
    if not path.is_relative_to(root):
        raise CatalogError(f"Плохой путь у {item_id}")
    if not path.is_file():
        raise CatalogError(f"Нет фото {relative} для {item_id}")
    return path
