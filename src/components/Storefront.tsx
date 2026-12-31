"use client";

import { AccountPanel } from "./AccountDashboard";
import { HeroPosters } from "./HeroPosters";
import { ScrollShowcase } from "./ScrollShowcase";
import { PosterBuilder } from "./PosterBuilder";
import { SLOT_META, buildSlotPlan, type SlotKey, type SlotPlan } from "@/lib/slots";
import { smartSearch, suggest } from "@/lib/search";
import { PhotoNav } from "./PhotoNav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useShop } from "./ShopProvider";
import { Icon } from "./Icon";
import { BagDrawer, colorHex, colorName } from "./BagDrawer";
import { api } from "@/lib/client";
import { formatDate, normalizeSearch, pick, toman } from "@/lib/format";
import { COLORS, colorDef, ORDER_STATUS, SIZES } from "@/lib/constants";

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
  const [ready, setReady] = useState(false);
  // cached images can finish loading before React attaches onLoad
  const check = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth) setReady(true);
  }, []);
  if (product.image) {
    return (
      <img
        ref={check}
        src={product.image}
        alt={alt ?? ""}
        loading="lazy"
        decoding="async"
        data-ready={ready ? "1" : undefined}
        onLoad={() => setReady(true)}
        onError={() => setReady(true)}
        className={`p-media ${className ?? ""}`}
      />
    );
  }
  return (
    <span className={`media-fallback ${className || ""}`} aria-hidden="true">
      <b>NOIR</b>
      <small>بدون تصویر</small>
    </span>
  );
}

/**
 * Lightweight product video on cards: the video has preload="none", so nothing is downloaded
 * until a visitor hovers the card (desktop) or taps the small play button (touch).
 */
