import { SIZES } from "@/lib/constants";

export function StockCard({ stock, size, onPick, lang }: { stock: Record<string, number>; size: string; onPick: (s: string) => void; lang: 0 | 1 }) {
  const n = (x: number) => x.toLocaleString(lang === 0 ? "fa-IR" : "en-US");
  const of = (s: string) => stock[s] ?? 0;
  const q = of(size);
  const max = Math.max(1, ...SIZES.map(of));
  const text = lang === 0
    ? q === 0 ? `سایز ${size} ناموجود است` : q <= 3 ? `فقط ${n(q)} عدد از سایز ${size} مانده` : `${n(q)} عدد از سایز ${size} موجود است`
    : q === 0 ? `Size ${size} is sold out` : `${n(q)} left in size ${size}`;
  return (
    <div className={`stock ${q === 0 ? "out" : q <= 3 ? "low" : ""}`}>
      <p aria-live="polite"><i /><b>{text}</b><small>{lang === 0 ? "مجموع" : "Total"}: {n(SIZES.reduce((a, s) => a + of(s), 0))}</small></p>
      <div role="group" aria-label={lang === 0 ? "انتخاب سایز" : "Choose size"}>
        {SIZES.map((s) => (
          <button key={s} type="button" aria-pressed={s === size} onClick={() => onPick(s)}>
            <b>{s}</b>
            <small>{n(of(s))} {lang === 0 ? "عدد" : "pcs"}</small>
            <span style={{ width: `${(of(s) / max) * 100}%` }} />
          </button>
        ))}
      </div>
    </div>
  );
}
