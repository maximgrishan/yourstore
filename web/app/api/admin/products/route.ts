import { NextResponse } from "next/server";

import { assertDb, saveProduct } from "@/lib/admin-catalog";
import { readProduct } from "@/lib/admin-form";
import { guard } from "@/lib/admin-guard";
import { listAllItems, listCategories, listSuppliers } from "@/lib/catalog";

export const runtime = "nodejs";

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    assertDb();
    const [products, categories, suppliers] = await Promise.all([listAllItems(), listCategories(), listSuppliers()]);
    return NextResponse.json({ products, categories, suppliers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  try {
    const id = await saveProduct(await readProduct(request));
    return NextResponse.json({ id });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не получилось" }, { status: 400 });
  }
}
