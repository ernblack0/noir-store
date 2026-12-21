/** Client-side image compression: keeps uploads small for Vercel and MongoDB. */
export async function compressImage(file: File, maxDim = 1600, quality = 0.85): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("فقط فایل عکس مجاز است.");
  if (file.type === "image/gif" || file.type === "image/svg+xml") throw new Error("فرمت GIF و SVG پشتیبانی نمی‌شود.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("این عکس قابل خواندن نیست.");
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("مرورگر شما از پردازش عکس پشتیبانی نمی‌کند.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("فشرده‌سازی عکس ناموفق بود.");
  return blob;
}
