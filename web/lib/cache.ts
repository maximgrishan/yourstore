import { createHash } from "crypto";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";

import { locked, readJson, writeJson } from "./json-file";
import { CACHE, ROOT } from "./paths";

type Index = Record<string, { path: string; created: string }>;

const indexFile = path.join(CACHE, "index.json");

function key(person: Buffer, garmentId: string): string {
  return `${createHash("sha256").update(person).digest("hex")}:${garmentId}`;
}

export async function lookupCache(person: Buffer, garmentId: string): Promise<Buffer | null> {
  const index = await readJson<Index>(indexFile, {});
  const record = index[key(person, garmentId)];
  if (!record?.path) return null;
  const file = path.resolve(ROOT, record.path);
  const rel = path.relative(path.resolve(CACHE), file);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  try {
    return await readFile(file);
  } catch {
    return null;
  }
}

export async function putCache(person: Buffer, garmentId: string, data: Buffer): Promise<void> {
  const cacheKey = key(person, garmentId);
  const name = createHash("sha256").update(cacheKey).digest("hex") + ".jpg";
  await mkdir(CACHE, { recursive: true });
  await writeFile(path.join(CACHE, name), data);
  await locked(async () => {
    const index = await readJson<Index>(indexFile, {});
    index[cacheKey] = {
      path: path.posix.join("data/cache", name),
      created: new Date().toISOString(),
    };
    await writeJson(indexFile, index);
  });
}

export async function purgeCache(ttlHours: number): Promise<void> {
  const cutoff = Date.now() - ttlHours * 60 * 60 * 1000;
  await locked(async () => {
    const index = await readJson<Index>(indexFile, {});
    let changed = false;
    for (const [cacheKey, record] of Object.entries(index)) {
      const created = Date.parse(record.created);
      if (Number.isNaN(created) || created > cutoff) continue;
      const file = path.resolve(ROOT, record.path);
      const rel = path.relative(path.resolve(CACHE), file);
      if (!rel.startsWith("..") && !path.isAbsolute(rel)) await rm(file, { force: true });
      delete index[cacheKey];
      changed = true;
    }
    if (changed) await writeJson(indexFile, index);
  });
}
