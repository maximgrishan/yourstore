from aiogram import F, Router
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery

from bot.keyboards import consent_kb, menu_kb, photo_choice_kb
from bot.states import Flow
from bot.texts import BAD_SIZE, NEED_CONSENT, NO_ITEM, SAVED_PHOTO, SHOOT
from catalog.store import get_item
from storage.photos import active_photo, has_consent

router = Router()


def _available(item_id: str):
    item = get_item(item_id)
    if item is None or not item.tryon or not item.in_stock:
        return None
    return item


@router.callback_query(F.data.startswith("size:"))
async def size(callback: CallbackQuery, state: FSMContext) -> None:
    await callback.answer()
    if callback.message is None:
        return
    parts = callback.data.split(":")
    if len(parts) != 3:
        return
    _, item_id, picked = parts
    chosen = _available(item_id)
    if chosen is None:
        await callback.message.answer(NO_ITEM)
        return
    if picked not in chosen.sizes:
        await callback.message.answer(BAD_SIZE)
        return
    if not has_consent(callback.from_user.id):
        await callback.message.answer(NEED_CONSENT, reply_markup=consent_kb())
        return
    await state.set_state(Flow.waiting_photo)
    await state.update_data(garment_id=chosen.id, size=picked)
    if active_photo(callback.from_user.id):
        await callback.message.answer(
            f"{SAVED_PHOTO}\n\n{SHOOT}",
            reply_markup=photo_choice_kb(),
        )
        return
    await callback.message.answer(SHOOT, reply_markup=menu_kb())
