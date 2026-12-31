"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useShop } from "./ShopProvider";
import { Icon } from "./Icon";
import { api } from "@/lib/client";
import { pick, toman } from "@/lib/format";
import { COLORS, colorDef, ORDER_STATUS } from "@/lib/constants";

export function colorHex(id: string): string {
  return colorDef(id)?.hex || "#C9AD87";
}

export function colorName(id: string, lang: 0 | 1): string {
  const c = colorDef(id);
  return c ? pick(c.name, lang) : id;
}

export function BagDrawer({ open, onClose, onNeedAccount }: { open: boolean; onClose: () => void; onNeedAccount: () => void }) {
  const { lang, t, cart, products, updateQty, removeFromCart, clearCart, user, refreshProducts, toast, stockOf } = useShop();
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    city: "",
    address: "",
    postalCode: "",
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [placed, setPlaced] = useState<{ code: string; total: number } | null>(null);

  // Fill the form from the address saved on the account page (only while the form is still empty).
  const saved = user?.address;
  useEffect(() => {
    if (!saved) return;
    setForm((f) =>
      f.fullName || f.phone || f.city || f.address || f.postalCode
        ? f
        : {
            ...f,
            fullName: saved.fullName ?? "",
            phone: saved.phone ?? "",
            city: saved.city ?? "",
            address: saved.address ?? "",
            postalCode: saved.postalCode ?? "",
          }
    );
  }, [saved]);

  if (!open) return null;

  const lines = cart
    .map((item) => ({ item, product: products.find((p) => p.id === item.id) }))
    .filter((x): x is { item: (typeof cart)[number]; product: NonNullable<(typeof products)[number]> } => Boolean(x.product));
  const total = lines.reduce((sum, { item, product }) => sum + product.price * item.qty, 0);
  const count = lines.reduce((sum, l) => sum + l.item.qty, 0);
  const n = (x: number) => x.toLocaleString(lang === 0 ? "fa-IR" : "en-US");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    setBusy(true);
    setError("");
    try {
      const res = await api<{ code: string; total: number }>("/api/orders", {
        method: "POST",
        body: { items: cart.map(({ id, color, size, qty }) => ({ id, color, size, qty })), customer: form },
      });
      setPlaced(res);
      clearCart();
      await refreshProducts();
      toast(lang === 0 ? "سفارش با موفقیت ثبت شد." : "Order placed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت سفارش");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="shade bag-shade" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={t("سبد خرید", "Bag")} className="bag-panel">
        <div className="bag-head">
          <div>
            <small>NOIR · BAG</small>
            <h2>
              {t("سبد خرید", "Your bag")}
              {!placed && count > 0 && <em>{n(count)} {t("قلم", "item(s)")}</em>}
            </h2>
          </div>
          <button className="bag-close" type="button" aria-label={t("بستن", "Close")} onClick={onClose}>
            <Icon n="close" />
          </button>
        </div>

        <div className="bag-scroll">
          {placed ? (
            <div className="order-success">
              <i>
                <Icon n="check" />
              </i>
              <b>{t("سفارش شما ثبت شد", "Your order is placed")}</b>
              <small>
                {t(
                  "همکاران ما برای هماهنگی ارسال با شما تماس می‌گیرند. کد پیگیری را نزد خود نگه دارید.",
                  "Our team will call you to arrange delivery. Keep your tracking code."
                )}
              </small>
              <dl className="os-facts">
                <div>
                  <dt>{t("کد پیگیری سفارش", "Tracking code")}</dt>
                  <dd dir="ltr">{placed.code}</dd>
                </div>
                <div>
                  <dt>{t("مبلغ کل", "Total")}</dt>
                  <dd>{toman(placed.total, lang)}</dd>
                </div>
              </dl>
            </div>
          ) : !lines.length ? (
            <div className="bag-empty">
              <i>
                <Icon n="bag" />
              </i>
              <b>{t("سبد خرید شما خالی است.", "Your bag is empty.")}</b>
              <small>{t("از فروشگاه محصولی انتخاب کنید و به سبد اضافه کنید.", "Pick a product from the shop and add it to your bag.")}</small>
            </div>
          ) : (
            <>
              <section className="bag-step">
                <div className="bag-step-head">
                  <i>۱</i>
                  <h3>{t("اقلام سبد", "Bag items")}</h3>
                </div>
                <div className="bag-lines">
                  {lines.map(({ item, product }, index) => {
                    const available = stockOf(item.id, item.color, item.size);
                    return (
                      <article className="bag-line" key={`${item.id}-${item.color}-${item.size}`}>
                        <Link href={`/product/${product.id}`} className="bag-thumb" onClick={onClose}>
                          {product.image ? (
                            <img src={product.image} alt={pick(product.name, lang)} loading="lazy" />
                          ) : (
                            <span className="media-fallback" aria-hidden="true">
                              NOIR
                            </span>
                          )}
                        </Link>
                        <div className="bag-meta">
                          <div className="bag-meta-top">
                            <b>{pick(product.name, lang)}</b>
                            <span className="bag-price">{toman(product.price * item.qty, lang)}</span>
                          </div>
                          <small>
                            {colorName(item.color, lang) && `${colorName(item.color, lang)} · `}{t("سایز", "Size")} {item.size}
                          </small>
                          <div className="qty-row">
                            <button type="button" aria-label={t("کاهش", "Decrease")} onClick={() => updateQty(index, item.qty - 1)}>
                              −
                            </button>
                            <span aria-live="polite">{item.qty}</span>
                            <button
                              type="button"
                              aria-label={t("افزایش", "Increase")}
                              disabled={item.qty >= Math.min(available, 20)}
                              onClick={() => updateQty(index, item.qty + 1)}
                            >
                              +
                            </button>
                            <button
                              type="button"
                              className="bag-remove"
                              aria-label={t("حذف از سبد", "Remove")}
                              onClick={() => removeFromCart(index)}
                            >
                              <Icon n="trash" />
                            </button>
                          </div>
                          {available < item.qty && (
                            <small className="warn">{t(`فقط ${available} عدد موجود است.`, `Only ${available} left.`)}</small>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              {!user ? (
                <section className="bag-step">
                  <div className="bag-step-head">
                    <i>۲</i>
                    <h3>{t("ثبت سفارش", "Place the order")}</h3>
                  </div>
                  <div className="checkout-note">
                    <p>{t("برای ثبت سفارش ابتدا وارد حساب کاربری شوید.", "Please sign in to place your order.")}</p>
                  </div>
                </section>
              ) : (
                <section className="bag-step">
                  <div className="bag-step-head">
                    <i>۲</i>
                    <h3>{t("اطلاعات ارسال", "Delivery details")}</h3>
                  </div>
                  <form id="bag-checkout" className="checkout-form" onSubmit={submit}>
                    <div className="checkout-grid">
                      <label>
                        <span>{t("نام و نام خانوادگی", "Full name")}</span>
                        <input
                          required
                          minLength={3}
                          maxLength={80}
                          autoComplete="name"
                          placeholder={t("مثلاً علی رضایی", "e.g. Ali Rezaei")}
                          value={form.fullName}
                          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        />
                      </label>
                      <label>
                        <span>{t("شماره موبایل", "Mobile")}</span>
                        <input
                          required
                          dir="ltr"
                          inputMode="numeric"
                          autoComplete="tel"
                          pattern="09[0-9]{9}"
                          placeholder="09xxxxxxxxx"
                          value={form.phone}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        />
                      </label>
                      <label>
                        <span>{t("شهر", "City")}</span>
                        <input
                          required
                          minLength={2}
                          maxLength={60}
                          placeholder={t("مثلاً تهران", "e.g. Tehran")}
                          value={form.city}
                          onChange={(e) => setForm({ ...form, city: e.target.value })}
                        />
                      </label>
                      <label>
                        <span>{t("کد پستی (اختیاری)", "Postal code (optional)")}</span>
                        <input
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="1234567890"
                          value={form.postalCode}
                          onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                        />
                      </label>
                    </div>
                    <label>
                      <span>{t("نشانی کامل پستی", "Full delivery address")}</span>
                      <textarea
                        required
                        rows={3}
                        minLength={10}
                        maxLength={400}
                        autoComplete="street-address"
                        placeholder={t("خیابان، کوچه، پلاک، واحد", "Street, alley, number, unit")}
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>{t("توضیح بیشتر (اختیاری)", "Extra note (optional)")}</span>
                      <input
                        maxLength={300}
                        placeholder={t("مثلاً ساعت مناسب تحویل", "e.g. best time to deliver")}
                        value={form.note}
                        onChange={(e) => setForm({ ...form, note: e.target.value })}
                      />
                    </label>
                    <small>
                      {t(
                        "پس از ثبت سفارش، همکاران ما برای هماهنگی پرداخت و ارسال تماس می‌گیرند.",
                        "After you place the order, our team calls you to arrange payment and delivery."
                      )}
                    </small>
                  </form>
                </section>
              )}
            </>
          )}
        </div>

        <div className="bag-foot">
          {placed ? (
            <button
              className="buy"
              type="button"
              onClick={() => {
                setPlaced(null);
                onClose();
              }}
            >
              {t("ادامه خرید", "Continue shopping")}
            </button>
          ) : !lines.length ? (
            <button className="buy" type="button" onClick={onClose}>
              {t("بازگشت به فروشگاه", "Back to the shop")}
            </button>
          ) : (
            <>
              <div className="bag-total">
                <span>{t(`جمع ${n(count)} قلم`, `${count} item(s)`)}</span>
                <strong>{toman(total, lang)}</strong>
              </div>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              {!user ? (
                <button className="buy" type="button" onClick={onNeedAccount}>
                  {t("ورود / ثبت‌نام", "Sign in / Register")}
                </button>
              ) : (
                <button className="buy" type="submit" form="bag-checkout" disabled={busy}>
                  {busy ? t("در حال ثبت…", "Placing order…") : t("ثبت سفارش", "Place order")}
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}

export function OrderStatusLabel({ status }: { status: number }) {
  const { lang } = useShop();
  const s = ORDER_STATUS[Math.max(0, Math.min(ORDER_STATUS.length - 1, status))];
  return <>{pick(s, lang)}</>;
}
