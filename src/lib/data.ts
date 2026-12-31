import { ObjectId, type WithId, type Document } from "mongodb";
import { getDb, ensureIndexes } from "./mongo";
import { COLORS, colorDef, SIZES, DEFAULT_CATEGORIES, DEFAULT_SETTINGS, LOW_STOCK_THRESHOLD, DEFAULT_TRYON_LIMIT } from "./constants";
import type {
  AdminOverview,
  CategoryDTO,
  ColorDef,
  CustomerDTO,
  DeliveryReview,
  Localized,
  OrderDTO,
  ProductComment,
  ProductDTO,
  SiteSettings,
  SupportTicket,
} from "./types";

declare global {
  // eslint-disable-next-line no-var
  var _noirDataCache: Map<string, { value: unknown; expires: number }> | undefined;
}

function cacheMap() {
  if (!global._noirDataCache) global._noirDataCache = new Map();
  return global._noirDataCache;
}

/** Small in-memory TTL cache so every page view does not hit MongoDB. */
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const map = cacheMap();
  const hit = map.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await fn();
  map.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

/** Call after any write to products, categories, settings or inventory. */
export function clearDataCache(): void {
  global._noirDataCache?.clear();
}

export const COLOR_IDS = COLORS.map((c) => c.id);

export function isColor(id: string): boolean {
  return COLOR_IDS.includes(id) || /^#[0-9a-f]{6}(~[^~\/|.$]{1,30})?$/.test(id);
}

export function isSize(size: string): boolean {
  return (SIZES as readonly string[]).includes(size);
}

export function toLocalized(value: unknown): Localized {
  const v = (value ?? {}) as Record<string, unknown>;
  return { fa: String(v.fa ?? ""), en: String(v.en ?? "") };
}

function emptyStock(): Record<string, Record<string, number>> {
  const stock: Record<string, Record<string, number>> = {};
  for (const c of COLORS) {
    stock[c.id] = {};
    for (const s of SIZES) stock[c.id][s] = 0;
  }
  return stock;
}

export function mapProduct(doc: WithId<Document> | Document, inventory: { color: string; size: string; qty: number }[]): ProductDTO {
  const stock = emptyStock();
  for (const row of inventory) {
    stock[row.color] ??= { M: 0, L: 0, XL: 0 };
    if (typeof stock[row.color][row.size] === "number") {
      stock[row.color][row.size] = row.qty;
    }
  }
  const images: string[] = Array.isArray(doc.images) ? doc.images.filter((x): x is string => typeof x === "string") : [];
  const videos: string[] = Array.isArray(doc.videos) ? doc.videos.filter((x): x is string => typeof x === "string") : [];
  return {
    id: String(doc._id),
    kind: String(doc.kind),
    name: toLocalized(doc.name),
    price: Number(doc.price) || 0,
    sku: String(doc.sku || ""),
    oldPrice: Number(doc.oldPrice) || 0,
    reorder: Number(doc.reorder ?? 5),
    featured: Boolean(doc.featured),
    color: String(doc.color || "sand"),
    colors: Array.isArray(doc.colors) ? doc.colors.map(String) : [],
    brand: String(doc.brand || "NOIR"),
    info: toLocalized(doc.info),
    image: images[0] ?? (typeof doc.image === "string" && doc.image ? doc.image : null),
    images,
    ...(videos.length ? { videos } : {}),
    stock,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : undefined,
    ...(Array.isArray(doc.slots) ? { slots: doc.slots.map(String) as ProductDTO["slots"], allowReuse: Boolean(doc.allowReuse) } : {}),
  };
}

