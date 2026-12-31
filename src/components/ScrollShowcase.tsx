"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useShop } from "./ShopProvider";
import { cutout } from "./cutout";
import { SIZES, colorDef, manualColors } from "@/lib/constants";
import { pick, toman } from "@/lib/format";
import type { ProductDTO } from "@/lib/types";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Cut-out photo on a transparent canvas so the garment sits cleanly on the studio stage. */
function Cut({ src, alt }: { src: string; alt: string }) {
  const [out, setOut] = useState("");
  useEffect(() => {
    let alive = true;
    setOut("");
    cutout(src)
      .then((u) => alive && setOut(u))
      .catch(() => alive && setOut(src));
    return () => {
      alive = false;
    };
  }, [src]);
  if (!out) return <i className="ssc-ghost" aria-hidden="true" />;
  return <img src={out} alt={alt} draggable={false} className="ssc-img" width={640} height={800} decoding="async" />;
}

/**
 * NOIR scroll showcase — the original scroll-driven 3D stage, restored and refined.
 *
 * How it works:
 * - The section is a normal one-screen block, so the page scrolls straight past it without stopping.
 * - The showcase keeps its own active index: previous/next buttons, dots, swipe and arrow keys
 *   change the product in place and never scroll the page, so the visitor's view stays put.
 * - Each product is placed in 3D by its distance from the active index: the active one is large
 *   and centred, neighbours step back and to the sides. All products can be reached.
 */
