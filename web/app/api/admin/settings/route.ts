import { NextResponse } from "next/server";

import { assertDb, saveCurrency, saveDelivery } from "@/lib/admin-catalog";
import { guard } from "@/lib/admin-guard";
import { shopCurrency, shopDelivery } from "@/lib/catalog";

export const runtime = "nodejs";

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    assertDb();
    return NextResponse.json({ currency: await shopCurrency(), delivery: await shopDelivery() });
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
    const delivery = await saveDelivery(String(body.delivery || ""));
    return NextResponse.json({ currency, delivery });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}
