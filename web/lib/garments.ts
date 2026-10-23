import { readFile } from "fs/promises";
import path from "path";

import { db, hasDb } from "./supabase";
import { ROOT } from "./paths";

export async function readGarment(imagePath: string) {
  if (hasDb() && !imagePath.startsWith("data/")) {
    const { data, error } = await db().storage.from("garments").download(imagePath);
    if (error || !data) throw new Error(error?.message || "Нет фото");
    return Buffer.from(await data.arrayBuffer());
  }
  return readFile(path.resolve(ROOT, imagePath));
}

export async function uploadGarment(imagePath: string, bytes: Buffer, contentType: string) {
  const { error } = await db().storage.from("garments").upload(imagePath, bytes, {
    contentType,
    upsert: true,
  });
  if (error) throw new Error(error.message);
}

export function imageType(name: string) {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}
