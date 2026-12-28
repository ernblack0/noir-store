import { pick, toman } from "@/lib/format";
import type { OrderDTO } from "@/lib/types";

export function AdminCharts({ orders, lang }: { orders: OrderDTO[]; lang: 0 | 1 }) {
  const locale = lang === 0 ? "fa-IR" : "en-US";
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 13 + i);
    const total = orders.filter((o) => new Date(o.date).toDateString() === d.toDateString()).reduce((s, o) => s + o.total, 0);
    return { label: d.toLocaleDateString(locale, { day: "numeric", month: "short" }), total };
  });
  const max = Math.max(1, ...days.map((d) => d.total));
  const sold = new Map<string, { name: string; qty: number }>();
  orders.forEach((o) => o.items.forEach((it) => sold.set(it.id, { name: pick(it.name, lang), qty: (sold.get(it.id)?.qty ?? 0) + it.qty })));
  const top = [...sold.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  return (
    <div className="charts">
      <section className="box">
        <h3>{lang === 0 ? "فروش ۱۴ روز اخیر" : "Sales, last 14 days"}</h3>
        <strong>{toman(days.reduce((s, d) => s + d.total, 0), lang)}</strong>
        <div className="bars">
          {days.map((d) => (
            <div key={d.label} title={`${d.label}: ${toman(d.total, lang)}`}>
              <i style={{ height: `${(d.total / max) * 100}%` }} />
              <small>{d.label}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="box">
        <h3>{lang === 0 ? "پرفروش‌ترین‌ها" : "Best sellers"}</h3>
        {!top.length && <p>{lang === 0 ? "هنوز فروشی ثبت نشده است." : "No sales yet."}</p>}
        {top.map((p) => (
          <div className="top" key={p.name}>
            <span>{p.name} <b>{p.qty.toLocaleString(locale)}</b></span>
            <i style={{ width: `${(p.qty / top[0].qty) * 100}%` }} />
          </div>
        ))}
      </section>
    </div>
  );
}
