import sharp from "sharp";

const maxBytes = 10 * 1024 * 1024;

export class PhotoError extends Error {}

export async function normalizePhoto(bytes: Buffer): Promise<Buffer> {
  if (bytes.length > maxBytes) {
    throw new PhotoError("Файл больше 10 МБ. Пришлите фото поменьше.");
  }
  try {
    const image = sharp(bytes, { failOn: "none" }).rotate();
    const meta = await image.metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) {
      throw new PhotoError("Нужна фотография JPEG, PNG или WEBP.");
    }
    if (!meta.height || meta.height < 1000) {
      throw new PhotoError(
        "Слишком маленькое разрешение. Нужна высота хотя бы 1000 пикселей.",
      );
    }
    return await image.jpeg({ quality: 90 }).toBuffer();
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    throw new PhotoError("Не получилось прочитать фото. Пришлите другое.");
  }
}
