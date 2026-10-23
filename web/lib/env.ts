function read(name: string) {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function integer(name: string, fallback: number): number {
  const raw = read(name);
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function optionalInteger(name: string): number | null {
  const raw = read(name);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export const env = {
  get botToken() {
    return read("BOT_TOKEN");
  },
  get replicateToken() {
    return read("REPLICATE_API_TOKEN");
  },
  get replicateModel() {
    return read("REPLICATE_MODEL") || "prunaai/p-image-try-on";
  },
  get supabaseUrl() {
    return read("SUPABASE_URL");
  },
  get supabaseServiceKey() {
    return read("SUPABASE_SERVICE_ROLE_KEY");
  },
  get adminSecret() {
    return read("ADMIN_SECRET");
  },
  get managerChatId() {
    return optionalInteger("MANAGER_CHAT_ID");
  },
  get dailyLimit() {
    return integer("TRYON_DAILY_LIMIT", 5);
  },
  get photoTtlHours() {
    return integer("PHOTO_TTL_HOURS", 24);
  },
  get usdPerRun() {
    return Number(read("USD_PER_RUN") || "0.015");
  },
};
