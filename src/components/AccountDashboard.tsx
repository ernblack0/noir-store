"use client";

import { useEffect, useMemo, useState } from "react";
import { useTilt } from "./useTilt";
import Link from "next/link";
import { useShop } from "./ShopProvider";
import { AuthFlow } from "./AuthFlow";
import { Icon } from "./Icon";
import { api } from "@/lib/client";
import { cartCount, formatDate, normalizeDigits, pick, toman } from "@/lib/format";
import { ORDER_STATUS } from "@/lib/constants";
import type { Address, OrderDTO, ProductDTO, SessionUser } from "@/lib/types";

type Tab = "overview" | "orders" | "wishlist" | "settings";
type PanelName = "" | "bag" | "likes" | "account" | "search" | "support" | "brands" | "track" | "review" | "about";

interface Props {
  onClose: () => void;
  onOpen: (p: PanelName) => void;
  onGo: (p: ProductDTO) => void;
}

/** Decides between the sign-in flow and the account dashboard. Keeps the card up while the success animation plays. */
export function AccountPanel({ onClose, onOpen, onGo }: Props) {
  const { user, userLoading, t } = useShop();
  const [celebrate, setCelebrate] = useState(false);

  if (userLoading && !user) {
    return (
      <div className="ad-skeleton" aria-busy="true" aria-label={t("در حال بارگذاری…", "Loading…")}>
        <i />
        <i />
        <i />
      </div>
    );
  }

  if (!user || celebrate) {
    return (
      <>
        <AuthFlow onCelebrate={setCelebrate} />
        <Link className="adminlink nx-admin" href="/admin" onClick={onClose}>
          <i>
            <Icon n="lock" />
          </i>
          <span>
            <b>{t("ورود مدیر", "Admin sign in")}</b>
            <small>{t("مدیریت محصولات، انبار و سفارش‌ها", "Products, stock and orders")}</small>
          </span>
          <em>←</em>
        </Link>
      </>
    );
  }

  return <AccountDashboard user={user} onClose={onClose} onOpen={onOpen} onGo={onGo} />;
}

/* ------------------------------------------------------------------ */

/** Counts up from 0 so the numbers feel alive when the dashboard opens. */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setV(value);
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      setV(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(v)}</>;
}

function Thumb({ product, name }: { product?: ProductDTO; name: string }) {
  if (product?.image) return <img src={product.image} alt="" loading="lazy" />;
  return <span aria-hidden="true">{(name || "N").slice(0, 1).toUpperCase()}</span>;
}

function Tracker({ status, lang }: { status: number; lang: 0 | 1 }) {
  const s = Math.min(3, Math.max(0, status));
  const isPast = (i: number) => i < s || s === 3;
  return (
    <ol className="ad-track" style={{ "--p": s / 3 } as React.CSSProperties} aria-label={pick(ORDER_STATUS[s], lang)}>
      {ORDER_STATUS.map((st, i) => (
        <li key={i} data-state={isPast(i) ? "past" : i === s ? "now" : "next"}>
          <i>
            {isPast(i) ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : null}
          </i>
          <span>{pick(st, lang)}</span>
        </li>
      ))}
    </ol>
  );
}

