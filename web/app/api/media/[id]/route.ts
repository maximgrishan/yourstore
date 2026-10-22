import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

import { findItem } from "@/lib/catalog";
import { ROOT } from "@/lib/paths";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-z0-9-]+$/i.test(id)) {
    return NextResponse.json({ error: "Такой вещи нет." }, { status: 404 });
  }
  const item = await findItem(id);
  if (!item) return NextResponse.json({ error: "Такой вещи нет." }, { status: 404 });
  const file = path.resolve(ROOT, item.showcase);
  const rel = path.relative(path.resolve(ROOT, "data", "garments"), file);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return NextResponse.json({ error: "Такой вещи нет." }, { status: 404 });
  }
  const bytes = await readFile(file);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
