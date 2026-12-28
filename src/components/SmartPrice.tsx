import { useState } from "react";

type Result = { rate: number; cost: number; market: number; count: number; price: number };

export function SmartPrice({ name, onApply }: { name: string; onApply: (price: number) => void }) {
  const [v, setV] = useState({ usd: "", rate: "", overhead: "20", margin: "40", query: "" });
  const [res, setRes] = useState<Result | null>(null);
  const [msg, setMsg] = useState("");
  const n = (x: number) => Math.round(x).toLocaleString("fa-IR");
  const run = async () => {
    setMsg("در حال محاسبه…");
    setRes(null);
    try {
      const r = await fetch("/api/admin/pricing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, query: v.query || name }) });
      const j = await r.json();
      const data = j.data ?? j;
      if (!r.ok) throw new Error(j.error || "خطا");
      setRes(data);
      setMsg("");
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const labels = { usd: "قیمت خرید (دلار)", rate: "نرخ دلار (خالی = خودکار)", overhead: "حمل و هزینه‌ها ٪", margin: "سود ٪", query: "عبارت جست‌وجوی رقبا" };
  return (
    <section>
      <h3>قیمت‌گذاری هوشمند</h3>
      <div className="np-grid">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <label key={k}><span>{labels[k]}</span><input value={v[k]} placeholder={k === "query" ? name : ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
        ))}
      </div>
      <button type="button" onClick={run}>محاسبه قیمت</button>
      {msg && <p role="status">{msg}</p>}
      {res && (
        <>
          <p>دلار: {n(res.rate)} تومان · بهای تمام‌شده: {n(res.cost)} · {res.market ? `میانه دیجی‌کالا (${n(res.count)} کالا): ${n(res.market)}` : "داده کافی از رقبا نیامد"}</p>
          <button type="button" className="buy" onClick={() => onApply(res.price)}>اعمال قیمت {n(res.price)} تومان</button>
        </>
      )}
    </section>
  );
}
