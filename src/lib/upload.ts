import { must, supabase } from "./supabase";

/** Shrinks a photo in the browser, uploads it, and returns its path. */
export async function uploadImage(bucket: "images" | "qr", vendorId: string, file: File): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This file can't be opened as a photo. Try a JPG or PNG.");
  }
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", bucket === "qr" ? 0.95 : 0.82));
  if (!blob) throw new Error("This photo could not be prepared. Try another one.");
  const path = `${vendorId}/${crypto.randomUUID()}.jpg`;
  must(await supabase.storage.from(bucket).upload(path, blob, { contentType: "image/jpeg" }));
  return path;
}
