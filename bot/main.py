import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from analytics.report import send_weekly_report
from bot.config import ensure_dirs, settings
from bot.handlers import routers
from catalog.store import CatalogError, load_catalog, tryon_tops
from storage.photos import cleanup_expired

logger = logging.getLogger(__name__)


async def _cleanup() -> None:
    try:
        await asyncio.to_thread(cleanup_expired)
    except Exception:
        logger.exception("cleanup failed")


async def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    if not settings.bot_token:
        raise SystemExit("Заполните BOT_TOKEN в файле .env")
    ensure_dirs()
    try:
        load_catalog()
    except CatalogError as exc:
        raise SystemExit(str(exc)) from exc
    bot = Bot(settings.bot_token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dispatcher = Dispatcher(storage=MemoryStorage())
    for router in routers:
        dispatcher.include_router(router)
    scheduler = AsyncIOScheduler(timezone="Europe/Moscow")
    scheduler.add_job(_cleanup, "interval", hours=1)
    scheduler.add_job(send_weekly_report, "cron", day_of_week="mon", hour=10, minute=0, kwargs={"bot": bot})
    scheduler.start()
    await _cleanup()
    await bot.set_my_commands([BotCommand(command="start", description="Каталог")])
    logger.info("бот запущен, в примерке %s вещей", len(tryon_tops()))
    try:
        await dispatcher.start_polling(bot)
    finally:
        scheduler.shutdown(wait=False)
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
