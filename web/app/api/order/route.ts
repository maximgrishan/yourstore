import { readFile } from "fs/promises";
import { NextResponse } from "next/server";

import { isUser, readUser, type TgUser } from "@/lib/auth";
import { findItem, shopCurrency } from "@/lib/catalog";
import { env } from "@/lib/env";
import { imageType, readGarment } from "@/lib/garments";
import { appendEvent, hasOrder, loadResult } from "@/lib/results";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  const body = (await request.json()) as { tryonId?: string; garmentId?: string; size?: string; name?: string; phone?: string };
  const tryonId = body.tryonId || "";
  const name = (body.name || "").trim();
  const phone = (body.phone || "").trim();
  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ error: "Напишите имя." }, { status: 400 });
  }
  if (!/^[0-9+\-()\s]{10,20}$/.test(phone)) {
    return NextResponse.json({ error: "Напишите телефон." }, { status: 400 });
  }
  if (!env.managerChatId || !env.botToken) {
    return NextResponse.json({ error: "Менеджер ещё не подключён. Напишите позже." }, { status: 503 });
  }
  let title = "";
  let size = "";
  let price = 0;
  let garmentId = "";
  let photo: { bytes: Buffer; type: string } | null = null;
  let fitted = false;
  if (tryonId) {
    const meta = await loadResult(tryonId);
    if (!meta || meta.user_id !== user.id) {
      return NextResponse.json({ error: "Результат уже удалён. Примерьте ещё раз." }, { status: 404 });
    }
    if (await hasOrder(tryonId)) {
      return NextResponse.json({ error: "Этот заказ уже отправлен менеджеру." }, { status: 409 });
    }
    const item = await findItem(meta.garment_id);
    title = item?.title || meta.garment_id;
    size = meta.size;
    price = item?.price || 0;
    garmentId = meta.garment_id;
    photo = { bytes: await readFile(meta.image), type: "image/jpeg" };
    fitted = true;
  } else {
    garmentId = body.garmentId || "";
    size = (body.size || "").trim();
    const item = await findItem(garmentId);
    if (!item || !item.inStock) {
      return NextResponse.json({ error: "Этой вещи нет в наличии." }, { status: 404 });
    }
    if (!item.sizes.includes(size)) {
      return NextResponse.json({ error: "Выберите размер." }, { status: 400 });
    }
    title = item.title;
    price = item.price;
    photo = { bytes: await readGarment(item.imagePath), type: imageType(item.imagePath) };
  }
  const caption = managerCaption(title, size, price, await shopCurrency(), name, phone, user, fitted);
  const form = new FormData();
  form.append("chat_id", String(env.managerChatId));
  form.append("caption", caption);
  form.append("parse_mode", "HTML");
  form.append("photo", new Blob([new Uint8Array(photo.bytes)], { type: photo.type }), "order.jpg");
  const response = await fetch(`https://api.telegram.org/bot${env.botToken}/sendPhoto`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    console.error(await response.text());
    return NextResponse.json({ error: "Менеджер ещё не подключён. Напишите позже." }, { status: 502 });
  }
  await appendEvent({
    type: "order",
    user_id: user.id,
    garment_id: garmentId,
    size,
    cost_usd: 0,
    predict_time_s: 0,
    cache_hit: false,
    tryon_id: tryonId || null,
    name,
    phone,
  });
  return NextResponse.json({ ok: true });
}

function managerCaption(title: string, size: string, price: number, currency: string, name: string, phone: string, user: TgUser, fitted: boolean) {
  const who = user.username
    ? `@${escapeHtml(user.username)} (id ${user.id})`
    : `<a href="tg://user?id=${user.id}">покупатель</a> (id ${user.id})`;
  return [
    fitted ? "Заказ после примерки" : "Заказ",
    `<b>${escapeHtml(title)}</b>`,
    `Размер: ${escapeHtml(size)}`,
    `Цена: ${formatPrice(price, currency)}`,
    `Имя: ${escapeHtml(name)}`,
    `Телефон: ${escapeHtml(phone)}`,
    `Покупатель: ${who}`,
  ].join("\n");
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
