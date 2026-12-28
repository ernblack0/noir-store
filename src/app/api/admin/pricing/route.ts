import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getUsdRate } from "@/lib/usd-rate";
import { normalizeDigits } from "@/lib/format";

export const dynamic = "force-dynamic";

interface Comp {
  site: "digikala" | "torob";
  title: string;
  price: number;
}

const getJson = (url: string) =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });

// Free public search endpoints used by the sites' own web apps (no key). Shapes can change, so every read is defensive.
async function digikala(q: string): Promise<Comp[]> {
  const j = await getJson(`https://api.digikala.com/v1/search/?q=${encodeURIComponent(q)}`);
  const list: unknown[] = j?.data?.products ?? [];
  return list
    .map((p) => {
      const x = p as { title_fa?: string; default_variant?: { price?: { selling_price?: number } } };
      return { site: "digikala" as const, title: String(x.title_fa ?? ""), price: Number(x.default_variant?.price?.selling_price) / 10 };
    })
    .filter((c) => c.price > 0);
}

async function torob(q: string): Promise<Comp[]> {
  const j = await getJson(`https://api.torob.com/v4/base-product/search/?q=${encodeURIComponent(q)}&page=0&size=24`);
  const list: unknown[] = j?.results ?? [];
  return list
    .map((p) => {
      const x = p as { name1?: string; name2?: string; price?: number };
      return { site: "torob" as const, title: String(x.name1 ?? x.name2 ?? ""), price: Number(x.price) };
    })
    .filter((c) => c.price > 0);
}

const quantile = (sorted: number[], q: number) => {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  return sorted[lo] + (sorted[Math.ceil(pos)] - sorted[lo]) * (pos - lo);
};
const round = (n: number) => Math.round(n / 10000) * 10000;
const num = (v: unknown) => Number(normalizeDigits(String(v ?? "")).replace(/[,٬\s]/g, "")) || 0;

/**
 * Suggests a price range from competitor listings.
 * Input: product name + material (+ optional manual min/max range and optional dollar cost).
 * Output: low / mid / high, a suggested sale price, and the listings it was based on.
 */
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = (await readJson(req)) as Record<string, unknown>;
  const name = String(b.name ?? b.query ?? "").trim();
  const material = String(b.material ?? "").trim();
  if (name.length < 2) throw new ApiError("نام کالا را وارد کنید.", 422);
  const q = [name, material].filter(Boolean).join(" ");
  const min = num(b.min);
  const max = num(b.max);
  if (min && max && min > max) throw new ApiError("حداقل قیمت از حداکثر بیشتر است.", 422);

  const results = await Promise.allSettled([digikala(q), torob(q)]);
  const sources = { digikala: results[0].status === "fulfilled" ? results[0].value.length : -1, torob: results[1].status === "fulfilled" ? results[1].value.length : -1 };
  let comps: Comp[] = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));

  // keep only listings inside the seller's range (if given)
  if (min || max) comps = comps.filter((c) => (!min || c.price >= min * 0.8) && (!max || c.price <= max * 1.2));

  // cost-based floor (optional)
  const usd = num(b.usd);
  let cost = 0;
  let rate = num(b.rate);
  if (usd > 0) {
    if (!rate) rate = (await getUsdRate().catch(() => null))?.rate ?? 0;
    if (!rate) throw new ApiError("نرخ دلار دریافت نشد؛ آن را دستی وارد کنید.", 502);
    cost = usd * rate * (1 + num(b.overhead) / 100);
  }

  // trim outliers with the IQR rule, then take quartiles
  let prices = comps.map((c) => c.price).sort((a, c) => a - c);
  if (prices.length >= 5) {
    const q1 = quantile(prices, 0.25);
    const q3 = quantile(prices, 0.75);
    const iqr = q3 - q1;
    prices = prices.filter((p) => p >= q1 - 1.5 * iqr && p <= q3 + 1.5 * iqr);
  }

  let low = 0;
  let mid = 0;
  let high = 0;
  let basis: "market" | "range" | "cost" = "market";
  if (prices.length >= 3) {
    low = quantile(prices, 0.25);
    mid = quantile(prices, 0.5);
    high = quantile(prices, 0.75);
  } else if (min && max) {
    basis = "range";
    low = min;
    high = max;
    mid = (min + max) / 2;
  } else if (cost) {
    basis = "cost";
    const margin = num(b.margin) || 40;
    mid = cost * (1 + margin / 100);
    low = mid * 0.9;
    high = mid * 1.15;
  } else {
    throw new ApiError("داده‌ی کافی از سایت‌های دیگر نیامد. بازه‌ی قیمت یا قیمت خرید دلاری را هم وارد کنید.", 404);
  }
  // never suggest below cost + 15%
  if (cost) {
    const floor = cost * 1.15;
    low = Math.max(low, floor);
    mid = Math.max(mid, floor);
    high = Math.max(high, floor * 1.1);
  }
  const shown = comps.sort((x, y) => Math.abs(x.price - mid) - Math.abs(y.price - mid)).slice(0, 6);
  return ok({ low: round(low), mid: round(mid), high: round(high), price: round(mid), basis, count: prices.length, sources, rate, cost: Math.round(cost), comps: shown });
});
