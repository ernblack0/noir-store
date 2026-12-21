"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useShop } from "./ShopProvider";
import { HeroWave } from "./HeroWave";
import { Icon } from "./Icon";
import { BagDrawer, colorHex, colorName } from "./BagDrawer";
import { api } from "@/lib/client";
import { formatDate, normalizeSearch, pick, toman } from "@/lib/format";
import { COLORS, ORDER_STATUS, SIZES } from "@/lib/constants";

import type { OrderDTO, ProductDTO } from "@/lib/types";

type Panel = "" | "bag" | "likes" | "account" | "search" | "support" | "brands" | "track" | "review" | "about";

const PANEL_TITLES: Record<Exclude<Panel, "">, [string, string]> = {
  bag: ["سبد خرید", "Bag"],
  likes: ["مورد علاقه", "Wishlist"],
  account: ["حساب کاربری", "Account"],
  search: ["جستجو", "Search"],
  support: ["پشتیبانی", "Support"],
  brands: ["کالکشن‌ها و برندها", "Collections & brands"],
  track: ["پیگیری مرسوله", "Track order"],
  review: ["نظر و تأیید دریافت", "Delivery feedback"],
  about: ["درباره ما", "About us"],
};

function ProductImage({ product, alt, className }: { product: ProductDTO; alt?: string; className?: string }) {
  if (product.image) {
    return <img src={product.image} alt={alt ?? ""} loading="lazy" className={className} />;
  }
  return (
    <span className={`media-fallback ${className || ""}`} aria-hidden="true">
      <b>NOIR</b>
      <small>بدون تصویر</small>
    </span>
  );
}

