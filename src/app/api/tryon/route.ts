import { ApiError, ok, readJson, requireUser, route } from "@/lib/api";
import { getProduct } from "@/lib/data";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PROMPT = "Image 1 is a photo of a person. Image 2 is a product photo of a garment. Edit image 1 so the person is really wearing that garment in place of the matching clothing, with natural fit, folds, occlusion by arms and hands, and matching light. Keep the face, hair, identity, pose, body shape, background and framing unchanged. Keep the garment's exact color, cut, details and logos, and ignore its backdrop. If it has a hood, leave the hood down so the face stays fully visible. Return only the edited photo.";

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const key = process.env.TRYON_API_KEY;
  if (!key) throw new ApiError("پرو آنلاین هنوز فعال نشده است.", 503);
  const { productId, photo, color } = (await readJson(req)) as { productId?: string; photo?: string; color?: string };
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(photo || ""));
  if (!m || m[2].length > 6_000_000) throw new ApiError("عکس معتبر نیست.", 422);
  const product = await getProduct(String(productId || ""));
  if (!product?.images[0]) throw new ApiError("عکس این محصول موجود نیست.", 404);

  const usage = (await getDb()).collection("tryon_usage");
  const used = await usage.countDocuments({ user: user.email, at: { $gt: new Date(Date.now() - 86400000) } });
  if (used >= Number(process.env.TRYON_DAILY_LIMIT || 5)) throw new ApiError("سهمیهٔ پرو امروز شما تمام شده است.", 429);

  const garment = await fetch(new URL(product.images[0], req.url));
  if (!garment.ok) throw new ApiError("عکس محصول خوانده نشد.", 502);
  const shades = product.colors.filter((c) => c.startsWith("#"));
  const recolor = color && shades.indexOf(color) > 0 ? ` Recolor the garment to ${color.slice(0, 7)}, keeping its texture and details.` : "";
  const inline = (mimeType: string, data: string) => ({ inlineData: { mimeType, data } });
  const entry = await usage.insertOne({ user: user.email, at: new Date() });
  try {
    const base = process.env.TRYON_BASE_URL || "https://api.avalai.ir";
    const model = process.env.TRYON_MODEL || "gemini-3.1-flash-image";
    const res = await fetch(`${base}/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(110000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: PROMPT + recolor }, inline(m[1], m[2]), inline(garment.headers.get("content-type") || "image/jpeg", Buffer.from(await garment.arrayBuffer()).toString("base64"))] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
    });
    const json = await res.json().catch(() => null);
    const out = json?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData)?.inlineData;
    if (!res.ok || !out) {
      console.error("[tryon]", res.status, JSON.stringify(json)?.slice(0, 500));
      throw new ApiError("ساخت تصویر ناموفق بود. با یک عکس واضح و روبه‌رو دوباره تلاش کنید.", 502);
    }
    return ok({ image: `data:${out.mimeType};base64,${out.data}` });
  } catch (e) {
    await usage.deleteOne({ _id: entry.insertedId });
    throw e;
  }
});
