import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import type { HeroPoster } from "@/lib/hero-posters";

const MAX_POSTERS = 5;

export const dynamic = "force-dynamic";

/** Admin: persist the hero posters in MongoDB so every visitor sees them. */
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const body = (await readJson(req)) as { posters?: unknown };
  if (!Array.isArray(body.posters)) throw new ApiError("فهرست پوسترها نامعتبر است.", 422);
  const posters = (body.posters as HeroPoster[])
    .filter((p) => p && typeof p.id === "string")
    .slice(0, MAX_POSTERS)
    .map((p) => ({
      id: String(p.id),
      mediaType: p.mediaType === "video" ? "video" : "image",
      mediaUrl: String(p.mediaUrl || ""),
      srcSet: p.srcSet ? String(p.srcSet) : undefined,
      posterThumbnail: String(p.posterThumbnail || ""),
      slogan: String(p.slogan || "").slice(0, 120),
      headline: String(p.headline || "").slice(0, 120),
      subcopy: String(p.subcopy || "").slice(0, 240),
      ctaLabel: String(p.ctaLabel || "").slice(0, 40),
      ctaHref: String(p.ctaHref || "").slice(0, 300),
      dir: p.dir === "rtl" || p.dir === "ltr" ? p.dir : "auto",
      linkedProductId: p.linkedProductId ? String(p.linkedProductId) : undefined,
      active: p.active !== false,
    }));
  for (const p of posters) {
    if (p.mediaUrl && !/^(https:\/\/|\/|blob:)/.test(p.mediaUrl)) throw new ApiError("آدرس رسانه پوستر نامعتبر است.", 422);
  }
  const db = await getDb();
  await db.collection("settings").updateOne(
    { _id: "hero_posters" as never },
    { $set: { posters, updatedAt: new Date() } },
    { upsert: true }
  );
  return ok({ posters });
});
