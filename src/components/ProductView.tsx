"use client";

import { StockCard } from "./StockCard";
import { manualColors } from "@/lib/constants";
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
  const [color, setColor] = useState<string>(manualColors(live.colors)[0] ?? (live.colors.includes(live.color) ? live.color : live.colors[0] || "sand"));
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
  const image = images[Math.min(imgIndex, Math.max(0, images.length - 1))];
  const categoryName = pick(categories.find((c) => c.key === live.kind)?.name, lang);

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
            if (Math.abs(d) > 40 && images.length > 1) setImgIndex((i) => (i + (d < 0 ? 1 : images.length - 1)) % images.length);
          }}
          style={image ? undefined : { background: `linear-gradient(160deg, ${colorDef(color)?.hex || "#C9AD87"}, #39251D)` }}
        >
          {image ? (
            <img
              src={image}
              alt={pick(live.name, lang)}
              decoding="async"
              key={image}
              draggable={false}
            />
          ) : (
            <span className="media-fallback large" aria-hidden="true">
              <b>NOIR</b>
              <small>{t("تصویری برای این محصول ثبت نشده", "No image for this product yet")}</small>
            </span>
          )}
          {images.length > 1 && (
            <div className="shot-thumbs">
              {images.map((src, i) => (
                <button key={src} aria-pressed={i === imgIndex} onClick={() => setImgIndex(i)} aria-label={t(`تصویر ${i + 1}`, `Image ${i + 1}`)}>
                  <img src={src} alt="" loading="lazy" decoding="async" />
                  <span>{t(PHOTO_SLOTS[Math.min(i, 3)].replace(" (کاور)", ""), ["Front", "Back", "Side", "Detail"][Math.min(i, 3)])}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="info">
          <small>
            {live.brand} · {categoryName}
          </small>
          <h1>{pick(live.name, lang)}</h1>
          <strong>{toman(live.price, lang)}</strong>
          {(live.oldPrice ?? 0) > live.price && <del>{toman(live.oldPrice!, lang)}</del>}
          {live.featured && <small>★ {t("پیشنهاد ویژه", "Featured")}</small>}
          <p>{pick(live.info, lang)}</p>

          {live.images.length > 0 && <TryOn key={live.id} productId={live.id} color={color} t={t} />}

          {manualColors(live.colors).length > 0 && (
          <div className="p-colors" role="group" aria-label={t("انتخاب رنگ", "Choose color")}>
            {manualColors(live.colors).map(colorDef).map((c) => (
              <button
                key={c.id}
                className="dot"
                aria-label={pick(c.name, lang)}
                aria-pressed={c.id === color}
                style={{ background: c.hex }}
                onClick={() => setColor(c.id)}
              />
            ))}
            <small className="picked-color">{colorName(color, lang)}</small>
          </div>
          )}

          <StockCard stock={live.stock[color] ?? {}} size={size} onPick={setSize} lang={lang} />

          <div className="actions">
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
            <button aria-pressed={favorites.includes(live.id)} onClick={() => toggleFavorite(live.id)} aria-label={t("افزودن به علاقه‌مندی‌ها", "Add to wishlist")}>
              <Icon n="heart" />
            </button>
          </div>

          {[
            [t("ارسال و مرجوعی", "Shipping & returns"), settings.shippingNote[lang === 0 ? "fa" : "en"] || settings.shippingNote.fa],
            [t("نگهداری", "Care"), t("طبق برچسب لباس بشویید و دور از آفتاب مستقیم خشک کنید.", "Follow the care label; dry away from direct sun.")],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}

          <h3>
            {t("نظرات کاربران", "Reviews")} ({(comments.length).toLocaleString(lang === 0 ? "fa-IR" : "en-US")})
          </h3>
          {!comments.length && <p className="empty-note">{t("اولین نفری باشید که نظر می‌دهد.", "Be the first to write a review.")}</p>}
          {comments.map((c) => (
            <div className="note" key={c.id}>
              <b>{c.name}</b> <span aria-label={`${c.stars} / 5`}>{"★".repeat(c.stars)}</span>
              <small> · {formatDate(c.date, lang)}</small>
              <p>{c.text}</p>
            </div>
          ))}

          <form onSubmit={submitReview}>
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

      <BagDrawer open={bagOpen} onClose={() => setBagOpen(false)} onNeedAccount={() => { window.location.href = "/?panel=account"; }} />
    </main>
  );
}
