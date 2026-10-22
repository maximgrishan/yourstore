import asyncio
import logging
import uuid
from html import escape
from io import BytesIO
from pathlib import Path

from aiogram import Bot, F, Router
from aiogram.enums import ChatAction
from aiogram.filters import StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, FSInputFile, Message

from analytics.log import append_event
from bot.config import settings
from bot.handlers.start import _show_catalog, _show_gender
from bot.keyboards import result_kb
from bot.states import Flow
from bot.texts import (
    BAD_TYPE,
    BUSY,
    FAIL,
    NEW_PHOTO,
    PICK_FIRST,
    PROCESSING,
    RESULT_GONE,
    SEND_PHOTO,
    SHOOT,
    TOO_BIG,
    limit_text,
    result_caption,
)
from catalog.store import get_item
from storage.limits import increment, is_allowed
from storage.photos import PHOTOS_DIR, active_photo, load_result, save_photo, save_result
from tryon.cache import lookup
from tryon.engine import TryOnError, try_on
from tryon.validate import MAX_BYTES, PhotoRejected, assert_wearable, normalize_photo

logger = logging.getLogger(__name__)
router = Router()
_BUSY: set[int] = set()


@router.callback_query(F.data == "reuse")
async def reuse(callback: CallbackQuery, state: FSMContext) -> None:
    await callback.answer()
    if callback.message is None:
        return
    data = await state.get_data()
    garment_id = data.get("garment_id")
    size = data.get("size")
    if not garment_id or not size:
        await callback.message.answer(PICK_FIRST)
        return
    path = active_photo(callback.from_user.id)
    if path is None:
        await callback.message.answer(SHOOT)
        return
    await run_tryon(
        callback.bot,
        callback.message.chat.id,
        callback.from_user.id,
        path,
        garment_id,
        size,
        trusted=False,
    )


@router.callback_query(F.data == "newphoto")
async def new_photo(callback: CallbackQuery, state: FSMContext) -> None:
    await callback.answer()
    if callback.message is None:
        return
    await state.set_state(Flow.waiting_photo)
    await callback.message.answer(f"{NEW_PHOTO}\n\n{SHOOT}")


@router.callback_query(F.data == "again")
async def again(callback: CallbackQuery, state: FSMContext) -> None:
    await callback.answer()
    if callback.message is None:
        return
    data = await state.get_data()
    gender = data.get("gender")
    if gender in {"men", "women"}:
        await _show_catalog(callback.message, state, gender)
        return
    await _show_gender(callback.message, state)


@router.callback_query(F.data.startswith("down:"))
async def download(callback: CallbackQuery) -> None:
    await callback.answer()
    if callback.message is None:
        return
    meta = load_result(callback.data.split(":", 1)[1])
    if meta is None:
        await callback.message.answer(RESULT_GONE)
        return
    if meta.get("user_id") != callback.from_user.id:
        await callback.message.answer(RESULT_GONE)
        return
    item = get_item(meta["garment_id"])
    filename = f"{meta['garment_id']}-{meta['size']}.jpg"
    await callback.message.answer_document(
        FSInputFile(meta["image"], filename=filename),
        caption=escape(item.title if item else meta["garment_id"]),
    )


@router.message(StateFilter(Flow.waiting_photo), F.photo)
async def on_photo(message: Message, state: FSMContext) -> None:
    await _accept(message, state, message.photo[-1].file_id, message.photo[-1].file_size)


@router.message(StateFilter(Flow.waiting_photo), F.document)
async def on_document(message: Message, state: FSMContext) -> None:
    document = message.document
    if document is None or document.mime_type not in {"image/jpeg", "image/png", "image/webp"}:
        await message.answer(BAD_TYPE)
        return
    await _accept(message, state, document.file_id, document.file_size)


@router.message(StateFilter(Flow.waiting_photo), F.text)
async def on_text(message: Message) -> None:
    await message.answer(SEND_PHOTO)


@router.message(F.photo)
async def photo_without_item(message: Message) -> None:
    await message.answer(PICK_FIRST)