function OrderCard({
  order,
  products,
  open,
  onToggle,
  onAgain,
}: {
  order: OrderDTO;
  products: ProductDTO[];
  open: boolean;
  onToggle: () => void;
  onAgain: (o: OrderDTO) => void;
}) {
  const { lang, t, toast } = useShop();
  const status = Math.min(3, Math.max(0, order.status));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.code);
      toast(t("کد سفارش کپی شد.", "Order code copied."));
    } catch {
      toast(order.code);
    }
  };
  return (
    <article className="ad-order" data-open={open ? "1" : undefined}>
      <button type="button" className="ad-order-head" onClick={onToggle} aria-expanded={open}>
        <span className="ad-thumbs" aria-hidden="true">
          {order.items.slice(0, 3).map((it, i) => (
            <b key={i}>
              <Thumb product={products.find((p) => p.id === it.id)} name={pick(it.name, lang)} />
            </b>
          ))}
        </span>
        <span className="ad-order-main">
          <strong dir="ltr">{order.code}</strong>
          <small>{formatDate(order.date, lang)}</small>
        </span>
        <span className="ad-order-side">
          <em className={`ad-pill ad-pill-${status}`}>{pick(ORDER_STATUS[status], lang)}</em>
          <b>{toman(order.total, lang)}</b>
        </span>
        <svg className="ad-chev" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="ad-order-body">
          <Tracker status={status} lang={lang} />
          <ul className="ad-lines">
            {order.items.map((it, i) => (
              <li key={i}>
                <b className="ad-line-thumb">
                  <Thumb product={products.find((p) => p.id === it.id)} name={pick(it.name, lang)} />
                </b>
                <span>
                  <strong>{pick(it.name, lang)}</strong>
                  <small>
                    {it.size} · ×{it.qty.toLocaleString(lang === 0 ? "fa-IR" : "en-US")}
                  </small>
                </span>
                <em>{toman(it.price * it.qty, lang)}</em>
              </li>
            ))}
          </ul>
          {order.customer && (
            <p className="ad-addr">
              <Icon n="truck" />
              <span>
                {order.customer.fullName} · {order.customer.city}
                <br />
                {order.customer.address}
              </span>
            </p>
          )}
          <div className="ad-order-actions">
            <button type="button" onClick={copy}>
              {t("کپی کد", "Copy code")}
            </button>
            <button type="button" className="ad-solid" onClick={() => onAgain(order)}>
              {t("سفارش دوباره", "Order again")}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function AccountDashboard({ user, onClose, onOpen, onGo }: { user: SessionUser } & Props) {
  const { lang, t, products, favorites, cart, toggleFavorite, addToCart, logout, toast } = useShop();
  const [tab, setTab] = useState<Tab>("overview");
  const [orders, setOrders] = useState<OrderDTO[] | null>(null);
  const [openCode, setOpenCode] = useState<string | null>(null);
  const heroRef = useTilt<HTMLElement>(5);

  useEffect(() => {
    let alive = true;
    api<OrderDTO[]>("/api/orders")
      .then((o) => alive && setOrders(o))
      .catch(() => alive && setOrders([]));
    return () => {
      alive = false;
    };
  }, [user.id]);

  const favProducts = useMemo(
    () => favorites.map((id) => products.find((p) => p.id === id)).filter((p): p is ProductDTO => Boolean(p)),
    [favorites, products]
  );
  const spent = (orders ?? []).reduce((sum, o) => sum + o.total, 0);
  const bagCount = cartCount(cart);
  const display = user.name || user.username || user.email.split("@")[0];
  const nf = (n: number) => n.toLocaleString(lang === 0 ? "fa-IR" : "en-US");
  const tabs: { id: Tab; fa: string; en: string; n?: number }[] = [
    { id: "overview", fa: "نمای کلی", en: "Overview" },
    { id: "orders", fa: "سفارش‌ها", en: "Orders", n: orders?.length },
    { id: "wishlist", fa: "علاقه‌مندی", en: "Saved", n: favProducts.length },
    { id: "settings", fa: "تنظیمات", en: "Settings" },
  ];
  const tabIndex = tabs.findIndex((x) => x.id === tab);

  const orderAgain = (o: OrderDTO) => {
    let added = 0;
    for (const it of o.items) if (addToCart(it.id, it.color, it.size, it.qty)) added++;
    if (added) {
      toast(t("اقلام سفارش به سبد اضافه شد.", "Items added to your bag."));
      onOpen("bag");
    }
  };

  const latest = orders?.[0];

  return (
    <div className="ad">
      <section className="ad-hero" ref={heroRef}>
        <span className="ad-orb" aria-hidden="true" />
        <span className="ad-mark" aria-hidden="true">
          NOIR
        </span>
        <div className="ad-avatar" aria-hidden="true">
          <b>{display.slice(0, 1).toUpperCase()}</b>
        </div>
        <div className="ad-id">
          <h3>{display}</h3>
          <small dir="ltr">{user.username ? `@${user.username}` : user.email}</small>
          <div className="ad-chips">
            {user.createdAt && <span>{t(`عضو از ${formatDate(user.createdAt, lang)}`, `Member since ${formatDate(user.createdAt, lang)}`)}</span>}
            {user.role === "admin" && <span className="ad-admin-chip">{t("مدیر", "Admin")}</span>}
          </div>
        </div>
      </section>

      <div className="ad-stats">
        <button type="button" onClick={() => setTab("orders")}>
          <b>{orders ? <CountUp value={orders.length} format={nf} /> : "…"}</b>
          <small>{t("سفارش", "Orders")}</small>
        </button>
        <button type="button" onClick={() => setTab("wishlist")}>
          <b><CountUp value={favProducts.length} format={nf} /></b>
          <small>{t("علاقه‌مندی", "Saved")}</small>
        </button>
        <button type="button" onClick={() => onOpen("bag")}>
          <b><CountUp value={bagCount} format={nf} /></b>
          <small>{t("سبد خرید", "In bag")}</small>
        </button>
        <div className="ad-spent">
          <small>{t("مجموع خریدها", "Total purchases")}</small>
          <b>{orders ? <CountUp value={spent} format={(n) => toman(n, lang)} /> : "…"}</b>
        </div>
      </div>

      <div className="ad-tabs" role="group" style={{ "--n": tabIndex } as React.CSSProperties} aria-label={t("بخش‌های حساب", "Account sections")}>
        <i aria-hidden="true" />
        {tabs.map((x) => (
          <button key={x.id} type="button" aria-pressed={tab === x.id} onClick={() => setTab(x.id)}>
            {lang === 0 ? x.fa : x.en}
            {x.n ? <em>{nf(x.n)}</em> : null}
          </button>
        ))}
      </div>

      <div className="ad-view" key={tab}>
        {tab === "overview" && (
          <>
            <h4>{t("آخرین سفارش", "Latest order")}</h4>
            {orders === null && <div className="ad-empty">{t("در حال بارگذاری…", "Loading…")}</div>}
            {orders && !latest && (
              <div className="ad-empty">
                <Icon n="bag" />
                <b>{t("هنوز سفارشی ثبت نکرده‌اید", "No orders yet")}</b>
                <small>{t("اولین خرید شما از NOIR اینجا دیده می‌شود.", "Your first NOIR order will show up here.")}</small>
                <button type="button" className="buy" onClick={onClose}>
                  {t("شروع خرید", "Start shopping")}
                </button>
              </div>
            )}
            {latest && (
              <div className="ad-latest">
                <div className="ad-latest-top">
                  <strong dir="ltr">{latest.code}</strong>
                  <b>{toman(latest.total, lang)}</b>
                </div>
                <Tracker status={latest.status} lang={lang} />
                <button
                  type="button"
                  className="ad-link"
                  onClick={() => {
                    setOpenCode(latest.code);
                    setTab("orders");
                  }}
                >
                  {t("مشاهده جزئیات", "View details")}
                </button>
              </div>
            )}

            <h4>{t("دسترسی سریع", "Quick actions")}</h4>
            <div className="ad-quick">
              <button type="button" onClick={() => onOpen("track")}>
                <Icon n="truck" />
                <span>{t("پیگیری مرسوله", "Track a parcel")}</span>
              </button>
              <button type="button" onClick={() => onOpen("review")}>
                <Icon n="box" />
                <span>{t("تأیید دریافت", "Confirm delivery")}</span>
              </button>
              <button type="button" onClick={() => onOpen("support")}>
                <Icon n="headset" />
                <span>{t("پشتیبانی", "Support")}</span>
              </button>
              <button type="button" onClick={() => setTab("settings")}>
                <Icon n="user" />
                <span>{t("نشانی و امنیت", "Address & security")}</span>
              </button>
            </div>
          </>
        )}

        {tab === "orders" && (
          <>
            {orders === null && <div className="ad-empty">{t("در حال بارگذاری…", "Loading…")}</div>}
            {orders && !orders.length && (
              <div className="ad-empty">
                <Icon n="bag" />
                <b>{t("هنوز سفارشی ثبت نکرده‌اید", "No orders yet")}</b>
                <button type="button" className="buy" onClick={onClose}>
                  {t("شروع خرید", "Start shopping")}
                </button>
              </div>
            )}
            {orders?.map((o) => (
              <OrderCard
                key={o.code}
                order={o}
                products={products}
                open={openCode === o.code}
                onToggle={() => setOpenCode(openCode === o.code ? null : o.code)}
                onAgain={orderAgain}
              />
            ))}
          </>
        )}

        {tab === "wishlist" &&
          (favProducts.length ? (
            <div className="ad-fav">
              {favProducts.map((p) => (
                <article key={p.id}>
                  <button type="button" className="ad-fav-img" onClick={() => onGo(p)} aria-label={t("مشاهده جزئیات", "View details")}>
                    <Thumb product={p} name={pick(p.name, lang)} />
                  </button>
                  <b>{pick(p.name, lang)}</b>
                  <small>{toman(p.price, lang)}</small>
                  <button type="button" className="ad-fav-x" onClick={() => toggleFavorite(p.id)} aria-label={t("حذف از علاقه‌مندی‌ها", "Remove from wishlist")}>
                    <Icon n="close" />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="ad-empty">
              <Icon n="heart" />
              <b>{t("هنوز محصولی ذخیره نکرده‌اید", "Your wishlist is empty")}</b>
              <small>{t("روی قلب هر محصول بزنید تا اینجا ذخیره شود.", "Tap the heart on any product to save it here.")}</small>
            </div>
          ))}

        {tab === "settings" && <Settings user={user} />}
      </div>

      <div className="ad-foot">
        {user.role === "admin" && (
          <Link href="/admin" className="buy" onClick={onClose}>
            {t("ورود به پنل مدیریت", "Open admin panel")}
          </Link>
        )}
        <button
          type="button"
          className="ad-out"
          onClick={() => logout().then(() => toast(lang === 0 ? "از حساب خارج شدید." : "Signed out."))}
        >
          {t("خروج از حساب", "Sign out")}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Settings({ user }: { user: SessionUser }) {
  const { t, updateUser, toast } = useShop();
  const a = user.address ?? {};

  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? "");
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [addr, setAddr] = useState<Address>({
    fullName: a.fullName ?? "",
    phone: a.phone ?? "",
    city: a.city ?? "",
    address: a.address ?? "",
    postalCode: a.postalCode ?? "",
  });
  const [addrMsg, setAddrMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<"" | "profile" | "addr" | "pw">("");

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("profile");
    setProfileMsg(null);
    try {
      const body: Record<string, string> = { name };
      if (!user.username && username.trim()) body.username = username.trim();
      const me = await api<SessionUser>("/api/account/profile", { method: "PATCH", body });
      updateUser(me);
      setProfileMsg({ ok: true, text: t("ذخیره شد.", "Saved.") });
      toast(t("اطلاعات حساب ذخیره شد.", "Profile saved."));
    } catch (err) {
      setProfileMsg({ ok: false, text: err instanceof Error ? err.message : t("خطا", "Error") });
    } finally {
      setBusy("");
    }
  };

  const saveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("addr");
    setAddrMsg(null);
    try {
      const body = { address: { ...addr, phone: normalizeDigits(addr.phone), postalCode: normalizeDigits(addr.postalCode) } };
      const me = await api<SessionUser>("/api/account/profile", { method: "PATCH", body });
      updateUser(me);
      setAddrMsg({ ok: true, text: t("نشانی ذخیره شد و هنگام خرید خودکار پر می‌شود.", "Saved. It will be filled in at checkout.") });
    } catch (err) {
      setAddrMsg({ ok: false, text: err instanceof Error ? err.message : t("خطا", "Error") });
    } finally {
      setBusy("");
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (pw.next.length < 8) return setPwMsg({ ok: false, text: t("رمز جدید حداقل ۸ حرف باشد.", "New password needs 8+ characters.") });
    if (pw.next !== pw.again) return setPwMsg({ ok: false, text: t("تکرار رمز با رمز جدید یکسان نیست.", "The two passwords do not match.") });
    setBusy("pw");
    try {
      await api("/api/account/password", { method: "POST", body: { current: pw.current, next: pw.next } });
      setPw({ current: "", next: "", again: "" });
      if (!user.hasPassword) updateUser({ ...user, hasPassword: true });
      setPwMsg({ ok: true, text: t("رمز عبور تغییر کرد.", "Password updated.") });
    } catch (err) {
      setPwMsg({ ok: false, text: err instanceof Error ? err.message : t("خطا", "Error") });
    } finally {
      setBusy("");
    }
  };

  const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) =>
    m ? (
      <p className="ad-msg" data-ok={m.ok ? "1" : undefined} role={m.ok ? "status" : "alert"}>
        {m.text}
      </p>
    ) : null;

  return (
    <div className="ad-settings">
      <form className="ad-card" onSubmit={saveProfile}>
        <h4>{t("اطلاعات حساب", "Profile")}</h4>
        <label>
          <small>{t("نام نمایشی", "Display name")}</small>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoComplete="name" />
        </label>
        <label>
          <small>{t("نام کاربری", "Username")}</small>
          <input
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))}
            disabled={Boolean(user.username)}
            placeholder={user.username ? undefined : t("اختیاری؛ بعداً قابل تغییر نیست", "Optional; cannot be changed later")}
            maxLength={30}
            autoComplete="username"
          />
        </label>
        <label>
          <small>{t("ایمیل", "Email")}</small>
          <input dir="ltr" value={user.email} disabled readOnly />
        </label>
        <Msg m={profileMsg} />
        <button className="buy" disabled={busy === "profile"}>
          {busy === "profile" ? t("لطفاً صبر کنید…", "Please wait…") : t("ذخیره اطلاعات", "Save profile")}
        </button>
      </form>

      <form className="ad-card" onSubmit={saveAddress}>
        <h4>{t("نشانی پیش‌فرض", "Default address")}</h4>
        <p className="ad-hint">{t("هنگام ثبت سفارش خودکار پر می‌شود.", "Used to fill in checkout for you.")}</p>
        <label>
          <small>{t("نام و نام خانوادگی گیرنده", "Recipient name")}</small>
          <input value={addr.fullName} onChange={(e) => setAddr({ ...addr, fullName: e.target.value })} maxLength={80} autoComplete="name" />
        </label>
        <div className="ad-two">
          <label>
            <small>{t("موبایل", "Mobile")}</small>
            <input
              dir="ltr"
              inputMode="tel"
              value={addr.phone}
              onChange={(e) => setAddr({ ...addr, phone: e.target.value })}
              placeholder="09123456789"
              maxLength={11}
              autoComplete="tel"
            />
          </label>
          <label>
            <small>{t("شهر", "City")}</small>
            <input value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} maxLength={60} autoComplete="address-level2" />
          </label>
        </div>
        <label>
          <small>{t("نشانی کامل", "Full address")}</small>
          <textarea rows={3} value={addr.address} onChange={(e) => setAddr({ ...addr, address: e.target.value })} maxLength={400} autoComplete="street-address" />
        </label>
        <label>
          <small>{t("کد پستی", "Postal code")}</small>
          <input dir="ltr" inputMode="numeric" value={addr.postalCode} onChange={(e) => setAddr({ ...addr, postalCode: e.target.value })} maxLength={12} autoComplete="postal-code" />
        </label>
        <Msg m={addrMsg} />
        <button className="buy" disabled={busy === "addr"}>
          {busy === "addr" ? t("لطفاً صبر کنید…", "Please wait…") : t("ذخیره نشانی", "Save address")}
        </button>
      </form>

      <form className="ad-card" onSubmit={savePassword}>
        <h4>{user.hasPassword ? t("تغییر رمز عبور", "Change password") : t("تعیین رمز عبور", "Set a password")}</h4>
        {user.hasPassword === false && (
          <p className="ad-hint">{t("با گوگل وارد شده‌اید؛ می‌توانید برای ورود با ایمیل هم رمز بگذارید.", "You joined with Google. Add a password to also sign in with email.")}</p>
        )}
        {user.hasPassword !== false && (
          <label>
            <small>{t("رمز فعلی", "Current password")}</small>
            <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />
          </label>
        )}
        <label>
          <small>{t("رمز جدید", "New password")}</small>
          <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} minLength={8} autoComplete="new-password" required />
        </label>
        <label>
          <small>{t("تکرار رمز جدید", "Repeat new password")}</small>
          <input type="password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} minLength={8} autoComplete="new-password" required />
        </label>
        <Msg m={pwMsg} />
        <button className="buy" disabled={busy === "pw"}>
          {busy === "pw" ? t("لطفاً صبر کنید…", "Please wait…") : t("ثبت رمز جدید", "Update password")}
        </button>
      </form>
    </div>
  );
}
