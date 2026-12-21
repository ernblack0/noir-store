import { ok, readJson, requireUser, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { sanitizeItems } from "@/lib/cart";
import type { CartItem } from "@/lib/types";

export const dynamic = "force-dynamic";

async function readCart(userId: string): Promise<CartItem[]> {
  const db = await getDb();
  const doc = await db.collection("carts").findOne({ userId });
  return Array.isArray(doc?.items) ? (doc.items as CartItem[]) : [];
}

export const GET = route(async () => {
  const user = await requireUser();
  return ok({ items: await readCart(user.id) });
});

// PUT replaces the cart, POST merges a guest cart into the stored cart.
export const PUT = route(async (req: Request) => {
  const user = await requireUser();
  const body = (await readJson(req)) as { items?: unknown };
  const items = await sanitizeItems(body.items ?? []);
  const db = await getDb();
  await db.collection("carts").updateOne(
    { userId: user.id },
    { $set: { items, updatedAt: new Date() } },
    { upsert: true }
  );
  return ok({ items });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const body = (await readJson(req)) as { items?: unknown };
  const incoming = await sanitizeItems(body.items ?? []);
  const current = await readCart(user.id);
  const merged = new Map(current.map((i) => [`${i.id}/${i.color}/${i.size}`, i]));
  for (const item of incoming) {
    const key = `${item.id}/${item.color}/${item.size}`;
    const prev = merged.get(key);
    merged.set(key, { ...item, qty: Math.min((prev?.qty ?? 0) + item.qty, 20) });
  }
  const items = [...merged.values()];
  const db = await getDb();
  await db.collection("carts").updateOne(
    { userId: user.id },
    { $set: { items, updatedAt: new Date() } },
    { upsert: true }
  );
  return ok({ items });
});
