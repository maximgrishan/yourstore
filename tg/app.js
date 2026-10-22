import path from "path";
import { fileURLToPath } from "url";

import { config } from "dotenv";
import { Bot, InlineKeyboard } from "grammy";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env") });

const token = process.env.BOT_TOKEN?.trim();
const webAppUrl = process.env.WEBAPP_URL?.trim();

if (!token) {
  throw new Error("Заполните BOT_TOKEN в файле .env");
}

const bot = new Bot(token);

bot.command("start", async (ctx) => {
  if (!webAppUrl) {
    await ctx.reply("Магазин ещё не подключён: нет WEBAPP_URL.");
    return;
  }
  await ctx.reply("Откройте магазин, примерьте вещь и оформите заказ.", {
    reply_markup: new InlineKeyboard().webApp("Открыть магазин", webAppUrl),
  });
});

bot.command("whoami", async (ctx) => {
  await ctx.reply(`Ваш chat id: ${ctx.chat.id}`);
});

if (webAppUrl) {
  await bot.api.setChatMenuButton({
    menu_button: {
      type: "web_app",
      text: "Магазин",
      web_app: { url: webAppUrl },
    },
  });
}

console.log("бот магазина запущен", webAppUrl);
await bot.start();
