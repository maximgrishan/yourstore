import { NextResponse } from "next/server";

import { isAdmin } from "./admin-auth";

export async function guard() {
  if (await isAdmin()) return null;
  return NextResponse.json({ error: "Нужен вход" }, { status: 401 });
}
