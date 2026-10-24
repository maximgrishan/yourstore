import { NextResponse } from "next/server";

import { isUser, readUser } from "@/lib/auth";
import { categoriesForGender, findItem, listItems, publicItem, shopCurrency, shopDelivery } from "@/lib/catalog";
import { limitLeft } from "@/lib/limits";
import { activePhoto, hasConsent } from "@/lib/users";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (id) {
    const found = await findItem(id);
    if (!found) return NextResponse.json({ error: "Нет такой вещи" }, { status: 404 });
    return NextResponse.json({ item: publicItem(found) });
  }
  const gender = url.searchParams.get("gender") || "men";
  const category = url.searchParams.get("category") || "";
  const offset = Math.max(0, Number(url.searchParams.get("offset") || "0"));
  const limit = Math.min(24, Math.max(1, Number(url.searchParams.get("limit") || "8")));
  const page = await listItems(gender, category, Number.isFinite(offset) ? offset : 0, limit);
  const categories = await categoriesForGender(gender);
  return NextResponse.json({
    ...page,
    categories: categories.map((entry) => ({ slug: entry.slug, title: entry.title, fitHint: entry.fitHint })),
    currency: await shopCurrency(),
    delivery: await shopDelivery(),
    consent: await hasConsent(user.id),
    hasPhoto: Boolean(await activePhoto(user.id)),
    limitLeft: await limitLeft(user.id),
  });
}
