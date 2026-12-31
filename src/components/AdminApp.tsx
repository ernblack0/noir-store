"use client";

import { PasswordInput } from "./PasswordInput";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useShop } from "./ShopProvider";
import { Icon } from "./Icon";
import { AdminCharts } from "./AdminCharts";
import { AdminProducts } from "./AdminProducts";
import { PosterBuilder } from "./PosterBuilder";
import { AdminVideos } from "./AdminVideos";
import { SLOT_META } from "@/lib/slots";
import { AdminCategories, AdminSiteSettings } from "./AdminSettings";
import { api } from "@/lib/client";
import { formatDate, pick, toman } from "@/lib/format";
import { COLORS, colorDef, ORDER_STATUS, SIZES } from "@/lib/constants";
import type { AdminOverview } from "@/lib/types";

type Tab = "home" | "products" | "orders" | "customers" | "support" | "reviews" | "categories" | "settings";

const TABS: { key: Tab; icon: string; fa: string; en: string; hintFa: string; hintEn: string }[] = [
  { key: "home", icon: "spark", fa: "داشبورد", en: "Dashboard", hintFa: "نمای کلی فروش", hintEn: "Store overview" },
  { key: "products", icon: "box", fa: "محصولات", en: "Products", hintFa: "عکس، قیمت و موجودی", hintEn: "Photos, price, stock" },
  { key: "orders", icon: "truck", fa: "سفارش‌ها", en: "Orders", hintFa: "پیگیری و وضعیت ارسال", hintEn: "Track and update" },
  { key: "categories", icon: "rotate", fa: "دسته‌بندی‌ها", en: "Categories", hintFa: "ساخت و تغییر نام", hintEn: "Create and rename" },
  { key: "customers", icon: "user", fa: "مشتریان", en: "Customers", hintFa: "کاربران ثبت‌نام‌شده", hintEn: "Registered users" },
  { key: "support", icon: "chat", fa: "پشتیبانی", en: "Support", hintFa: "پیام‌ها و پاسخ‌ها", hintEn: "Messages and replies" },
  { key: "reviews", icon: "check", fa: "نظرات", en: "Reviews", hintFa: "نظرات محصول و تحویل", hintEn: "Product and delivery reviews" },
  { key: "settings", icon: "edit", fa: "تنظیمات سایت", en: "Site settings", hintFa: "پیام‌ها و راه ارتباطی", hintEn: "Promos and contact" },
];

const NAV_GROUPS: { fa: string; en: string; keys: Tab[] }[] = [
  { fa: "نمای کلی", en: "Overview", keys: ["home"] },
  { fa: "فروشگاه", en: "Shop", keys: ["products", "orders", "categories"] },
  { fa: "مشتریان", en: "Customers", keys: ["customers", "support", "reviews"] },
  { fa: "تنظیمات", en: "Settings", keys: ["settings"] },
];

const tabByKey = (key: Tab) => TABS.find((x) => x.key === key)!;

