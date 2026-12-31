import { ObjectId } from "mongodb";
import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache } from "@/lib/data";

export const dynamic = "force-dynamic";

type PosterDoc = { id?: string; mediaType?: string; mediaUrl?: string; posterThumbnail?: string; headline?: string; slogan?: string; [k: string]: unknown };

const mediaId = (url: string) => {
  const m = /\/api\/media\/([a-f0-9]{24})(?:$|[?#])/i.exec(url);
  return m ? m[1] : "";
};

/** Admin: list every uploaded video used by hero posters and products. */
export const GET = route(async () => {
  await requireAdmin();
  const db = await getDb();
  const [products, settings] = await Promise.all([
    db.collection("products").find({ "videos.0": { $exists: true } }).project({ name: 1, videos: 1 }).toArray(),
    db.collection("settings").findOne({ _id: "hero_posters" as never }),
  ]);
  const posters = (Array.isArray(settings?.posters) ? settings!.posters : []) as PosterDoc[];

  type Entry = { key: string; source: "product" | "poster"; ownerId: string; ownerName: string; url: string };
  const entries: Entry[] = [];
  for (const p of products) {
    const name = (p.name as { fa?: string; en?: string } | undefined)?.fa || (p.name as { en?: string } | undefined)?.en || "محصول";
    for (const url of (Array.isArray(p.videos) ? p.videos : []) as string[]) {
      if (typeof url === "string" && url) entries.push({ key: `product:${p._id}:${url}`, source: "product", ownerId: String(p._id), ownerName: String(name), url });
    }
  }
  for (const p of posters) {
    if (p.mediaType === "video" && typeof p.mediaUrl === "string" && p.mediaUrl) {
      entries.push({
        key: `poster:${String(p.id || "")}:${p.mediaUrl}`,
        source: "poster",
        ownerId: String(p.id || ""),
        ownerName: String(p.headline || p.slogan || "پوستر هیرو"),
        url: p.mediaUrl,
      });
    }
  }

  const ids = [...new Set(entries.map((e) => mediaId(e.url)).filter(Boolean))].map((id) => new ObjectId(id));
  const docs = ids.length
    ? await db.collection("media").find({ _id: { $in: ids } }).project({ size: 1, contentType: 1, createdAt: 1 }).toArray()
    : [];
  const meta = new Map(docs.map((d) => [String(d._id), d]));

  const videos = entries.map((e) => {
    const d = meta.get(mediaId(e.url));
    return {
      ...e,
      size: Number(d?.size) || 0,
      mime: String(d?.contentType || "video/webm"),
      createdAt: d?.createdAt instanceof Date ? d.createdAt.toISOString() : "",
    };
  });

  return ok({ videos });
});

/** Admin: delete a video from its poster/product and remove the file when nothing else uses it. */
export const DELETE = route(async (req: Request) => {
  await requireAdmin();
  const body = (await readJson(req)) as { source?: string; url?: string; ownerId?: string };
  const url = String(body.url || "");
  const ownerId = String(body.ownerId || "");
  if (!url) throw new ApiError("ویدیو مشخص نشده است.", 422);

  const db = await getDb();
  if (body.source === "product") {
    if (!ObjectId.isValid(ownerId)) throw new ApiError("شناسه محصول نامعتبر است.", 422);
    await db.collection("products").updateOne({ _id: new ObjectId(ownerId) }, { $pull: { videos: url } } as never);
  } else if (body.source === "poster") {
    const doc = await db.collection("settings").findOne({ _id: "hero_posters" as never });
    const list = (Array.isArray(doc?.posters) ? doc!.posters : []) as PosterDoc[];
    const next = list.map((p) => (String(p.id) === ownerId && p.mediaUrl === url ? { ...p, mediaUrl: "", mediaType: "image", posterThumbnail: "", srcSet: undefined } : p));
    await db.collection("settings").updateOne(
      { _id: "hero_posters" as never },
      { $set: { posters: next, updatedAt: new Date() } },
      { upsert: true }
    );
  } else {
    throw new ApiError("نوع ویدیو نامعتبر است.", 422);
  }

  clearDataCache();

  // Delete the stored file only when no product or poster still points to it.
  const id = mediaId(url);
  if (id) {
    const [stillProduct, settings] = await Promise.all([
      db.collection("products").countDocuments({ videos: url }),
      db.collection("settings").findOne({ _id: "hero_posters" as never }),
    ]);
    const stillPoster = ((Array.isArray(settings?.posters) ? settings!.posters : []) as PosterDoc[]).some((p) => p.mediaUrl === url);
    if (!stillProduct && !stillPoster) await db.collection("media").deleteOne({ _id: new ObjectId(id) });
  }

  return ok({ ok: true });
});
