/**
 * Live USD → Toman rate for the admin panel.
 * Free public sources (no key): Nobitex (USDT/IRT) first, Wallex as a fallback.
 * Results are cached for 2 s in memory so many admin tabs polling every 2 s
 * still cost only one request per source per 2 s.
 */
export interface UsdRate {
  /** Toman per 1 USD */
  rate: number;
  source: string;
  /** ISO time the rate was fetched from the source */
  at: string;
  /** true when the sources failed and an older value is being served */
  stale: boolean;
}

const TTL_MS = 2000;
let cache: { value: UsdRate; time: number } | null = null;
let inflight: Promise<UsdRate> | null = null;

const getJson = (url: string) =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4000), headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });

const sources: { name: string; read: () => Promise<number> }[] = [
  {
    name: "nobitex",
    // Nobitex returns Rial, so divide by 10 for Toman.
    read: async () => {
      const j = await getJson("https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls");
      return Number(j?.stats?.["usdt-rls"]?.latest) / 10;
    },
  },
  {
    name: "wallex",
    read: async () => {
      const j = await getJson("https://api.wallex.ir/v1/markets");
      return Number(j?.result?.symbols?.USDTTMN?.stats?.lastPrice);
    },
  },
];

async function fetchFresh(): Promise<UsdRate> {
  for (const s of sources) {
    try {
      const rate = await s.read();
      if (Number.isFinite(rate) && rate > 1000) return { rate: Math.round(rate), source: s.name, at: new Date().toISOString(), stale: false };
    } catch {
      /* try the next source */
    }
  }
  if (cache) return { ...cache.value, stale: true };
  throw new Error("نرخ دلار از هیچ منبعی دریافت نشد.");
}

export async function getUsdRate(): Promise<UsdRate> {
  if (cache && Date.now() - cache.time < TTL_MS) return cache.value;
  inflight ??= fetchFresh()
    .then((value) => {
      if (!value.stale) cache = { value, time: Date.now() };
      return value;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
