import { env } from "./env";
import { lookupCache, putCache } from "./cache";

const model = env.replicateModel;
const predictUrl = `https://api.replicate.com/v1/models/${model}/predictions`;
const filesUrl = "https://api.replicate.com/v1/files";

export class TryOnError extends Error {}

const busy = new Set<number>();

export function markBusy(userId: number): boolean {
  if (busy.has(userId)) return false;
  busy.add(userId);
  return true;
}

export function clearBusy(userId: number): void {
  busy.delete(userId);
}

export async function tryOn(person: Buffer, garment: Buffer, garmentId: string): Promise<{ bytes: Buffer; cacheHit: boolean; predictTime: number; cost: number }> {
  const cached = await lookupCache(person, garmentId);
  if (cached) return { bytes: cached, cacheHit: true, predictTime: 0, cost: 0 };
  if (!env.replicateToken) throw new TryOnError("Нет токена Replicate");
  const uploaded: string[] = [];
  let predictionId: string | null = null;
  let finished = false;
  try {
    const personUrl = await upload(person, "person.jpg", uploaded);
    const garmentUrl = await upload(garment, "garment.jpg", uploaded);
    const created = await createPrediction(personUrl, garmentUrl);
    predictionId = typeof created.id === "string" ? created.id : null;
    const done = await waitPrediction(created);
    finished = true;
    if (done.status !== "succeeded") throw new TryOnError(String(done.error || done.status));
    const bytes = await downloadOutput(done.output);
    await putCache(person, garmentId, bytes);
    const predictTime = Number(done.metrics?.predict_time || 0);
    return { bytes, cacheHit: false, predictTime, cost: env.usdPerRun };
  } finally {
    if (predictionId && !finished) {
      await fetch(`https://api.replicate.com/v1/predictions/${predictionId}/cancel`, {
        method: "POST",
        headers: auth(),
      }).catch(() => undefined);
    }
    await Promise.all(
      uploaded.map((id) =>
        fetch(`${filesUrl}/${id}`, { method: "DELETE", headers: auth() }).catch(() => undefined),
      ),
    );
  }
}

async function upload(bytes: Buffer, name: string, uploaded: string[]): Promise<string> {
  const body = new FormData();
  body.append("content", new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }), name);
  const response = await fetch(filesUrl, { method: "POST", headers: auth(), body });
  if (!response.ok) throw new TryOnError(await response.text());
  const json = (await response.json()) as { id?: string; urls?: { get?: string } };
  if (!json.id || !json.urls?.get) throw new TryOnError("Файл не загрузился");
  uploaded.push(json.id);
  return json.urls.get;
}

async function createPrediction(personUrl: string, garmentUrl: string): Promise<Prediction> {
  const response = await fetch(predictUrl, {
    method: "POST",
    headers: { ...auth(), "Content-Type": "application/json", Prefer: "wait=60" },
    body: JSON.stringify({
      input: {
        person_image: personUrl,
        garment_images: [garmentUrl],
        prompt: "Put the garment from the product photo on the person. Keep the person's face, pose and background.",
        preserve_input_size: true,
        turbo: false,
      },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new TryOnError(await response.text());
  return (await response.json()) as Prediction;
}

async function waitPrediction(prediction: Prediction): Promise<Prediction> {
  const deadline = Date.now() + 120_000;
  let current = prediction;
  while (current.status !== "succeeded" && current.status !== "failed" && current.status !== "canceled") {
    if (Date.now() > deadline) throw new TryOnError("timeout");
    if (!current.id) throw new TryOnError("no id");
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const response = await fetch(`https://api.replicate.com/v1/predictions/${current.id}`, { headers: auth() });
    if (!response.ok) throw new TryOnError(await response.text());
    current = (await response.json()) as Prediction;
  }
  return current;
}

async function downloadOutput(output: unknown): Promise<Buffer> {
  const url = Array.isArray(output) ? output[0] : output;
  if (typeof url !== "string") throw new TryOnError("Пустой ответ модели");
  const response = await fetch(url);
  if (!response.ok) throw new TryOnError("Не скачался результат");
  return Buffer.from(await response.arrayBuffer());
}

function auth(): Record<string, string> {
  return { Authorization: `Bearer ${env.replicateToken}` };
}

type Prediction = {
  id?: string;
  status?: string;
  error?: string;
  output?: unknown;
  metrics?: { predict_time?: number };
};
