import { NextResponse } from "next/server";

import { saveProduct } from "@/lib/admin-catalog";
import { guard } from "@/lib/admin-guard";
import { readProduct } from "@/lib/admin-form";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await context.params;
  try {
    await saveProduct(await readProduct(request, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}
