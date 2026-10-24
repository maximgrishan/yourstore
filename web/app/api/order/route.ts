import { readFile } from "fs/promises";
import { NextResponse } from "next/server";

import { isUser, readUser, type TgUser } from "@/lib/auth";
import { findItem, hasSize, shopCurrency } from "@/lib/catalog";
import { env } from "@/lib/env";
import { imageType, readGarment } from "@/lib/garments";
import { appendEvent, hasOrder, loadResult } from "@/lib/results";

export const runtime = "nodejs";

type Line = { garmentId?: string; size?: string; tryonId?: string };

type Ready = {
  title: string;
  size: string;
  price: number;
  garmentId: string;
  tryonId: string;
  bytes: Buffer;
  type: string;
  fitted: boolean;
};

export async function POST(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  const body = (await request.json()) as { address?: string; phone?: string; items?: Line[] };
  const address = (body.address || "").trim();
  const phone = (body.phone || "").trim();
  const items = Array.isArray(body.items) ? body.items.slice(0, 12) : [];
  if (!/^[0-9+\-()\s]{10,20}$/.test(phone)) {
    return NextResponse.json({ error: "Напишите телефон." }, { status: 400 });
  }
  if (address.length < 5 || address.length > 200) {
    return NextResponse.json({ error: "Напишите адрес." }, { status: 400 });
  }
  if (!items.length) {
    return NextResponse.json({ error: "Корзина пуста." }, { status: 400 });
  }
  if (!env.managerChatId || !env.botToken) {
    return NextResponse.json({ error: "Менеджер ещё не подключён. Напишите позже." }, { status: 503 });
  }
  const currency = await shopCurrency();
  const ready: Ready[] = [];
  for (const line of items) {
    const built = await buildLine(line, user.id);
    if (built instanceof NextResponse) return built;
    ready.push(built);
  }
  const caption = managerCaption(ready, currency, address, phone, user);
  const sent = await telegram("sendMessage", {
    chat_id: String(env.managerChatId),
    text: caption,
    parse_mode: "HTML",
  });
  if (!sent.ok) return sent;
  for (const line of ready) {
    const photo = await sendPhoto(line.bytes, line.type, line.fitted ? "После примерки" : line.title);
    if (!photo.ok) return photo;
  }
  for (const line of ready) {
    await appendEvent({
      type: "order",
      user_id: user.id,
      garment_id: line.garmentId,
      size: line.size,
      cost_usd: 0,
      predict_time_s: 0,
      cache_hit: false,
      tryon_id: line.tryonId || null,
      address,
      phone,
    });
  }
  return NextResponse.json({ ok: true });
}

async function buildLine(line: Line, userId: number): Promise<Ready | NextResponse> {
  const tryonId = line.tryonId || "";
  if (tryonId) {
    const meta = await loadResult(tryonId);
    if (!meta || meta.user_id !== userId) {
      return NextResponse.json({ error: "Результат уже удалён. Примерьте ещё раз." }, { status: 404 });
    }
    if (await hasOrder(tryonId)) {
      return NextResponse.json({ error: "Этот заказ уже отправлен менеджеру." }, { status: 409 });
    }
    const item = await findItem(meta.garment_id);
    return {
      title: item?.title || meta.garment_id,
      size: meta.size,
      price: item?.price || 0,
      garmentId: meta.garment_id,
      tryonId,
      bytes: await readFile(meta.image),
      type: "image/jpeg",
      fitted: true,
    };
  }
  const garmentId = line.garmentId || "";
  const size = (line.size || "").trim();
  const item = await findItem(garmentId);
  if (!item || !item.inStock) {
    return NextResponse.json({ error: "Этой вещи нет в наличии." }, { status: 404 });
  }
  if (!hasSize(item.sizes, size)) {
    return NextResponse.json({ error: "Выберите размер." }, { status: 400 });
  }
  return {
    title: item.title,
    size,
    price: item.price,
    garmentId,
    tryonId: "",
    bytes: await readGarment(item.imagePath),
    type: imageType(item.imagePath),
    fitted: false,
  };
}

function managerCaption(lines: Ready[], currency: string, address: string, phone: string, user: TgUser) {
  const who = user.username
    ? `@${escapeHtml(user.username)} (id ${user.id})`
    : `<a href="tg://user?id=${user.id}">покупатель</a> (id ${user.id})`;
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  const rows = lines.map((line) => [
    `<b>${escapeHtml(line.title)}</b>${line.fitted ? " · после примерки" : ""}`,
    `Размер: ${escapeHtml(line.size)}`,
    `Цена: ${formatPrice(line.price, currency)}`,
  ].join("\n"));
  return [
    "Заказ",
    ...rows,
    `Итого: ${formatPrice(total, currency)}`,
    `Адрес: ${escapeHtml(address)}`,
    `Телефон: ${escapeHtml(phone)}`,
    name ? `Имя: ${escapeHtml(name)}` : "",
    `Покупатель: ${who}`,
  ].filter(Boolean).join("\n");
}

async function sendPhoto(bytes: Buffer, type: string, caption: string) {
  const form = new FormData();
  form.append("chat_id", String(env.managerChatId));
  form.append("caption", caption);
  form.append("photo", new Blob([new Uint8Array(bytes)], { type }), "order.jpg");
  return telegram("sendPhoto", form);
}

async function telegram(method: string, body: FormData | Record<string, string>) {
  const response = await fetch(`https://api.telegram.org/bot${env.botToken}/${method}`, {
    method: "POST",
    body: body instanceof FormData ? body : JSON.stringify(body),
    headers: body instanceof FormData ? undefined : { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    console.error(await response.text());
    return NextResponse.json({ error: "Менеджер ещё не подключён. Напишите позже." }, { status: 502 });
  }
  return { ok: true as const };
}

function formatPrice(value: number, currency: string): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ${currency}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
