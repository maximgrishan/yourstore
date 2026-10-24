import { NextResponse } from "next/server";

import { editCategory, removeCategory } from "@/lib/admin-catalog";
import { guard } from "@/lib/admin-guard";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || "").trim();
  const sort = Number(body.sort ?? 0);
  if (!title) return NextResponse.json({ error: "Нужно название" }, { status: 400 });
  try {
    await editCategory(id, title, Number.isFinite(sort) ? sort : 0, String(body.fitHint || ""));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await context.params;
  try {
    await removeCategory(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}
