import { Client } from "@gradio/client";
import { ObjectId } from "mongodb";
import { ApiError, ok, readJson, requireUser, route } from "@/lib/api";
import { getProduct, getSettings } from "@/lib/data";
import { getDb } from "@/lib/mongo";
import { colorDef } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Online try-on with a monthly per-user quota (default 5 tries per account each month).
 *
 * Providers (TRYON_PROVIDER):
 *  - "hf"     FREE. Hugging Face Space IDM-VTON through @gradio/client. Optional HF_TOKEN raises your free GPU quota.
 *  - "gemini" Paid Gemini-compatible image model (TRYON_API_KEY). Used automatically when a key is set.
 */
/** Monthly tokens per user: set in the admin panel (Settings). Env is only the fallback. */
async function getLimit(): Promise<number> {
  try {
    const s = await getSettings();
    if (Number.isFinite(s.tryonLimit)) return Math.max(0, Math.min(200, Math.trunc(s.tryonLimit)));
  } catch {
    /* fall through to env */
  }
  return Number(process.env.TRYON_USER_LIMIT || process.env.TRYON_DAILY_LIMIT || 5);
}
const provider = () => (process.env.TRYON_PROVIDER || (process.env.TRYON_API_KEY ? "gemini" : "hf")).toLowerCase();

const PROMPT =
  "You are a world-class virtual try-on artist and retoucher. Image 1 is a real photo of a person. Image 2 is a clean product photo of ONE garment on a plain studio backdrop. " +
  "GOAL: produce one photorealistic photo of the SAME person from Image 1 actually wearing the garment from Image 2 on their upper body, as if a photographer took the picture in the same moment.\n" +
  "Step 1 — Remove old clothes: where the new garment will sit, completely erase the person's existing top, jacket, print, collar or straps. Never keep, blend, ghost or let the old garment peek out at the neck, sleeves, hem or waist.\n" +
  "Step 2 — Use only the garment: isolate the garment from Image 2 and discard its background, hanger, mannequin, model, props, text and shadow. Never paste or collage Image 2 into the scene.\n" +
  "Step 3 — Fit the body: align shoulders, collar, sleeve length, cuffs, chest, hem and zipper/buttons to the person's real anatomy and pose. Use correct scale and perspective, natural drape and gravity, realistic fabric folds and wrinkles at the elbows, waist and armpits, and correct occlusion behind arms, hands, hair and chin. Edges must blend into the photo with soft contact shadows — no cut-out outline, no halo, no floating garment, no melted skin or extra limbs.\n" +
  "Step 4 — Match the scene: copy the original photo's light direction, soft shadows, color temperature, white balance, exposure, grain, lens blur and resolution so the garment belongs in the shot.\n" +
  "Step 5 — Preserve identity and product: keep the person's face, hair, skin tone, body proportions, pose, hands, background and framing unchanged. Preserve the garment's exact color, shade, fabric texture, weave, stitching, cut, pockets, hardware and logos from Image 2. If it has a hood, leave the hood down so the face stays visible.\n" +
  "OUTPUT: one single seamless full-frame photo of the person wearing the new garment. No collage, no split screen, no before/after, no text, no border, no watermark. If any part is uncertain, prefer a clean natural fabric result over a visible paste.";

type ImageData = { bytes: Buffer; mime: string };

