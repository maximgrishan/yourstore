import { NextResponse } from "next/server";

import { adminCookieName, adminCookieOptions, adminToken } from "@/lib/admin-auth";
import { env } from "@/lib/env";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const password = String(body.password || "").trim();
  if (!env.adminSecret) {
    return NextResponse.json({ error: "На сервере не задан пароль админки" }, { status: 500 });
  }
  if (password !== env.adminSecret) {
    return NextResponse.json({ error: "Неверный пароль" }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(adminCookieName, adminToken(), adminCookieOptions());
  return response;
}