export async function getProducts(): Promise<ProductDTO[]> {
  return cached("products", 8000, async () => {
    await ensureIndexes();
    const db = await getDb();
    const [products, inventory, ratingRows] = await Promise.all([
      db.collection("products").find({}).sort({ order: 1, createdAt: 1 }).toArray(),
      db.collection("inventory").find({}).toArray(),
      db
        .collection("comments")
        .aggregate([{ $group: { _id: "$productId", avg: { $avg: "$stars" }, count: { $sum: 1 } } }])
        .toArray(),
    ]);
    const byProduct = new Map<string, { color: string; size: string; qty: number }[]>();
    for (const row of inventory) {
      const key = String(row.productId);
      if (!byProduct.has(key)) byProduct.set(key, []);
      byProduct.get(key)!.push({ color: String(row.color), size: String(row.size), qty: Number(row.qty) || 0 });
    }
    const ratings = new Map<string, { avg: number; count: number }>();
    for (const row of ratingRows) {
      const avg = Number(row.avg) || 0;
      const count = Number(row.count) || 0;
      if (count > 0) ratings.set(String(row._id), { avg: Math.round(avg * 10) / 10, count });
    }
    return products.map((p) => {
      const product = mapProduct(p, byProduct.get(String(p._id)) ?? []);
      const rating = ratings.get(product.id);
      return rating ? { ...product, rating } : product;
    });
  });
}

export async function getProduct(id: string): Promise<ProductDTO | null> {
  if (!ObjectId.isValid(id)) return null;
  return cached(`product:${id}`, 8000, async () => {
    await ensureIndexes();
    const db = await getDb();
    const product = await db.collection("products").findOne({ _id: new ObjectId(id) });
    if (!product) return null;
    const inventory = await db
      .collection("inventory")
      .find({ productId: id })
      .toArray();
    return mapProduct(product, inventory.map((r) => ({ color: String(r.color), size: String(r.size), qty: Number(r.qty) || 0 })));
  });
}

export async function getCategories(): Promise<CategoryDTO[]> {
  return cached("categories", 15000, async () => {
    await ensureIndexes();
    const db = await getDb();
    let cats = await db.collection("categories").find({}).sort({ order: 1 }).toArray();
    if (!cats.length) {
      // First run: create default categories automatically.
      const now = new Date();
      await db.collection("categories").insertMany(
        DEFAULT_CATEGORIES.map((c) => ({ ...c, createdAt: now })),
        { ordered: false }
      ).catch(() => {});
      cats = await db.collection("categories").find({}).sort({ order: 1 }).toArray();
    }
    return cats.map((c) => ({
      key: String(c.key),
      name: toLocalized(c.name),
      order: Number(c.order) || 0,
    }));
  });
}

export async function getSettings(): Promise<SiteSettings> {
  return cached("settings", 10000, async () => {
    await ensureIndexes();
    const db = await getDb();
    const doc = await db.collection("settings").findOne({ _id: "site" as unknown as ObjectId });
    const raw = (doc ?? {}) as Record<string, unknown>;
    const promos = Array.isArray(raw.promos) ? raw.promos : [];
    return {
      promos: (promos.length ? promos : DEFAULT_SETTINGS.promos).map((p) => {
        const x = p as Record<string, unknown>;
        return { eyebrow: String(x.eyebrow ?? ""), fa: String(x.fa ?? ""), en: String(x.en ?? "") };
      }),
      support: { ...DEFAULT_SETTINGS.support, ...((raw.support as object) ?? {}) },
      shippingNote: { ...DEFAULT_SETTINGS.shippingNote, ...((raw.shippingNote as object) ?? {}) },
      tryonLimit: (() => {
        const n = Number(raw.tryonLimit);
        return Number.isFinite(n) ? Math.max(0, Math.min(200, Math.trunc(n))) : DEFAULT_TRYON_LIMIT;
      })(),
    };
  });
}

export async function getSiteData(): Promise<{
  products: ProductDTO[];
  categories: CategoryDTO[];
  settings: SiteSettings;
}> {
  try {
    const [products, categories, settings] = await Promise.all([getProducts(), getCategories(), getSettings()]);
    return { products, categories, settings };
  } catch (err) {
    console.error("[data] failed to load site data:", err instanceof Error ? err.message : err);
    const fallbackCats = DEFAULT_CATEGORIES.map((c) => ({ key: c.key, name: c.name, order: c.order }));
    return { products: [], categories: fallbackCats, settings: DEFAULT_SETTINGS };
  }
}