export function ScrollShowcase({ items, onOpen, onAdded }: { items: ProductDTO[]; onOpen: (p: ProductDTO) => void; onAdded: () => void }) {
  const { lang, t, addToCart, stockOf, categories } = useShop();
  const n = items.length;
  const sectionRef = useRef<HTMLElement>(null);
  const slideRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [colorsSel, setColorsSel] = useState<Record<string, string>>({});
  const [sizesSel, setSizesSel] = useState<Record<string, string>>({});

  const paint = useCallback(
    (p: number) => {
      const nodes = slideRefs.current;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const slideW = nodes.find(Boolean)?.offsetWidth || 320;
      for (let i = 0; i < n; i++) {
        const el = nodes[i];
        if (!el) continue;
        const d = i - p;
        const a = Math.abs(d);
        if (reduce) {
          el.style.transform = `translateX(calc(-50% + ${(clamp(d, -2, 2) * slideW).toFixed(1)}px))`;
          el.style.opacity = a > 1.4 ? "0" : String(Math.max(0, 1 - a * 0.8));
          el.style.zIndex = String(20 - Math.round(a * 4));
          el.style.pointerEvents = a < 1.4 ? "auto" : "none";
          continue;
        }
        const depth = -Math.min(a, 2.6) * 230;
        const side = clamp(d, -2.4, 2.4);
        // 1.12 compensates the perspective shrink of translateZ so neighbours never overlap the centre piece.
        const x = side * slideW * 1.12;
        const rot = clamp(-d, -2.2, 2.2) * 24;
        el.style.transform = `translateX(calc(-50% + ${x.toFixed(1)}px)) translateZ(${depth.toFixed(1)}px) rotateY(${rot.toFixed(2)}deg) scale(${Math.max(0.78, 1 - a * 0.05).toFixed(3)})`;
        el.style.opacity = a < 0.001 ? "1" : String(Math.max(0, 1 - a * 0.46));
        el.style.zIndex = String(20 - Math.round(a * 4));
        el.style.pointerEvents = a < 2.2 ? "auto" : "none";
      }
    },
    [n],
  );

  useEffect(() => {
    if (n === 0) return;
    paint(active);
    const onResize = () => paint(active);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [active, n, paint]);

  // Change the product in place — never scroll the page, so the visitor's view is not disturbed.
  const go = useCallback(
    (target: number) => {
      if (n < 2) return;
      setActive(clamp(target, 0, n - 1));
    },
    [n],
  );

  const touch = useRef<{ x: number; y: number } | null>(null);

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (n < 2) return;
    const key = e.key;
    if (key === "Home" || key === "End") {
      e.preventDefault();
      go(key === "Home" ? 0 : n - 1);
      return;
    }
    if (key !== "ArrowLeft" && key !== "ArrowRight") return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    go(active + ((key === "ArrowRight") !== rtl ? 1 : -1));
  };

  if (!n) return null;

  const current = items[clamp(active, 0, n - 1)];
  const rawColors = manualColors(current.colors);
  const colorList = (rawColors.length ? rawColors : current.colors).map(colorDef);
  const color = colorList.find((c) => c.id === colorsSel[current.id])?.id ?? colorList[0]?.id ?? current.color;
  const savedSize = sizesSel[current.id];
  const size =
    savedSize && stockOf(current.id, color, savedSize) > 0
      ? savedSize
      : SIZES.find((s) => stockOf(current.id, color, s) > 0) ?? savedSize ?? "L";
  const stock = stockOf(current.id, color, size);
  const title = pick(current.name, lang);
  const category = categories.find((c) => c.key === current.kind);
  const meta = pick(current.info, lang) || pick(category?.name, lang) || current.brand;
  const num = (v: number) => v.toLocaleString(lang === 0 ? "fa-IR" : "en-US", { minimumIntegerDigits: 2 });
  const rtl = lang === 0;

  return (
    <section
      id="shop"
      ref={sectionRef}
      className="ssc"
      style={{ "--ssc-n": n } as React.CSSProperties}
      aria-label={t("نمایش محصولات NOIR", "NOIR product showcase")}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => (touch.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = touch.current;
        touch.current = null;
        if (!s || n < 2) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(e.clientY - s.y) * 1.4) return;
        go(active + ((dx < 0) !== rtl ? 1 : -1));
      }}
      onPointerCancel={() => (touch.current = null)}
    >
      <div className="ssc-pin">
        <div className="ssc-top">
          <p className="ssc-meta-row" dir="ltr">
            <span>NOIR ATELIER</span>
            <i>·</i>
            <span>MENSWEAR</span>
          </p>
          <span className="ssc-counter" dir="ltr" aria-hidden="true">
            {num(active + 1)} <i>/</i> {num(n)}
          </span>
        </div>

        <div className="ssc-stage" style={{ "--ssc-tint": colorDef(color).hex } as React.CSSProperties}>
          <span className="ssc-glow" aria-hidden="true" />
          <div
            className="ssc-3d"
            role="group"
            aria-roledescription="carousel"
            aria-label={t("محصولات منتخب؛ با کلیدهای جهت‌دار جابه‌جا شوید", "Featured products; use arrow keys to move")}
          >
            {items.map((p, i) => {
              const near = Math.abs(i - active) <= 2;
              const label = pick(p.name, lang);
              const far = Math.abs(i - active) > 1;
              return (
                <button
                  key={p.id}
                  ref={(el) => {
                    slideRefs.current[i] = el;
                  }}
                  type="button"
                  className="ssc-slide"
                  data-active={i === active ? "true" : undefined}
                  aria-label={label}
                  aria-hidden={far || undefined}
                  tabIndex={far ? -1 : 0}
                  onClick={() => (i === active ? onOpen(p) : go(i))}
                >
                  {near ? p.image ? <Cut src={p.image} alt={label} /> : <i className="ssc-ghost" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="ssc-arrow ssc-arrow-prev"
            onClick={() => go(active - 1)}
            disabled={active <= 0}
            aria-label={t("محصول قبلی", "Previous product")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button
            type="button"
            className="ssc-arrow ssc-arrow-next"
            onClick={() => go(active + 1)}
            disabled={active >= n - 1}
            aria-label={t("محصول بعدی", "Next product")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>

        <div className="ssc-info">
          <div className="ssc-title">
            <h3>
              <button type="button" onClick={() => onOpen(current)}>
                {title}
                <span aria-hidden="true"> ›</span>
              </button>
            </h3>
            <p>{meta}</p>
          </div>
          <div className="ssc-buy">
            <strong className="price">{toman(current.price, lang)}</strong>
            {colorList.length > 1 && (
              <div className="ssc-swatches" role="group" aria-label={t("انتخاب رنگ", "Choose color")}>
                {colorList.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={pick(c.name, lang)}
                    aria-pressed={c.id === color}
                    style={{ background: c.hex }}
                    onClick={() => setColorsSel((s) => ({ ...s, [current.id]: c.id }))}
                  />
                ))}
              </div>
            )}
            <div className="ssc-sizes" role="group" aria-label={t("انتخاب سایز", "Choose size")}>
              {SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={s === size}
                  disabled={stockOf(current.id, color, s) <= 0}
                  onClick={() => setSizesSel((m) => ({ ...m, [current.id]: s }))}
                >
                  {s}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="ssc-add buy"
              disabled={stock <= 0}
              onClick={() => {
                if (stock > 0 && addToCart(current.id, color, size)) onAdded();
              }}
            >
              {stock > 0 ? t("افزودن به سبد", "Add to bag") : t("ناموجود", "Sold out")}
            </button>
          </div>
        </div>

        <div className="ssc-foot">
          <div className="ssc-dots" role="group" aria-label={t("انتخاب محصول", "Choose product")}>
            {items.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-label={`${t("محصول", "Product")} ${i + 1}: ${pick(p.name, lang)}`}
                aria-current={i === active ? "true" : undefined}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <div className="ssc-progress" aria-hidden="true">
            <i style={{ transform: `scaleX(${n > 1 ? Math.max(0.04, active / (n - 1)) : 1})`, transformOrigin: rtl ? "right" : "left" }} />
          </div>
        </div>
      </div>
    </section>
  );
}
