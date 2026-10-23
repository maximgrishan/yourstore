import { createClient, SupabaseClient } from "@supabase/supabase-js";

import { env } from "./env";

export function hasDb() {
  return Boolean(env.supabaseUrl && env.supabaseServiceKey);
}

let client: SupabaseClient | null = null;

export function db() {
  if (!hasDb()) throw new Error("База не подключена");
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
