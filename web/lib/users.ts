import { createHash } from "crypto";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";

import { env } from "./env";
import { locked, readJson, writeJson } from "./json-file";
import { DATA, PHOTOS, RESULTS } from "./paths";

type UserRecord = {
  consent_at?: string | null;
  photo_path?: string | null;
  photo_sha?: string | null;
  photo_expires?: string | null;
};

type Users = Record<string, UserRecord>;

const usersFile = path.join(DATA, "users.json");

export async function hasConsent(userId: number): Promise<boolean> {
  const users = await readJson<Users>(usersFile, {});
  return Boolean(users[String(userId)]?.consent_at);
}

export async function setConsent(userId: number): Promise<void> {
  await locked(async () => {
    const users = await readJson<Users>(usersFile, {});
    const record = users[String(userId)] ?? {};
    record.consent_at = new Date().toISOString();
    users[String(userId)] = record;
    await writeJson(usersFile, users);
  });
}

export async function activePhoto(userId: number): Promise<string | null> {
  const users = await readJson<Users>(usersFile, {});
  const record = users[String(userId)];
  if (!record?.photo_path || !record.photo_expires) return null;
  const expires = Date.parse(record.photo_expires);
  const file = safePhoto(record.photo_path);
  if (!file || Number.isNaN(expires) || expires <= Date.now()) {
    await clearPhoto(userId);
    return null;
  }
  return file;
}

export async function savePhoto(userId: number, bytes: Buffer): Promise<string> {
  await mkdir(PHOTOS, { recursive: true });
  const dest = path.join(PHOTOS, `${userId}.jpg`);
  await writeFile(dest, bytes);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const expires = new Date(Date.now() + env.photoTtlHours * 60 * 60 * 1000).toISOString();
  await locked(async () => {
    const users = await readJson<Users>(usersFile, {});
    const record = users[String(userId)] ?? {};
    record.photo_path = path.posix.join("data/photos", `${userId}.jpg`);
    record.photo_sha = digest;
    record.photo_expires = expires;
    users[String(userId)] = record;
    await writeJson(usersFile, users);
  });
  return dest;
}

export async function clearPhoto(userId: number): Promise<void> {
  const users = await readJson<Users>(usersFile, {});
  const file = safePhoto(users[String(userId)]?.photo_path || "");
  await locked(async () => {
    const current = await readJson<Users>(usersFile, {});
    const record = current[String(userId)] ?? {};
    record.photo_path = null;
    record.photo_sha = null;
    record.photo_expires = null;
    current[String(userId)] = record;
    await writeJson(usersFile, current);
  });
  if (file) await rm(file, { force: true });
}

function safePhoto(relative: string): string | null {
  if (!relative) return null;
  const file = path.resolve(DATA, "..", relative);
  const rel = path.relative(path.resolve(PHOTOS), file);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return file;
}

export async function readPhoto(file: string): Promise<Buffer> {
  return readFile(file);
}
