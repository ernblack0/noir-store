import crypto from "node:crypto";
import { z } from "zod";
import { ApiError, ok, readJson, requireUser, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache, getProducts, isColor, isSize } from "@/lib/data";
import type { OrderDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const addressSchema = z.object({
  fullName: z.string().trim().min(3).max(80),
  phone: z.string().trim().regex(/^09\d{9}$/, "شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود."),
  city: z.string().trim().min(2).max(60),
  address: z.string().trim().min(10).max(400),
  postalCode: z.string().trim().max(12).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

const orderSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        color: z.string().min(1),
        size: z.string().min(1),
        qty: z.coerce.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(50),
  customer: addressSchema,
});

function makeCode(): string {
  return "NR-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

export const GET = route(async () => {
  const user = await requireUser();
  const db = await getDb();
  const rows = await db.collection("orders").find({ userId: user.id }).sort({ date: -1 }).limit(50).toArray();
  const orders: OrderDTO[] = rows.map((o) => ({
    code: String(o.code),
    email: String(o.email),
    items: (o.items ?? []).map((it: Record<string, unknown>) => ({
      id: String(it.id),
      name: { fa: String((it.name as Record<string, unknown>)?.fa ?? ""), en: String((it.name as Record<string, unknown>)?.en ?? "") },
      color: String(it.color),
      size: String(it.size),
      qty: Number(it.qty) || 1,
      price: Number(it.price) || 0,
    })),
    total: Number(o.total) || 0,
    status: o.received ? 3 : Number(o.status) || 0,
    received: Boolean(o.received),
    date: o.date instanceof Date ? o.date.toISOString() : String(o.date ?? ""),
    customer: o.customer ?? undefined,
  }));
  return ok(orders);
});

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const body = orderSchema.parse(await readJson(req));
  const db = await getDb();
  const products = await getProducts();
  const byId = new Map(products.map((p) => [p.id, p]));

  // Validate everything before touching inventory.
  const merged = new Map<string, { id: string; color: string; size: string; qty: number }>();
  for (const item of body.items) {
    const p = byId.get(item.id);
    if (!p || !isColor(item.color) || !isSize(item.size) || !p.colors.includes(item.color)) {
      throw new ApiError("یکی از اقلام سبد خرید معتبر نیست.", 422);
    }
    const key = `${item.id}/${item.color}/${item.size}`;
    const prev = merged.get(key);
    merged.set(key, { ...item, qty: (prev?.qty ?? 0) + item.qty });
  }
  const items = [...merged.values()];
  for (const item of items) {
    const p = byId.get(item.id)!;
    const available = p.stock[item.color]?.[item.size] ?? 0;
    if (item.qty > available) {
      throw new ApiError(
        `موجودی «${p.name.fa}» (${p.brand}) در این رنگ و سایز کافی نیست. موجود: ${available}`,
        409
      );
    }
  }

  // Reserve stock atomically; roll back if anything fails.
  const reserved: typeof items = [];
  try {
    for (const item of items) {
      const res = await db.collection("inventory").findOneAndUpdate(
        { productId: item.id, color: item.color, size: item.size, qty: { $gte: item.qty } },
        { $inc: { qty: -item.qty }, $set: { updatedAt: new Date() } },
        { returnDocument: "after" }
      );
      if (!res) throw new ApiError("موجودی یکی از اقلام هنگام ثبت سفارش تغییر کرد. سبد را بررسی کنید.", 409);
      reserved.push(item);
    }
  } catch (err) {
    for (const item of reserved) {
      await db.collection("inventory").updateOne(
        { productId: item.id, color: item.color, size: item.size },
        { $inc: { qty: item.qty } }
      );
    }
    throw err;
  }

  const orderItems = items.map((item) => {
    const p = byId.get(item.id)!;
    return { ...item, name: p.name, price: p.price };
  });
  const total = orderItems.reduce((sum, it) => sum + it.price * it.qty, 0);
  const code = makeCode();
  await db.collection("orders").insertOne({
    code,
    userId: user.id,
    email: user.email,
    items: orderItems,
    total,
    status: 0,
    received: false,
    customer: body.customer,
    date: new Date(),
  });

  // Clear the stored cart after a successful order.
  await db.collection("carts").updateOne({ userId: user.id }, { $set: { items: [], updatedAt: new Date() } });

  clearDataCache();
  return ok({ code, total }, 201);
});
