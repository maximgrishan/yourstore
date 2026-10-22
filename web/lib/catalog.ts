import { readFile } from "fs/promises";
import path from "path";

import { DATA } from "./paths";

export type Item = {
  id: string;
  title: string;
  gender: string;
  category: string;
  price: number;
  sizes: string[];
  inStock: boolean;
  tryon: boolean;
  showcase: string;
  garment: string;
};

const genders = new Set(["men", "women", "unisex"]);
const categories = new Set(["top", "bottom", "dress", "outerwear"]);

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

let cached: Item[] | null = null;

export async function catalog(): Promise<Item[]> {
  if (cached) return cached;
  const raw = JSON.parse(await readFile(path.join(DATA, "catalog.json"), "utf8")) as Raw[];
  cached = raw
    .filter((entry) => genders.has(entry.gender) && categories.has(entry.category))
    .map((entry) => ({
      id: String(entry.id),
      title: String(entry.title),
      gender: entry.gender,
      category: entry.category,
      price: Number(entry.price),
      sizes: entry.sizes.map(String),
      inStock: Boolean(entry.in_stock),
      tryon: Boolean(entry.tryon),
      showcase: entry.showcase,
      garment: entry.garment,
    }));
  return cached;
}

export async function listItems(gender: string, category: string, offset: number, limit: number) {
  const items = (await catalog()).filter((item) => {
    if (!item.tryon || !item.inStock) return false;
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

export async function findItem(id: string): Promise<Item | null> {
  return (await catalog()).find((item) => item.id === id) ?? null;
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