export default function AdminApp() {
  const shop = useShop();
  const { lang, t, user, userLoading, setLang, theme, toggleTheme, logout, toast } = shop;
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [posterBuilder, setPosterBuilder] = useState(false);
  const [videoManager, setVideoManager] = useState(false);

  const load = useCallback(async () => {
    try {
      const overview = await api<AdminOverview>("/api/admin/overview");
      setData(overview);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات");
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") load();
    else setData(null);
  }, [user, load]);

  /* ------------------------------ STATES ------------------------------ */
  if (userLoading) {
    return (
      <main className="admin nk-admin">
        <div className="nk-loading">
          <span className="spinner" />
          {t("در حال بارگذاری…", "Loading…")}
        </div>
      </main>
    );
  }

  if (!user || user.role !== "admin") {
    return <AdminLogin customerDenied={user?.role === "customer"} onLogout={logout} />;
  }

  const tabDef = TABS.find((x) => x.key === tab)!;

  const signOut = () => {
    logout().then(() => toast(lang === 0 ? "از پنل خارج شدید." : "Signed out."));
  };

  const navButton = (item: (typeof TABS)[number], withHint: boolean) => {
    const count =
      item.key === "orders" ? data?.stats.orders : item.key === "support" ? data?.stats.unanswered : 0;
    return (
      <button
        key={item.key}
        type="button"
        aria-pressed={tab === item.key}
        onClick={() => setTab(item.key)}
        title={lang === 0 ? item.hintFa : item.hintEn}
      >
        <i>
          <Icon n={item.icon} />
        </i>
        <span>
          <b>{lang === 0 ? item.fa : item.en}</b>
          {withHint && <small>{lang === 0 ? item.hintFa : item.hintEn}</small>}
        </span>
        {!!count && <em>{count.toLocaleString(lang === 0 ? "fa-IR" : "en-US")}</em>}
      </button>
    );
  };

  return (
    <main className="admin nk-admin">
      <div className="nk-shell">
        {/* ============ SIDEBAR ============ */}
        <aside className="nk-side">
          <Link href="/" className="nk-brand" aria-label="NOIR">
            <b>NOIR</b>
            <span>ATELIER / ADMIN</span>
          </Link>

          <nav className="nk-nav" aria-label={t("بخش‌های پنل", "Admin sections")}>
            {NAV_GROUPS.map((group) => (
              <div className="nk-nav-group" key={group.fa}>
                <small>{lang === 0 ? group.fa : group.en}</small>
                {group.keys.map((key) => navButton(tabByKey(key), true))}
              </div>
            ))}
          </nav>

          <div className="nk-side-foot">
            <span className="nk-user" dir="ltr">
              <i>
                <Icon n="user" />
              </i>
              <span>
                <b>{user.name || "Administrator"}</b>
                <small>{user.email}</small>
              </span>
            </span>
            <div className="nk-side-actions">
              <Link href="/" title={t("مشاهده سایت", "View site")}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6" /></svg>
                <span>{t("مشاهده سایت", "View site")}</span>
              </Link>
              <button type="button" onClick={signOut} title={t("خروج", "Sign out")}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></svg>
                <span>{t("خروج از پنل", "Sign out")}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* ============ MAIN ============ */}
        <div className="nk-main">
          <div className="nk-top">
            <div className="nk-top-title">
              <small>NOIR / ADMIN WORKSPACE</small>
              <b>{lang === 0 ? tabDef.fa : tabDef.en}</b>
            </div>
            <div className="nk-top-actions">
              <button type="button" onClick={() => setLang(lang === 0 ? 1 : 0)} aria-label="language">
                {lang === 0 ? "EN" : "فا"}
              </button>
              <button type="button" aria-label="theme" onClick={toggleTheme}>
                <Icon n={theme === "dark" ? "sun" : "moon"} />
              </button>
              <Link href="/" aria-label={t("مشاهده سایت", "View site")} title={t("مشاهده سایت", "View site")}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6" /></svg>
              </Link>
              <button type="button" onClick={signOut} aria-label={t("خروج", "Sign out")} title={t("خروج", "Sign out")}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></svg>
              </button>
            </div>
          </div>

          <nav className="nk-mobile-tabs" aria-label={t("بخش‌های پنل", "Admin sections")}>
            {TABS.map((item) => navButton(item, false))}
          </nav>

          {tab === "home" ? (
            <section className="nk-welcome">
              <div>
                <small>NOIR / THE CONTROL ROOM</small>
                <h1>{t("پنل مدیریت NOIR", "NOIR admin panel")}</h1>
                <p>
                  {t(
                    "محصولات، عکس‌ها، موجودی، سفارش‌ها و پیام‌های مشتریان را از اینجا مدیریت کن. هر تغییر بلافاصله در سایت اصلی دیده می‌شود.",
                    "Manage products, photos, stock, orders and customer messages. Every change appears on the live site immediately."
                  )}
                </p>
              </div>
            </section>
          ) : (
            <section className="nk-page-head">
              <div>
                <small>NOIR / ADMIN WORKSPACE</small>
                <h1>{lang === 0 ? tabDef.fa : tabDef.en}</h1>
                <p>{lang === 0 ? tabDef.hintFa : tabDef.hintEn}</p>
              </div>
              <button type="button" className="nk-back-home" onClick={() => setTab("home")}>
                {t("بازگشت به داشبورد", "Back to dashboard")} ←
              </button>
            </section>
          )}

          {loadError && (
            <div className="box adm-empty nk-panel">
              <Icon n="lock" />
              <b>{loadError}</b>
              <button className="buy" onClick={load}>
                {t("تلاش دوباره", "Try again")}
              </button>
            </div>
          )}

          {!data && !loadError && (
            <div className="nk-loading">
              <span className="spinner" />
              {t("در حال دریافت اطلاعات…", "Loading data…")}
            </div>
          )}

          {data && (
            <section className="adm-content" aria-label={lang === 0 ? tabDef.fa : tabDef.en}>
              {tab === "home" && (
                <>
                  <AdminDashboard data={data} onGo={setTab} />
                  <AdminCharts orders={data.orders} lang={lang} />
                </>
              )}

              {tab === "products" && (
                <>
                  <section className="nk-media-guide" aria-label={t("راهنمای آپلود عکس", "Photo upload guide")}>
                    <div className="nk-media-guide-head">
                      <div>
                        <small>WHERE EACH PHOTO GOES</small>
                        <h3>{t("هر عکس را کجا آپلود کنم و کجا دیده می‌شود؟", "Where to upload each photo and where it shows")}</h3>
                      </div>
                      <div className="nk-media-actions">
                        <button type="button" className="buy" onClick={() => setPosterBuilder(true)}>
                          <Icon n="plus" /> {t("پوسترساز هیرو (بالای صفحه اصلی)", "Hero poster builder (top of home)")}
                        </button>
                        <button type="button" className="nk-videos-open" onClick={() => setVideoManager(true)}>
                          <Icon n="full" /> {t("ویدیوهای آپلودشده", "Uploaded videos")}
                        </button>
                      </div>
                    </div>
                    <ul>
                      <li>
                        <em dir="ltr">{SLOT_META.hero_posters.code}</em>
                        <b>{t("عکس یا ویدیوی بالای صفحه اصلی (هیرو)", "Image or video at the top of the home page (hero)")}</b>
                        <span>{t("از دکمه‌ی «پوسترساز هیرو» همین‌جا آپلود می‌شود. در بالای صفحه اصلی، قبل از استیج محصولات نمایش داده می‌شود. عکس محصول را اینجا نگذارید.", "Upload it with the “Hero poster builder” button right here. It shows at the very top of the home page, above the product stage. Do not put product photos here.")}</span>
                      </li>
                      <li>
                        <em dir="ltr">PRODUCT</em>
                        <b>{t("عکس محصول", "Product photo")}</b>
                        <span>{t("در فرم محصول، بخش «تصاویر محصول». عکس اول (★ کاور) در کارت‌های محصولات، کالکشن‌ها، لوک‌بوک، استیج محصولات و صفحه محصول دیده می‌شود؛ عکس‌های دوم به بعد فقط در گالری صفحه محصول.", "In the product form, “Product images”. The first photo (★ cover) shows on product cards, editorial collections, the lookbook, the product stage and the product page; the 2nd photo onward only in the product page gallery.")}</span>
                      </li>
                      <li>
                        <em dir="ltr">SECTIONS</em>
                        <b>{t("انتخاب بخش‌های سایت", "Choose the site sections")}</b>
                        <span>{t("در فرم محصول، بخش «جایگاه نمایش در سایت»: هر بخش را تیک بزنید تا محصول با همین عکس‌ها در آن بخش‌های صفحه اصلی هم نمایش داده شود.", "In the product form, “Where it appears”: tick a section to show the product with these photos on that part of the home page too.")}</span>
                      </li>
                    </ul>
                  </section>
                  <AdminProducts products={data.products} categories={data.categories} lang={lang} onChanged={load} notify={toast} />
                </>
              )}

              {tab === "orders" && <AdminOrders data={data} reload={load} notify={toast} />}

              {tab === "customers" && <AdminCustomers data={data} />}

              {tab === "support" && <AdminSupport data={data} reload={load} notify={toast} />}

              {tab === "reviews" && <AdminReviews data={data} reload={load} notify={toast} />}

              {tab === "categories" && (
                <AdminCategories categories={data.categories} products={data.products} lang={lang} reload={load} notify={toast} />
              )}

              {tab === "settings" && <AdminSiteSettings settings={data.settings} lang={lang} reload={load} notify={toast} />}
            </section>
          )}
        </div>
      </div>
      <PosterBuilder open={posterBuilder} onClose={() => setPosterBuilder(false)} />
      <AdminVideos open={videoManager} onClose={() => setVideoManager(false)} onChanged={load} />
    </main>
  );
}

