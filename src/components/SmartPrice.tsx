"use client";
import { useEffect, useRef, useState } from "react";
import { UsdRatePoller, type PollerState } from "@/lib/usd-rate-poller";

type Comp = { site: string; title: string; price: number };
type Result = { low: number; mid: number; high: number; price: number; basis: "market" | "range" | "cost"; count: number; sources: { digikala: number; torob: number }; rate: number; cost: number; comps: Comp[] };

const n = (x: number) => Math.round(x).toLocaleString("fa-IR");

/** Live dollar badge: refreshed every 2 seconds by UsdRatePoller. */
function LiveDollar({ onRate }: { onRate: (rate: number) => void }) {
  const [s, setS] = useState<PollerState>({ data: null, previous: null, error: "", updatedAt: 0 });
  const [age, setAge] = useState(0);
  const [flash, setFlash] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const p = new UsdRatePoller(2000);
    const off = p.subscribe((st) => {
      setS(st);
      if (st.data && st.data.rate !== last.current) {
        last.current = st.data.rate;
        setFlash((f) => f + 1);
        onRate(st.data.rate);
      }
    });
    p.start();
    return () => {
      off();
      p.stop();
    };
  }, [onRate]);
  useEffect(() => {
    const id = setInterval(() => setAge(s.updatedAt ? Math.round((Date.now() - s.updatedAt) / 1000) : 0), 500);
    return () => clearInterval(id);
  }, [s.updatedAt]);
  const d = s.data;
  const dir = d && s.previous ? (d.rate > s.previous ? "up" : "down") : "";
  return (
    <div className="usd-live" data-state={s.error ? "err" : d ? "ok" : "wait"} data-dir={dir}>
      <span className="usd-dot" aria-hidden="true" />
      <div>
        <small>نرخ زندهٔ دلار (به‌روزرسانی هر ۲ ثانیه)</small>
        <b key={flash}>{d ? `${n(d.rate)} تومان` : "در حال دریافت…"}{dir === "up" ? " ▲" : dir === "down" ? " ▼" : ""}</b>
      </div>
      <em>{s.error ? s.error : d ? `${d.source} · ${age.toLocaleString("fa-IR")} ثانیه پیش` : ""}</em>
    </div>
  );
}

export function SmartPrice({ name, onApply }: { name: string; onApply: (price: number) => void }) {
  const [v, setV] = useState({ name: "", material: "", min: "", max: "", usd: "", rate: "", overhead: "20", margin: "40" });
  const [liveRate, setLiveRate] = useState(0);
  const [res, setRes] = useState<Result | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setMsg("");
    setRes(null);
    try {
      const r = await fetch("/api/admin/pricing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, name: v.name || name, rate: v.rate || (v.usd ? liveRate : "") }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "خطا");
      setRes(j.data ?? j);
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });

  return (
    <section className="sp">
      <h3>قیمت‌گذاری هوشمند</h3>
      <LiveDollar onRate={setLiveRate} />
      <div className="np-grid">
        <label><span>نام کالا</span><input value={v.name} placeholder={name} onChange={set("name")} /></label>
        <label><span>جنس / متریال</span><input value={v.material} placeholder="مثلاً چرم طبیعی" onChange={set("material")} /></label>
        <label><span>حداقل قیمت دلخواه (تومان)</span><input inputMode="numeric" value={v.min} onChange={set("min")} /></label>
        <label><span>حداکثر قیمت دلخواه (تومان)</span><input inputMode="numeric" value={v.max} onChange={set("max")} /></label>
        <label><span>قیمت خرید (دلار) — اختیاری</span><input inputMode="decimal" value={v.usd} onChange={set("usd")} /></label>
        <label><span>نرخ دلار (خالی = زنده)</span><input inputMode="numeric" value={v.rate} onChange={set("rate")} /></label>
        <label><span>حمل و هزینه‌ها ٪</span><input inputMode="numeric" value={v.overhead} onChange={set("overhead")} /></label>
        <label><span>سود ٪</span><input inputMode="numeric" value={v.margin} onChange={set("margin")} /></label>
      </div>
      <button type="button" onClick={run} disabled={busy}>{busy ? "در حال بررسی سایت‌ها…" : "پیشنهاد قیمت"}</button>
      {msg && <p role="alert">{msg}</p>}
      {res && (
        <div className="sp-res">
          <div className="sp-range" aria-label="بازه پیشنهادی">
            <span><small>پایین</small><b>{n(res.low)}</b></span>
            <span className="mid"><small>پیشنهاد</small><b>{n(res.mid)}</b></span>
            <span><small>بالا</small><b>{n(res.high)}</b></span>
          </div>
          <p>
            {res.basis === "market" ? `بر پایهٔ ${n(res.count)} آگهی (دیجی‌کالا: ${res.sources.digikala < 0 ? "ناموفق" : n(res.sources.digikala)} · ترب: ${res.sources.torob < 0 ? "ناموفق" : n(res.sources.torob)})` : res.basis === "range" ? "آگهی کافی نبود؛ بازهٔ دلخواه شما نمایش داده شد." : "آگهی کافی نبود؛ بر پایهٔ قیمت خرید و سود محاسبه شد."}
            {res.cost ? ` · بهای تمام‌شده: ${n(res.cost)}` : ""}
          </p>
          {res.comps.length > 0 && (
            <ul>
              {res.comps.map((c, i) => (<li key={i}><span>{c.title.slice(0, 60)}</span><em>{c.site === "torob" ? "ترب" : "دیجی‌کالا"}</em><b>{n(c.price)}</b></li>))}
            </ul>
          )}
          <button type="button" className="buy" onClick={() => onApply(res.price)}>اعمال قیمت {n(res.price)} تومان</button>
        </div>
      )}
    </section>
  );
}
