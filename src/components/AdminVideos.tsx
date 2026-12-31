"use client";

import { useCallback, useEffect, useState } from "react";
import { useShop } from "./ShopProvider";
import { Icon } from "./Icon";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/format";
import { loadPostersFromServer } from "@/lib/hero-posters";

type VideoItem = {
  key: string;
  source: "product" | "poster";
  ownerId: string;
  ownerName: string;
  url: string;
  size: number;
  mime: string;
  createdAt: string;
};

/** Admin: see every uploaded video (hero posters + products) and delete it. */
export function AdminVideos({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged?: () => void }) {
  const { t, lang, toast } = useShop();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api<{ videos: VideoItem[] }>("/api/admin/videos");
      setVideos(res.videos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("خطا در دریافت ویدیوها", "Could not load videos"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const remove = async (v: VideoItem) => {
    const ok = window.confirm(
      t(
        v.source === "product"
          ? `ویدیوی «${v.ownerName}» حذف شود؟ از محصول و گالری صفحه محصول هم برداشته می‌شود.`
          : `ویدیوی پوستر «${v.ownerName}» حذف شود؟ از هدر صفحه اصلی هم برداشته می‌شود.`,
        `Delete this video from “${v.ownerName}”? It will be removed from the site too.`
      )
    );
    if (!ok) return;
    setBusy(v.key);
    try {
      await api("/api/admin/videos", { method: "DELETE", body: { source: v.source, url: v.url, ownerId: v.ownerId } });
      toast(t("ویدیو حذف شد ✓", "Video deleted ✓"));
      await load();
      if (v.source === "poster") await loadPostersFromServer(true);
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : t("حذف ویدیو ناموفق بود", "Delete failed"));
    } finally {
      setBusy("");
    }
  };

  const sizeText = (bytes: number) =>
    bytes
      ? `${(bytes / (1024 * 1024)).toLocaleString(lang === 0 ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} ${lang === 0 ? "مگابایت" : "MB"}`
      : "—";
  const posterCount = videos.filter((v) => v.source === "poster").length;
  const productCount = videos.length - posterCount;

  return (
    <>
      <div className="av-scrim" onClick={onClose} aria-hidden="true" />
      <div className="av" role="dialog" aria-modal="true" aria-label={t("ویدیوهای آپلودشده", "Uploaded videos")} dir={t("rtl", "ltr") as "rtl" | "ltr"}>
        <div className="av-head">
          <div>
            <small>MEDIA LIBRARY</small>
            <h2>{t("ویدیوهای آپلودشده", "Uploaded videos")}</h2>
            <p>{t(`${posterCount.toLocaleString("fa-IR")} ویدیوی پوستر هیرو · ${productCount.toLocaleString("fa-IR")} ویدیوی محصول`, `${posterCount} hero poster videos · ${productCount} product videos`)}</p>
          </div>
          <button type="button" className="av-close" onClick={onClose} aria-label={t("بستن", "Close")}>
            <Icon n="close" />
          </button>
        </div>

        <div className="av-body">
          {loading && (
            <p className="av-state">
              <span className="spinner" /> {t("در حال خواندن ویدیوها…", "Loading videos…")}
            </p>
          )}
          {!loading && error && (
            <p className="av-err" role="alert">
              {error}{" "}
              <button type="button" onClick={() => void load()}>
                {t("تلاش دوباره", "Try again")}
              </button>
            </p>
          )}
          {!loading && !error && !videos.length && (
            <div className="av-empty">
              <span aria-hidden="true">🎬</span>
              <b>{t("هنوز ویدیویی آپلود نشده", "No videos uploaded yet")}</b>
              <small>{t("از پوسترساز هیرو یا فرم محصول، ویدیو آپلود کنید تا اینجا نمایش داده شود.", "Upload a video from the hero poster builder or a product form and it will show here.")}</small>
            </div>
          )}
          {!loading &&
            !error &&
            videos.map((v) => (
              <article className="av-card" key={v.key}>
                <div className="av-preview">
                  <video src={v.url} controls muted playsInline preload="metadata" />
                </div>
                <div className="av-meta">
                  <span className="av-badge" data-source={v.source}>
                    {v.source === "poster" ? t("پوستر هیرو", "Hero poster") : t("محصول", "Product")}
                  </span>
                  <b>{v.ownerName}</b>
                  <small>
                    {sizeText(v.size)}
                    {v.createdAt ? ` · ${formatDate(v.createdAt, lang)}` : ""}
                  </small>
                  <div className="av-actions">
                    <a href={v.url} target="_blank" rel="noreferrer">
                      {t("باز کردن فایل", "Open file")}
                    </a>
                    <button type="button" className="av-del" disabled={busy === v.key} onClick={() => void remove(v)}>
                      <Icon n="trash" />
                      {busy === v.key ? t("در حال حذف…", "Deleting…") : t("حذف ویدیو", "Delete video")}
                    </button>
                  </div>
                </div>
              </article>
            ))}
        </div>
      </div>
    </>
  );
}
