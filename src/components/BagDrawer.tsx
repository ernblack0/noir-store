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
  if (!id.startsWith("#")) return "";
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
      <div className="shade" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={t("سبد خرید", "Bag")} className="bag-panel">
        <button aria-label={t("بستن", "Close")} onClick={onClose}>
          <Icon n="close" />
        </button>
        <h2>{t("سبد خرید", "Bag")}</h2>

        {placed ? (
          <div className="order-success">
            <i>
              <Icon n="check" />
            </i>
            <b>{t("سفارش شما ثبت شد", "Your order is placed")}</b>
            <p>
              {t("کد پیگیری سفارش:", "Tracking code:")} <strong dir="ltr">{placed.code}</strong>
            </p>
            <p>
              {t("مبلغ کل:", "Total:")} <strong>{toman(placed.total, lang)}</strong>
            </p>
            <small>
              {t(
                "همکاران ما برای هماهنگی ارسال با شما تماس می‌گیرند. کد پیگیری را نزد خود نگه دارید.",
                "Our team will call you to arrange delivery. Keep your tracking code."
              )}
            </small>
            <button
              className="buy"
              onClick={() => {
                setPlaced(null);
                onClose();
              }}
            >
              {t("ادامه خرید", "Continue shopping")}
            </button>
          </div>
        ) : (
          <>
            {!lines.length && <p className="empty-note">{t("سبد خرید شما خالی است.", "Your bag is empty.")}</p>}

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
                    <b>{pick(product.name, lang)}</b>
                    <small>
                      {item.color.startsWith("#") && `${colorName(item.color, lang)} · `}{t("سایز", "Size")} {item.size}
                    </small>
                    <div className="bag-price">
                      <span>{toman(product.price * item.qty, lang)}</span>
                    </div>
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

            {!!lines.length && (
              <>
                <div className="bag-total">
                  <span>{t(`جمع ${count} قلم`, `${count} item(s)`)}</span>
                  <strong>{toman(total, lang)}</strong>
                </div>

                {!user ? (
                  <div className="checkout-note">
                    <p>{t("برای ثبت سفارش ابتدا وارد حساب کاربری شوید.", "Please sign in to place your order.")}</p>
                    <button className="buy" type="button" onClick={onNeedAccount}>
                      {t("ورود / ثبت‌نام", "Sign in / Register")}
                    </button>
                  </div>
                ) : (
                  <form className="checkout-form" onSubmit={submit}>
                    <h3>{t("اطلاعات ارسال", "Delivery details")}</h3>
                    <div className="checkout-grid">
                      <input
                        required
                        minLength={3}
                        maxLength={80}
                        placeholder={t("نام و نام خانوادگی", "Full name")}
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      />
                      <input
                        required
                        dir="ltr"
                        inputMode="numeric"
                        pattern="09[0-9]{9}"
                        placeholder={t("شماره موبایل (۰۹...)", "Mobile (09...)")}
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      />
                      <input
                        required
                        minLength={2}
                        maxLength={60}
                        placeholder={t("شهر", "City")}
                        value={form.city}
                        onChange={(e) => setForm({ ...form, city: e.target.value })}
                      />
                      <input
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder={t("کد پستی (اختیاری)", "Postal code (optional)")}
                        value={form.postalCode}
                        onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                      />
                    </div>
                    <textarea
                      required
                      rows={3}
                      minLength={10}
                      maxLength={400}
                      placeholder={t("نشانی کامل پستی", "Full delivery address")}
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                    <input
                      maxLength={300}
                      placeholder={t("توضیح بیشتر (اختیاری)", "Extra note (optional)")}
                      value={form.note}
                      onChange={(e) => setForm({ ...form, note: e.target.value })}
                    />
                    <small>
                      {t(
                        "پس از ثبت سفارش، همکاران ما برای هماهنگی پرداخت و ارسال تماس می‌گیرند.",
                        "After you place the order, our team calls you to arrange payment and delivery."
                      )}
                    </small>
                    {error && (
                      <p className="form-error" role="alert">
                        {error}
                      </p>
                    )}
                    <button className="buy" disabled={busy}>
                      {busy ? t("در حال ثبت…", "Placing order…") : t("ثبت سفارش", "Place order")}
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}
      </aside>
    </>
  );
}

export function OrderStatusLabel({ status }: { status: number }) {
  const { lang } = useShop();
  const s = ORDER_STATUS[Math.max(0, Math.min(ORDER_STATUS.length - 1, status))];
  return <>{pick(s, lang)}</>;
}
