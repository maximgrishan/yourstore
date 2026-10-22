import { readFile } from "fs/promises";
import { NextResponse } from "next/server";

import { isUser, readUser } from "@/lib/auth";
import { loadResult } from "@/lib/results";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  const { id } = await context.params;
  const meta = await loadResult(id);
  if (!meta || meta.user_id !== user.id) {
    return NextResponse.json({ error: "Результат уже удалён. Примерьте ещё раз." }, { status: 404 });
  }
  const bytes = await readFile(meta.image);
  return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": "image/jpeg" } });
}
