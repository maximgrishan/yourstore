import { NextResponse } from "next/server";

import { isUser, readUser } from "@/lib/auth";
import { setConsent } from "@/lib/users";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await readUser(request);
  if (!isUser(user)) return user;
  await setConsent(user.id);
  return NextResponse.json({ ok: true });
}
