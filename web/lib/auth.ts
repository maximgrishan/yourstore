import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

import { env } from "./env";

export type TgUser = {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
};

export async function readUser(request: Request): Promise<TgUser | NextResponse> {
  const initData = request.headers.get("x-telegram-init-data")?.trim() ?? "";
  if (initData) {
    const user = verifyInitData(initData, env.botToken);
    if (!user) {
      return NextResponse.json({ error: "Сессия Telegram недействительна. Откройте магазин заново." }, { status: 401 });
    }
    return user;
  }
  const host = request.headers.get("host") ?? "";
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
    return { id: 1, first_name: "Локально" };
  }
  return NextResponse.json({ error: "Откройте магазин в Telegram." }, { status: 401 });
}

export function isUser(value: TgUser | NextResponse): value is TgUser {
  return !(value instanceof NextResponse);
}

function verifyInitData(initData: string, botToken: string): TgUser | null {
  if (!botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const check = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const digest = createHmac("sha256", secret).update(check).digest("hex");
  const left = Buffer.from(digest);
  const right = Buffer.from(hash);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  const authDate = Number(params.get("auth_date"));
  if (!authDate || Date.now() / 1000 - authDate > 60 * 60 * 24) return null;
  try {
    const user = JSON.parse(params.get("user") || "") as TgUser;
    if (!user?.id) return null;
    return { id: Number(user.id), username: user.username, first_name: user.first_name, last_name: user.last_name };
  } catch {
    return null;
  }
}
