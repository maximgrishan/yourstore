import logging
from html import escape

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import CallbackQuery, FSInputFile

from analytics.log import append_event, has_order
from bot.config import settings
from bot.texts import ORDER_ALREADY, ORDER_NO_MANAGER, ORDER_SENT, RESULT_GONE, manager_caption
from catalog.store import get_item
from storage.photos import load_result

logger = logging.getLogger(__name__)
router = Router()


@router.callback_query(F.data.startswith("order:"))
async def order(callback: CallbackQuery) -> None:
    await callback.answer()
    if callback.message is None:
        return
    meta = load_result(callback.data.split(":", 1)[1])
    if meta is None or meta.get("user_id") != callback.from_user.id:
        await callback.message.answer(RESULT_GONE)
        return
    if has_order(meta["tryon_id"]):
        await callback.message.answer(ORDER_ALREADY)
        return
    if not settings.manager_chat_id:
        await callback.message.answer(ORDER_NO_MANAGER)
        return
    item = get_item(meta["garment_id"])
    title = item.title if item else str(meta["garment_id"])
    value = item.price if item else 0
    user = callback.from_user
    if user.username:
        who = f"@{escape(user.username)} (id {user.id})"
    else:
        who = f'<a href="tg://user?id={user.id}">покупатель</a> (id {user.id})'
    try:
        await callback.bot.send_photo(
            settings.manager_chat_id,
            FSInputFile(meta["image"]),
            caption=manager_caption(title, str(meta["size"]), value, who),
        )
    except TelegramBadRequest:
        logger.exception("manager delivery failed")
        await callback.message.answer(ORDER_NO_MANAGER)
        return
    append_event(
        type="order",
        user_id=user.id,
        garment_id=meta["garment_id"],
        size=meta["size"],
        cost_usd=0,
        predict_time_s=0,
        cache_hit=False,
        tryon_id=meta["tryon_id"],
    )
    await callback.message.answer(ORDER_SENT)
