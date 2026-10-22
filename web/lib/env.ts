function integer(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function optionalInteger(name: string): number | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export const env = {
  botToken: process.env.BOT_TOKEN?.trim() ?? "",
  replicateToken: process.env.REPLICATE_API_TOKEN?.trim() ?? "",
  managerChatId: optionalInteger("MANAGER_CHAT_ID"),
  dailyLimit: integer("TRYON_DAILY_LIMIT", 5),
  photoTtlHours: integer("PHOTO_TTL_HOURS", 24),
  usdPerRun: Number(process.env.USD_PER_RUN?.trim() || "0.015"),
};
