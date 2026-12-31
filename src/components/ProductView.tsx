"use client";

import { StockCard } from "./StockCard";
import { PHOTO_SLOTS } from "@/lib/constants";
import { PhotoNav } from "./PhotoNav";
import { TryOn } from "./TryOn";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useShop } from "./ShopProvider";
import { Icon } from "./Icon";
import { BagDrawer, colorName } from "./BagDrawer";
import { api } from "@/lib/client";
import { formatDate, pick, toman } from "@/lib/format";
import { COLORS, colorDef, SIZES } from "@/lib/constants";
import type { ProductComment, ProductDTO } from "@/lib/types";

export default function ProductView({ initialProduct, initialComments }: { initialProduct: ProductDTO; initialComments: ProductComment[] }) {
  const shop = useShop();
  const { lang, t, products, categories, settings, favorites, toggleFavorite, addToCart, stockOf, theme, toggleTheme, setLang, refreshProducts } = shop;
  const live = products.find((p) => p.id === initialProduct.id) || initialProduct;
  const [comments, setComments] = useState<ProductComment[]>(initialComments);
  const [color, setColor] = useState<string>(live.colors.includes(live.color) ? live.color : live.colors[0] || "sand");
  const colorChoices = live.colors.length ? live.colors : [color];
  const [size, setSize] = useState<string>("L");
  const startX = useRef(0);
  const [stars, setStars] = useState(5);
  const [reviewMsg, setReviewMsg] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [imgIndex, setImgIndex] = useState(0);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  const stock = stockOf(live.id, color, size);
  const images = live.images.length ? live.images : live.image ? [live.image] : [];
  const videos = live.videos ?? [];
  const gallery: { type: "image" | "video"; src: string }[] = [
    ...images.map((src) => ({ type: "image" as const, src })),
    ...videos.map((src) => ({ type: "video" as const, src })),
  ];
  const activeMedia = gallery[Math.min(imgIndex, Math.max(0, gallery.length - 1))];
  const categoryName = pick(categories.find((c) => c.key === live.kind)?.name, lang);
  const avgRating = comments.length ? comments.reduce((s, c) => s + c.stars, 0) / comments.length : 0;
  const off = (live.oldPrice ?? 0) > live.price ? Math.round((1 - live.price / (live.oldPrice || 1)) * 100) : 0;

  useEffect(() => {
    live.images.forEach((src) => { new Image().src = src; });
  }, [live.images]);

  const submitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const form = new FormData(el);
    setReviewBusy(true);
    setReviewMsg("");
    try {
      const updated = await api<ProductComment[]>(`/api/products/${live.id}/comments`, {
        method: "POST",
        body: { name: String(form.get("name") || ""), text: String(form.get("text") || ""), stars },
      });
      setComments(updated);
      el.reset();
      setStars(5);
      await refreshProducts();
      setReviewMsg(lang === 0 ? "✓ نظر شما ثبت شد." : "✓ Review saved.");
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : "خطا");
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <main className="pdp-page">
      <header>
        <nav>
          <Link href="/" aria-label={t("بازگشت به فروشگاه", "Back to shop")}>
            <Icon n="arrow" />
          </Link>
        </nav>
        <b>NOIR</b>
        <nav>
          <button onClick={() => setLang(lang === 0 ? 1 : 0)}>{lang === 0 ? "EN" : "فا"}</button>
          <button aria-label={t("تغییر تم", "Toggle theme")} onClick={toggleTheme}>
            <Icon n={theme === "dark" ? "sun" : "moon"} />
          </button>
        </nav>
      </header>

      <div className="pdp">
        <Link className="back" href="/" aria-label={t("بستن", "Close")}>
          <Icon n="close" />
        </Link>

        <div
          className="shot"
          onPointerDown={(e) => { startX.current = e.clientX; }}
          onPointerUp={(e) => {
            const d = e.clientX - startX.current;
            if (Math.abs(d) > 40 && gallery.length > 1) setImgIndex((i) => (i + (d < 0 ? 1 : gallery.length - 1)) % gallery.length);
          }}
          style={activeMedia ? undefined : { background: `linear-gradient(160deg, ${colorDef(color)?.hex || "#C9AD87"}, #39251D)` }}
        >
          {activeMedia?.type === "video" ? (
            <video
              key={activeMedia.src}
              className="shot-video"
              src={activeMedia.src}
              controls
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
            />
          ) : activeMedia ? (
            <img
              src={activeMedia.src}
              alt={pick(live.name, lang)}
              decoding="async"
              key={activeMedia.src}
              draggable={false}
            />
          ) : (
            <span className="media-fallback large" aria-hidden="true">
              <b>NOIR</b>
              <small>{t("تصویری برای این محصول ثبت نشده", "No image for this product yet")}</small>
            </span>
          )}
          {gallery.length > 1 && (
            <div className="shot-thumbs">
              {gallery.map((m, i) => (
                <button key={m.src} aria-pressed={i === imgIndex} onClick={() => setImgIndex(i)} aria-label={t(`تصویر ${i + 1}`, `Image ${i + 1}`)}>
                  {m.type === "video" ? (
                    <span className="shot-video-thumb" aria-hidden="true">▶</span>
                  ) : (
                    <img src={m.src} alt="" loading="lazy" decoding="async" />
                  )}
                  <span>{m.type === "video" ? t("ویدیو", "Video") : t(PHOTO_SLOTS[Math.min(i, 3)].replace(" (کاور)", ""), ["Front", "Back", "Side", "Detail"][Math.min(i, 3)])}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="info">
          <div className="info-top">
            <small className="info-eyebrow">
              <span>{live.brand}</span>
              <i aria-hidden="true">·</i>
              <span>{categoryName}</span>
            </small>
            {live.featured && <em className="info-flag">★ {t("پیشنهاد ویژه", "Featured")}</em>}
          </div>
          <h1>{pick(live.name, lang)}</h1>

          <div className="info-price">
            <strong>{toman(live.price, lang)}</strong>
            {(live.oldPrice ?? 0) > live.price && (
              <span className="info-was">
                <del>{toman(live.oldPrice!, lang)}</del>
                {off > 0 && <em>{lang === 0 ? `${off.toLocaleString("fa-IR")}٪ تخفیف` : `${off}% off`}</em>}
              </span>
            )}
          </div>

          <p className="info-desc">{pick(live.info, lang)}</p>

          {live.images.length > 0 && <TryOn key={live.id} productId={live.id} color={color} image={live.images[0]} t={t} />}

          <div className="info-block">
            {colorChoices.length > 0 && (
              <div className="p-colors info-colors" role="group" aria-label={t("انتخاب رنگ", "Choose color")}>
                <span className="info-label">{t("رنگ", "Color")}</span>
                <div className="info-swatches">
                  {colorChoices.map(colorDef).map((c) => (
                    <button
                      key={c.id}
                      className="dot"
                      aria-label={pick(c.name, lang)}
                      title={pick(c.name, lang)}
                      aria-pressed={c.id === color}
                      style={{ background: c.hex }}
                      onClick={() => setColor(c.id)}
                    />
                  ))}
                  <small className="picked-color">{colorName(color, lang)}</small>
                </div>
              </div>
            )}

            <div className="info-size-label">{t("سایز", "Size")}</div>
            <StockCard stock={live.stock[color] ?? {}} size={size} onPick={setSize} lang={lang} />
          </div>

          <div className="actions info-actions">
            <button
              className="buy"
              disabled={!stock}
              onClick={() => {
                if (addToCart(live.id, color, size)) setBagOpen(true);
              }}
            >
              <Icon n="bag" />
              {stock ? t("افزودن به سبد", "Add to bag") : t("ناموجود", "Sold out")}
            </button>
            <button className="info-like" aria-pressed={favorites.includes(live.id)} onClick={() => toggleFavorite(live.id)} aria-label={t("افزودن به علاقه‌مندی‌ها", "Add to wishlist")}>
              <Icon n="heart" />
            </button>
          </div>

          <ul className="info-trust">
            <li><Icon n="truck" /><span>{t("ارسال سریع", "Fast delivery")}</span></li>
            <li><Icon n="check" /><span>{t("ضمانت اصالت کالا", "Authenticity guaranteed")}</span></li>
            <li><Icon n="box" /><span>{t("بسته‌بندی هدیه NOIR", "NOIR gift packaging")}</span></li>
          </ul>
        </div>

        <section className="pdp-more" aria-label={t("اطلاعات بیشتر", "More information")}>
          <div className="pdp-perks">
            <details className="pdp-perk">
              <summary>
                <Icon n="truck" />
                <span>{t("ارسال و مرجوعی", "Shipping & returns")}</span>
              </summary>
              <p>{settings.shippingNote[lang === 0 ? "fa" : "en"] || settings.shippingNote.fa}</p>
            </details>
            <details className="pdp-perk">
              <summary>
                <Icon n="check" />
                <span>{t("نگهداری", "Care")}</span>
              </summary>
              <p>{t("طبق برچسب لباس بشویید و دور از آفتاب مستقیم خشک کنید.", "Follow the care label; dry away from direct sun.")}</p>
            </details>
          </div>

          <div className="pdp-reviews">
            <div className="pdp-reviews-head">
              <div className="rev-head-title">
                <small>REVIEWS</small>
                <h3>{t("نظرات کاربران", "Customer reviews")}</h3>
              </div>
              {comments.length > 0 && (
                <div className="rev-summary" aria-label={t("میانگین امتیاز", "Average rating")}>
                  <div className="rev-score">
                    <b>{avgRating.toLocaleString(lang === 0 ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}</b>
                    <div>
                      <span className="rev-stars" dir="ltr" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <i key={n} data-on={n <= Math.round(avgRating) ? "1" : undefined}>★</i>
                        ))}
                      </span>
                      <small>{comments.length.toLocaleString(lang === 0 ? "fa-IR" : "en-US")} {t("نظر ثبت‌شده", "reviews")}</small>
                    </div>
                  </div>
                  <div className="rev-bars" aria-hidden="true">
                    {[5, 4, 3, 2, 1].map((n) => {
                      const count = comments.filter((c) => c.stars === n).length;
                      const pct = comments.length ? (count / comments.length) * 100 : 0;
                      return (
                        <span key={n}>
                          <em>{n}</em>
                          <i><b style={{ width: `${pct}%` }} /></i>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className={`pdp-reviews-grid${comments.length ? "" : " is-empty"}`}>
              <div className="pdp-reviews-list">
                {!comments.length && <p className="empty-note">{t("اولین نفری باشید که نظر می‌دهد.", "Be the first to write a review.")}</p>}
                {comments.map((c) => (
                  <article className="note rev-card" key={c.id}>
                    <i className="rev-ava" aria-hidden="true">{c.name.trim().charAt(0) || "?"}</i>
                    <div className="rev-body">
                      <div className="note-head">
                        <b>{c.name}</b>
                        <span className="rev-badge">{t("خریدار", "Buyer")}</span>
                        <small>{formatDate(c.date, lang)}</small>
                      </div>
                      <span className="note-stars" dir="ltr" aria-label={`${c.stars} / 5`}>{"★".repeat(c.stars)}<i aria-hidden="true">{"★".repeat(5 - c.stars)}</i></span>
                      <p>{c.text}</p>
                    </div>
                  </article>
                ))}
              </div>

              <form className="rev-form" onSubmit={submitReview}>
                <b className="pdp-form-title">{t("نظر خود را بنویسید", "Write a review")}</b>
                <small className="rev-form-hint">{t("تجربه‌تان از کیفیت، دوخت و سایز چطور بود؟", "How were the quality, fit and size?")}</small>
                <div dir="ltr" className="star-row">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button type="button" key={n} className="star" aria-label={`${n}`} aria-pressed={n <= stars} onClick={() => setStars(n)}>
                      {n <= stars ? "★" : "☆"}
                    </button>
                  ))}
                </div>
                <input name="name" required maxLength={40} placeholder={t("نام", "Name")} />
                <textarea name="text" required minLength={2} maxLength={600} rows={3} placeholder={t("نظر شما", "Your review")} />
                <button className="buy" disabled={reviewBusy}>
                  {reviewBusy ? t("در حال ثبت…", "Posting…") : t("ثبت نظر", "Post review")}
                </button>
                <p role="status" className="panel-status">
                  {reviewMsg}
                </p>
              </form>
            </div>
          </div>
        </section>
      </div>

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} onNeedAccount={() => { window.location.href = "/?panel=account"; }} />
    </main>
  );
}
