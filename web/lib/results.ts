import { appendFile, mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

import { locked } from "./json-file";
import { DATA, RESULTS } from "./paths";

export type ResultMeta = {
  tryon_id: string;
  user_id: number;
  garment_id: string;
  size: string;
  created: string;
};

const logFile = path.join(DATA, "analytics.jsonl");

export function validTryonId(id: string): boolean {
  return /^[a-f0-9]{32}$/.test(id);
}

export async function saveResult(meta: ResultMeta, bytes: Buffer): Promise<void> {
  if (!validTryonId(meta.tryon_id)) throw new Error("bad id");
  await mkdir(RESULTS, { recursive: true });
  await writeFile(path.join(RESULTS, `${meta.tryon_id}.jpg`), bytes);
  await writeFile(path.join(RESULTS, `${meta.tryon_id}.json`), JSON.stringify(meta, null, 2), "utf8");
}

export async function loadResult(id: string): Promise<(ResultMeta & { image: string }) | null> {
  if (!validTryonId(id)) return null;
  const image = path.join(RESULTS, `${id}.jpg`);
  const metaPath = path.join(RESULTS, `${id}.json`);
  try {
    const meta = JSON.parse(await readFile(metaPath, "utf8")) as ResultMeta;
    await readFile(image);
    return { ...meta, image };
  } catch {
    return null;
  }
}

export async function appendEvent(fields: Record<string, unknown>): Promise<void> {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...fields }) + "\n";
  await locked(async () => {
    await mkdir(DATA, { recursive: true });
    await appendFile(logFile, line, "utf8");
  });
}

export async function hasOrder(tryonId: string): Promise<boolean> {
  try {
    const text = await readFile(logFile, "utf8");
    return text.split("\n").some((line) => {
      if (!line.trim()) return false;
      try {
        const event = JSON.parse(line) as { type?: string; tryon_id?: string };
        return event.type === "order" && event.tryon_id === tryonId;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}