function CardVideo({ product, t }: { product: ProductDTO; t: (fa: string, en: string) => string }) {
  const vid = product.videos?.[0] ?? "";
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!vid) return;
    const card = wrapRef.current?.closest(".card");
    const canHover = typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!card || !canHover) return;
    const enter = () => setPlaying(true);
    const leave = () => setPlaying(false);
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    return () => {
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
    };
  }, [vid]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.currentTime = 0;
      v.play()?.catch(() => {});
    } else {
      v.pause();
    }
  }, [playing, vid]);

  if (!vid) return null;
  return (
    <>
      <video
        ref={videoRef}
        className="p-video"
        data-on={playing ? "1" : undefined}
        src={playing ? vid : undefined}
        poster={product.image ?? undefined}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
      />
      <span ref={wrapRef} className="card-video-wrap">
        <button
          type="button"
          className="card-video-btn"
          aria-pressed={playing}
          aria-label={playing ? t("توقف ویدیو", "Pause video") : t("پخش ویدیو", "Play video")}
          onClick={(e) => {
            e.stopPropagation();
            setPlaying((x) => !x);
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <i aria-hidden="true">{playing ? "❚❚" : "▶"}</i>
          <small>{t("ویدیو", "Video")}</small>
        </button>
      </span>
    </>
  );
}

export default function Storefront() {
  const shop = useShop();
  const router = useRouter();
  const { lang, t, products, categories, settings, user, cart, favorites, theme, toggleTheme, setLang, toggleFavorite, addToCart } = shop;

  const [gridSlot, setGridSlot] = useState<SlotKey>("collection_00_all");
  const [added, setAdded] = useState<string | null>(null);
  const [builder, setBuilder] = useState(false);
  const plan = useMemo(() => buildSlotPlan(products), [products]);
  const gridItems = gridSlot === "collection_00_all" ? products : plan[gridSlot as keyof SlotPlan] ?? [];
  const quickAdd = (p: ProductDTO) => {
    for (const c of p.colors) {
      for (const sz of SIZES) {
        if (shop.stockOf(p.id, c, sz) > 0) {
          if (addToCart(p.id, c, sz)) {
            setAdded(p.id);
            window.setTimeout(() => setAdded((x) => (x === p.id ? null : x)), 1300);
          }
          return;
        }
      }
    }
  };
  const openSlot = (slot: SlotKey) => {
    setGridSlot(slot);
    document.getElementById("best")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const [photo, setPhoto] = useState({ id: "", i: 0 });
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

  const goTo = (product: ProductDTO, closePanel = true) => {
    if (closePanel) setPanel("");
    router.push(`/product/${product.id}`);
  };

  const showAllProducts = () => {
    setGridSlot("collection_00_all");
    document.getElementById("best")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const searchResults = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return products.slice(0, 8);
    return smartSearch(products, q);
  }, [products, query]);

  const cartQty = cart.reduce((sum, i) => sum + i.qty, 0);
  const promo = settings.promos[promoIndex % settings.promos.length];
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

      {/* ============ HERO: 5-poster campaign stage ============ */}
      <HeroPosters />

      {/* ============ ANIMATED PRODUCT SCROLL SHOWCASE (slot: scroll_showcase) ============ */}
      <ScrollShowcase items={plan.scroll_showcase} onOpen={goTo} onAdded={() => setPanel("bag")} />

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
          <a className="ghost" href="#noir-editorial-collections">
            {t("کالکشن جدید", "Explore new in")}
          </a>
        </div>
      </section>

      <div className="marquee" dir="ltr" aria-hidden="true">
        <div>{"NEW SEASON ✦ NOIR ✦ LEATHER ✦ TAILORING ✦ ".repeat(6)}</div>
      </div>

      {/* ============ EDITORIAL COLLECTIONS ============ */}
      <section id="noir-editorial-collections" className="noir-editorial-collections">
        <div className="noir-collection-head">
          <div>
            <small>THE NOIR EDIT / 2026</small>
            <h2>{t("لباس‌هایی برای ماندن، نه فقط دیده‌شدن.", "Clothes made to last, not just to be seen.")}</h2>
            <p>{t("کالکشن‌ها را بر اساس فرم، بافت و حال‌وهوای استایل خودت کشف کن.", "Explore the collections by shape, texture and mood.")}</p>
          </div>
          <button className="noir-text-link" onClick={() => showAllProducts}>
            {t("مشاهده تمام محصولات", "View all products")} <span>↗</span>
          </button>
        </div>
        <div className="noir-collection-grid">
          {(["collection_00_all", "collection_01_jackets", "collection_02_tshirts", "collection_03_trousers"] as SlotKey[]).map((slot, k) => {
            const meta = SLOT_META[slot];
            const list = slot === "collection_00_all" ? products : plan[slot as keyof SlotPlan];
            const cover = list.find((x) => x.image);
            return (
              <button
                key={slot}
                className={`noir-collection-card ${["noir-collection-all", "noir-collection-feature", "noir-collection-tee", "noir-collection-trouser"][k]}`}
                aria-pressed={gridSlot === slot}
                onClick={() => openSlot(slot)}
              >
                <span className="noir-card-index" dir="ltr">{meta.code}</span>
                {cover?.image && <img className="noir-card-cover" src={cover.image} alt="" loading="lazy" decoding="async" />}
                <div>
                  <small>{slot === "collection_00_all" ? "THE NOIR WARDROBE" : "NOIR COLLECTION"}</small>
                  <h3>{lang === 0 ? meta.fa : meta.en}</h3>
                  <b>
                    {list.length.toLocaleString(lang === 0 ? "fa-IR" : "en-US")} {t("مدل", "styles")} <i>↗</i>
                  </b>
                </div>
              </button>
            );
          })}
        </div>
        <div className="noir-collection-footer">
          <span>CURATED BY NOIR ATELIER</span>
          <strong>{t("کمتر، بهتر، ماندگارتر.", "Less, better, lasting.")}</strong>
          <button className="noir-text-link" onClick={() => showAllProducts}>
            {t("اکنون کشف کن", "Discover now")} <span>→</span>
          </button>
        </div>
        {plan.atelier_curated.length > 0 && (
          <div className="noir-curated" aria-label="CURATED BY NOIR ATELIER">
            {plan.atelier_curated.slice(0, 4).map((p) => (
              <button key={p.id} onClick={() => goTo(p)} aria-label={pick(p.name, lang)}>
                <ProductImage product={p} alt={pick(p.name, lang)} />
                <span>{pick(p.name, lang)}<b className="price">{toman(p.price, lang)}</b></span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ============ LOOKBOOK ============ */}
      {!!plan.lookbooks.length && (
        <section className="look">
          <small>{t("لوک‌بوک", "Lookbook")}</small>
          <h2>{t("ورق بزنید", "Swipe the looks")}</h2>
          <div>
            {plan.lookbooks.map((p, i) => (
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
        <div className="tabs" role="tablist" aria-label={t("فیلتر کالکشن", "Collection filter")}>
          {(["collection_00_all", "collection_01_jackets", "collection_02_tshirts", "collection_03_trousers"] as SlotKey[]).map((slot) => (
            <button key={slot} aria-pressed={gridSlot === slot} onClick={() => setGridSlot(slot)}>
              {slot === "collection_00_all" ? t("همه", "All") : lang === 0 ? SLOT_META[slot].fa : SLOT_META[slot].en}
            </button>
          ))}
        </div>
        {gridItems.length ? (
          <div className="grid">
            {gridItems.map((p) => (
              <article className="card" key={p.id}>
                <div
                  className="pic"
                  role="button"
                  tabIndex={0}
                  data-video={p.videos?.length ? "1" : undefined}
                  aria-label={pick(p.name, lang)}
                  onClick={() => goTo(p)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      goTo(p);
                    }
                  }}
                >
                  <ProductImage product={p} alt={pick(p.name, lang)} />
                  <CardVideo product={p} t={t} />
                </div>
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
                    <small className="price">{toman(p.price, lang)}</small>
                    <small className="card-rating">
                      {p.rating && p.rating.count > 0 ? (
                        <>
                          <i aria-hidden="true">★</i>
                          <b>{p.rating.avg.toLocaleString(lang === 0 ? "fa-IR" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
                          <em>({p.rating.count.toLocaleString(lang === 0 ? "fa-IR" : "en-US")} {t("نظر", "reviews")})</em>
                        </>
                      ) : (
                        <>
                          <i className="off" aria-hidden="true">☆</i>
                          <em>{t("بدون نظر", "No reviews")}</em>
                        </>
                      )}
                    </small>
                    {(() => {
                      const total = Object.values(p.stock).flatMap((s) => Object.values(s)).reduce((a, b) => a + b, 0);
                      return total > 0 && total < 4 ? (
                        <small className="card-low">🔥 {t(`فقط ${total.toLocaleString("fa-IR")} عدد باقی مانده`, `Only ${total} left`)}</small>
                      ) : (
                        <small>{total > 0 ? t("موجود", "In stock") : t("ناموجود", "Sold out")}</small>
                      );
                    })()}
                    <span className="swatches" aria-hidden="true">
                      {(p.colors.length ? p.colors : [p.color]).map(colorDef).map((c) => (
                        <i key={c.id} style={{ background: c.hex }} />
                      ))}
                    </span>
                  </span>
                  <button className="go" data-done={added === p.id ? "1" : undefined} aria-label={t("افزودن سریع به سبد", "Quick add to bag")} onClick={() => quickAdd(p)}>
                    {added === p.id ? "✓" : "+"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-note">{t("محصولی برای نمایش وجود ندارد.", "There are no products to show.")}</p>
        )}
      </section>

      {user?.role === "admin" && (
        <button type="button" className="pb-open" onClick={() => setBuilder(true)}>
          <Icon n="plus" /> {t("پوسترساز هیرو", "Hero poster builder")}
        </button>
      )}
      <PosterBuilder open={builder} onClose={() => setBuilder(false)} />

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
  const { lang, t, products, settings, favorites, toast } = shop;
  const title = PANEL_TITLES[panel];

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
            {suggest(products, search.query) && (
              <button className="row" onClick={() => search.setQuery(suggest(products, search.query))}>
                {t("منظورت این بود:", "Did you mean:")} <b>{suggest(products, search.query)}</b>
              </button>
            )}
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
        {panel === "account" && <AccountPanel onClose={onClose} onOpen={onOpen} onGo={onGo} />}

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
            <label className="rv-got">
              <input type="checkbox" name="received" />
              <span><b>{t("محصول به دستم رسید", "Package arrived")}</b><small>{t("برای تأیید تحویل تیک بزنید", "Tick to confirm delivery")}</small></span>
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
