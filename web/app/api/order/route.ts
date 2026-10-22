import { readFile } from "fs/promises";
import { NextResponse } from "next/server";

import { isUser, readUser, type TgUser } from "@/lib/auth";
import { findItem } from "@/lib/catalog";
import { env } from "@/lib/env";
import { appendEvent, hasOrder, loadResult } from "@/lib/results";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  const body = (await request.json()) as { tryonId?: string; name?: string; phone?: string };
  const tryonId = body.tryonId || "";
  const name = (body.name || "").trim();
  const phone = (body.phone || "").trim();
  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ error: "Напишите имя." }, { status: 400 });
  }
  if (!/^[0-9+\-()\s]{10,20}$/.test(phone)) {
    return NextResponse.json({ error: "Напишите телефон." }, { status: 400 });
  }
  const meta = await loadResult(tryonId);
  if (!meta || meta.user_id !== user.id) {
    return NextResponse.json({ error: "Результат уже удалён. Примерьте ещё раз." }, { status: 404 });
  }
  if (await hasOrder(tryonId)) {
    return NextResponse.json({ error: "Этот заказ уже отправлен менеджеру." }, { status: 409 });
  }
  if (!env.managerChatId || !env.botToken) {
    return NextResponse.json({ error: "Менеджер ещё не подключён. Напишите позже." }, { status: 503 });
  }
  const item = await findItem(meta.garment_id);
  const title = item?.title || meta.garment_id;
  const price = item?.price || 0;
  const caption = managerCaption(title, meta.size, price, name, phone, user);
  const photo = await readFile(meta.image);
  const form = new FormData();
  form.append("chat_id", String(env.managerChatId));
  form.append("caption", caption);
  form.append("parse_mode", "HTML");
  form.append("photo", new Blob([new Uint8Array(photo)], { type: "image/jpeg" }), "tryon.jpg");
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
    garment_id: meta.garment_id,
    size: meta.size,
    cost_usd: 0,
    predict_time_s: 0,
    cache_hit: false,
    tryon_id: tryonId,
    name,
    phone,
  });
  return NextResponse.json({ ok: true });
}

function managerCaption(title: string, size: string, price: number, name: string, phone: string, user: TgUser) {
  const who = user.username
    ? `@${escapeHtml(user.username)} (id ${user.id})`
    : `<a href="tg://user?id=${user.id}">покупатель</a> (id ${user.id})`;
  return [
    "Заказ после примерки",
    `<b>${escapeHtml(title)}</b>`,
    `Размер: ${escapeHtml(size)}`,
    `Цена: ${formatPrice(price)}`,
    `Имя: ${escapeHtml(name)}`,
    `Телефон: ${escapeHtml(phone)}`,
    `Покупатель: ${who}`,
  ].join("\n");
}

function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
