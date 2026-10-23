import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

import { env } from "./env";

export const adminCookieName = "ys_admin";

export function adminToken() {
  if (!env.adminSecret) return "";
  return createHmac("sha256", env.adminSecret).update("admin").digest("hex");
}

export function tokensMatch(got: string) {
  const token = adminToken();
  if (!token || got.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(token));
}

export async function isAdmin() {
  const got = (await cookies()).get(adminCookieName)?.value ?? "";
  return tokensMatch(got);
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  };
}
