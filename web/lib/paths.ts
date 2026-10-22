import path from "path";

export const ROOT = path.resolve(process.cwd(), "..");
export const DATA = path.join(ROOT, "data");
export const PHOTOS = path.join(DATA, "photos");
export const RESULTS = path.join(DATA, "results");
export const CACHE = path.join(DATA, "cache");
