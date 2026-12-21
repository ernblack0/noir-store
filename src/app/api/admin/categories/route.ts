import { z } from "zod";
import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache, getCategories } from "@/lib/data";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.object({
    fa: z.string().trim().min(1, "نام فارسی دسته را وارد کنید.").max(60),
    en: z.string().trim().min(1, "نام انگلیسی دسته را وارد کنید.").max(60),
  }),
});

export const POST = route(async (req: Request) => {
  await requireAdmin();
  const body = schema.parse(await readJson(req));
  const base =
    body.name.en
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "category";
  const db = await getDb();
  const existing = await getCategories();
  let key = base;
  let i = 2;
  while (existing.some((c) => c.key === key)) key = `${base}-${i++}`;
  const order = Math.max(0, ...existing.map((c) => c.order)) + 1;
  await db.collection("categories").insertOne({ key, name: body.name, order, createdAt: new Date() });
  clearDataCache();
  return ok({ categories: await getCategories() }, 201);
});

export const PATCH = route(async (req: Request) => {
  await requireAdmin();
  const body = await readJson(req);
  const parsed = z
    .object({
      key: z.string().trim().min(1).max(40),
      name: z.object({ fa: z.string().trim().min(1).max(60), en: z.string().trim().min(1).max(60) }),
    })
    .parse(body);
  const db = await getDb();
  const result = await db.collection("categories").updateOne({ key: parsed.key }, { $set: { name: parsed.name } });
  if (!result.matchedCount) throw new ApiError("دسته‌بندی پیدا نشد.", 404);
  clearDataCache();
  return ok({ categories: await getCategories() });
});

export const DELETE = route(async (req: Request) => {
  await requireAdmin();
  const url = new URL(req.url);
  const key = url.searchParams.get("key") || "";
  if (!key) throw new ApiError("کلید دسته‌بندی را مشخص کنید.", 422);
  const db = await getDb();
  const count = await db.collection("products").countDocuments({ kind: key });
  if (count > 0) throw new ApiError("این دسته محصول دارد؛ اول محصولاتش را جابه‌جا یا حذف کنید.", 409);
  const all = await getCategories();
  if (all.length <= 1) throw new ApiError("حداقل یک دسته‌بندی باید باقی بماند.", 409);
  await db.collection("categories").deleteOne({ key });
  clearDataCache();
  return ok({ categories: await getCategories() });
});