export default function Storefront() {
  const shop = useShop();
  const router = useRouter();
  const { lang, t, products, categories, settings, user, cart, favorites, theme, toggleTheme, setLang, toggleFavorite, addToCart } = shop;

  const [kind, setKind] = useState("all");
  const [index, setIndex] = useState(0);
  const [colorsSel, setColorsSel] = useState<Record<string, string>>({});
  const [size, setSize] = useState<string>("L");
  const [panel, setPanel] = useState<Panel>("");
  const [query, setQuery] = useState("");
  const [promoIndex, setPromoIndex] = useState(0);
  const [supportOpen, setSupportOpen] = useState(false);
  const [swipeStart, setSwipeStart] = useState<number | null>(null);

  // Deep link support: /?panel=account (used by the bag drawer on product pages).
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("panel");
    if (requested && requested in PANEL_TITLES) setPanel(requested as Panel);
  }, []);

  // Rotate promo message every five minutes, like the original NOIR promo strip.
  useEffect(() => {
    if (settings.promos.length < 2) return;
    const timer = setInterval(() => setPromoIndex((i) => (i + 1) % settings.promos.length), 300000);
    return () => clearInterval(timer);
  }, [settings.promos.length]);

  // 3D feel: pointer-driven tilt on cards and parallax in the hero.
  // Mouse/trackpad only; skipped for touch screens and reduced-motion users.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduce || !fine) return;
    const SELECTOR = ".best .card, .cats button, .noir-collection-card, .look figure, .stage-visual";
    const pin = document.querySelector<HTMLElement>(".pin");
    let raf = 0;
    let mx = 0;
    let my = 0;
    const flush = () => {
      raf = 0;
      if (!pin) return;
      pin.style.setProperty("--mx", mx.toFixed(3));
      pin.style.setProperty("--my", my.toFixed(3));
    };
    const targetOf = (target: EventTarget | null): HTMLElement | null =>
      target instanceof Element ? target.closest<HTMLElement>(SELECTOR) : null;
    const onMove = (e: PointerEvent) => {
      const el = targetOf(e.target);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height) {
          const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
          const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
          el.style.setProperty("--ry", ((px - 0.5) * 8).toFixed(2) + "deg");
          el.style.setProperty("--rx", ((0.5 - py) * 8).toFixed(2) + "deg");
          el.style.setProperty("--gx", (px * 100).toFixed(1) + "%");
          el.style.setProperty("--gy", (py * 100).toFixed(1) + "%");
        }
      }
      if (pin) {
        const r = pin.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight) {
          mx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
          my = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
          if (!raf) raf = requestAnimationFrame(flush);
        }
      }
    };
    const clear = (el: HTMLElement) => {
      el.style.removeProperty("--rx");
      el.style.removeProperty("--ry");
      el.style.removeProperty("--gx");
      el.style.removeProperty("--gy");
    };
    const onOut = (e: PointerEvent) => {
      const el = targetOf(e.target);
      if (el && !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) clear(el);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerout", onOut);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerout", onOut);
      if (raf) cancelAnimationFrame(raf);
      if (pin) {
        pin.style.removeProperty("--mx");
        pin.style.removeProperty("--my");
      }
    };
  }, []);

  const filtered = useMemo(() => products.filter((p) => kind === "all" || p.kind === kind), [products, kind]);
  const current = filtered.length ? filtered[index % filtered.length] : null;
  const next = filtered.length > 1 ? filtered[(index + 1) % filtered.length] : null;

  useEffect(() => {
    if (index >= filtered.length) setIndex(0);
  }, [filtered.length, index]);

  const currentColor = current ? (current.colors.includes(colorsSel[current.id] ?? "") ? colorsSel[current.id] : current.color) : "";
  const currentStock = current ? shop.stockOf(current.id, currentColor, size) : 0;

  const goTo = (product: ProductDTO, closePanel = true) => {
    if (closePanel) setPanel("");
    router.push(`/product/${product.id}`);
  };

  const selectCategory = (key: string, scroll = false) => {
    setKind(key);
    setIndex(0);
    if (scroll) document.getElementById("shop")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const searchResults = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return products.slice(0, 8);
    return products.filter((p) => {
      const hay = normalizeSearch(
        [...Object.values(p.name), ...Object.values(p.info), p.brand, p.kind, ...p.colors.map((c) => colorName(c, 0)), ...p.colors.map((c) => colorName(c, 1))].join(" ")
      );
      return q.split(/\s+/).every((w) => hay.includes(w));
    });
  }, [products, query]);

  const cartQty = cart.reduce((sum, i) => sum + i.qty, 0);
  const promo = settings.promos[promoIndex % settings.promos.length];
  const activeCategories = categories.filter((c) => products.some((p) => p.kind === c.key));

  const heroTitle = lang === 0 ? "کالکشن مردانه NOIR" : "The NOIR menswear collection";

  return (
    <main>
      <i className="progress" aria-hidden="true" />

      {/* ============ HEADER ============ */}
      <header>
        <nav aria-label={t("ابزارهای فروشگاه", "Shop tools")}>
          <button onClick={() => setPanel("bag")} aria-label={t("سبد خرید", "Bag")}>
            <Icon n="bag" />
            {cartQty > 0 && <em>{cartQty.toLocaleString(lang === 0 ? "fa-IR" : "en-US")}</em>}
          </button>
          <button onClick={() => setPanel("likes")} aria-label={t("مورد علاقه", "Wishlist")}>
            <Icon n="heart" />
            {favorites.length > 0 && <em>{favorites.length.toLocaleString(lang === 0 ? "fa-IR" : "en-US")}</em>}
          </button>
          <button onClick={() => setPanel("account")} aria-label={t("حساب کاربری", "Account")}>
            <Icon n="user" />
          </button>
          <button className="search" onClick={() => setPanel("search")}>
            <Icon n="search" />
            <span>{t("جستجو", "Search")}…</span>
          </button>
        </nav>
        <b>NOIR</b>
        <nav aria-label={t("تنظیمات نمایش", "Display settings")}>
          <button onClick={() => setLang(lang === 0 ? 1 : 0)} aria-label={t("تغییر زبان", "Change language")}>
            {lang === 0 ? "EN" : "فا"}
          </button>
          <button aria-label={t("تغییر تم", "Toggle theme")} onClick={toggleTheme}>
            <Icon n={theme === "dark" ? "sun" : "moon"} />
          </button>
        </nav>
      </header>

      {/* ============ HERO ============ */}
      <section className="hero" aria-label={heroTitle}>
        <div className="pin">
          <span className="tag" dir="ltr">
            NOIR
            <br />
            ATELIER
            <br />
            MENSWEAR
          </span>
          <span className="new" dir="ltr">
            NEW SEASON
            <br />
            2026 / 1405
          </span>
          <h1 aria-label="NOIR">NOIR</h1>
          <HeroWave />
          <p className="hint">{t("برای دیدن کالکشن اسکرول کن ↓", "Scroll to explore ↓")}</p>
        </div>
      </section>

      {promo && (
        <section className="noir-promo-strip" aria-label={t("تبلیغات و پیشنهادهای NOIR", "NOIR offers")}>
          <div className="noir-promo-copy">
            <small className="noir-promo-eyebrow">{promo.eyebrow}</small>
            <div className="noir-promo-window" aria-live="polite">
              <div className="noir-promo-track" key={promoIndex}>
                <span>{lang === 0 ? promo.fa : promo.en || promo.fa}</span>
                <i>✦</i>
                <span>{lang === 0 ? promo.en || promo.fa : promo.fa}</span>
                <i>✦</i>
                <span aria-hidden="true">{lang === 0 ? promo.fa : promo.en || promo.fa}</span>
                <i aria-hidden="true">✦</i>
                <span aria-hidden="true">{lang === 0 ? promo.en || promo.fa : promo.fa}</span>
                <i aria-hidden="true">✦</i>
              </div>
            </div>
          </div>
          <a className="noir-promo-cta" href="#shop">
            {t("مشاهده و خرید", "Shop now")}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </a>
        </section>
      )}

      <section className="intro">
        <b>{t("جنس خوب. دوخت دقیق. ماندگار.", "Good materials. Honest craft. Built to last.")}</b>
        <div className="herobtns">
          <a className="buy" href="#shop">
            {t("خرید", "Shop now")}
          </a>
          <a className="ghost" href="#cats">
            {t("کالکشن جدید", "Explore new in")}
          </a>
        </div>
      </section>

      <div className="marquee" dir="ltr" aria-hidden="true">
        <div>{"NEW SEASON ✦ NOIR ✦ LEATHER ✦ TAILORING ✦ ".repeat(6)}</div>
      </div>

      {/* ============ CATEGORIES ============ */}
      <section id="cats" className="cats">
        <small>{t("کالکشن‌ها", "Collections")}</small>
        <h2>{t("دسته‌بندی محصولات", "Shop by category")}</h2>
        {activeCategories.length ? (
          <div>
            {activeCategories.map((cat, i) => {
              const cover = products.find((p) => p.kind === cat.key && p.image);
              const count = products.filter((p) => p.kind === cat.key).length;
              return (
                <button
                  key={cat.key}
                  aria-pressed={kind === cat.key}
                  onClick={() => selectCategory(cat.key, true)}
                  style={{ ["--cat-tone" as string]: COLORS[(i + 2) % COLORS.length].hex }}
                >
                  <span>
                    <em>0{i + 1}</em>
                    <b>{pick(cat.name, lang)}</b>
                    <small>
                      {count.toLocaleString(lang === 0 ? "fa-IR" : "en-US")} {t("مدل", "styles")} ←
                    </small>
                  </span>
                  {cover?.image ? (
                    <img className="cat-img" src={cover.image} alt={pick(cat.name, lang)} loading="lazy" />
                  ) : (
                    <span className="cat-placeholder" aria-hidden="true">
                      {pick(cat.name, lang).slice(0, 2)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="empty-note">{t("به‌زودی محصولات اضافه می‌شوند.", "Products will be added soon.")}</p>
        )}
      </section>

      {/* ============ SHOP STAGE ============ */}
      <section id="shop" style={current ? { background: `color-mix(in srgb, ${colorHex(currentColor)} 20%, var(--bg))` } : undefined}>
        <div className="tabs" role="tablist" aria-label={t("فیلتر دسته‌بندی", "Category filter")}>
          <button aria-pressed={kind === "all"} onClick={() => selectCategory("all")}>
            {t("همه", "All")}
          </button>
          {categories.map((cat) => (
            <button key={cat.key} aria-pressed={kind === cat.key} onClick={() => selectCategory(cat.key)}>
              {pick(cat.name, lang)}
            </button>
          ))}
        </div>

        {!current ? (
          <div className="stage-empty">
            <b>NOIR</b>
            <p>{t("هنوز محصولی در این دسته ثبت نشده است.", "No products in this category yet.")}</p>
            <Link className="buy" href="/admin">
              {t("افزودن محصول از پنل مدیریت", "Add products in the admin panel")}
            </Link>
          </div>
        ) : (
          <>
            <div className="stage">
              <b className="word" aria-hidden="true">
                {colorName(currentColor, lang)}
              </b>
              <div
                className="viewer stage-photo"
                onPointerDown={(e) => setSwipeStart(e.clientX)}
                onPointerUp={(e) => {
                  if (swipeStart === null || filtered.length < 2) return;
                  const dx = e.clientX - swipeStart;
                  if (Math.abs(dx) > 50) setIndex((i) => (i + (dx > 0 ? 1 : -1) + filtered.length) % filtered.length);
                  setSwipeStart(null);
                }}
                onPointerCancel={() => setSwipeStart(null)}
              >
                <button
                  type="button"
                  className="stage-visual"
                  onClick={() => goTo(current)}
                  aria-label={t(`مشاهده ${pick(current.name, lang)}`, `View ${pick(current.name, lang)}`)}
                >
                  <ProductImage product={current} alt={pick(current.name, lang)} className="stage-img" />
                </button>
              </div>
              {filtered.length > 1 && (
                <button
                  className="next"
                  dir="ltr"
                  onClick={() => setIndex((index + 1) % filtered.length)}
                  aria-label={t("محصول بعدی", "Next product")}
                >
                  {next?.image ? (
                    <img src={next.image} alt="" className="next-thumb" loading="lazy" />
                  ) : (
                    <span className="next-dot" style={{ background: colorHex(next?.color || "sand") }} />
                  )}
                  {t("بعدی", "Next")}
                </button>
              )}
            </div>

            <div className="panel">
              <div className="p-info">
                <h2>
                  <Link href={`/product/${current.id}`}>{pick(current.name, lang)} ›</Link>
                </h2>
                <p>
                  {current.brand} · {pick(current.info, lang) || pick(categories.find((c) => c.key === current.kind)?.name, lang)}
                </p>
                <strong>{toman(current.price, lang)}</strong>
              </div>
              <div className="p-opts">
                <div className="p-colors" role="group" aria-label={t("انتخاب رنگ", "Choose color")}>
                  {COLORS.filter((c) => current.colors.includes(c.id)).map((c) => (
                    <button
                      key={c.id}
                      className="dot"
                      aria-label={pick(c.name, lang)}
                      aria-pressed={c.id === currentColor}
                      style={{ background: c.hex }}
                      onClick={() => setColorsSel({ ...colorsSel, [current.id]: c.id })}
                    />
                  ))}
                </div>
                <div className="p-sizes" role="group" aria-label={t("انتخاب سایز", "Choose size")}>
                  {SIZES.map((s) => (
                    <button key={s} aria-pressed={s === size} onClick={() => setSize(s)}>
                      {s}
                    </button>
                  ))}
                </div>
                <small>
                  {t("موجودی", "In stock")}: {currentStock.toLocaleString(lang === 0 ? "fa-IR" : "en-US")}
                </small>
              </div>
              <div className="p-actions">
                <button
                  className="buy"
                  disabled={!currentStock}
                  onClick={() => {
                    if (addToCart(current.id, currentColor, size)) setPanel("bag");
                  }}
                >
                  {currentStock ? t("افزودن به سبد", "Add to bag") : t("ناموجود", "Sold out")}
                </button>
                <button
                  aria-label={t("افزودن به علاقه‌مندی‌ها", "Add to wishlist")}
                  aria-pressed={favorites.includes(current.id)}
                  onClick={() => toggleFavorite(current.id)}
                >
                  <Icon n="heart" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* ============ EDITORIAL COLLECTIONS ============ */}
      <section id="noir-editorial-collections" className="noir-editorial-collections">
        <div className="noir-collection-head">
          <div>
            <small>THE NOIR EDIT / 2026</small>
            <h2>{t("لباس‌هایی برای ماندن، نه فقط دیده‌شدن.", "Clothes made to last, not just to be seen.")}</h2>
            <p>{t("کالکشن‌ها را بر اساس فرم، بافت و حال‌وهوای استایل خودت کشف کن.", "Explore the collections by shape, texture and mood.")}</p>
          </div>
          <button className="noir-text-link" onClick={() => selectCategory("all", true)}>
            {t("مشاهده تمام محصولات", "View all products")} <span>↗</span>
          </button>
        </div>
        <div className="noir-collection-grid">
          <button className="noir-collection-card noir-collection-all" onClick={() => selectCategory("all", true)}>
            <span className="noir-card-index">00 / THE COMPLETE EDIT</span>
            <div>
              <small>THE NOIR WARDROBE</small>
              <h3>{t("انتخابی برای هر لحظه", "A pick for every moment")}</h3>
              <b>
                {t("تمام محصولات NOIR", "All NOIR products")} <i>↗</i>
              </b>
            </div>
          </button>
          {categories.slice(0, 3).map((cat, i) => (
            <button
              key={cat.key}
              className={`noir-collection-card ${["noir-collection-feature", "noir-collection-tee", "noir-collection-trouser"][i]}`}
              onClick={() => selectCategory(cat.key, true)}
            >
              <span className="noir-card-index">0{i + 1} / {pick(cat.name, 1).toUpperCase()}</span>
              <div>
                <small>NOIR COLLECTION</small>
                <h3>{pick(cat.name, lang)}</h3>
                <b>
                  {t(`کالکشن ${pick(cat.name, 0)}`, `${pick(cat.name, 1)} collection`)} <i>↗</i>
                </b>
              </div>
            </button>
          ))}
        </div>
        <div className="noir-collection-footer">
          <span>CURATED BY NOIR ATELIER</span>
          <strong>{t("کمتر، بهتر، ماندگارتر.", "Less, better, lasting.")}</strong>
          <button className="noir-text-link" onClick={() => selectCategory("all", true)}>
            {t("اکنون کشف کن", "Discover now")} <span>→</span>
          </button>
        </div>
      </section>

      {/* ============ LOOKBOOK ============ */}
      {!!products.length && (
        <section className="look">
          <small>{t("لوک‌بوک", "Lookbook")}</small>
          <h2>{t("ورق بزنید", "Swipe the looks")}</h2>
          <div>
            {products.map((p, i) => (
              <button key={p.id} onClick={() => goTo(p)} aria-label={pick(p.name, lang)}>
                <figure>
                  <em>0{i + 1}</em>
                  <ProductImage product={p} alt={pick(p.name, lang)} />
                  <figcaption>
                    {pick(p.name, lang)}
                    <b>{toman(p.price, lang)}</b>
                  </figcaption>
                </figure>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ============ PERKS ============ */}
      <section className="perks">
        {(
          [
            ["support", "headset", "پشتیبانی", "Support"],
            ["brands", "check", "کالکشن‌ها و برندها", "Collections & brands"],
            ["track", "box", "پیگیری مرسوله", "Track order"],
            ["review", "truck", "نظر و تأیید دریافت", "Delivery feedback"],
          ] as [Panel, string, string, string][]
        ).map(([key, icon, fa, en]) => (
          <button key={key} onClick={() => setPanel(key)}>
            <Icon n={icon} />
            {t(fa, en)}
          </button>
        ))}
      </section>

      {/* ============ BEST PRODUCTS ============ */}
      <section className="best" id="best">
        <small>{t("انتخاب ما", "Our picks")}</small>
        <h2>{t("محصولات NOIR", "NOIR products")}</h2>
        <div className="tabs">
          <button aria-pressed={kind === "all"} onClick={() => selectCategory("all")}>
            {t("همه", "All")}
          </button>
          {categories.map((cat) => (
            <button key={cat.key} aria-pressed={kind === cat.key} onClick={() => selectCategory(cat.key)}>
              {pick(cat.name, lang)}
            </button>
          ))}
        </div>
        {filtered.length ? (
          <div className="grid">
            {filtered.map((p) => (
              <article className="card" key={p.id}>
                <button className="pic" onClick={() => goTo(p)} aria-label={pick(p.name, lang)}>
                  <ProductImage product={p} alt={pick(p.name, lang)} />
                </button>
                <button
                  className="like"
                  aria-label={t("افزودن به علاقه‌مندی‌ها", "Add to wishlist")}
                  aria-pressed={favorites.includes(p.id)}
                  onClick={() => toggleFavorite(p.id)}
                >
                  <Icon n="heart" />
                </button>
                <div>
                  <span>
                    <b>{pick(p.name, lang)}</b>
                    <small>{toman(p.price, lang)}</small>
                    <span className="swatches" aria-hidden="true">
                      {COLORS.filter((c) => p.colors.includes(c.id)).map((c) => (
                        <i key={c.id} style={{ background: c.hex }} />
                      ))}
                    </span>
                  </span>
                  <button className="go" aria-label={t("مشاهده", "View")} onClick={() => goTo(p)}>
                    +
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-note">{t("محصولی برای نمایش وجود ندارد.", "There are no products to show.")}</p>
        )}
      </section>

      {/* ============ FOOTER ============ */}
      <footer>
        <b aria-hidden="true">NOIR</b>
        <small className="noir-footer-line">
          {t("پوشاک مردانه مینیمال؛ جنس خوب، دوخت دقیق، ماندگار.", "Minimal menswear. Good materials, honest craft, built to last.")}
        </small>
        <div className="noir-footer-links">
          <button onClick={() => setPanel("about")}>{t("درباره ما", "About us")}</button>
          <button onClick={() => setPanel("support")}>{t("پشتیبانی", "Support")}</button>
          <button onClick={() => setPanel("track")}>{t("پیگیری مرسوله", "Track order")}</button>
          <a href="#shop">{t("کالکشن", "Collection")}</a>
          <Link href="/admin">{t("پنل مدیریت", "Admin")}</Link>
        </div>
        <small className="noir-footer-note" dir="ltr">
          © {new Date().getFullYear()} NOIR — ALL RIGHTS RESERVED
        </small>
      </footer>

      {/* ============ SIDE PANELS ============ */}
      {panel === "bag" ? (
        <BagDrawer open onClose={() => setPanel("")} onNeedAccount={() => setPanel("account")} />
      ) : panel ? (
        <SidePanel
          panel={panel}
          onClose={() => setPanel("")}
          onOpen={(nextPanel) => setPanel(nextPanel)}
          onGo={(product) => goTo(product)}
          search={{ query, setQuery, results: searchResults }}
        />
      ) : null}

      {/* ============ SUPPORT WIDGET ============ */}
      <div id="noir-trust-support">
        <button
          className="noir-support-trigger"
          aria-label={t("مرکز پشتیبانی NOIR", "NOIR support center")}
          aria-expanded={supportOpen}
          onClick={() => setSupportOpen((v) => !v)}
        >
          <span>✳</span>
          <b>{t("پشتیبانی NOIR", "NOIR support")}</b>
        </button>
        <aside className={`noir-support-panel ${supportOpen ? "open" : ""}`} aria-hidden={!supportOpen}>
          <button className="noir-support-close" aria-label={t("بستن", "Close")} onClick={() => setSupportOpen(false)}>
            ×
          </button>
          <small>NOIR / CLIENT CARE</small>
          <h3>{t("کنارت هستیم.", "We are here for you.")}</h3>
          <p>
            {t(
              "برای انتخاب محصول، پیگیری سفارش یا راهنمایی خرید، از گزینه‌های زیر استفاده کن.",
              "For product advice, order tracking or help with your purchase, use the options below."
            )}
          </p>
          <div className="noir-support-assurance">
            <span>✓</span>
            <div>
              <b>{t("مشاوره پیش از خرید", "Pre-purchase advice")}</b>
              <small>{t("راهنمای سایز، جنس و رنگ", "Size, fabric and color guidance")}</small>
            </div>
          </div>
          <div className="noir-support-assurance">
            <span>↺</span>
            <div>
              <b>{t("پیگیری و مرجوعی", "Tracking and returns")}</b>
              <small>{t("همراهی تا تحویل سفارش", "Support until delivery")}</small>
            </div>
          </div>
          <div className="noir-support-quick">
            <button
              onClick={() => {
                setSupportOpen(false);
                setPanel("support");
              }}
            >
              {t("گفتگو با پشتیبانی", "Chat with support")}
            </button>
            <button
              onClick={() => {
                setSupportOpen(false);
                setPanel("track");
              }}
            >
              {t("پیگیری سفارش", "Track order")}
            </button>
            <button
              onClick={() => {
                setSupportOpen(false);
                setPanel("review");
              }}
            >
              {t("تأیید دریافت", "Confirm delivery")}
            </button>
          </div>
          {(settings.support.phone || settings.support.email || settings.support.instagram || settings.support.telegram) && (
            <p className="noir-support-contact">
              {settings.support.phone && <a href={`tel:${settings.support.phone}`} dir="ltr">{settings.support.phone}</a>}
              {settings.support.email && <a href={`mailto:${settings.support.email}`} dir="ltr">{settings.support.email}</a>}
              {settings.support.instagram && <span dir="ltr">{settings.support.instagram}</span>}
              {settings.support.telegram && <span dir="ltr">{settings.support.telegram}</span>}
              {settings.support.hours && <small>{settings.support.hours}</small>}
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}

/* ===================================================================== */
/* ============================ SIDE PANELS ============================ */
/* ===================================================================== */

function SidePanel({
  panel,
  onClose,
  onOpen,
  onGo,
  search,
}: {
  panel: Exclude<Panel, "">;
  onClose: () => void;
  onOpen: (p: Panel) => void;
  onGo: (p: ProductDTO) => void;
  search: { query: string; setQuery: (q: string) => void; results: ProductDTO[] };
}) {
  const shop = useShop();
  const { lang, t, products, settings, user, favorites, login, register, logout, toast } = shop;
  const title = PANEL_TITLES[panel];
  const [mode, setMode] = useState<"login" | "register">("login");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [orders, setOrders] = useState<OrderDTO[] | null>(null);

  // Support chat state
  const [messages, setMessages] = useState<{ q: string; a: string }[]>([]);
  const [ticketIds, setTicketIds] = useState<string[]>([]);
  const [chatBusy, setChatBusy] = useState(false);

  // Track & review state
  const [trackMsg, setTrackMsg] = useState("");
  const [trackBusy, setTrackBusy] = useState(false);

  useEffect(() => {
    if (panel !== "support") return;
    try {
      const raw = window.localStorage.getItem("noir-tickets");
      if (raw) setTicketIds(JSON.parse(raw));
    } catch {}
  }, [panel]);

  const refreshTickets = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    try {
      const rows = await api<{ id: string; q: string; reply: string | null }[]>(`/api/support?ids=${ids.join(",")}`);
      setMessages((prev) => {
        const used = new Set<string>();
        return prev.map((m) => {
          const row = rows.find((r) => r.q === m.q && !used.has(r.id));
          if (!row || !row.reply || used.has(row.id)) return m;
          used.add(row.id);
          return { ...m, a: row.reply };
        });
      });
    } catch {}
  }, []);

  useEffect(() => {
    if (panel !== "support" || !ticketIds.length) return;
    refreshTickets(ticketIds);
    const timer = setInterval(() => refreshTickets(ticketIds), 15000);
    return () => clearInterval(timer);
  }, [panel, ticketIds, refreshTickets]);

  useEffect(() => {
    if (panel !== "account" || !user) return;
    setOrders(null);
    api<OrderDTO[]>("/api/orders")
      .then(setOrders)
      .catch(() => setOrders([]));
  }, [panel, user]);

  const askSupport = async (q: string) => {
    if (!q.trim() || chatBusy) return;
    setChatBusy(true);
    try {
      const res = await api<{ id: string | null; answer: string }>("/api/support", { method: "POST", body: { q, lang: lang === 0 ? "fa" : "en" } });
      setMessages((prev) => [...prev, { q, a: res.answer }]);
      if (res.id) {
        const nextIds = [...new Set([...ticketIds, res.id])].slice(-10);
        setTicketIds(nextIds);
        try {
          window.localStorage.setItem("noir-tickets", JSON.stringify(nextIds));
        } catch {}
      }
    } catch (err) {
      setMessages((prev) => [...prev, { q, a: err instanceof Error ? err.message : "خطا" }]);
    } finally {
      setChatBusy(false);
    }
  };

  const submitAuth = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setAuthBusy(true);
    setAuthError("");
    try {
      const email = String(form.get("email") || "");
      const password = String(form.get("password") || "");
      const name = String(form.get("name") || "");
      if (mode === "login") await login(email, password);
      else await register(email, password, name);
      toast(lang === 0 ? "خوش آمدید!" : "Welcome!");
      setMode("login");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "خطا");
    } finally {
      setAuthBusy(false);
    }
  };

  const submitTrack = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const code = String(form.get("code") || "").trim();
    setTrackBusy(true);
    setTrackMsg("");
    try {
      const res = await api<{ step: number; total: number; date: string }>(`/api/orders/track?code=${encodeURIComponent(code)}`);
      setTrackMsg(`${pick(ORDER_STATUS[Math.min(3, Math.max(0, res.step))], lang)} · ${toman(res.total, lang)} · ${formatDate(res.date, lang)}`);
    } catch (err) {
      setTrackMsg(err instanceof Error ? err.message : "خطا");
    } finally {
      setTrackBusy(false);
    }
  };

  const submitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const form = new FormData(el);
    try {
      await api("/api/delivery-reviews", {
        method: "POST",
        body: {
          code: String(form.get("code") || ""),
          text: String(form.get("text") || ""),
          received: form.get("received") === "on",
        },
      });
      el.reset();
      toast(lang === 0 ? "ممنون، نظر شما ثبت شد." : "Thanks, your feedback is saved.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "خطا");
    }
  };

  const favProducts = favorites.map((id) => products.find((p) => p.id === id)).filter((p): p is ProductDTO => Boolean(p));

  return (
    <>
      <div className="shade" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title[lang]} className={`side-panel panel-${panel}`}>
        <button aria-label={t("بستن", "Close")} onClick={onClose}>
          <Icon n="close" />
        </button>
        <h2>{title[lang]}</h2>

        {/* ---------- WISHLIST ---------- */}
        {panel === "likes" &&
          (favProducts.length ? (
            <div className="noir-wishlist-grid">
              {favProducts.map((p) => (
                <article className="noir-wishlist-card" key={p.id}>
                  <button className="noir-wishlist-visual" onClick={() => onGo(p)} aria-label={t("مشاهده جزئیات", "View details")}>
                    <ProductImage product={p} alt={pick(p.name, lang)} />
                  </button>
                  <div className="noir-wishlist-meta">
                    <small>{pick(products.find((x) => x.kind === p.kind)?.name, lang) || p.brand}</small>
                    <b>{pick(p.name, lang)}</b>
                    <strong>{toman(p.price, lang)}</strong>
                    <div className="noir-wishlist-actions">
                      <button className="buy" onClick={() => onGo(p)}>
                        {t("مشاهده محصول", "View product")}
                      </button>
                      <button className="noir-remove-like" aria-label={t("حذف از علاقه‌مندی‌ها", "Remove from wishlist")} onClick={() => shop.toggleFavorite(p.id)}>
                        <Icon n="close" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="noir-wishlist-empty">
              <Icon n="heart" />
              <b>{t("هنوز محصولی ذخیره نکرده‌اید", "Your wishlist is empty")}</b>
              <small>{t("محصولات مورد علاقه‌تان را با قلب ذخیره کنید.", "Tap the heart on any product to save it here.")}</small>
            </div>
          ))}

        {/* ---------- SEARCH ---------- */}
        {panel === "search" && (
          <>
            <input
              autoFocus
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              placeholder={t("مثلاً: تیشرت زیتونی", "e.g. olive tee")}
              aria-label={t("جستجو", "Search")}
            />
            {search.results.length ? (
              search.results.map((p) => (
                <button className="row" key={p.id} onClick={() => onGo(p)}>
                  <span className="row-thumb">
                    <ProductImage product={p} alt="" />
                  </span>
                  {pick(p.name, lang)}
                  <b>{toman(p.price, lang)}</b>
                </button>
              ))
            ) : (
              <p>{t("چیزی پیدا نشد.", "No results.")}</p>
            )}
          </>
        )}

        {/* ---------- ACCOUNT ---------- */}
        {panel === "account" && (
          <div className="account">
            <div className="welcome">
              <i>
                <Icon n="user" />
              </i>
              <b>{user ? t("خوش آمدید", "Welcome back") : t("به NOIR خوش آمدید", "Welcome to NOIR")}</b>
              <small>{t("سفارش‌ها را ثبت و پیگیری کنید", "Order and track with ease")}</small>
            </div>

            {user ? (
              <>
                <div className="account-card">
                  <b>{user.name || user.email}</b>
                  <small dir="ltr">{user.email}</small>
                  {user.role === "admin" && (
                    <Link href="/admin" className="buy" onClick={onClose}>
                      {t("ورود به پنل مدیریت", "Open admin panel")}
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      logout().then(() => toast(lang === 0 ? "از حساب خارج شدید." : "Signed out."));
                    }}
                  >
                    {t("خروج از حساب", "Sign out")}
                  </button>
                </div>
                <h3>{t("سفارش‌های من", "My orders")}</h3>
                {orders === null && <p>{t("در حال بارگذاری…", "Loading…")}</p>}
                {orders && !orders.length && <p>{t("هنوز سفارشی ثبت نکرده‌اید.", "You have no orders yet.")}</p>}
                {orders?.map((o) => (
                  <article className="order-card" key={o.code}>
                    <div>
                      <b dir="ltr">{o.code}</b>
                      <small>{formatDate(o.date, lang)}</small>
                    </div>
                    <span className={`status-pill status-${o.status}`}>{pick(ORDER_STATUS[o.status] || ORDER_STATUS[0], lang)}</span>
                    <p>{o.items.map((it) => `${pick(it.name, lang)} · ${it.size} ×${it.qty}`).join("، ")}</p>
                    <strong>{toman(o.total, lang)}</strong>
                  </article>
                ))}
              </>
            ) : (
              <>
                <div className="segment">
                  <button type="button" aria-pressed={mode === "login"} onClick={() => setMode("login")}>
                    {t("ورود", "Sign in")}
                  </button>
                  <button type="button" aria-pressed={mode === "register"} onClick={() => setMode("register")}>
                    {t("ثبت‌نام", "Register")}
                  </button>
                </div>
                <form onSubmit={submitAuth}>
                  {mode === "register" && <input name="name" maxLength={80} placeholder={t("نام شما (اختیاری)", "Your name (optional)")} />}
                  <input name="email" type="email" required placeholder={t("ایمیل", "Email")} autoComplete="email" />
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    placeholder={t("رمز (۸ حرف یا بیشتر)", "Password (8+ characters)")}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                  />
                  {authError && (
                    <p className="form-error" role="alert">
                      {authError}
                    </p>
                  )}
                  <button className="buy" disabled={authBusy}>
                    {authBusy ? t("لطفاً صبر کنید…", "Please wait…") : mode === "login" ? t("ورود", "Sign in") : t("ساخت حساب", "Create account")}
                  </button>
                </form>
              </>
            )}

            <Link className="adminlink" href="/admin" onClick={onClose}>
              <i>
                <Icon n="lock" />
              </i>
              <span>
                <b>{t("ورود مدیر", "Admin sign in")}</b>
                <small>{t("مدیریت محصولات، انبار و سفارش‌ها", "Products, stock and orders")}</small>
              </span>
              <em>←</em>
            </Link>
          </div>
        )}

        {/* ---------- SUPPORT CHAT ---------- */}
        {panel === "support" && (
          <>
            <div className="bot">
              <i>
                <Icon n="headset" />
              </i>
              <span>
                <b>{t("دستیار NOIR", "NOIR assistant")}</b>
                <small>{settings.support.hours || t("آنلاین", "Online")}</small>
              </span>
            </div>
            <div className="log" aria-live="polite">
              <p className="a">{t("سلام! چطور می‌توانم کمکتان کنم؟", "Hi! How can I help?")}</p>
              {messages.map((m, i) => (
                <div key={i}>
                  {m.q && <p className="q">{m.q}</p>}
                  <p className="a">{m.a}</p>
                </div>
              ))}
            </div>
            <div className="chips">
              {["زمان ارسال", "مرجوعی", "راهنمای سایز", "پیگیری سفارش"].map((chip) => (
                <button key={chip} type="button" onClick={() => askSupport(chip)}>
                  <Icon n="spark" />
                  {chip}
                </button>
              ))}
            </div>
            <form
              className="send"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const q = String(form.get("q") || "").trim();
                e.currentTarget.reset();
                askSupport(q);
              }}
            >
              <input name="q" required maxLength={600} placeholder={t("پیام شما…", "Your message…")} aria-label={t("پیام شما", "Your message")} />
              <button className="buy" aria-label={t("ارسال", "Send")} disabled={chatBusy}>
                <Icon n="send" />
              </button>
            </form>
            <p className="support-foot">
              {settings.shippingNote[lang === 0 ? "fa" : "en"] || settings.shippingNote.fa}
            </p>
          </>
        )}

        {/* ---------- BRANDS ---------- */}
        {panel === "brands" &&
          [...new Set(products.map((p) => p.brand))].map((brand) => (
            <div key={brand}>
              <h3>{brand}</h3>
              {products
                .filter((p) => p.brand === brand)
                .map((p) => (
                  <button className="row" key={p.id} onClick={() => onGo(p)}>
                    <span className="row-thumb">
                      <ProductImage product={p} alt="" />
                    </span>
                    {pick(p.name, lang)}
                    <b>{toman(p.price, lang)}</b>
                  </button>
                ))}
            </div>
          ))}

        {/* ---------- TRACK ---------- */}
        {panel === "track" && (
          <form onSubmit={submitTrack}>
            <input name="code" required placeholder="NR-XXXXXXXX" dir="ltr" aria-label={t("کد پیگیری", "Tracking code")} style={{ textAlign: "center", letterSpacing: ".1em" }} />
            <button className="buy" disabled={trackBusy}>
              {trackBusy ? t("در حال بررسی…", "Checking…") : t("پیگیری", "Track")}
            </button>
            <p role="status" className="panel-status">
              {trackMsg}
            </p>
          </form>
        )}

        {/* ---------- DELIVERY REVIEW ---------- */}
        {panel === "review" && (
          <form className="rv" onSubmit={submitReview}>
            <div className="rvhead">
              <i>
                <Icon n="truck" />
              </i>
              <span>
                <b>{t("از ارسال راضی بودید؟", "How was your delivery?")}</b>
                <small>{t("چند ثانیه وقت بگذارید", "Takes a few seconds")}</small>
              </span>
            </div>
            <label className="rvcode">
              <Icon n="box" />
              <input name="code" required placeholder={t("کد پیگیری", "Tracking code")} dir="ltr" />
            </label>
            <textarea name="text" rows={3} maxLength={600} placeholder={t("نظرتان درباره ارسال و بسته‌بندی", "How were shipping and packaging?")} />
            <label className="switch">
              <input type="checkbox" name="received" />
              <span className="track">
                <em>{t("محصول به دستم رسید", "Package arrived")}</em>
              </span>
            </label>
            <button className="buy">{t("ثبت نظر", "Submit")}</button>
          </form>
        )}

        {/* ---------- ABOUT ---------- */}
        {panel === "about" && (
          <>
            <div className="story">
              <b>NOIR</b>
              <p>{t("لباس‌هایی که هر سال بهتر می‌شوند.", "Clothes that get better every year.")}</p>
            </div>
            {(
              [
                ["spark", "جنس خوب", "Good materials", "چرم، پنبه و پشم انتخاب‌شده", "Selected leather, cotton and wool"],
                ["check", "دوخت دقیق", "Careful making", "طراحی ساده و ماندگار", "Simple, lasting design"],
                ["truck", "همراه تا تحویل", "With you to delivery", "پیگیری سفارش و پشتیبانی", "Order tracking and support"],
              ] as [string, string, string, string, string][]
            ).map((row) => (
              <div className="value" key={row[0]}>
                <i>
                  <Icon n={row[0]} />
                </i>
                <span>
                  <b>{lang === 0 ? row[1] : row[2]}</b>
                  <small>{lang === 0 ? row[3] : row[4]}</small>
                </span>
              </div>
            ))}
            <button className="buy" onClick={() => onOpen("support")}>
              {t("گفتگو با ما", "Talk to us")}
            </button>
          </>
        )}

      </aside>
    </>
  );
}
