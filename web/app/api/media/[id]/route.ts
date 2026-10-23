import { NextResponse } from "next/server";

import { findItem } from "@/lib/catalog";
import { imageType, readGarment } from "@/lib/garments";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-z0-9-]+$/i.test(id)) {
    return NextResponse.json({ error: "Такой вещи нет." }, { status: 404 });
  }
  const item = await findItem(id);
  if (!item) return NextResponse.json({ error: "Такой вещи нет." }, { status: 404 });
  const bytes = await readGarment(item.imagePath);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": imageType(item.imagePath),
      "Cache-Control": "public, max-age=60",
    },
  });
}