async function loadGarment(url: string, reqUrl: string): Promise<ImageData> {
  // Product photos stored in our database are read directly (no HTTP round trip).
  const media = /\/api\/media\/([a-f0-9]{24})(?:$|[?#])/i.exec(url);
  if (media) {
    const doc = await (await getDb()).collection("media").findOne({ _id: new ObjectId(media[1]) });
    if (doc?.data) {
      const bytes: Uint8Array = doc.data.buffer ? new Uint8Array(doc.data.buffer) : new Uint8Array(doc.data);
      return { bytes: Buffer.from(bytes), mime: String(doc.contentType || "image/jpeg") };
    }
  }
  const res = await fetch(new URL(url, reqUrl), { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new ApiError("عکس محصول خوانده نشد.", 502);
  return {
    bytes: Buffer.from(await res.arrayBuffer()),
    mime: res.headers.get("content-type") || "image/jpeg",
  };
}

async function viaGemini(personMime: string, personB64: string, garment: ImageData, instruction: string): Promise<string> {
  const key = process.env.TRYON_API_KEY;
  if (!key) throw new ApiError("پرو آنلاین هنوز فعال نشده است.", 503);
  const inline = (mimeType: string, data: string) => ({ inlineData: { mimeType, data } });
  const base = process.env.TRYON_BASE_URL || "https://api.avalai.ir";
  const model = process.env.TRYON_MODEL || "gemini-3.1-flash-image";
  const res = await fetch(`${base}/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(110000),
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: PROMPT + instruction },
            inline(personMime, personB64),
            inline(garment.mime === "image/png" ? "image/png" : garment.mime === "image/webp" ? "image/webp" : "image/jpeg", garment.bytes.toString("base64")),
          ],
        },
      ],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"], temperature: 1, candidateCount: 1 },
    }),
  });
  const json = await res.json().catch(() => null);
  const out = json?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData)?.inlineData;
  if (!res.ok || !out) {
    console.error("[tryon:gemini]", res.status, JSON.stringify(json)?.slice(0, 500));
    throw new Error("gemini failed");
  }
  return `data:${out.mimeType};base64,${out.data}`;
}

async function viaHuggingFace(personMime: string, personB64: string, garment: ImageData, description: string): Promise<string> {
  const token = process.env.HF_TOKEN as `hf_${string}` | undefined;
  const space = process.env.HF_TRYON_SPACE || "yisol/IDM-VTON";
  const person = new Blob([Uint8Array.from(Buffer.from(personB64, "base64"))], { type: personMime });
  const garm = new Blob([Uint8Array.from(garment.bytes)], { type: garment.mime });
  const run = async () => {
    const client = await Client.connect(space, token ? { token } : {});
    const result = await client.predict("/tryon", {
      dict: { background: person, layers: [], composite: null },
      garm_img: garm,
      garment_des: description,
      is_checked: true,
      is_checked_crop: false,
      denoise_steps: 48,
      // A fresh seed each run avoids the same fixed artifacts on every try-on.
      seed: Math.floor(Math.random() * 2147483000) + 1,
    });
    const first = (result.data as unknown[])[0] as { url?: string; path?: string } | undefined;
    if (!first?.url) throw new Error("no image in response");
    const img = await fetch(first.url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(30000) });
    if (!img.ok) throw new Error(`image download ${img.status}`);
    return `data:${img.headers.get("content-type") || "image/png"};base64,${Buffer.from(await img.arrayBuffer()).toString("base64")}`;
  };
  return Promise.race([run(), new Promise<string>((_, no) => setTimeout(() => no(new Error("timeout")), 110000))]);
}

/** Human-readable colour name for the selected swatch (built-in or custom #hex~name). */
function colorLabel(color: string | undefined, productColors: string[]): string {
  if (!color) return "";
  const custom = productColors.find((c) => c === color && c.startsWith("#"));
  if (custom) {
    const parts = custom.split("~");
    const def = colorDef(custom);
    return parts[1] || def?.name?.en || "";
  }
  return colorDef(color)?.name?.en || "";
}

/** Start of the current month (Tehran time) and the start of the next one. */
function monthWindow(now = new Date()) {
  const tehran = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Tehran" }));
  const start = new Date(tehran.getFullYear(), tehran.getMonth(), 1, 0, 0, 0);
  const end = new Date(tehran.getFullYear(), tehran.getMonth() + 1, 1, 0, 0, 0);
  // Convert the Tehran wall-clock boundary back to a real UTC instant.
  const offsetMs = now.getTime() - tehran.getTime();
  return { start: new Date(start.getTime() + offsetMs), end: new Date(end.getTime() + offsetMs) };
}

async function quota(email: string) {
  const usage = (await getDb()).collection("tryon_usage");
  const limit = await getLimit();
  const { start, end } = monthWindow();
  // Each user gets a fresh allowance every month.
  const used = await usage.countDocuments({ user: email, at: { $gte: start, $lt: end } });
  return { usage, limit, used, remaining: Math.max(0, limit - used), resetAt: end.toISOString() };
}

/** Remaining tries for the signed-in user this month (shown in the UI). */
export const GET = route(async () => {
  const user = await requireUser();
  const { limit, used, remaining, resetAt } = await quota(user.email);
  return ok({ limit, used, remaining, resetAt, provider: provider() });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const { productId, photo, color, garment: garmentData } = (await readJson(req)) as {
    productId?: string;
    photo?: string;
    color?: string;
    garment?: string;
  };
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(photo || ""));
  if (!m || m[2].length > 6_000_000) throw new ApiError("عکس معتبر نیست.", 422);
  const product = await getProduct(String(productId || ""));
  if (!product?.images[0]) throw new ApiError("عکس این محصول موجود نیست.", 404);

  const { usage, limit, remaining, resetAt } = await quota(user.email);
  if (remaining <= 0) {
    throw new ApiError(
      limit <= 0
        ? "پرو آنلاین در حال حاضر موقتاً غیرفعال است."
        : `سهمیهٔ ماهانهٔ پرو آنلاین شما (${limit} بار در ماه) تمام شده است. اول ماه بعد دوباره ${limit} بار شارژ می‌شود.`,
      429
    );
  }

  // Prefer the cleaned garment sent by the browser (background removed, centred, squared).
  let garment: ImageData;
  const gm = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(garmentData || ""));
  if (gm && gm[2].length <= 5_000_000) {
    garment = { bytes: Buffer.from(gm[2], "base64"), mime: gm[1] };
  } else {
    garment = await loadGarment(product.images[0], req.url);
  }

  const cLabel = colorLabel(color, product.colors);
  const baseLabel = colorLabel(product.color, product.colors);
  const recolorText =
    color && color !== product.color
      ? cLabel
        ? ` The garment color is ${cLabel}${/^#/.test(color) && !color.includes("~") ? ` (${color.slice(0, 7)})` : ""}; recolor the garment to this exact color, keeping texture and details.`
        : ` Recolor the garment to ${String(color).slice(0, 30)}.`
      : "";
  const details = [product.name.en || product.name.fa, product.brand && product.brand !== "NOIR" ? product.brand : "", cLabel || baseLabel, product.info.en]
    .filter(Boolean)
    .join(", ")
    .slice(0, 180) || "garment";

  // count the try before running it, and give it back if the provider fails
  const entry = await usage.insertOne({ user: user.email, at: new Date(), product: product.id });
  try {
    const image =
      provider() === "gemini"
        ? await viaGemini(m[1], m[2], garment, recolorText)
        : await viaHuggingFace(m[1], m[2], garment, details);
    return ok({ image, remaining: remaining - 1, limit, resetAt });
  } catch (e) {
    await usage.deleteOne({ _id: entry.insertedId });
    if (e instanceof ApiError) throw e;
    console.error("[tryon]", provider(), (e as Error).message);
    const busy = /quota|queue|GPU|timeout|sleep|runtime/i.test((e as Error).message);
    throw new ApiError(busy ? "سرویس رایگان پرو الان شلوغ است. چند دقیقه بعد دوباره تلاش کنید؛ این بار از سهمیهٔ شما کم نشد." : "ساخت تصویر ناموفق بود. با یک عکس واضح و روبه‌رو دوباره تلاش کنید؛ از سهمیهٔ شما کم نشد.", 502);
  }
});
