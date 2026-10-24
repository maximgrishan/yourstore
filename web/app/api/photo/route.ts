import { NextResponse } from "next/server";

import { isUser, readUser } from "@/lib/auth";
import { activePhoto, readPhoto } from "@/lib/users";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  const file = await activePhoto(user.id);
  if (!file) return NextResponse.json({ error: "Фото нет." }, { status: 404 });
  const bytes = await readPhoto(file);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
    },
  });
}