/* ============================== LOGIN ============================== */
function AdminLogin({ customerDenied, onLogout }: { customerDenied: boolean; onLogout: () => Promise<void> }) {
  const { lang, t, login, logout, toast, theme, toggleTheme, setLang } = useShop();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "");
    const password = String(form.get("password") || "");
    const adminCode = String(form.get("adminCode") || "");
    setBusy(true);
    setError("");
    try {
      if (mode === "login") {
        const me = await api<{ role: string }>("/api/auth/login", { method: "POST", body: { email, password } });
        if (me.role !== "admin") {
          await logout();
          throw new Error(lang === 0 ? "این حساب دسترسی مدیر ندارد." : "This account is not an admin.");
        }
        await login(email, password);
      } else {
        await api("/api/auth/register", { method: "POST", body: { email, password, adminCode } });
        const me = await api<{ role: string }>("/api/auth/login", { method: "POST", body: { email, password } });
        if (me.role !== "admin") throw new Error(lang === 0 ? "کد دسترسی مدیر معتبر نیست." : "Admin access code is not valid.");
        await login(email, password);
      }
      toast(lang === 0 ? "به پنل مدیریت خوش آمدید." : "Welcome to the admin panel.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="admin nk-admin nk-login-page">
      <div className="nk-login">
        <section className="nk-login-art" aria-hidden="true">
          <span className="nk-art-eyebrow">NOIR / PRIVATE ACCESS</span>
          <b>NOIR</b>
          <p>
            {t(
              "اتاق فرمان فروشگاه. محصولات، عکس‌ها، موجودی و سفارش‌ها را یک‌جا مدیریت کن.",
              "The control room of the store. Manage products, photos, stock and orders in one place."
            )}
          </p>
          <ul>
            <li>
              <Icon n="box" /> {t("افزودن محصول و عکس باکیفیت", "Add products with rich photos")}
            </li>
            <li>
              <Icon n="truck" /> {t("مدیریت سفارش‌ها و ارسال", "Orders and delivery status")}
            </li>
            <li>
              <Icon n="chat" /> {t("پاسخ به پیام مشتریان", "Reply to customer messages")}
            </li>
          </ul>
          <span className="nk-art-ring" />
        </section>

        <section className="nk-login-form">
          <div className="nk-login-top">
            <button type="button" onClick={() => setLang(lang === 0 ? 1 : 0)} aria-label="language">
              {lang === 0 ? "EN" : "فا"}
            </button>
            <button type="button" aria-label="theme" onClick={toggleTheme}>
              <Icon n={theme === "dark" ? "sun" : "moon"} />
            </button>
            <Link href="/" aria-label={t("مشاهده سایت", "View site")} title={t("مشاهده سایت", "View site")}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6" /></svg>
            </Link>
          </div>

          <div className="nk-login-head">
            <i className="badge">
              <Icon n="lock" />
            </i>
            <h2>{mode === "login" ? t("ورود مدیر", "Admin sign in") : t("ساخت مدیر جدید", "New admin")}</h2>
            <p>
              {mode === "login"
                ? t("ایمیل و رمز مدیر را وارد کن تا وارد پنل شوی.", "Enter the admin email and password to open the panel.")
                : t("ایمیل، رمز و کد دسترسی مدیر را وارد کن.", "Enter an email, a password and the admin setup code.")}
            </p>
          </div>

          {customerDenied && (
            <div className="form-error" role="alert">
              {t("حساب فعلی دسترسی مدیر ندارد.", "The current account is not an admin.")}{" "}
              <button type="button" onClick={() => onLogout()}>
                {t("خروج", "Sign out")}
              </button>
            </div>
          )}

          <div className="segment">
            <button type="button" aria-pressed={mode === "login"} onClick={() => setMode("login")}>
              {t("ورود", "Sign in")}
            </button>
            <button type="button" aria-pressed={mode === "register"} onClick={() => setMode("register")}>
              {t("ساخت مدیر جدید", "New admin")}
            </button>
          </div>

          <form onSubmit={submit}>
            <label className="field">
              <Icon n="user" />
              <input name="email" type="email" required placeholder={t("ایمیل مدیر", "Admin email")} autoComplete="username" />
            </label>
            <label className="field">
              <Icon n="lock" />
              <PasswordInput
                name="password"
                required
                minLength={8}
                placeholder={t("رمز عبور", "Password")}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            </label>
            {mode === "register" && (
              <label className="field">
                <Icon n="spark" />
                <PasswordInput name="adminCode" required placeholder={t("کد دسترسی مدیر (ADMIN_SETUP_CODE)", "Admin setup code")} />
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="buy" disabled={busy}>
              {busy
                ? t("لطفاً صبر کنید…", "Please wait…")
                : mode === "login"
                  ? t("ورود به پنل", "Sign in")
                  : t("ساخت حساب مدیر", "Create admin account")}
            </button>
            {mode === "register" && (
              <small>
                {t(
                  "برای ساخت مدیر جدید، کد ADMIN_SETUP_CODE که در فایل .env.local گذاشته شده را وارد کن.",
                  "To create an admin, enter the ADMIN_SETUP_CODE from your .env.local file."
                )}
              </small>
            )}
          </form>

          <p className="nk-login-foot">
            {t("اگر رمز را فراموش کردی، در پوشه پروژه دستور", "Forgot the password? In the project folder run")}{" "}
            <code dir="ltr">npm run admin</code>
          </p>
        </section>
      </div>
    </main>
  );
}

/* ============================ DASHBOARD ============================ */
function AdminDashboard({ data, onGo }: { data: AdminOverview; onGo: (t: Tab) => void }) {
  const { lang, t } = useShop();
  const lowStock = data.products.filter((p) => p.colors.some((c) => SIZES.some((s) => (p.stock[c]?.[s] ?? 0) <= 3)));
  return (
    <>
      <div className="nk-stats">
        {(
          [
            ["فروش کل", "Total sales", toman(data.stats.sales, lang), "spark", "orders"],
            ["سفارش‌ها", "Orders", data.stats.orders.toLocaleString(lang === 0 ? "fa-IR" : "en-US"), "truck", "orders"],
            ["مشتریان", "Customers", data.stats.customers.toLocaleString(lang === 0 ? "fa-IR" : "en-US"), "user", "customers"],
            ["محصولات", "Products", data.stats.products.toLocaleString(lang === 0 ? "fa-IR" : "en-US"), "box", "products"],
            ["پیام بی‌پاسخ", "Unanswered", data.stats.unanswered.toLocaleString(lang === 0 ? "fa-IR" : "en-US"), "chat", "support"],
            ["موجودی کم", "Low stock", data.stats.lowStock.toLocaleString(lang === 0 ? "fa-IR" : "en-US"), "check", "products"],
          ] as [string, string, string, string, Tab][]
        ).map(([fa, en, value, icon, target], i) => (
          <button className="nk-stat" data-tone={i % 3} key={fa} onClick={() => onGo(target)}>
            <i>
              <Icon n={icon} />
            </i>
            <small>{t(fa, en)}</small>
            <b>{value}</b>
            <span className="nk-stat-arrow">←</span>
          </button>
        ))}
      </div>

      <div className="nk-cols">
        <div className="box nk-panel">
          <div className="nk-panel-head">
            <h3>{t("سفارش‌های اخیر", "Recent orders")}</h3>
            <button type="button" className="nk-link" onClick={() => onGo("orders")}>
              {t("همه سفارش‌ها", "All orders")} ←
            </button>
          </div>
          {!data.orders.length && <p className="empty-note">{t("هنوز سفارشی ثبت نشده است.", "No orders yet.")}</p>}
          {data.orders.slice(0, 5).map((o) => (
            <div className="adm-line" key={o.code}>
              <b dir="ltr">{o.code}</b>
              <small>
                {formatDate(o.date, lang)} · {o.email}
              </small>
              <strong>{toman(o.total, lang)}</strong>
              <span className={`status-pill status-${o.status}`}>{pick(ORDER_STATUS[o.status] || ORDER_STATUS[0], lang)}</span>
            </div>
          ))}
        </div>

        <div className="box nk-panel">
          <div className="nk-panel-head">
            <h3>{t("محصولات با موجودی کم", "Low stock products")}</h3>
            <button type="button" className="nk-link" onClick={() => onGo("products")}>
              {t("مدیریت محصولات", "Manage products")} ←
            </button>
          </div>
          {!lowStock.length && <p className="empty-note">{t("موجودی همه محصولات مناسب است.", "All products have healthy stock.")}</p>}
          {lowStock.slice(0, 6).map((p) => (
            <div className="adm-line" key={p.id}>
              <b>{pick(p.name, lang)}</b>
              <small>
                {p.colors
                  .map((c) => {
                    const color = colorDef(c);
                    const low = SIZES.filter((s) => (p.stock[c]?.[s] ?? 0) <= 3).map((s) => `${s}:${p.stock[c]?.[s] ?? 0}`);
                    return low.length ? `${color ? pick(color.name, lang) : c} (${low.join(" ")})` : "";
                  })
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
          ))}
        </div>
      </div>

      <div className="box nk-panel nk-quick">
        <div className="nk-panel-head">
          <h3>{t("دسترسی سریع", "Quick actions")}</h3>
        </div>
        <div className="nk-quick-grid">
          <button className="buy" onClick={() => onGo("products")}>
            <Icon n="plus" />
            {t("افزودن محصول و عکس", "Add product & photos")}
          </button>
          <button onClick={() => onGo("orders")}>
            <Icon n="truck" />
            {t("بررسی سفارش‌ها", "Review orders")}
          </button>
          <button onClick={() => onGo("settings")}>
            <Icon n="edit" />
            {t("تنظیمات سایت", "Site settings")}
          </button>
          <button onClick={() => onGo("support")}>
            <Icon n="chat" />
            {t("پیام‌های مشتریان", "Customer messages")}
          </button>
        </div>
      </div>
    </>
  );
}

/* ============================== ORDERS ============================== */
function AdminOrders({ data, reload, notify }: { data: AdminOverview; reload: () => Promise<void>; notify: (m: string) => void }) {
  const { lang, t } = useShop();
  const updateStatus = async (code: string, status: number) => {
    try {
      await api(`/api/admin/orders/${encodeURIComponent(code)}`, { method: "PATCH", body: { status } });
      notify(lang === 0 ? "وضعیت سفارش ذخیره شد ✓" : "Order status saved ✓");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا");
    }
  };

  return (
    <>
      {!data.orders.length && (
        <div className="box adm-empty nk-panel">
          <Icon n="truck" />
          <b>{t("هنوز سفارشی ثبت نشده", "No orders yet")}</b>
          <small>{t("وقتی مشتری سفارش ثبت کند، اینجا نمایش داده می‌شود.", "New orders appear here as soon as customers place them.")}</small>
        </div>
      )}
      {data.orders.map((o) => (
        <article className="box adm-order nk-panel" key={o.code}>
          <div className="adm-order-head">
            <div>
              <b dir="ltr">{o.code}</b>
              <small>
                {formatDate(o.date, lang)} · {o.email}
              </small>
            </div>
            <strong>{toman(o.total, lang)}</strong>
            <label className="adm-status">
              {t("وضعیت", "Status")}
              <select value={o.status} onChange={(e) => updateStatus(o.code, Number(e.target.value))} aria-label={t("وضعیت سفارش", "Order status")}>
                {ORDER_STATUS.map((s, i) => (
                  <option key={i} value={i}>
                    {pick(s, lang)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ul className="adm-order-items">
            {o.items.map((it, i) => {
              const color = colorDef(it.color);
              return (
                <li key={i}>
                  <span>
                    {pick(it.name, lang)} · {color ? pick(color.name, lang) : it.color} · {t("سایز", "Size")} {it.size} ×{it.qty}
                  </span>
                  <b>{toman(it.price * it.qty, lang)}</b>
                </li>
              );
            })}
          </ul>
          {o.customer && (
            <div className="adm-customer">
              <b>{o.customer.fullName}</b>
              <small dir="ltr">{o.customer.phone}</small>
              <small>
                {o.customer.city} — {o.customer.address}
                {o.customer.postalCode ? ` (${o.customer.postalCode})` : ""}
              </small>
              {o.customer.note && (
                <small>
                  {t("توضیح مشتری:", "Customer note:")} {o.customer.note}
                </small>
              )}
            </div>
          )}
        </article>
      ))}
    </>
  );
}

/* ============================ CUSTOMERS ============================ */
function AdminCustomers({ data }: { data: AdminOverview }) {
  const { lang, t } = useShop();
  return (
    <>
      {!data.customers.length && (
        <div className="box adm-empty nk-panel">
          <Icon n="user" />
          <b>{t("کاربری ثبت نشده", "No users yet")}</b>
        </div>
      )}
      {data.customers.map((c) => (
        <div className="box adm-line nk-panel" key={c.id}>
          <b dir="ltr">{c.email}</b>
          <small>
            {c.name || "—"} · {formatDate(c.createdAt, lang)}
          </small>
          <span className={`status-pill ${c.role === "admin" ? "status-2" : "status-3"}`}>
            {c.role === "admin" ? t("مدیر", "Admin") : t("مشتری", "Customer")}
          </span>
          <strong>
            {c.orders.toLocaleString(lang === 0 ? "fa-IR" : "en-US")} {t("سفارش", "orders")}
          </strong>
        </div>
      ))}
    </>
  );
}

/* ============================= SUPPORT ============================= */
function AdminSupport({ data, reload, notify }: { data: AdminOverview; reload: () => Promise<void>; notify: (m: string) => void }) {
  const { lang, t } = useShop();
  const [busyId, setBusyId] = useState<string | null>(null);

  const reply = async (e: React.FormEvent<HTMLFormElement>, id: string) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusyId(id);
    try {
      await api(`/api/admin/tickets/${id}`, { method: "PATCH", body: { reply: String(form.get("reply") || "") } });
      notify(lang === 0 ? "پاسخ ارسال شد ✓" : "Reply sent ✓");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      {!data.tickets.length && (
        <div className="box adm-empty nk-panel">
          <Icon n="chat" />
          <b>{t("پیامی از مشتریان نیست", "No customer messages")}</b>
        </div>
      )}
      {data.tickets.map((tk) => (
        <form className="box adm-form nk-panel" key={tk.id} onSubmit={(e) => reply(e, tk.id)}>
          <div className="adm-ticket-head">
            <b>{tk.q}</b>
            <small>{formatDate(tk.date, lang)}</small>
            <span className={`status-pill ${tk.reply ? "status-3" : "status-0"}`}>
              {tk.reply ? t("پاسخ داده شد", "Answered") : t("بی‌پاسخ", "Unanswered")}
            </span>
          </div>
          <textarea name="reply" required maxLength={600} rows={2} defaultValue={tk.reply || ""} placeholder={t("پاسخ شما…", "Your reply…")} />
          <button className="buy" disabled={busyId === tk.id}>
            <Icon n="send" />
            {busyId === tk.id ? t("در حال ارسال…", "Sending…") : tk.reply ? t("به‌روزرسانی پاسخ", "Update reply") : t("ارسال پاسخ", "Send reply")}
          </button>
        </form>
      ))}
    </>
  );
}

/* ============================= REVIEWS ============================= */
function AdminReviews({ data, reload, notify }: { data: AdminOverview; reload: () => Promise<void>; notify: (m: string) => void }) {
  const { lang, t } = useShop();
  const deleteComment = async (id: string) => {
    if (!window.confirm(lang === 0 ? "این نظر حذف شود؟" : "Delete this review?")) return;
    try {
      await api(`/api/admin/comments/${id}`, { method: "DELETE" });
      notify(lang === 0 ? "نظر حذف شد." : "Review deleted.");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا");
    }
  };

  return (
    <>
      <h3 className="adm-h3">{t("نظرات محصولات", "Product reviews")}</h3>
      {!data.comments.length && (
        <div className="box adm-empty nk-panel">
          <Icon n="chat" />
          <b>{t("نظری ثبت نشده", "No product reviews yet")}</b>
        </div>
      )}
      {data.comments.map((c) => {
        const product = data.products.find((p) => p.id === c.productId);
        return (
          <div className="box adm-line adm-review-line nk-panel" key={c.id}>
            <b>{c.name}</b>
            <span className="stars">{"★".repeat(c.stars)}</span>
            <small>
              {product ? pick(product.name, lang) : "—"} · {formatDate(c.date, lang)}
            </small>
            <p>{c.text}</p>
            <button className="adm-danger" onClick={() => deleteComment(c.id)} aria-label={t("حذف", "Delete")}>
              <Icon n="trash" />
            </button>
          </div>
        );
      })}

      <h3 className="adm-h3">{t("بازخورد تحویل سفارش‌ها", "Delivery feedback")}</h3>
      {!data.deliveryReviews.length && (
        <div className="box adm-empty nk-panel">
          <Icon n="truck" />
          <b>{t("بازخوردی ثبت نشده", "No delivery feedback yet")}</b>
        </div>
      )}
      {data.deliveryReviews.map((r) => (
        <div className="box adm-line nk-panel" key={r.id}>
          <b dir="ltr">{r.code}</b>
          <small>{formatDate(r.date, lang)}</small>
          <p>{r.text}</p>
        </div>
      ))}
    </>
  );
}
