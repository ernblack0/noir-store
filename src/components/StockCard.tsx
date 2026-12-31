import { SIZES } from "@/lib/constants";

/**
 * Size + availability picker for the product page.
 * Stock is only revealed when it is scarce (fewer than 4 pieces left) — never the full count.
 */
export function StockCard({ stock, size, onPick, lang }: { stock: Record<string, number>; size: string; onPick: (s: string) => void; lang: 0 | 1 }) {
  const n = (x: number) => x.toLocaleString(lang === 0 ? "fa-IR" : "en-US");
  const of = (s: string) => Math.max(0, stock[s] ?? 0);
  const q = of(size);
  const low = q > 0 && q < 4;
  const state = q === 0 ? "out" : low ? "low" : "ok";
  const label = (s: string) => (lang === 0 ? `سایز ${s}` : `Size ${s}`);

  return (
    <div className={`stock stock-v13 ${state}`} data-state={state}>
      {q === 0 ? (
        <p className="stock-alert" role="status" aria-live="polite">
          <span className="stock-ic" aria-hidden="true">✕</span>
          <span className="stock-copy">
            <b>{lang === 0 ? `${label(size)} فعلاً ناموجود است` : `${label(size)} is sold out`}</b>
            <small>{lang === 0 ? "سایز دیگری را انتخاب کنید." : "Pick another size."}</small>
          </span>
        </p>
      ) : low ? (
        <p className="stock-alert hot" role="status" aria-live="polite">
          <span className="stock-ic" aria-hidden="true">🔥</span>
          <span className="stock-copy">
            <b>{lang === 0 ? `فقط ${n(q)} عدد از ${label(size)} باقی مانده!` : `Only ${n(q)} left in ${label(size)}!`}</b>
            <small>{lang === 0 ? "تعداد محدود است — قبل از تمام شدن سفارش بده" : "Limited stock — order before it runs out"}</small>
          </span>
        </p>
      ) : (
        <p className="stock-alert" role="status" aria-live="polite">
          <span className="stock-ic" aria-hidden="true">✓</span>
          <span className="stock-copy">
            <b>{lang === 0 ? `${label(size)} موجود است` : `${label(size)} is available`}</b>
          </span>
        </p>
      )}
      <div className="stock-sizes" role="group" aria-label={lang === 0 ? "انتخاب سایز" : "Choose size"}>
        {SIZES.map((s) => {
          const v = of(s);
          const st = v === 0 ? "out" : v < 4 ? "low" : "ok";
          return (
            <button key={s} type="button" data-state={st} aria-pressed={s === size} onClick={() => onPick(s)} aria-label={`${label(s)} — ${v === 0 ? (lang === 0 ? "ناموجود" : "sold out") : v < 4 ? (lang === 0 ? "تعداد کم" : "low stock") : (lang === 0 ? "موجود" : "available")}`}>
              <b>{s}</b>
              {st === "out" && <small>{lang === 0 ? "ناموجود" : "Sold out"}</small>}
              {st === "low" && <small>{lang === 0 ? "کمی مانده" : "Almost gone"}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
