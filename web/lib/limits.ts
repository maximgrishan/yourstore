import path from "path";

import { env } from "./env";
import { locked, readJson, writeJson } from "./json-file";
import { DATA } from "./paths";

type Limits = Record<string, Record<string, number>>;

const file = path.join(DATA, "limits.json");

function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(new Date());
}

export async function limitLeft(userId: number): Promise<number> {
  const data = await readJson<Limits>(file, {});
  const used = data[String(userId)]?.[today()] ?? 0;
  return Math.max(0, env.dailyLimit - used);
}

export async function incrementLimit(userId: number): Promise<void> {
  const day = today();
  await locked(async () => {
    const data = await readJson<Limits>(file, {});
    const bucket = data[String(userId)] ?? {};
    bucket[day] = (bucket[day] ?? 0) + 1;
    data[String(userId)] = bucket;
    await writeJson(file, data);
  });
}
