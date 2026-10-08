import { supabase } from "./supabase";

export const IMAGE_BUCKET = "avatars";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function checkImage(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return "Разрешени формати: JPEG, PNG, WEBP.";
  if (file.size > MAX_IMAGE_BYTES) return "Файлът е по-голям от 5 MB.";
  return null;
}

export async function uploadImage(file: File, folder: string): Promise<string> {
  const err = checkImage(file);
  if (err) throw new Error(err);
  const ext = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error("Upload error:", error);
    throw new Error(error.message.toLowerCase().includes("bucket") ? "Хранилището за снимки още не е настроено." : "Грешка при качване на снимката.");
  }
  return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
