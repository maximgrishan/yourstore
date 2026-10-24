import { readFile } from "fs/promises";
import path from "path";

import { createClient } from "@supabase/supabase-js";

function client() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) throw new Error("Заполните SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function slugify(value) {
  return String(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "item";
}

export async function listCategories() {
  const { data, error } = await client().from("categories").select("id, slug, title, sort").order("sort");
  if (error) throw new Error(error.message);
  return data;
}

export async function createCategory({ title, sort = 0, slug }) {
  const name = String(title || "").trim();
  if (!name) throw new Error("Нужно название");
  const row = { title: name, slug: slug || slugify(name), sort: Number(sort) || 0 };
  const { data, error } = await client().from("categories").insert(row).select("id, slug, title, sort").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function listSuppliers() {
  const { data, error } = await client().from("suppliers").select("id, slug, title, sort").order("sort");
  if (error) throw new Error(error.message);
  return data;
}

export async function createSupplier({ title, sort = 0, slug }) {
  const name = String(title || "").trim();
  if (!name) throw new Error("Нужно название");
  const row = { title: name, slug: slug || slugify(name), sort: Number(sort) || 0 };
  const { data, error } = await client().from("suppliers").insert(row).select("id, slug, title, sort").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function listProducts() {
  const { data, error } = await client()
    .from("products")
    .select("id, title, gender, price, sizes, in_stock, tryon, image_path, categories(slug, title), suppliers(slug, title)")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

async function categoryId(slugOrId) {
  const value = String(slugOrId || "");
  if (!/^[\w-]+$/.test(value)) throw new Error("Категория не найдена");
  const column = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? "id" : "slug";
  const { data, error } = await client().from("categories").select("id").eq(column, value).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Категория не найдена");
  return data.id;
}

async function supplierId(slugOrId) {
  if (!slugOrId) return null;
  const value = String(slugOrId);
  if (!/^[\w-]+$/.test(value)) throw new Error("Поставщик не найден");
  const column = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? "id" : "slug";
  const { data, error } = await client().from("suppliers").select("id").eq(column, value).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Поставщик не найден");
  return data.id;
}

async function putImage(id, source) {
  let bytes;
  let type = "image/jpeg";
  let ext = ".jpg";
  if (source.image_url) {
    const response = await fetch(source.image_url);
    if (!response.ok) throw new Error("Не скачалось фото");
    type = response.headers.get("content-type") || type;
    bytes = Buffer.from(await response.arrayBuffer());
  } else if (source.image_path) {
    bytes = await readFile(source.image_path);
    const lower = source.image_path.toLowerCase();
    if (lower.endsWith(".png")) type = "image/png";
    if (lower.endsWith(".webp")) type = "image/webp";
  } else {
    return null;
  }
  if (type.includes("png")) ext = ".png";
  if (type.includes("webp")) ext = ".webp";
  const imagePath = `${id}${ext}`;
  const { error } = await client().storage.from("garments").upload(imagePath, bytes, { contentType: type, upsert: true });
  if (error) throw new Error(error.message);
  return imagePath;
}

function asSizes(sizes) {
  const list = Array.isArray(sizes) && sizes.length ? sizes : ["S", "M", "L", "XL"];
  return list.map((size) => (
    typeof size === "string" ? { label: size, caption: "" } : { label: String(size.label || ""), caption: String(size.caption || "") }
  )).filter((size) => size.label);
}

export async function createProduct(input) {
  const title = String(input.title || "").trim();
  if (!title) throw new Error("Нужно название");
  const id = input.id || slugify(title);
  const imagePath = await putImage(id, input);
  if (!imagePath) throw new Error("Нужно image_path или image_url");
  const row = {
    id,
    title,
    gender: input.gender,
    category_id: await categoryId(input.category),
    supplier_id: await supplierId(input.supplier),
    price: Number(input.price),
    sizes: asSizes(input.sizes),
    in_stock: input.in_stock !== false,
    tryon: input.tryon !== false,
    image_path: imagePath,
  };
  const { error } = await client().from("products").insert(row);
  if (error) throw new Error(error.message);
  return { id };
}

export async function updateProduct(input) {
  const id = String(input.id || "");
  if (!id) throw new Error("Нужен id");
  const row = {};
  if (input.title) row.title = String(input.title).trim();
  if (input.gender) row.gender = input.gender;
  if (input.category) row.category_id = await categoryId(input.category);
  if (input.supplier !== undefined) row.supplier_id = await supplierId(input.supplier);
  if (input.price !== undefined) row.price = Number(input.price);
  if (input.sizes) row.sizes = asSizes(input.sizes);
  if (input.in_stock !== undefined) row.in_stock = Boolean(input.in_stock);
  if (input.tryon !== undefined) row.tryon = Boolean(input.tryon);
  const imagePath = await putImage(id, input);
  if (imagePath) row.image_path = imagePath;
  const { error } = await client().from("products").update(row).eq("id", id);
  if (error) throw new Error(error.message);
  return { id };
}

export async function importFileCatalog(root) {
  const titles = { top: "Верх", bottom: "Низ", dress: "Платья", outerwear: "Верхняя одежда" };
  const catalog = JSON.parse(await readFile(path.join(root, "data", "catalog.json"), "utf8"));
  const existing = await listCategories();
  const bySlug = new Map(existing.map((entry) => [entry.slug, entry]));
  let sort = existing.reduce((max, entry) => Math.max(max, entry.sort), 0);
  for (const item of catalog) {
    if (!bySlug.has(item.category)) {
      sort += 1;
      const created = await createCategory({
        title: titles[item.category] || item.category,
        slug: item.category,
        sort,
      });
      bySlug.set(created.slug, created);
    }
  }
  for (const item of catalog) {
    const file = path.join(root, item.garment || item.showcase);
    const { data: found } = await client().from("products").select("id").eq("id", item.id).maybeSingle();
    if (found) continue;
    await createProduct({
      id: item.id,
      title: item.title,
      gender: item.gender,
      category: item.category,
      price: item.price,
      sizes: item.sizes,
      in_stock: item.in_stock,
      tryon: item.tryon,
      image_path: file,
    });
  }
}
