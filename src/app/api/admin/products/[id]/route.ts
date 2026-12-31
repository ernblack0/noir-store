import { ObjectId } from "mongodb";
import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache, getCategories, getProduct } from "@/lib/data";
import { normalizeInventory, productInputSchema } from "@/lib/product-schema";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = route(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) throw new ApiError("شناسه محصول نامعتبر است.", 422);
  const input = productInputSchema.parse(await readJson(req));
  const categories = await getCategories();
  if (!categories.some((c) => c.key === input.kind)) throw new ApiError("دسته‌بندی انتخاب‌شده وجود ندارد.", 422);

  const db = await getDb();
  const existing = await db.collection("products").findOne({ _id: new ObjectId(id) });
  if (!existing) throw new ApiError("محصول پیدا نشد.", 404);

  const colors = [...new Set([input.color, ...input.colors])];
  await db.collection("products").updateOne(
    { _id: new ObjectId(id) },
    {
      $set: {
        kind: input.kind,
        name: input.name,
        info: input.info,
        brand: input.brand,
        price: input.price,
    sku: input.sku,
    oldPrice: input.oldPrice,
    reorder: input.reorder,
    featured: input.featured,
    slots: input.slots,
    allowReuse: input.allowReuse,
        color: input.color,
        colors,
        images: input.images,
        videos: input.videos,
        updatedAt: new Date(),
      },
    }
  );

  const rows = normalizeInventory(colors, input.inventory);
  for (const row of rows) {
    await db.collection("inventory").updateOne(
      { productId: id, color: row.color, size: row.size },
      { $set: { qty: row.qty, updatedAt: new Date() }, $setOnInsert: { productId: id, color: row.color, size: row.size } },
      { upsert: true }
    );
  }
  await db.collection("inventory").deleteMany({ productId: id, color: { $nin: colors } });

  // Remove media that is no longer referenced by this product.
  const oldImages: string[] = Array.isArray(existing.images) ? existing.images : [];
  const oldVideos: string[] = Array.isArray(existing.videos) ? existing.videos : [];
  const removed = [...oldImages.filter((img) => !input.images.includes(img)), ...oldVideos.filter((vid) => !input.videos.includes(vid))];
  const removedIds = removed
    .map((img) => img.split("/").pop() || "")
    .filter((x) => ObjectId.isValid(x))
    .map((x) => new ObjectId(x));
  if (removedIds.length) await db.collection("media").deleteMany({ _id: { $in: removedIds } });

  clearDataCache();
  return ok({ product: await getProduct(id) });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) throw new ApiError("شناسه محصول نامعتبر است.", 422);
  const db = await getDb();
  const existing = await db.collection("products").findOne({ _id: new ObjectId(id) });
  if (!existing) throw new ApiError("محصول پیدا نشد.", 404);

  const images: string[] = [...(Array.isArray(existing.images) ? existing.images : []), ...(Array.isArray(existing.videos) ? existing.videos : [])];
  const mediaIds = images
    .map((img) => img.split("/").pop() || "")
    .filter((x) => ObjectId.isValid(x))
    .map((x) => new ObjectId(x));

  await Promise.all([
    db.collection("products").deleteOne({ _id: new ObjectId(id) }),
    db.collection("inventory").deleteMany({ productId: id }),
    db.collection("comments").deleteMany({ productId: id }),
    mediaIds.length ? db.collection("media").deleteMany({ _id: { $in: mediaIds } }) : Promise.resolve(),
    db.collection("carts").updateMany({}, { $pull: { items: { id } } } as never),
    db.collection("favorites").updateMany({}, { $pull: { productIds: id } } as never),
  ]);
  clearDataCache();
  return ok({ ok: true });
});
