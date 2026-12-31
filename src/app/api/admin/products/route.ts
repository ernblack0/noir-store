import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache, getCategories, getProduct } from "@/lib/data";
import { normalizeInventory, productInputSchema } from "@/lib/product-schema";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  await requireAdmin();
  const input = productInputSchema.parse(await readJson(req));
  const categories = await getCategories();
  if (!categories.some((c) => c.key === input.kind)) throw new ApiError("دسته‌بندی انتخاب‌شده وجود ندارد.", 422);

  const db = await getDb();
  const last = await db.collection("products").find({}).sort({ order: -1 }).limit(1).toArray();
  const order = (Number(last[0]?.order) || 0) + 1;

  const result = await db.collection("products").insertOne({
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
    colors: [...new Set([input.color, ...input.colors])],
    images: input.images,
    videos: input.videos,
    order,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const id = String(result.insertedId);

  const rows = normalizeInventory([...new Set([input.color, ...input.colors])], input.inventory);
  await db.collection("inventory").insertMany(
    rows.map((r) => ({ productId: id, ...r, updatedAt: new Date() }))
  );

  clearDataCache();
  return ok({ product: await getProduct(id) }, 201);
});
