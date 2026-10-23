import { NextResponse } from "next/server";

import { addCategory, assertDb } from "@/lib/admin-catalog";
import { guard } from "@/lib/admin-guard";
import { listCategories } from "@/lib/catalog";

export const runtime = "nodejs";

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    assertDb();
    return NextResponse.json({ categories: await listCategories() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || "").trim();
  const sort = Number(body.sort ?? 0);
  if (!title) return NextResponse.json({ error: "Нужно название" }, { status: 400 });
  try {
    const category = await addCategory(title, Number.isFinite(sort) ? sort : 0);
    return NextResponse.json({ category });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}
