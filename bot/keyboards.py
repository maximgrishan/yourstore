from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
)

from catalog.store import Item

CATALOG_BUTTON = "Каталог"


def consent_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="Согласен", callback_data="consent")]]
    )


def menu_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text=CATALOG_BUTTON)]],
        resize_keyboard=True,
        is_persistent=True,
    )


def gender_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="Мужская", callback_data="gender:men"),
                InlineKeyboardButton(text="Женская", callback_data="gender:women"),
            ]
        ]
    )


def sizes_kb(item: Item) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text=size, callback_data=f"size:{item.id}:{size}")
                for size in item.sizes
            ]
        ]
    )


def photo_choice_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Примерить на это фото", callback_data="reuse")],
            [InlineKeyboardButton(text="Загрузить новое", callback_data="newphoto")],
        ]
    )


def result_kb(tryon_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Другая вещь", callback_data="again")],
            [InlineKeyboardButton(text="Скачать", callback_data=f"down:{tryon_id}")],
            [InlineKeyboardButton(text="Заказать", callback_data=f"order:{tryon_id}")],
        ]
    )
