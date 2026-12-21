import { z } from "zod";
import { ok, readJson, requireUser, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { getProducts } from "@/lib/data";

export const dynamic = "force-dynamic";

const schema = z.object({ productId: z.string().min(1) });

async function readFavorites(userId: string): Promise<string[]> {
  const db = await getDb();
  const doc = await db.collection("favorites").findOne({ userId });
  return Array.isArray(doc?.productIds) ? doc.productIds.map(String) : [];
}

export const GET = route(async () => {
  const user = await requireUser();
  const ids = await readFavorites(user.id);
  const products = await getProducts();
  const valid = new Set(products.map((p) => p.id));
  const productIds = ids.filter((id) => valid.has(id));
  return ok({ productIds });
});

// Body: { productId } toggles; or { productIds: [...] } to merge a guest wishlist.
const mergeSchema = z.object({ productIds: z.array(z.string()).max(200) });

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const raw = await readJson(req);
  const db = await getDb();
  const products = await getProducts();
  const valid = new Set(products.map((p) => p.id));

  if (raw && typeof raw === "object" && "productIds" in raw) {
    const { productIds } = mergeSchema.parse(raw);
    const current = new Set(await readFavorites(user.id));
    for (const id of productIds) if (valid.has(id)) current.add(id);
    const merged = [...current];
    await db.collection("favorites").updateOne(
      { userId: user.id },
      { $set: { productIds: merged, updatedAt: new Date() } },
      { upsert: true }
    );
    return ok({ productIds: merged });
  }

  const { productId } = schema.parse(raw);
  const current = await readFavorites(user.id);
  const next = current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId];
  const clean = next.filter((id) => valid.has(id));
  await db.collection("favorites").updateOne(
    { userId: user.id },
    { $set: { productIds: clean, updatedAt: new Date() } },
    { upsert: true }
  );
  return ok({ productIds: clean });
});
