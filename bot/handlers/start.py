from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, FSInputFile, Message

from bot.keyboards import CATALOG_BUTTON, consent_kb, gender_kb, menu_kb, sizes_kb
from bot.states import Flow
from bot.texts import (
    CATALOG_INTRO,
    CONSENT_OK,
    EMPTY_CATALOG,
    EMPTY_GENDER,
    PICK_GENDER,
    WELCOME,
    WHOAMI,
    item_caption,
)
from catalog.store import tryon_for_gender, tryon_tops
from storage.photos import has_consent, set_consent

router = Router()


@router.message(CommandStart())
@router.message(F.text == CATALOG_BUTTON)
async def start(message: Message, state: FSMContext) -> None:
    if not has_consent(message.from_user.id):
        await state.clear()
        await message.answer(WELCOME, reply_markup=menu_kb())
        await message.answer("Нажмите «Согласен», чтобы продолжить.", reply_markup=consent_kb())
        return
    await _show_gender(message, state)


@router.message(Command("whoami"))
async def whoami(message: Message) -> None:
    await message.answer(WHOAMI.format(chat_id=message.chat.id), reply_markup=menu_kb())


@router.callback_query(F.data == "consent")
async def consent(callback: CallbackQuery, state: FSMContext) -> None:
    set_consent(callback.from_user.id)
    await callback.answer()
    if callback.message:
        await callback.message.edit_text(CONSENT_OK)
        await _show_gender(callback.message, state)


@router.callback_query(F.data.startswith("gender:"))
async def gender(callback: CallbackQuery, state: FSMContext) -> None:
    await callback.answer()
    if callback.message is None:
        return
    picked = callback.data.split(":", 1)[1]
    if picked not in {"men", "women"}:
        return
    await _show_catalog(callback.message, state, picked)


async def _show_gender(message: Message, state: FSMContext) -> None:
    await state.set_state(Flow.browsing)
    await state.update_data(gender=None)
    if not tryon_tops():
        await message.answer(EMPTY_CATALOG, reply_markup=menu_kb())
        return
    await message.answer(PICK_GENDER, reply_markup=menu_kb())
    await message.answer("Мужская · Женская", reply_markup=gender_kb())


async def _show_catalog(message: Message, state: FSMContext, gender: str) -> None:
    items = tryon_for_gender(gender)
    await state.set_state(Flow.browsing)
    await state.update_data(gender=gender)
    if not items:
        await message.answer(EMPTY_GENDER, reply_markup=menu_kb())
        return
    await message.answer(CATALOG_INTRO[gender], reply_markup=menu_kb())
    for item in items:
        await message.answer_photo(
            FSInputFile(item.showcase),
            caption=item_caption(item.title, item.price),
            reply_markup=sizes_kb(item),
        )
