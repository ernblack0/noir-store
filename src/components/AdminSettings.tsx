"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { pick } from "@/lib/format";
import type { AdminOverview, CategoryDTO, Promo, SiteSettings } from "@/lib/types";
import { Icon } from "./Icon";

export function AdminCategories({
  categories,
  products,
  lang,
  reload,
  notify,
}: {
  categories: CategoryDTO[];
  products: AdminOverview["products"];
  lang: 0 | 1;
  reload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [newCat, setNewCat] = useState({ fa: "", en: "" });
  const [edits, setEdits] = useState<Record<string, { fa: string; en: string }>>({});
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/admin/categories", { method: "POST", body: { name: newCat } });
      setNewCat({ fa: "", en: "" });
      notify(lang === 0 ? "دسته‌بندی اضافه شد ✓" : "Category added ✓");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا");
    } finally {
      setBusy(false);
    }
  };

  const rename = async (key: string) => {
    const value = edits[key];
    if (!value) return;
    try {
      await api("/api/admin/categories", { method: "PATCH", body: { key, name: value } });
      notify(lang === 0 ? "نام دسته ذخیره شد ✓" : "Category saved ✓");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا");
    }
  };

  const remove = async (key: string) => {
    if (!window.confirm(lang === 0 ? "این دسته‌بندی حذف شود؟" : "Delete this category?")) return;
    try {
      await api(`/api/admin/categories?key=${encodeURIComponent(key)}`, { method: "DELETE" });
      notify(lang === 0 ? "دسته‌بندی حذف شد." : "Category deleted.");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا");
    }
  };

  return (
    <>
      <form className="box adm-form" onSubmit={add}>
        <h3>{lang === 0 ? "افزودن دسته‌بندی" : "Add category"}</h3>
        <div className="adm-row">
          <label>
            {lang === 0 ? "نام فارسی" : "Persian name"}
            <input required maxLength={60} value={newCat.fa} onChange={(e) => setNewCat({ ...newCat, fa: e.target.value })} placeholder="مثلاً کفش" />
          </label>
          <label>
            {lang === 0 ? "نام انگلیسی" : "English name"}
            <input required maxLength={60} dir="ltr" value={newCat.en} onChange={(e) => setNewCat({ ...newCat, en: e.target.value })} placeholder="Shoes" />
          </label>
        </div>
        <button className="buy" disabled={busy}>
          <Icon n="plus" />
          {lang === 0 ? "افزودن دسته" : "Add category"}
        </button>
      </form>

      {categories.map((c) => {
        const value = edits[c.key] ?? { fa: c.name.fa, en: c.name.en };
        const count = products.filter((p) => p.kind === c.key).length;
        return (
          <div className="box adm-form" key={c.key}>
            <div className="adm-row three">
              <label>
                {lang === 0 ? "نام فارسی" : "Persian name"}
                <input value={value.fa} onChange={(e) => setEdits({ ...edits, [c.key]: { ...value, fa: e.target.value } })} />
              </label>
              <label>
                {lang === 0 ? "نام انگلیسی" : "English name"}
                <input dir="ltr" value={value.en} onChange={(e) => setEdits({ ...edits, [c.key]: { ...value, en: e.target.value } })} />
              </label>
              <div className="adm-inline-actions">
                <small>
                  {c.key} · {count} {lang === 0 ? "محصول" : "products"}
                </small>
                <button type="button" className="buy" onClick={() => rename(c.key)}>
                  {lang === 0 ? "ذخیره" : "Save"}
                </button>
                <button type="button" className="adm-danger" onClick={() => remove(c.key)} aria-label={lang === 0 ? "حذف" : "Delete"}>
                  <Icon n="trash" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function AdminSiteSettings({
  settings,
  lang,
  reload,
  notify,
}: {
  settings: SiteSettings;
  lang: 0 | 1;
  reload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [promos, setPromos] = useState<Promo[]>(settings.promos.map((p) => ({ ...p })));
  const [support, setSupport] = useState({ ...settings.support });
  const [shipping, setShipping] = useState({ ...settings.shippingNote });
  const [tryonLimit, setTryonLimit] = useState(String(settings.tryonLimit ?? 5));
  const [busy, setBusy] = useState(false);

  const updatePromo = (i: number, patch: Partial<Promo>) => {
    setPromos((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: { promos, support, shippingNote: shipping, tryonLimit: Number(tryonLimit) || 0 },
      });
      notify(lang === 0 ? "تنظیمات سایت ذخیره شد ✓" : "Site settings saved ✓");
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="box adm-form" onSubmit={save}>
      <h3>{lang === 0 ? "پیام‌های نوار تبلیغاتی" : "Promo strip messages"}</h3>
      <small>
        {lang === 0
          ? "این پیام‌ها در زیر بخش اصلی صفحه اول نمایش داده می‌شوند و هر ۵ دقیقه عوض می‌شوند."
          : "These messages appear under the hero and rotate every five minutes."}
      </small>
      {promos.map((p, i) => (
        <div className="adm-promo" key={i}>
          <div className="adm-row">
            <label>
              {lang === 0 ? "عنوان کوچک (انگلیسی)" : "Eyebrow (English)"}
              <input dir="ltr" maxLength={80} value={p.eyebrow} onChange={(e) => updatePromo(i, { eyebrow: e.target.value })} />
            </label>
            <label>
              {lang === 0 ? "متن انگلیسی" : "English text"}
              <input dir="ltr" maxLength={260} value={p.en} onChange={(e) => updatePromo(i, { en: e.target.value })} />
            </label>
          </div>
          <label>
            {lang === 0 ? "متن فارسی" : "Persian text"}
            <input required maxLength={260} value={p.fa} onChange={(e) => updatePromo(i, { fa: e.target.value })} />
          </label>
          {promos.length > 1 && (
            <button type="button" className="adm-danger" onClick={() => setPromos(promos.filter((_, idx) => idx !== i))}>
              <Icon n="trash" />
              {lang === 0 ? "حذف پیام" : "Remove message"}
            </button>
          )}
        </div>
      ))}
      {promos.length < 8 && (
        <button type="button" onClick={() => setPromos([...promos, { eyebrow: "NOIR / NEW", fa: "", en: "" }])}>
          <Icon n="plus" />
          {lang === 0 ? "افزودن پیام" : "Add message"}
        </button>
      )}

      <h3>{lang === 0 ? "پرو آنلاین با هوش مصنوعی (توکن ماهانه)" : "AI try-on (monthly tokens)"}</h3>
      <small>
        {lang === 0
          ? "هر کاربر در هر ماه چند بار می‌تواند از پرو آنلاین استفاده کند. پیش‌فرض ۵ بار است. اول هر ماه خودکار شارژ می‌شود. اگر صفر بگذارید، پرو آنلاین موقتاً خاموش می‌شود."
          : "How many times each user can use AI try-on per month. Default is 5. It refills automatically at the start of each month. Set 0 to turn AI try-on off."}
      </small>
      <div className="adm-row">
        <label>
          {lang === 0 ? "تعداد توکن ماهانه هر کاربر" : "Monthly tokens per user"}
          <input
            type="number"
            dir="ltr"
            min={0}
            max={200}
            step={1}
            required
            inputMode="numeric"
            value={tryonLimit}
            onChange={(e) => setTryonLimit(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
          />
        </label>
      </div>

      <h3>{lang === 0 ? "اطلاعات پشتیبانی" : "Support contact"}</h3>
      <div className="adm-row three">
        <label>
          {lang === 0 ? "تلفن" : "Phone"}
          <input dir="ltr" maxLength={40} value={support.phone} onChange={(e) => setSupport({ ...support, phone: e.target.value })} placeholder="021-00000000" />
        </label>
        <label>
          {lang === 0 ? "ایمیل" : "Email"}
          <input dir="ltr" maxLength={120} value={support.email} onChange={(e) => setSupport({ ...support, email: e.target.value })} placeholder="care@noir.shop" />
        </label>
        <label>
          {lang === 0 ? "اینستاگرام" : "Instagram"}
          <input dir="ltr" maxLength={80} value={support.instagram} onChange={(e) => setSupport({ ...support, instagram: e.target.value })} placeholder="@noir" />
        </label>
      </div>
      <div className="adm-row">
        <label>
          {lang === 0 ? "تلگرام" : "Telegram"}
          <input dir="ltr" maxLength={80} value={support.telegram} onChange={(e) => setSupport({ ...support, telegram: e.target.value })} placeholder="@noir_support" />
        </label>
        <label>
          {lang === 0 ? "ساعات پاسخ‌گویی" : "Support hours"}
          <input maxLength={80} value={support.hours} onChange={(e) => setSupport({ ...support, hours: e.target.value })} placeholder="هر روز ۹ تا ۲۱" />
        </label>
      </div>

      <h3>{lang === 0 ? "توضیح ارسال و مرجوعی" : "Shipping & returns note"}</h3>
      <div className="adm-row">
        <label>
          {lang === 0 ? "فارسی" : "Persian"}
          <textarea rows={2} maxLength={300} value={shipping.fa} onChange={(e) => setShipping({ ...shipping, fa: e.target.value })} />
        </label>
        <label>
          {lang === 0 ? "انگلیسی" : "English"}
          <textarea rows={2} maxLength={300} dir="ltr" value={shipping.en} onChange={(e) => setShipping({ ...shipping, en: e.target.value })} />
        </label>
      </div>

      <div className="adm-form-actions">
        <button className="buy" disabled={busy}>
          {busy ? (lang === 0 ? "در حال ذخیره…" : "Saving…") : lang === 0 ? "ذخیره تنظیمات" : "Save settings"}
        </button>
      </div>
      <small>{lang === 0 ? `پیش‌نمایش پیام اول: ${pick(promos[0] ? { fa: promos[0].fa, en: promos[0].en } : undefined, lang)}` : ""}</small>
    </form>
  );
}
