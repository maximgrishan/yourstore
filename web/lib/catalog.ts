import { readFile } from "fs/promises";
import path from "path";

import { DATA } from "./paths";
import { db, hasDb } from "./supabase";

export type SizeOption = {
  label: string;
  caption: string;
  chest: string;
  waist: string;
  hips: string;
};

export type Item = {
  id: string;
  title: string;
  gender: string;
  category: string;
  price: number;
  sizes: SizeOption[];
  inStock: boolean;
  tryon: boolean;
  imagePath: string;
  supplierId: string;
  supplier: string;
};

export type Category = {
  id: string;
  slug: string;
  title: string;
  sort: number;
  fitHint: string;
};

export type Supplier = Category;

const genders = new Set(["men", "women", "unisex"]);
const fallbackTitles: Record<string, string> = {
  top: "Верх",
  bottom: "Низ",
  dress: "Платья",
  outerwear: "Верхняя одежда",
};

type Raw = {
  id: string;
  title: string;
  gender: string;
  category: string;
  price: number;
  sizes: string[];
  in_stock: boolean;
  tryon: boolean;
  showcase: string;
  garment: string;
};

type ProductRow = {
  id: string;
  title: string;
  gender: string;
  price: number;
  sizes: unknown;
  in_stock: boolean;
  tryon: boolean;
  image_path: string;
  supplier_id: string | null;
  categories: { slug: string } | { slug: string }[] | null;
  suppliers: { title: string } | { title: string }[] | null;
};

function categorySlug(row: ProductRow) {
  const value = row.categories;
  if (Array.isArray(value)) return value[0]?.slug ?? "";
  return value?.slug ?? "";
}

function supplierTitle(row: ProductRow) {
  const value = row.suppliers;
  if (Array.isArray(value)) return value[0]?.title ?? "";
  return value?.title ?? "";
}

export function normalizeSizes(value: unknown): SizeOption[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const sizes: SizeOption[] = [];
  for (const entry of value) {
    const label = (typeof entry === "string" ? entry : String((entry as { label?: unknown })?.label || "")).trim();
    const field = (key: "caption" | "chest" | "waist" | "hips") =>
      typeof entry === "string" ? "" : String((entry as Record<string, unknown>)?.[key] || "").trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    sizes.push({ label, caption: field("caption"), chest: field("chest"), waist: field("waist"), hips: field("hips") });
  }
  return sizes;
}

export function hasSize(sizes: SizeOption[], label: string) {
  return sizes.some((entry) => entry.label === label);
}

function mapRow(row: ProductRow): Item {
  return {
    id: row.id,
    title: row.title,
    gender: row.gender,
    category: categorySlug(row),
    price: row.price,
    sizes: normalizeSizes(row.sizes),
    inStock: row.in_stock,
    tryon: row.tryon,
    imagePath: row.image_path,
    supplierId: row.supplier_id ?? "",
    supplier: supplierTitle(row),
  };
}

async function fileCatalog(): Promise<Item[]> {
  const raw = JSON.parse(await readFile(path.join(DATA, "catalog.json"), "utf8")) as Raw[];
  return raw
    .filter((entry) => genders.has(entry.gender))
    .map((entry) => ({
      id: String(entry.id),
      title: String(entry.title),
      gender: entry.gender,
      category: entry.category,
      price: Number(entry.price),
      sizes: normalizeSizes(entry.sizes),
      inStock: Boolean(entry.in_stock),
      tryon: Boolean(entry.tryon),
      imagePath: entry.garment || entry.showcase,
      supplierId: "",
      supplier: "",
    }));
}

export async function listCategories(): Promise<Category[]> {
  if (!hasDb()) {
    const items = await fileCatalog();
    const slugs = [...new Set(items.map((item) => item.category))];
    const ordered = ["top", "bottom", "dress", "outerwear"].filter((slug) => slugs.includes(slug));
    const extra = slugs.filter((slug) => !ordered.includes(slug));
    return [...ordered, ...extra].map((slug, index) => ({
      id: slug,
      slug,
      title: fallbackTitles[slug] || slug,
      sort: index + 1,
      fitHint: "",
    }));
  }
  const { data, error } = await db().from("categories").select("id, slug, title, sort, fit_hint").order("sort");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    slug: row.slug as string,
    title: row.title as string,
    sort: row.sort as number,
    fitHint: String(row.fit_hint || ""),
  }));
}

export async function listSuppliers(): Promise<Supplier[]> {
  if (!hasDb()) return [];
  const { data, error } = await db().from("suppliers").select("id, slug, title, sort").order("sort");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    slug: row.slug as string,
    title: row.title as string,
    sort: row.sort as number,
    fitHint: "",
  }));
}

export async function shopCurrency() {
  if (!hasDb()) return "₽";
  const { data, error } = await db().from("shop_settings").select("value").eq("key", "currency").maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value?.trim() || "₽";
}

export async function shopDelivery() {
  if (!hasDb()) return "";
  const { data, error } = await db().from("shop_settings").select("value").eq("key", "delivery").maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value?.trim() || "";
}

async function products(liveOnly: boolean) {
  if (!hasDb()) {
    const items = await fileCatalog();
    return liveOnly ? items.filter((item) => item.tryon && item.inStock) : items;
  }
  let query = db().from("products").select("id, title, gender, price, sizes, in_stock, tryon, image_path, supplier_id, categories(slug), suppliers(title)");
  if (liveOnly) query = query.eq("in_stock", true).eq("tryon", true);
  const { data, error } = await query.order("created_at");
  if (error) throw new Error(error.message);
  return ((data ?? []) as ProductRow[]).map(mapRow);
}

export async function categoriesForGender(gender: string) {
  const items = (await products(true)).filter((item) => item.gender === gender || item.gender === "unisex");
  const slugs = new Set(items.map((item) => item.category));
  return (await listCategories()).filter((entry) => slugs.has(entry.slug));
}

export async function listItems(gender: string, category: string, offset: number, limit: number) {
  const items = (await products(true)).filter((item) => {
    if (gender !== "men" && gender !== "women") return false;
    if (item.gender !== gender && item.gender !== "unisex") return false;
    if (category && item.category !== category) return false;
    return true;
  });
  const slice = items.slice(offset, offset + limit);
  return {
    items: slice.map(publicItem),
    total: items.length,
    nextOffset: offset + slice.length < items.length ? offset + slice.length : null,
  };
}

export async function listAllItems() {
  return products(false);
}

export async function findItem(id: string): Promise<Item | null> {
  return (await products(false)).find((item) => item.id === id) ?? null;
}

export function publicItem(item: Item) {
  return {
    id: item.id,
    title: item.title,
    gender: item.gender,
    category: item.category,
    price: item.price,
    sizes: item.sizes,
  };
}
