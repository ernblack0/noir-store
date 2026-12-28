"use client";

import { PHOTO_SLOTS } from "@/lib/constants";
import { SmartPrice } from "./SmartPrice";
import { useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { compressImage } from "@/lib/image";
import { pick, toman } from "@/lib/format";
import { COLORS, colorDef, MAX_PRODUCT_IMAGES, SIZES } from "@/lib/constants";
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
  sku: string;
  oldPrice: string;
  reorder: string;
  featured: boolean;
  qty: string;
}

const newSku = () => `NR-${Date.now().toString(36).slice(-5).toUpperCase()}`;
const PALETTE = "0f172a 334155 64748b 94a3b8 cbd5e1 ffffff ef4444 f97316 f59e0b eab308 84cc16 22c55e 10b981 14b8a6 06b6d4 0ea5e9 3b82f6 6366f1 8b5cf6 a855f7 d946ef ec4899 f43f5e 7c2d12".split(" ").map((x) => `#${x}`);
const DEFAULT_COLOR = "#477ef4";

function emptyForm(kind: string): FormState {
  return { id: null, kind, fa: "", en: "", brand: "NOIR", price: "", color: "", colors: [], infoFa: "", infoEn: "", images: [], inventory: {}, sku: newSku(), oldPrice: "", reorder: "5", featured: false, qty: "1" };
}

