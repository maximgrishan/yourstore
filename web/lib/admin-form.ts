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
    sizes: String(form.get("sizes") || "").split(","),
    inStock: form.get("inStock") === "true",
    tryon: form.get("tryon") === "true",
    file: file instanceof File && file.size > 0
      ? { name: file.name, bytes: Buffer.from(await file.arrayBuffer()), type: file.type }
      : undefined,
  };
}
