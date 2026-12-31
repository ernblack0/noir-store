"use client";

import { useEffect, useRef, useState } from "react";
import { useShop } from "./ShopProvider";
import { Icon } from "./Icon";
import { compressImage } from "@/lib/image";
import { compressVideo, formatMB, isVideoFile, videoStill } from "@/lib/video";
import {
  MAX_POSTERS,
  blankPoster,
  resetPosters,
  savePosters,
  syncPosters,
  useHeroPosters,
  validatePoster,
  IMAGE_TYPES,
  VIDEO_TYPES,
  type HeroPoster,
} from "@/lib/hero-posters";

type Note = { error?: string; warning?: string; busy?: boolean; stage?: string; pct?: number };

/** "پوسترساز هیرو": create, edit, reorder, activate and delete up to five hero posters. */
export function PosterBuilder({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, products, toast } = useShop();
  const [stored] = useHeroPosters();
  const [draft, setDraft] = useState<HeroPoster[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const blobs = useRef(new Set<string>());
  const wasOpen = useRef(false);

  // take a fresh copy every time the drawer opens
  useEffect(() => {
    if (open && !wasOpen.current) {
      setDraft(stored.map((p) => ({ ...p })));
      setOpenId(stored[0]?.id ?? null);
      setNotes({});
    }
    wasOpen.current = open;
  }, [open, stored]);

  useEffect(() => {
    const set = blobs.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const patch = (id: string, p: Partial<HeroPoster>) => setDraft((d) => d.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const note = (id: string, v: Note) => setNotes((n) => ({ ...n, [id]: v }));
  const move = (id: string, dir: -1 | 1) =>
    setDraft((d) => {
      const k = d.findIndex((x) => x.id === id);
      const to = k + dir;
      if (k < 0 || to < 0 || to >= d.length) return d;
      const c = [...d];
      [c[k], c[to]] = [c[to], c[k]];
      return c;
    });
  const remove = (id: string) => {
    const p = draft.find((x) => x.id === id);
    if (p?.mediaUrl.startsWith("blob:")) {
      URL.revokeObjectURL(p.mediaUrl);
      blobs.current.delete(p.mediaUrl);
    }
    const next = draft.filter((x) => x.id !== id);
    setDraft(next);
    if (openId === id) setOpenId(next[0]?.id ?? null);
    if (p?.mediaUrl.startsWith("/api/media/")) void fetch(`/api/admin/media/${p.mediaUrl.split("/").pop()}`, { method: "DELETE" }).catch(() => {});
  };

  const onFile = async (poster: HeroPoster, file: File | undefined | null) => {
    if (!file) return;
    const id = poster.id;
    const isVideo = isVideoFile(file) || VIDEO_TYPES.includes(file.type);
    const isImage = IMAGE_TYPES.includes(file.type);
    if (!isVideo && !isImage) return note(id, { error: "فرمت مجاز: عکس JPG/PNG/WebP یا ویدیو MP4/WebM/MOV." });

    try {
      note(id, { busy: true, stage: isVideo ? "فشرده‌سازی ویدیو در مرورگر…" : "فشرده‌سازی عکس…", pct: 0 });

      let upload: Blob;
      let name = file.name.replace(/\.[^.]+$/, "");
      let ext = "jpg";
      let type = "image/jpeg";

      if (isVideo) {
        // Small clips go up as they are; larger ones are re-encoded in the browser first.
        const small = file.size <= 2.2 * 1024 * 1024 && (file.type === "video/mp4" || file.type === "video/webm");
        upload = small
          ? file
          : await compressVideo(file, {
              maxDim: 1600,
              fps: 26,
              bitrate: 1_600_000,
              maxSeconds: 30,
              onProgress: (r) => note(id, { busy: true, stage: `فشرده‌سازی ویدیو… ${Math.round(r * 100)}٪`, pct: r }),
            });
        if (upload.size > 15.5 * 1024 * 1024) throw new Error("حجم ویدیو حتی بعد از فشرده‌سازی زیاد است. ویدیوی کوتاه‌تر (حداکثر ۳۰ ثانیه) انتخاب کنید.");
        type = upload.type.startsWith("video/mp4") ? "video/mp4" : "video/webm";
        ext = type === "video/mp4" ? "mp4" : "webm";
      } else {
        upload = await compressImage(file, 2200, 0.86);
        if (upload.size > 4 * 1024 * 1024) throw new Error("حجم عکس بعد از فشرده‌سازی زیاد است. عکس کوچک‌تری انتخاب کنید.");
      }

      note(id, { busy: true, stage: "بارگذاری روی سرور…", pct: 1 });
      const fd = new FormData();
      fd.append("file", new File([upload], `${name}.${ext}`, { type }));
      const res = await fetch("/api/admin/media", { method: "POST", body: fd, credentials: "same-origin" });
      const json = await res.json().catch(() => ({}));
      const url = json?.data?.url ?? json?.url ?? json?.data;
      if (!res.ok || typeof url !== "string" || !url) throw new Error(json?.error || "بارگذاری فایل ناموفق بود.");

      if (poster.mediaUrl.startsWith("blob:")) {
        URL.revokeObjectURL(poster.mediaUrl);
        blobs.current.delete(poster.mediaUrl);
      }

      if (isVideo) {
        const thumb = await videoStill(upload, 0.4, 960);
        patch(id, { mediaType: "video", mediaUrl: url, posterThumbnail: thumb || poster.posterThumbnail, srcSet: "" });
        const saved = formatMB(upload.size);
        note(id, { warning: `ویدیو آماده شد ✓ حجم نهایی ${saved} — در بالای صفحه اصلی پخش می‌شود.` });
      } else {
        patch(id, { mediaType: "image", mediaUrl: url, posterThumbnail: "", srcSet: "" });
        note(id, {});
      }
    } catch (err) {
      note(id, { error: err instanceof Error ? err.message : "بارگذاری فایل ناموفق بود." });
    }
  };

  const save = async () => {
    const bad = draft.map((p) => ({ p, e: validatePoster(p) })).find((x) => x.e.length);
    if (bad) {
      setOpenId(bad.p.id);
      note(bad.p.id, { error: bad.e[0] });
      return;
    }
    if (!draft.length) {
      toast(t("حداقل یک پوستر بسازید.", "Add at least one poster."));
      return;
    }
    setSaving(true);
    try {
      await syncPosters(draft);
      savePosters(draft);
      toast(t("پوسترها ذخیره و روی سایت اعمال شد ✓", "Posters saved and live ✓"));
      onClose();
    } catch (err) {
      const id = openId ?? draft[0]?.id;
      if (id) note(id, { error: err instanceof Error ? err.message : "ذخیره پوسترها ناموفق بود." });
    } finally {
      setSaving(false);
    }
  };

  const saveReset = async () => {
    if (!window.confirm(t("همه پوسترها به حالت پیش‌فرض برگردند؟", "Reset all posters to the defaults?"))) return;
    try {
      await syncPosters([]);
    } catch {
      /* ignore */
    }
    resetPosters();
    onClose();
  };

  const cur = draft.find((p) => p.id === openId) ?? draft[0];
  const nt = cur ? notes[cur.id] ?? {} : {};
  const k = cur ? draft.indexOf(cur) : -1;

  const exportJson = async () => {
    const text = JSON.stringify(draft.map((p) => ({ ...p, mediaUrl: p.mediaUrl.startsWith("blob:") ? "" : p.mediaUrl })), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      toast(t("JSON کپی شد.", "JSON copied."));
    } catch {
      window.prompt("JSON", text);
    }
  };
  const importJson = () => {
    const text = window.prompt(t("JSON پوسترها را اینجا بچسبانید", "Paste posters JSON"));
    if (!text) return;
    try {
      const data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error();
      const next = data.slice(0, MAX_POSTERS).map((p) => ({ ...blankPoster(), ...p }));
      setDraft(next);
      setOpenId(next[0]?.id ?? null);
    } catch {
      toast(t("JSON معتبر نیست.", "Invalid JSON."));
    }
  };

  return (
    <>
      <div className="pb-scrim" onClick={onClose} aria-hidden="true" />
      <div className="pb" role="dialog" aria-modal="true" aria-label={t("پوسترساز هیرو", "Hero poster builder")} dir={t("rtl", "ltr") as "rtl" | "ltr"}>
        <div className="pb-head">
          <div>
            <small>HERO STUDIO</small>
            <h2>{t("پوسترساز هیرو", "Hero poster builder")}</h2>
          </div>
          <button type="button" className="pb-close" onClick={onClose} aria-label={t("بستن", "Close")}><Icon n="close" /></button>
        </div>

        <div className="pb-scroll">
          {/* poster strip */}
          <div className="pb-strip" role="tablist" aria-label={t("پوسترها", "Posters")}>
            {draft.map((p, i) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={cur?.id === p.id}
                className="pb-ticket"
                data-active={cur?.id === p.id ? "1" : undefined}
                data-off={p.active ? undefined : "1"}
                onClick={() => setOpenId(p.id)}
              >
                <span className="pb-thumb">
                  {p.posterThumbnail || (p.mediaType === "image" && p.mediaUrl) ? <img src={p.posterThumbnail || p.mediaUrl} alt="" /> : <em>{i + 1}</em>}
                  {p.mediaType === "video" && <i className="pb-play" aria-hidden="true">▶</i>}
                </span>
                <b>{p.headline || p.slogan || t("بدون عنوان", "Untitled")}</b>
                <small>{p.active ? t("فعال", "Live") : t("خاموش", "Off")}</small>
              </button>
            ))}
            <button
              type="button"
              className="pb-ticket pb-new"
              disabled={draft.length >= MAX_POSTERS}
              onClick={() => {
                const p = blankPoster();
                setDraft([...draft, p]);
                setOpenId(p.id);
              }}
            >
              <span aria-hidden="true">＋</span>
              <b>{t("پوستر جدید", "New poster")}</b>
              <small>{draft.length} / {MAX_POSTERS}</small>
            </button>
          </div>

          {cur && (
            <div className="pb-editor">
              {/* media dropzone */}
              <div
                className="pb-drop"
                data-over={dragOver ? "1" : undefined}
                data-busy={nt.busy ? "1" : undefined}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void onFile(cur, e.dataTransfer.files?.[0]);
                }}
              >
                {cur.mediaUrl ? (
                  cur.mediaType === "video" ? (
                    <video key={cur.mediaUrl} src={cur.mediaUrl} poster={cur.posterThumbnail || undefined} muted loop playsInline controls />
                  ) : (
                    <img key={cur.mediaUrl} src={cur.mediaUrl} alt="" />
                  )
                ) : (
                  <div className="pb-empty">
                    <span aria-hidden="true">🖼</span>
                    <b>{t("عکس یا ویدیوی این پوستر را اینجا بکشید", "Drop the poster image or video here")}</b>
                    <small>{t("عکس: تا ۲۲۰۰ پیکسل فشرده می‌شود · ویدیو: ۵ تا ۱۰ ثانیه، افقی ۱۶:۹", "Images compress to 2200px · video: 5–10s, landscape 16:9")}</small>
                  </div>
                )}

                {nt.busy && (
                  <div className="pb-progress" role="status">
                    <b>{nt.stage || t("در حال آماده‌سازی…", "Working…")}</b>
                    <span><i style={{ width: `${Math.max(8, Math.round((nt.pct ?? 0) * 100))}%` }} /></span>
                  </div>
                )}

                <div className="pb-drop-actions">
                  <label className="pb-btn primary">
                    <input type="file" accept={IMAGE_TYPES.join(",")} disabled={nt.busy} onChange={(e) => { void onFile(cur, e.target.files?.[0]); e.target.value = ""; }} />
                    {cur.mediaUrl && cur.mediaType === "image" ? t("تغییر عکس", "Change image") : t("انتخاب عکس", "Choose image")}
                  </label>
                  <label className="pb-btn">
                    <input type="file" accept={VIDEO_TYPES.join(",")} disabled={nt.busy} onChange={(e) => { void onFile(cur, e.target.files?.[0]); e.target.value = ""; }} />
                    {cur.mediaUrl && cur.mediaType === "video" ? t("تغییر ویدیو", "Change video") : t("انتخاب ویدیو", "Choose video")}
                  </label>
                  {cur.mediaUrl && (
                    <button type="button" className="pb-btn ghost" disabled={nt.busy} onClick={() => patch(cur.id, { mediaUrl: "", posterThumbnail: "", mediaType: "image", srcSet: "" })}>
                      {t("حذف رسانه", "Remove media")}
                    </button>
                  )}
                </div>
                <p className="pb-video-tip">
                  <b aria-hidden="true">🎬</b>
                  <span>
                    {t(
                      "راهنمای ویدیو: ۵ تا ۱۰ ثانیه کافی است (حداکثر ۳۰ ثانیه؛ بیشتر باشد خودکار بریده می‌شود) · افقی ۱۶:۹ · بدون صدا چون بی‌صدا پخش می‌شود · خودکار در مرورگر فشرده می‌شود و حجم نهایی حدود ۲ تا ۵ مگابایت می‌ماند.",
                      "Video guide: 5–10 seconds is enough (max 30s; longer clips are trimmed) · landscape 16:9 · no audio needed because it plays muted · compressed in your browser, final size about 2–5 MB."
                    )}
                  </span>
                </p>
                {nt.error && <p className="pb-err" role="alert">{nt.error}</p>}
                {nt.warning && !nt.error && <p className="pb-warn">{nt.warning}</p>}
              </div>

              {/* text */}
              <div className="pb-text" dir={cur.dir === "auto" ? undefined : cur.dir}>
                <label><span>{t("تیتر اصلی", "Headline")}</span><input maxLength={80} value={cur.headline} placeholder={t("مثلاً کالکشن زمستان", "e.g. Winter collection")} onChange={(e) => patch(cur.id, { headline: e.target.value })} /></label>
                <label><span>{t("شعار تبلیغاتی", "Slogan")}</span><input maxLength={90} value={cur.slogan} placeholder={t("کمتر، بهتر، ماندگارتر.", "Less, better, lasting.")} onChange={(e) => patch(cur.id, { slogan: e.target.value })} /></label>
                <label><span>{t("توضیح کوتاه", "Subcopy")}</span><textarea rows={2} maxLength={180} value={cur.subcopy} onChange={(e) => patch(cur.id, { subcopy: e.target.value })} /></label>
                <div className="pb-two">
                  <label><span>{t("متن دکمه", "Button label")}</span><input maxLength={30} value={cur.ctaLabel} onChange={(e) => patch(cur.id, { ctaLabel: e.target.value })} /></label>
                  <label><span>{t("لینک دکمه", "Button link")}</span><input dir="ltr" value={cur.ctaHref} placeholder="#shop" onChange={(e) => patch(cur.id, { ctaHref: e.target.value.trim() })} /></label>
                </div>
              </div>

              <div className="pb-grid">
                <label><span>{t("جهت متن", "Text direction")}</span>
                  <select value={cur.dir} onChange={(e) => patch(cur.id, { dir: e.target.value as HeroPoster["dir"] })}>
                    <option value="auto">خودکار / Auto</option>
                    <option value="rtl">فارسی — RTL</option>
                    <option value="ltr">English — LTR</option>
                  </select>
                </label>
                <label><span>{t("محصول مرتبط", "Linked product")}</span>
                  <select value={cur.linkedProductId ?? ""} onChange={(e) => patch(cur.id, { linkedProductId: e.target.value || undefined })}>
                    <option value="">—</option>
                    {products.map((x) => <option key={x.id} value={x.id}>{x.name.fa}</option>)}
                  </select>
                </label>
              </div>

              <div className="pb-controls">
                <label className="pb-on">
                  <input type="checkbox" checked={cur.active} onChange={(e) => patch(cur.id, { active: e.target.checked })} />
                  <span aria-hidden="true" />
                  {cur.active ? t("در سایت نمایش داده می‌شود", "Visible on the site") : t("خاموش است", "Hidden")}
                </label>
                <div className="pb-tools">
                  <button type="button" onClick={() => move(cur.id, -1)} disabled={k <= 0} aria-label={t("بالا", "Move up")}>↑</button>
                  <button type="button" onClick={() => move(cur.id, 1)} disabled={k >= draft.length - 1} aria-label={t("پایین", "Move down")}>↓</button>
                  <button type="button" className="danger" onClick={() => remove(cur.id)} aria-label={t("حذف پوستر", "Delete poster")}><Icon n="trash" /></button>
                </div>
              </div>

              <details className="pb-adv">
                <summary>{t("تنظیمات پیشرفته (آدرس دستی، JSON)", "Advanced (manual URL, JSON)")}</summary>
                <div className="pb-grid">
                  <label><span>{t("آدرس رسانه (https)", "Media URL (https)")}</span>
                    <input dir="ltr" value={cur.mediaUrl.startsWith("blob:") ? "" : cur.mediaUrl} placeholder="https://cdn.example.com/poster.webp" onChange={(e) => patch(cur.id, { mediaUrl: e.target.value.trim() })} />
                  </label>
                  <label><span>{t("نوع رسانه", "Media type")}</span>
                    <select value={cur.mediaType} onChange={(e) => patch(cur.id, { mediaType: e.target.value as HeroPoster["mediaType"] })}>
                      <option value="image">{t("تصویر", "Image")}</option>
                      <option value="video">{t("ویدیو", "Video")}</option>
                    </select>
                  </label>
                  <label><span>{t("تصویر بندانگشتی ویدیو", "Video thumbnail")}</span>
                    <input dir="ltr" value={cur.posterThumbnail.startsWith("data:") ? "(auto)" : cur.posterThumbnail} readOnly={cur.posterThumbnail.startsWith("data:")} placeholder="https://…/thumb.jpg" onChange={(e) => patch(cur.id, { posterThumbnail: e.target.value.trim() })} />
                  </label>
                  <label><span>srcSet</span>
                    <input dir="ltr" value={cur.srcSet ?? ""} placeholder="a-800.webp 800w, a-1600.webp 1600w" onChange={(e) => patch(cur.id, { srcSet: e.target.value })} />
                  </label>
                </div>
                <div className="pb-two">
                  <button type="button" onClick={exportJson}>JSON ⤓</button>
                  <button type="button" onClick={importJson}>JSON ⤒</button>
                </div>
              </details>
            </div>
          )}
        </div>

        <div className="pb-foot">
          <button type="button" className="buy" disabled={saving || !draft.length} onClick={() => void save()}>
            {saving ? t("در حال ذخیره…", "Saving…") : t("ذخیره و اعمال روی سایت", "Save and publish")}
          </button>
          <button type="button" className="pb-reset" onClick={() => void saveReset()}>{t("بازنشانی", "Reset")}</button>
        </div>
      </div>
    </>
  );
}