function formFromProduct(p: ProductDTO): FormState {
  const inventory: InventoryDraft = {};
  for (const c of [...new Set([...COLORS.map((x) => x.id), ...p.colors])].map(colorDef)) {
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
    sku: p.sku || newSku(),
    oldPrice: p.oldPrice ? String(p.oldPrice) : "",
    reorder: String(p.reorder ?? 5),
    featured: !!p.featured,
    qty: "1",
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
  const [custom, setCustom] = useState(DEFAULT_COLOR);
  const [cname, setCname] = useState("");
  const [url, setUrl] = useState("");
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
      const colorKey = cname.trim() ? `${custom}~${cname.trim().replace(/[~\/|.$]/g, " ")}` : custom;
      const colors = form.colors.length ? form.colors : custom !== DEFAULT_COLOR || cname.trim() ? [colorKey] : ["sand"];
      for (const c of colors) {
        inventory[c] = {};
        for (const s of SIZES) inventory[c][s] = Math.max(0, Math.trunc(Number(form.inventory[c]?.[s] ?? form.qty) || 0));
      }
      const payload = {
        kind: form.kind,
        name: { fa: form.fa.trim(), en: form.en.trim() || form.fa.trim() },
        info: { fa: form.infoFa.trim(), en: form.infoEn.trim() },
        brand: form.brand.trim() || "NOIR",
        price: Number(form.price),
        color: colors.includes(form.color) ? form.color : colors[0],
        colors,
        sku: form.sku.trim(),
        oldPrice: Number(form.oldPrice) || 0,
        reorder: Number(form.reorder) || 0,
        featured: form.featured,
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
    const set = (patch: Partial<FormState>) => setForm({ ...form, ...patch });
    const t = (fa: string, en: string) => (lang === 0 ? fa : en);
    const field = (key: "fa" | "en" | "sku" | "brand" | "price" | "oldPrice" | "qty" | "reorder", label: string, placeholder = "", required = false, type = "text") => (
      <label>
        <span>{label} {required && <em>*</em>}</span>
        <input type={type} min={type === "number" ? 0 : undefined} required={required} value={form[key]} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} />
      </label>
    );
    const addUrl = () => {
      const v = url.trim();
      if (!/^(https:\/\/|\/img\/)/.test(v) || form.images.length >= MAX_PRODUCT_IMAGES || form.images.includes(v)) return;
      set({ images: [...form.images, v] });
      setUrl("");
    };
    const current = cname.trim() ? `${custom}~${cname.trim().replace(/[~\/|.$]/g, " ")}` : custom;
    return (
      <form className="np" onSubmit={save}>
        <div className="np-head">
          <div>
            <small>INVENTORY / NEW PRODUCT</small>
            <h2>{form.id ? t("ویرایش محصول", "Edit product") : t("افزودن محصول جدید", "Add new product")}</h2>
            <p>{t("کالا مستقیم در دیتابیس ثبت می‌شود و هم در فروشگاه و هم در انبار نمایش داده می‌شود.", "Saved to the database and shown in the shop and inventory.")}</p>
          </div>
          <button type="button" onClick={() => setForm(null)}>{t("بازگشت به انبار", "Back to inventory")} <Icon n="arrow" /></button>
        </div>
        <div className="np-main">
          <section>
            <h3>{t("اطلاعات پایه محصول", "Basic information")}</h3>
            <div className="np-grid">
              <div className="wide">{field("fa", t("نام محصول", "Product name"), t("مثلاً هودی اورسایز", "Oversize hoodie"), true)}</div>
              {field("sku", t("کد کالا / SKU", "SKU"), "NR-3012", true)}
              {field("brand", t("برند", "Brand"), "NOIR")}
              <label>
                <span>{t("دسته‌بندی", "Category")}</span>
                <select value={form.kind} onChange={(e) => set({ kind: e.target.value })}>
                  {categories.map((c) => <option key={c.key} value={c.key}>{pick(c.name, lang)}</option>)}
                </select>
              </label>
              {field("price", t("قیمت فروش (تومان)", "Price (Toman)"), "3900000", true, "number")}
              {field("oldPrice", t("قیمت قبل از تخفیف (اختیاری)", "Price before discount"), t("برای نمایش درصد تخفیف", "Optional"), false, "number")}
              {field("qty", t("موجودی هر سایز", "Stock per size"), "1", false, "number")}
              {field("reorder", t("نقطه سفارش مجدد", "Reorder point"), "5", false, "number")}
              {field("en", t("نام انگلیسی (اختیاری)", "English name"), "Oversize Hoodie")}
            </div>
            <h4>{t("تصاویر محصول", "Product images")} <small>({form.images.length} / {MAX_PRODUCT_IMAGES})</small></h4>
            <p>ترتیب آپلود: ۱) جلو (ویترین، کارت و پرو آنلاین) ۲) پشت ۳) پهلو ۴ به بعد) جزئیات. با ★ هر عکس را کاور کنید.</p>
            <div className="np-images">
              {form.images.map((src, i) => (
                <figure key={src}>
                  <img src={src} alt="" />
                  <figcaption>{i + 1} · {PHOTO_SLOTS[Math.min(i, 3)]}</figcaption>
                  <button type="button" aria-label="cover" aria-pressed={i === 0} onClick={() => set({ images: [src, ...form.images.filter((x) => x !== src)] })}>★</button>
                  <button type="button" aria-label="delete" onClick={() => set({ images: form.images.filter((x) => x !== src) })}><Icon n="trash" /></button>
                </figure>
              ))}
              {form.images.length < MAX_PRODUCT_IMAGES && (
                <label className="np-add">
                  {uploading ? <span className="spinner" /> : <Icon n="plus" />}
                  {t("افزودن تصویر", "Add image")}
                  <input ref={fileRef} hidden type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={(e) => handleFiles(e.target.files)} />
                </label>
              )}
            </div>
            <div className="np-row">
              <input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://... / img/products/a.jpg" />
              <button type="button" onClick={addUrl}>{t("افزودن آدرس", "Add URL")}</button>
            </div>
            <label className="np-check"><input type="checkbox" checked={form.featured} onChange={(e) => set({ featured: e.target.checked })} />{t("نمایش به‌عنوان پیشنهاد ویژه", "Show as featured")}</label>
            <label><span>{t("توضیحات محصول", "Description")}</span><textarea rows={5} maxLength={600} value={form.infoFa} onChange={(e) => set({ infoFa: e.target.value })} placeholder={t("توضیحات و ویژگی‌های کلیدی...", "Key features...")} /></label>
          </section>
          <SmartPrice name={form.fa} onApply={(p) => set({ price: String(p) })} />
          <section>
            <h3>{t("رنگ محصول", "Product color")}</h3>
            <p>{t("رنگ با پالت یا مقدار RGB انتخاب می‌شود.", "Pick from the palette or set RGB.")}</p>
            <div className="np-color">
              <div>
                <div className="np-swatch" style={{ background: custom }}>PREVIEW</div>
                <b>{cname || t("بدون نام", "Unnamed")}</b>
                <small dir="ltr">{custom.toUpperCase()}</small>
              </div>
              <div>
                <div className="np-row between"><span>🎨 {t("پالت رنگ", "Palette")}</span><input type="color" value={custom} onChange={(e) => setCustom(e.target.value)} /></div>
                <div className="np-palette">
                  {PALETTE.map((hex) => <button type="button" key={hex} aria-label={hex} aria-pressed={hex === custom} style={{ background: hex }} onClick={() => setCustom(hex)} />)}
                </div>
                {["R", "G", "B"].map((n, i) => {
                  const at = 1 + i * 2;
                  const val = parseInt(custom.slice(at, at + 2), 16);
                  const change = (v: string) => setCustom(custom.slice(0, at) + Math.max(0, Math.min(255, Math.trunc(Number(v) || 0))).toString(16).padStart(2, "0") + custom.slice(at + 2));
                  return (
                    <div className="np-rgb" key={n}>
                      <b className={n}>{n}</b>
                      <input type="range" aria-label={n} min={0} max={255} value={val} onChange={(e) => change(e.target.value)} />
                      <input type="number" aria-label={n} min={0} max={255} value={val} onChange={(e) => change(e.target.value)} />
                    </div>
                  );
                })}
                <label><span>{t("نام رنگ", "Color name")}</span><input maxLength={30} value={cname} onChange={(e) => setCname(e.target.value)} placeholder={t("مثلاً آبی اقیانوسی", "Ocean blue")} /></label>
                <div className="np-row between">
                  <button type="button" onClick={() => { setCustom(DEFAULT_COLOR); setCname(""); }}>↺ {t("بازنشانی", "Reset")}</button>
                  <button type="button" className="buy" onClick={() => !form.colors.includes(current) && set({ colors: [...form.colors.filter((c) => c.startsWith("#")), current], color: form.color.startsWith("#") ? form.color : current })}>+ {t("افزودن این رنگ به محصول", "Add this color")}</button>
                </div>
              </div>
            </div>
            <p>فقط رنگ‌هایی که خودتان اضافه کنید به مشتری نشان داده می‌شوند.</p>
            {form.colors.map((id) => (
              <div className="np-stock" key={id}>
                <i style={{ background: colorDef(id).hex }} />
                <b>{pick(colorDef(id).name, lang)}</b>
                {SIZES.map((s) => (
                  <label key={s}>{s}
                    <input type="number" min={0} value={form.inventory[id]?.[s] ?? form.qty} onChange={(e) => set({ inventory: { ...form.inventory, [id]: { ...form.inventory[id], [s]: e.target.value } } })} />
                  </label>
                ))}
                <button type="button" aria-label="remove" onClick={() => set({ colors: form.colors.filter((c) => c !== id) })}><Icon n="trash" /></button>
              </div>
            ))}
          </section>
        </div>
        <div className="np-side">
          <section>
            <h3>{t("پیش‌نمایش", "Preview")}</h3>
            <div className="np-card">
              <div>{form.images[0] ? <img src={form.images[0]} alt="" /> : <Icon n="box" />}<small>NEW ITEM</small></div>
              <em>{pick(categories.find((c) => c.key === form.kind)?.name, lang)}</em>
              <b>{form.fa || t("نام محصول", "Product name")}</b>
              <small>{form.brand}</small>
              <strong>{toman(Number(form.price) || 0, lang)}</strong>
              <i style={{ background: custom }} />
            </div>
          </section>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="buy" disabled={busy || uploading}>{busy ? t("در حال ذخیره…", "Saving…") : t("ثبت محصول در دیتابیس", "Save product")}</button>
          <button type="button" onClick={() => setForm(null)}>{t("انصراف", "Cancel")}</button>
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
                <small className={stockSum <= (p.reorder ?? 5) ? "warn" : ""}>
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
