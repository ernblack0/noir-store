import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";

export const dynamic = "force-dynamic";

const get = (url: string) => fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0" } }).then((r) => r.json());

export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = (await readJson(req)) as { query?: string; usd?: number; rate?: number; overhead?: number; margin?: number };
  const usd = Number(b.usd);
  if (!(usd > 0)) throw new ApiError("قیمت خرید دلاری را وارد کنید.", 422);
  let rate = Number(b.rate) || 0;
  if (!rate) rate = await get("https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls").then((j) => Number(j.stats["usdt-rls"].latest) / 10).catch(() => 0);
  if (!rate) throw new ApiError("نرخ دلار دریافت نشد؛ آن را دستی وارد کنید.", 502);
  const cost = usd * rate * (1 + (Number(b.overhead) || 0) / 100);
  const base = cost * (1 + (Number(b.margin) || 0) / 100);
  const found: number[] = await get(`https://api.digikala.com/v1/search/?q=${encodeURIComponent(String(b.query || ""))}`)
    .then((j) => j.data.products.map((p: { default_variant?: { price?: { selling_price?: number } } }) => Number(p.default_variant?.price?.selling_price) / 10))
    .catch(() => []);
  const near = found.filter((p) => p > base * 0.5 && p < base * 2).sort((x, y) => x - y);
  const market = near.length >= 3 ? near[Math.floor(near.length / 2)] : 0;
  const floor = cost * 1.15;
  const price = Math.round(Math.max(floor, market ? base * 0.6 + market * 0.4 : base) / 10000) * 10000;
  return ok({ rate, cost, market, count: near.length, price });
});