export async function getProductComments(productId: string): Promise<ProductComment[]> {
  if (!ObjectId.isValid(productId)) return [];
  await ensureIndexes();
  const db = await getDb();
  const rows = await db.collection("comments").find({ productId }).sort({ date: -1 }).limit(50).toArray();
  return rows.map((r) => ({
    id: String(r._id),
    productId: String(r.productId),
    name: String(r.name),
    text: String(r.text),
    stars: Number(r.stars) || 5,
    date: r.date instanceof Date ? r.date.toISOString() : String(r.date ?? ""),
  }));
}

export async function getAdminOverview(): Promise<AdminOverview> {
  await ensureIndexes();
  const db = await getDb();
  const [products, ordersRaw, ticketsRaw, commentsRaw, reviewsRaw, usersRaw, categories, settings] = await Promise.all([
    getProducts(),
    db.collection("orders").find({}).sort({ date: -1 }).limit(1000).toArray(),
    db.collection("tickets").find({}).sort({ date: -1 }).limit(100).toArray(),
    db.collection("comments").find({}).sort({ date: -1 }).limit(100).toArray(),
    db.collection("delivery_reviews").find({}).sort({ date: -1 }).limit(100).toArray(),
    db.collection("users").find({}).sort({ createdAt: -1 }).toArray(),
    getCategories(),
    getSettings(),
  ]);

  const orders: OrderDTO[] = ordersRaw.map((o) => ({
    code: String(o.code),
    email: String(o.email),
    items: Array.isArray(o.items)
      ? o.items.map((it: Record<string, unknown>) => ({
          id: String(it.id),
          name: toLocalized(it.name),
          color: String(it.color),
          size: String(it.size),
          qty: Number(it.qty) || 1,
          price: Number(it.price) || 0,
        }))
      : [],
    total: Number(o.total) || 0,
    status: o.received ? 3 : Number(o.status) || 0,
    received: Boolean(o.received),
    date: o.date instanceof Date ? o.date.toISOString() : String(o.date ?? ""),
    customer: o.customer ? (o.customer as OrderDTO["customer"]) : undefined,
  }));

  const tickets: SupportTicket[] = ticketsRaw.map((t) => ({
    id: String(t._id),
    q: String(t.q),
    lang: t.lang === "en" ? "en" : "fa",
    reply: t.reply ? String(t.reply) : null,
    date: t.date instanceof Date ? t.date.toISOString() : String(t.date ?? ""),
  }));

  const comments: ProductComment[] = commentsRaw.map((c) => ({
    id: String(c._id),
    productId: String(c.productId),
    name: String(c.name),
    text: String(c.text),
    stars: Number(c.stars) || 5,
    date: c.date instanceof Date ? c.date.toISOString() : String(c.date ?? ""),
  }));

  const deliveryReviews: DeliveryReview[] = reviewsRaw.map((r) => ({
    id: String(r._id),
    code: String(r.code),
    text: String(r.text ?? ""),
    date: r.date instanceof Date ? r.date.toISOString() : String(r.date ?? ""),
  }));

  const orderCounts = new Map<string, number>();
  for (const o of ordersRaw) orderCounts.set(String(o.userId), (orderCounts.get(String(o.userId)) ?? 0) + 1);
  const customers: CustomerDTO[] = usersRaw.map((u) => ({
    id: String(u._id),
    email: String(u.email),
    name: String(u.name || ""),
    role: u.role === "admin" ? "admin" : "customer",
    createdAt: u.createdAt instanceof Date ? u.createdAt.toISOString() : "",
    orders: orderCounts.get(String(u._id)) ?? 0,
  }));

  let lowStock = 0;
  for (const p of products) {
    outer: for (const c of p.colors) {
      for (const s of SIZES) {
        const q = p.stock[c]?.[s] ?? 0;
        if (q <= LOW_STOCK_THRESHOLD) {
          lowStock++;
          break outer;
        }
      }
    }
  }

  return {
    stats: {
      sales: orders.reduce((sum, o) => sum + o.total, 0),
      orders: orders.length,
      customers: customers.filter((c) => c.role === "customer").length,
      products: products.length,
      lowStock,
      unanswered: tickets.filter((t) => !t.reply).length,
    },
    products,
    orders,
    tickets,
    comments,
    deliveryReviews,
    customers,
    categories,
    settings,
  };
}

export function findColor(id: string): ColorDef | undefined {
  return colorDef(id);
}
