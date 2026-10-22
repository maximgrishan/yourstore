import { randomBytes } from "crypto";
import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

import { isUser, readUser } from "@/lib/auth";
import { lookupCache } from "@/lib/cache";
import { findItem } from "@/lib/catalog";
import { env } from "@/lib/env";
import { limitLeft, incrementLimit } from "@/lib/limits";
import { PhotoError, normalizePhoto } from "@/lib/photo";
import { appendEvent, saveResult } from "@/lib/results";
import { ROOT } from "@/lib/paths";
import { clearBusy, markBusy, tryOn, TryOnError } from "@/lib/tryon";
import { activePhoto, hasConsent, readPhoto, savePhoto } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  if (!(await hasConsent(user.id))) {
    return NextResponse.json({ error: "Сначала нужно согласие на использование фото." }, { status: 403 });
  }
  const form = await request.formData();
  const garmentId = String(form.get("garmentId") || "");
  const size = String(form.get("size") || "");
  const item = await findItem(garmentId);
  if (!item || !item.tryon || !item.inStock) {
    return NextResponse.json({ error: "Такой вещи нет." }, { status: 404 });
  }
  if (!item.sizes.includes(size)) {
    return NextResponse.json({ error: "Такого размера нет." }, { status: 400 });
  }
  const upload = form.get("photo");
  let person: Buffer;
  if (upload instanceof File && upload.size > 0) {
    try {
      person = await normalizePhoto(Buffer.from(await upload.arrayBuffer()));
    } catch (error) {
      const message = error instanceof PhotoError ? error.message : "Не получилось прочитать фото.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
    await savePhoto(user.id, person);
  } else {
    const saved = await activePhoto(user.id);
    if (!saved) {
      return NextResponse.json({ error: "Пришлите фото в полный рост." }, { status: 400 });
    }
    person = await readPhoto(saved);
  }
  if (!markBusy(user.id)) {
    return NextResponse.json({ error: "Уже идёт примерка, подождите." }, { status: 409 });
  }
  try {
    const garmentPath = path.resolve(ROOT, item.garment);
    const garment = await readFile(garmentPath);
    const cached = await lookupCache(person, item.id);
    if (!cached && (await limitLeft(user.id)) <= 0) {
      return NextResponse.json(
        { error: `На сегодня лимит примерок исчерпан (${env.dailyLimit}). Попробуйте завтра.` },
        { status: 429 },
      );
    }
    const result = await tryOn(person, garment, item.id);
    const tryonId = randomBytes(16).toString("hex");
    await saveResult(
      {
        tryon_id: tryonId,
        user_id: user.id,
        garment_id: item.id,
        size,
        created: new Date().toISOString(),
      },
      result.bytes,
    );
    if (!result.cacheHit) await incrementLimit(user.id);
    await appendEvent({
      type: "tryon",
      user_id: user.id,
      garment_id: item.id,
      size,
      cost_usd: result.cost,
      predict_time_s: result.predictTime,
      cache_hit: result.cacheHit,
      tryon_id: tryonId,
    });
    return NextResponse.json({
      tryonId,
      title: item.title,
      size,
      price: item.price,
      limitLeft: await limitLeft(user.id),
    });
  } catch (error) {
    await appendEvent({
      type: "fail",
      user_id: user.id,
      garment_id: garmentId,
      size,
      cost_usd: 0,
      predict_time_s: 0,
      cache_hit: false,
      tryon_id: null,
      error: "tryon",
    });
    const detail = error instanceof TryOnError ? "Не получилось, попробуйте другое фото." : "Не получилось, попробуйте другое фото.";
    console.error(error);
    return NextResponse.json({ error: detail }, { status: 502 });
  } finally {
    clearBusy(user.id);
  }
}
