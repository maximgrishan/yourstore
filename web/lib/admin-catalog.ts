import { randomBytes } from "crypto";

import { listAllItems, listCategories, listSuppliers, normalizeSizes, shopCurrency, shopDelivery, type SizeOption } from "./catalog";
import { uploadGarment } from "./garments";
import { slugify } from "./slug";
import { db, hasDb } from "./supabase";

export function assertDb() {
  if (!hasDb()) throw new Error("База не подключена. Заполните SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.");
}

export async function saveCurrency(value: string) {
  assertDb();
  const symbol = value.trim();
  if (!symbol || symbol.length > 8) throw new Error("Нужен символ валюты");
  const { error } = await db().from("shop_settings").upsert({ key: "currency", value: symbol });
  if (error) throw new Error(error.message);
  return shopCurrency();
}

export async function saveDelivery(value: string) {
  assertDb();
  const text = value.trim();
  if (text.length > 300) throw new Error("Текст доставки слишком длинный");
  const { error } = await db().from("shop_settings").upsert({ key: "delivery", value: text });
  if (error) throw new Error(error.message);
  return shopDelivery();
}

export async function addCategory(title: string, sort: number) {
  assertDb();
  const base = slugify(title);
  const existing = new Set((await listCategories()).map((entry) => entry.slug));
  let slug = base;
  let n = 2;
  while (existing.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  const { data, error } = await db().from("categories").insert({ title, slug, sort }).select("id, slug, title, sort").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function editCategory(id: string, title: string, sort: number, fitHint: string) {
  assertDb();
  const hint = fitHint.trim();
  if (hint.length > 200) throw new Error("Подсказка слишком длинная");
  const { error } = await db().from("categories").update({ title, sort, fit_hint: hint }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addSupplier(title: string, sort: number) {
  assertDb();
  const base = slugify(title);
  const existing = new Set((await listSuppliers()).map((entry) => entry.slug));
  let slug = base;
  let n = 2;
  while (existing.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  const { data, error } = await db().from("suppliers").insert({ title, slug, sort }).select("id, slug, title, sort").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function editSupplier(id: string, title: string, sort: number) {
  assertDb();
  const { error } = await db().from("suppliers").update({ title, sort }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function removeSupplier(id: string) {
  assertDb();
  const { count, error: countError } = await db()
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("supplier_id", id);
  if (countError) throw new Error(countError.message);
  if (count) throw new Error("У поставщика ещё есть товары");
  const { error } = await db().from("suppliers").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function removeCategory(id: string) {
  assertDb();
  const { count, error: countError } = await db()
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("category_id", id);
  if (countError) throw new Error(countError.message);
  if (count) throw new Error("В категории ещё есть товары");
  const { error } = await db().from("categories").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

function cleanSizes(sizes: SizeOption[]) {
  return normalizeSizes(sizes);
}

async function uniqueId(title: string) {
  const base = slugify(title);
  const taken = new Set((await listAllItems()).map((item) => item.id));
  if (!taken.has(base)) return base;
  const extra = randomBytes(2).toString("hex");
  return `${base}-${extra}`;
}

export async function saveProduct(input: {
  id?: string;
  title: string;
  gender: string;
  categoryId: string;
  supplierId: string;
  price: number;
  sizes: SizeOption[];
  inStock: boolean;
  tryon: boolean;
  file?: { name: string; bytes: Buffer; type: string };
}) {
  assertDb();
  if (!["men", "women", "unisex"].includes(input.gender)) throw new Error("Неизвестный пол");
  const sizes = cleanSizes(input.sizes);
  if (!input.title.trim()) throw new Error("Нужно название");
  if (!Number.isFinite(input.price) || input.price < 0) throw new Error("Нужна цена");
  if (!sizes.length) throw new Error("Нужен хотя бы один размер");
  const id = input.id || (await uniqueId(input.title));
  let imagePath: string | undefined;
  if (input.file) {
    const ext = input.file.type === "image/png" ? ".png" : input.file.type === "image/webp" ? ".webp" : ".jpg";
    imagePath = `${id}${ext}`;
    await uploadGarment(imagePath, input.file.bytes, input.file.type || "image/jpeg");
  }
  if (!input.id && !imagePath) throw new Error("Нужно фото");
  const row: Record<string, unknown> = {
    title: input.title.trim(),
    gender: input.gender,
    category_id: input.categoryId,
    supplier_id: input.supplierId || null,
    price: input.price,
    sizes,
    in_stock: input.inStock,
    tryon: input.tryon,
  };
  if (imagePath) row.image_path = imagePath;
  const query = input.id
    ? db().from("products").update(row).eq("id", input.id)
    : db().from("products").insert({ ...row, id });
  const { error } = await query;
  if (error) throw new Error(error.message);
  return id;
}
