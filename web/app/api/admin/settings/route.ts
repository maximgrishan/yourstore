import { NextResponse } from "next/server";

import { assertDb, saveCurrency } from "@/lib/admin-catalog";
import { guard } from "@/lib/admin-guard";
import { shopCurrency } from "@/lib/catalog";

export const runtime = "nodejs";

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    assertDb();
    return NextResponse.json({ currency: await shopCurrency() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  try {
    const currency = await saveCurrency(String(body.currency || ""));
    return NextResponse.json({ currency });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}
