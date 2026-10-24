function parseSizes(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.map((entry) => ({
        label: String((entry as { label?: unknown })?.label || "").trim(),
        caption: String((entry as { caption?: unknown })?.caption || "").trim(),
        chest: String((entry as { chest?: unknown })?.chest || "").trim(),
        waist: String((entry as { waist?: unknown })?.waist || "").trim(),
        hips: String((entry as { hips?: unknown })?.hips || "").trim(),
      }));
    }
  } catch {
    return raw.split(",").map((label) => ({ label: label.trim(), caption: "", chest: "", waist: "", hips: "" }));
  }
  return [];
}

export async function readProduct(request: Request, id?: string) {
  const form = await request.formData();
  const file = form.get("image");
  return {
    id,
    title: String(form.get("title") || ""),
    gender: String(form.get("gender") || ""),
    categoryId: String(form.get("categoryId") || ""),
    supplierId: String(form.get("supplierId") || ""),
    price: Number(form.get("price") || "0"),
    sizes: parseSizes(String(form.get("sizes") || "")),
    inStock: form.get("inStock") === "true",
    tryon: form.get("tryon") === "true",
    file: file instanceof File && file.size > 0
      ? { name: file.name, bytes: Buffer.from(await file.arrayBuffer()), type: file.type }
      : undefined,
  };
}
