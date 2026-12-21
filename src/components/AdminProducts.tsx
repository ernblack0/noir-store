"use client";

import { useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { compressImage } from "@/lib/image";
import { pick, toman } from "@/lib/format";
import { COLORS, MAX_PRODUCT_IMAGES, SIZES } from "@/lib/constants";
import type { CategoryDTO, ProductDTO } from "@/lib/types";
import { Icon } from "./Icon";

type InventoryDraft = Record<string, Record<string, string>>;

interface FormState {
  id: string | null;
  kind: string;
  fa: string;
  en: string;
  brand: string;
  price: string;
  color: string;
  colors: string[];
  infoFa: string;
  infoEn: string;
  images: string[];
  inventory: InventoryDraft;
}

function emptyForm(kind: string): FormState {
  const colors = COLORS.map((c) => c.id);
  const inventory: InventoryDraft = {};
  for (const c of colors) inventory[c] = { M: "8", L: "8", XL: "3" };
  return {
    id: null,
    kind,
    fa: "",
    en: "",
    brand: "NOIR",
    price: "",
    color: "sand",
    colors,
    infoFa: "",
    infoEn: "",
    images: [],
    inventory,
  };
}

function formFromProduct(p: ProductDTO): FormState {
  const inventory: InventoryDraft = {};
  for (const c of COLORS) {
    inventory[c.id] = {};
    for (const s of SIZES) inventory[c.id][s] = String(p.stock[c.id]?.[s] ?? 0);
  }
  return {
    id: p.id,
    kind: p.kind,
    fa: p.name.fa,
    en: p.name.en,
    brand: p.brand,
    price: String(p.price),
    color: p.color,
    colors: p.colors.length ? p.colors : COLORS.map((c) => c.id),
    infoFa: p.info.fa,
    infoEn: p.info.en,
    images: [...p.images],
    inventory,
  };
}

export function AdminProducts({
  products,
  categories,
  lang,
  onChanged,
  notify,
}: {
  products: ProductDTO[];
  categories: CategoryDTO[];
  lang: 0 | 1;
  onChanged: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [form, setForm] = useState<FormState | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => `${p.name.fa} ${p.name.en} ${p.brand}`.toLowerCase().includes(q));
  }, [products, search]);

  const totalStock = (p: ProductDTO) =>
    p.colors.reduce((sum, c) => sum + SIZES.reduce((s2, s) => s2 + (p.stock[c]?.[s] ?? 0), 0), 0);

  const startEdit = (p: ProductDTO) => {
    setError("");
    setForm(formFromProduct(p));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startNew = () => {
    setError("");
    setForm(emptyForm(categories[0]?.key || "tee"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || !form) return;
    setError("");
    setUploading(true);
    try {
      const remaining = MAX_PRODUCT_IMAGES - form.images.length;
      const list = Array.from(files).slice(0, Math.max(0, remaining));
      if (!list.length) {
        setError(`حداکثر ${MAX_PRODUCT_IMAGES} عکس برای هر محصول مجاز است.`);
        return;
      }
      const uploaded: string[] = [];
      for (const file of list) {
        const blob = await compressImage(file);
        const fd = new FormData();
        fd.append("file", new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }));
        const res = await fetch("/api/admin/media", { method: "POST", body: fd, credentials: "same-origin" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "آپلود عکس ناموفق بود.");
        uploaded.push(data.url);
      }
      setForm((prev) => (prev ? { ...prev, images: [...prev.images, ...uploaded] } : prev));
      notify(lang === 0 ? "عکس‌ها آپلود شد." : "Images uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در آپلود عکس");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleColor = (id: string) => {
    setForm((prev) => {
      if (!prev) return prev;
      const has = prev.colors.includes(id);
      if (has && prev.colors.length === 1) return prev;
      const colors = has ? prev.colors.filter((c) => c !== id) : [...prev.colors, id];
      const color = colors.includes(prev.color) ? prev.color : colors[0];
      return { ...prev, colors, color };
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError("");
    try {
      const inventory: Record<string, Record<string, number>> = {};
      for (const c of form.colors) {
        inventory[c] = {};
        for (const s of SIZES) inventory[c][s] = Math.max(0, Math.trunc(Number(form.inventory[c]?.[s]) || 0));
      }
      const payload = {
        kind: form.kind,
        name: { fa: form.fa.trim(), en: form.en.trim() },
        info: { fa: form.infoFa.trim(), en: form.infoEn.trim() },
        brand: form.brand.trim() || "NOIR",
        price: Number(form.price),
        color: form.color,
        colors: form.colors,
        images: form.images,
        inventory,
      };
      if (form.id) {
        await api(`/api/admin/products/${form.id}`, { method: "PUT", body: payload });
        notify(lang === 0 ? "محصول ذخیره شد ✓" : "Product saved ✓");
      } else {
        await api("/api/admin/products", { method: "POST", body: payload });
        notify(lang === 0 ? "محصول جدید اضافه شد ✓" : "New product added ✓");
      }
      setForm(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره محصول");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: ProductDTO) => {
    if (!window.confirm(lang === 0 ? `محصول «${p.name.fa}» حذف شود؟ این کار قابل بازگشت نیست.` : `Delete “${p.name.en}”? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/products/${p.id}`, { method: "DELETE" });
      notify(lang === 0 ? "محصول حذف شد." : "Product deleted.");
      await onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا در حذف محصول");
    }
  };

  /* ------------------------- PRODUCT FORM ------------------------- */
  if (form) {
    return (
      <form className="box adm-form" onSubmit={save}>
        <div className="adm-form-head">
          <h3>{form.id ? (lang === 0 ? "ویرایش محصول" : "Edit product") : lang === 0 ? "محصول جدید" : "New product"}</h3>
          <button type="button" onClick={() => setForm(null)}>
            <Icon n="close" />
            {lang === 0 ? "بستن" : "Close"}
          </button>
        </div>

        <h4>{lang === 0 ? "عکس‌های محصول" : "Product photos"}</h4>
        <div className="adm-uploads">
          {form.images.map((src, i) => (
            <div className={`adm-upload-item ${i === 0 ? "is-cover" : ""}`} key={src}>
              <img src={src} alt="" />
              {i === 0 && <span className="adm-cover-tag">{lang === 0 ? "عکس اصلی" : "Cover"}</span>}
              <div>
                {i > 0 && (
                  <button type="button" aria-label="make cover" onClick={() => setForm({ ...form, images: [src, ...form.images.filter((x) => x !== src)] })}>
                    ★
                  </button>
                )}
                <button type="button" aria-label="delete image" onClick={() => setForm({ ...form, images: form.images.filter((x) => x !== src) })}>
                  <Icon n="trash" />
                </button>
              </div>
            </div>
          ))}
          {form.images.length < MAX_PRODUCT_IMAGES && (
            <label className="upload adm-upload-add">
              {uploading ? <span className="spinner" /> : <Icon n="plus" />}
              <span>
                {uploading
                  ? lang === 0
                    ? "در حال آپلود…"
                    : "Uploading…"
                  : lang === 0
                    ? "افزودن عکس"
                    : "Add photo"}
              </span>
              <small>{lang === 0 ? "JPG / PNG / WebP — خودکار بهینه می‌شود" : "JPG / PNG / WebP — optimized automatically"}</small>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple disabled={uploading} onChange={(e) => handleFiles(e.target.files)} />
            </label>
          )}
        </div>
        <small>{lang === 0 ? "عکس اول به‌عنوان عکس اصلی کارت محصول نمایش داده می‌شود. با ★ هر عکسی را اصلی کنید." : "The first photo is the cover. Press ★ to make another photo the cover."}</small>

        <div className="adm-row">
          <label>
            {lang === 0 ? "نام فارسی" : "Persian name"}
            <input required maxLength={140} value={form.fa} onChange={(e) => setForm({ ...form, fa: e.target.value })} placeholder="مثلاً بامبر چرم" />
          </label>
          <label>
            {lang === 0 ? "نام انگلیسی" : "English name"}
            <input required maxLength={140} value={form.en} onChange={(e) => setForm({ ...form, en: e.target.value })} dir="ltr" placeholder="Leather Bomber" />
          </label>
        </div>

        <div className="adm-row three">
          <label>
            {lang === 0 ? "دسته‌بندی" : "Category"}
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {pick(c.name, lang)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {lang === 0 ? "برند" : "Brand"}
            <input required maxLength={60} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
          </label>
          <label>
            {lang === 0 ? "قیمت (تومان)" : "Price (Toman)"}
            <input
              required
              dir="ltr"
              type="number"
              min={1000}
              step={1000}
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              placeholder="3900000"
            />
          </label>
        </div>

        <div className="adm-row">
          <label>
            {lang === 0 ? "توضیح فارسی" : "Persian details"}
            <textarea rows={2} maxLength={600} value={form.infoFa} onChange={(e) => setForm({ ...form, infoFa: e.target.value })} placeholder="جنس، دوخت، فیت" />
          </label>
          <label>
            {lang === 0 ? "توضیح انگلیسی" : "English details"}
            <textarea rows={2} maxLength={600} value={form.infoEn} onChange={(e) => setForm({ ...form, infoEn: e.target.value })} dir="ltr" placeholder="Fabric, fit, details" />
          </label>
        </div>

        <h4>{lang === 0 ? "رنگ‌ها و موجودی" : "Colors & stock"}</h4>
        <div className="adm-colors">
          {COLORS.map((c) => {
            const active = form.colors.includes(c.id);
            return (
              <div className={`adm-color ${active ? "is-active" : ""}`} key={c.id}>
                <label className="adm-color-toggle">
                  <input type="checkbox" checked={active} onChange={() => toggleColor(c.id)} />
                  <i style={{ background: c.hex }} />
                  <b>{pick(c.name, lang)}</b>
                </label>
                <label className="adm-color-main" title={lang === 0 ? "رنگ اصلی" : "Main color"}>
                  <input type="radio" name="mainColor" checked={form.color === c.id} disabled={!active} onChange={() => setForm({ ...form, color: c.id })} />
                  {lang === 0 ? "اصلی" : "Main"}
                </label>
                {active && (
                  <div className="adm-stock-row">
                    {SIZES.map((s) => (
                      <label key={s}>
                        {s}
                        <input
                          type="number"
                          min={0}
                          max={9999}
                          dir="ltr"
                          value={form.inventory[c.id]?.[s] ?? "0"}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              inventory: {
                                ...form.inventory,
                                [c.id]: { ...(form.inventory[c.id] || {}), [s]: e.target.value },
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="adm-form-actions">
          <button className="buy" disabled={busy || uploading}>
            {busy ? (lang === 0 ? "در حال ذخیره…" : "Saving…") : lang === 0 ? "ذخیره محصول" : "Save product"}
          </button>
          <button type="button" onClick={() => setForm(null)}>
            {lang === 0 ? "انصراف" : "Cancel"}
          </button>
        </div>
      </form>
    );
  }

  /* ------------------------- PRODUCT LIST ------------------------- */
  return (
    <>
      <div className="bar">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={lang === 0 ? "جستجوی محصول…" : "Search products…"} aria-label={lang === 0 ? "جستجوی محصول" : "Search products"} />
        <button className="buy" onClick={startNew}>
          <Icon n="plus" />
          {lang === 0 ? "محصول جدید" : "New product"}
        </button>
      </div>

      {!filtered.length && (
        <div className="box adm-empty">
          <Icon n="box" />
          <b>{lang === 0 ? "هنوز محصولی ثبت نشده" : "No products yet"}</b>
          <small>{lang === 0 ? "اولین محصول را با عکس، رنگ و موجودی اضافه کنید." : "Add your first product with photos, colors and stock."}</small>
          <button className="buy" onClick={startNew}>
            {lang === 0 ? "افزودن محصول" : "Add product"}
          </button>
        </div>
      )}

      <div className="adm-product-list">
        {filtered.map((p) => {
          const stockSum = totalStock(p);
          return (
            <article className="box item adm-product" key={p.id}>
              {p.image ? <img src={p.image} alt="" /> : <span className="media-fallback small" aria-hidden="true">NOIR</span>}
              <span>
                <b>{pick(p.name, lang)}</b>
                <small>
                  {pick(categories.find((c) => c.key === p.kind)?.name, lang) || p.kind} · {p.brand} · {toman(p.price, lang)}
                </small>
                <small className={stockSum === 0 ? "warn" : ""}>
                  {lang === 0 ? "موجودی کل:" : "Total stock:"} {stockSum} · {p.colors.length} {lang === 0 ? "رنگ" : "colors"} · {p.images.length} {lang === 0 ? "عکس" : "photos"}
                </small>
              </span>
              <button onClick={() => startEdit(p)} aria-label={lang === 0 ? "ویرایش" : "Edit"}>
                <Icon n="edit" />
                {lang === 0 ? "ویرایش" : "Edit"}
              </button>
              <button className="adm-danger" onClick={() => remove(p)} aria-label={lang === 0 ? "حذف" : "Delete"}>
                <Icon n="trash" />
              </button>
            </article>
          );
        })}
      </div>
    </>
  );
}