async def _accept(message: Message, state: FSMContext, file_id: str, file_size: int | None) -> None:
    data = await state.get_data()
    garment_id = data.get("garment_id")
    size = data.get("size")
    if not garment_id or not size:
        await message.answer(PICK_FIRST)
        return
    if file_size and file_size > MAX_BYTES:
        await message.answer(TOO_BIG)
        return
    buffer = BytesIO()
    telegram_file = await message.bot.get_file(file_id)
    await message.bot.download_file(telegram_file.file_path, buffer)
    raw = buffer.getvalue()
    try:
        jpeg = await asyncio.to_thread(normalize_photo, raw)
    except PhotoRejected as exc:
        await message.answer(exc.reason)
        return
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    temp = PHOTOS_DIR / f"incoming-{message.from_user.id}-{uuid.uuid4().hex}.jpg"
    temp.write_bytes(jpeg)
    try:
        await asyncio.to_thread(assert_wearable, temp)
    except PhotoRejected as exc:
        temp.unlink(missing_ok=True)
        await message.answer(exc.reason)
        return
    path = save_photo(message.from_user.id, temp)
    await run_tryon(
        message.bot,
        message.chat.id,
        message.from_user.id,
        path,
        garment_id,
        size,
        trusted=True,
    )


async def run_tryon(
    bot: Bot,
    chat_id: int,
    user_id: int,
    person_path: Path,
    garment_id: str,
    size: str,
    trusted: bool,
) -> None:
    if user_id in _BUSY:
        await bot.send_message(chat_id, BUSY)
        return
    _BUSY.add(user_id)
    status = None
    stop = asyncio.Event()
    pulse: asyncio.Task | None = None
    try:
        item = get_item(garment_id)
        if item is None:
            await bot.send_message(chat_id, PICK_FIRST)
            return
        if not trusted:
            try:
                await asyncio.to_thread(assert_wearable, person_path)
            except PhotoRejected as exc:
                await bot.send_message(chat_id, exc.reason)
                return
        if lookup(person_path, garment_id) is None and not is_allowed(user_id):
            await bot.send_message(chat_id, limit_text(settings.daily_limit))
            return
        status = await bot.send_message(chat_id, PROCESSING)
        pulse = asyncio.create_task(_pulse(bot, chat_id, stop))
        result = await try_on(person_path, item.garment, item.category, item.id)
        tryon_id = uuid.uuid4().hex
        image = save_result(tryon_id, user_id, item.id, size, result.image)
        if not result.cache_hit:
            increment(user_id)
        append_event(
            type="tryon",
            user_id=user_id,
            garment_id=item.id,
            size=size,
            cost_usd=result.cost_usd,
            predict_time_s=result.predict_time_s,
            cache_hit=result.cache_hit,
            tryon_id=tryon_id,
        )
        await bot.send_photo(
            chat_id,
            FSInputFile(image),
            caption=result_caption(item.title, size, item.price),
            reply_markup=result_kb(tryon_id),
        )
    except TryOnError:
        logger.warning("try-on failed for user %s garment %s", user_id, garment_id)
        append_event(
            type="fail",
            user_id=user_id,
            garment_id=garment_id,
            size=size,
            cost_usd=0,
            predict_time_s=0,
            cache_hit=False,
            tryon_id=None,
            error="tryon",
        )
        await bot.send_message(chat_id, FAIL)
    except Exception:
        logger.exception("try-on crashed for user %s", user_id)
        await bot.send_message(chat_id, FAIL)
    finally:
        stop.set()
        if pulse is not None:
            pulse.cancel()
            try:
                await pulse
            except asyncio.CancelledError:
                pass
        if status is not None:
            try:
                await status.delete()
            except Exception:
                logger.info("status delete failed", exc_info=True)
        _BUSY.discard(user_id)


async def _pulse(bot: Bot, chat_id: int, stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            await bot.send_chat_action(chat_id, ChatAction.UPLOAD_PHOTO)
        except Exception:
            logger.info("chat action failed", exc_info=True)
        try:
            await asyncio.wait_for(stop.wait(), timeout=4)
        except asyncio.TimeoutError:
            continue
