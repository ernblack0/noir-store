import { useCallback, useEffect, useSyncExternalStore } from "react";

export type PosterDir = "rtl" | "ltr" | "auto";
export type PosterMedia = "image" | "video";

/** Structured poster record — the same shape a backend endpoint would store and return. */
export interface HeroPoster {
  id: string;
  mediaType: PosterMedia;
  /** full-quality image or video URL (CDN/https, /api/media/…, or a blob: URL for an unsaved local preview) */
  mediaUrl: string;
  /** optional responsive candidates, e.g. "/img/a-800.webp 800w, /img/a-1600.webp 1600w" */
  srcSet?: string;
  /** lightweight image shown for inactive slides and as the video poster */
  posterThumbnail: string;
  slogan: string;
  headline: string;
  subcopy: string;
  ctaLabel: string;
  ctaHref: string;
  dir: PosterDir;
  linkedProductId?: string;
  active: boolean;
}

export const MAX_POSTERS = 5;
export const POSTERS_KEY = "noir.heroPosters.v1";
export const DATA_SAVER_KEY = "noir.dataSaver.v1";
export const MAX_IMAGE_MB = 6;
export const MAX_VIDEO_MB = 14;
export const MIN_RATIO = 1.3;
export const MAX_RATIO = 2.4;
export const MIN_WIDTH = 1000;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"];

export const newPosterId = () => `poster-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function blankPoster(): HeroPoster {
  return { id: newPosterId(), mediaType: "image", mediaUrl: "", posterThumbnail: "", slogan: "", headline: "", subcopy: "", ctaLabel: "مشاهده کالکشن", ctaHref: "#shop", dir: "auto", active: true };
}

/** Typographic campaign posters used until the admin uploads real media. */
export const DEFAULT_POSTERS: HeroPoster[] = [
  { id: "poster-default-1", mediaType: "image", mediaUrl: "", posterThumbnail: "", slogan: "جنس خوب. دوخت دقیق. ماندگار.", headline: "کالکشن مردانه NOIR", subcopy: "چرم، پشم و دوخت‌های ساده که هر سال بهتر می‌شوند.", ctaLabel: "مشاهده کالکشن", ctaHref: "#shop", dir: "rtl", active: true },
  { id: "poster-default-2", mediaType: "image", mediaUrl: "", posterThumbnail: "", slogan: "Less, better, lasting.", headline: "NEW SEASON 2026", subcopy: "Tailored streetwear in espresso, bronze and warm gold.", ctaLabel: "Explore the edit", ctaHref: "#noir-editorial-collections", dir: "ltr", active: true },
  { id: "poster-default-3", mediaType: "image", mediaUrl: "", posterThumbnail: "", slogan: "کمتر، بهتر، ماندگارتر.", headline: "منتخب NOIR ATELIER", subcopy: "قطعه‌هایی که ارزش دوباره پوشیدن دارند.", ctaLabel: "همه‌ی محصولات", ctaHref: "#best", dir: "rtl", active: true },
];

export function validatePoster(p: HeroPoster): string[] {
  const errors: string[] = [];
  if (!p.headline.trim() && !p.slogan.trim()) errors.push("حداقل یکی از «تیتر» یا «شعار» را بنویسید.");
  if (p.mediaUrl && !/^(https:\/\/|\/|blob:)/.test(p.mediaUrl)) errors.push("آدرس رسانه باید https، مسیر داخلی یا پیش‌نمایش محلی باشد.");
  if (p.ctaHref && !/^(https:\/\/|\/|#|mailto:|tel:)/.test(p.ctaHref)) errors.push("لینک دکمه معتبر نیست.");
  if (p.ctaHref && !p.ctaLabel.trim()) errors.push("برای لینک، متن دکمه هم لازم است.");
  if (p.mediaType === "video" && p.mediaUrl && !p.posterThumbnail) errors.push("برای ویدیو یک تصویر بندانگشتی (poster) لازم است.");
  return errors;
}

export interface MediaCheck {
  ok: boolean;
  error?: string;
  width?: number;
  height?: number;
  warning?: string;
}

/** Validates type, size and aspect ratio of a local file and reports its pixel size. */
export function inspectMedia(file: File): Promise<MediaCheck> {
  const isImage = IMAGE_TYPES.includes(file.type);
  const isVideo = VIDEO_TYPES.includes(file.type);
  if (!isImage && !isVideo) return Promise.resolve({ ok: false, error: "فرمت مجاز: JPG، PNG، WebP، AVIF برای عکس و MP4، WebM یا MOV برای ویدیو." });
  const limit = (isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB) * 1024 * 1024;
  if (file.size > limit) return Promise.resolve({ ok: false, error: `حجم فایل بیش از ${isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB} مگابایت است.` });
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const done = (r: MediaCheck) => {
      URL.revokeObjectURL(url);
      resolve(r);
    };
    const judge = (w: number, h: number): MediaCheck => {
      const ratio = w / h;
      if (ratio < MIN_RATIO || ratio > MAX_RATIO) return { ok: false, error: `نسبت تصویر ${ratio.toFixed(2)} است؛ نسبت مناسب بین ${MIN_RATIO} تا ${MAX_RATIO} (مثلاً ۱۶:۹) است.`, width: w, height: h };
      if (w < MIN_WIDTH) return { ok: false, error: `عرض ${w}px کم است؛ حداقل ${MIN_WIDTH}px لازم است تا تصویر شفاف بماند.`, width: w, height: h };
      return { ok: true, width: w, height: h, warning: w < 1600 ? "برای نمایشگرهای بزرگ، عرض ۱۶۰۰px یا بیشتر پیشنهاد می‌شود." : undefined };
    };
    if (isImage) {
      const img = new Image();
      img.onload = () => done(judge(img.naturalWidth, img.naturalHeight));
      img.onerror = () => done({ ok: false, error: "تصویر خوانده نشد." });
      img.src = url;
    } else {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => done(judge(v.videoWidth, v.videoHeight));
      v.onerror = () => done({ ok: false, error: "ویدیو خوانده نشد." });
      v.src = url;
    }
  });
}

/** Grabs the first visible frame of a video as a JPEG thumbnail (data URL). */
export function videoThumbnail(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadeddata = () => {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      const w = Math.min(960, v.videoWidth);
      c.width = w;
      c.height = Math.round((w * v.videoHeight) / v.videoWidth);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    v.src = url;
  });
}

/* ---------------- storage: one tiny external store shared by the hero and the builder ---------------- */
const listeners = new Set<() => void>();
let snapshot: HeroPoster[] | null = null;
let raw = "";

function read(): HeroPoster[] {
  try {
    const s = localStorage.getItem(POSTERS_KEY);
    if (s === raw && snapshot) return snapshot;
    raw = s ?? "";
    if (!s) return (snapshot = DEFAULT_POSTERS);
    const parsed = JSON.parse(s);
    if (!Array.isArray(parsed)) return (snapshot = DEFAULT_POSTERS);
    const clean = parsed
      .filter((p): p is HeroPoster => p && typeof p.id === "string")
      .slice(0, MAX_POSTERS)
      .map((p) => ({ ...blankPoster(), ...p, mediaUrl: String(p.mediaUrl || "").startsWith("blob:") ? "" : String(p.mediaUrl || "") }));
    return (snapshot = clean);
  } catch {
    return (snapshot = DEFAULT_POSTERS);
  }
}

export function savePosters(list: HeroPoster[]) {
  // blob: URLs only live for this tab, so they are never written to storage
  const storable = list.slice(0, MAX_POSTERS).map((p) => ({ ...p, mediaUrl: p.mediaUrl.startsWith("blob:") ? "" : p.mediaUrl }));
  try {
    localStorage.setItem(POSTERS_KEY, JSON.stringify(storable));
  } catch {
    /* quota or private mode: keep working in memory */
  }
  raw = "";
  snapshot = list.slice(0, MAX_POSTERS);
  listeners.forEach((l) => l());
}

export function resetPosters() {
  try {
    localStorage.removeItem(POSTERS_KEY);
  } catch {
    /* ignore */
  }
  raw = "";
  snapshot = DEFAULT_POSTERS;
  listeners.forEach((l) => l());
  void fetch("/api/admin/posters", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ posters: [] }) }).catch(() => {});
}

/** Save posters to the server (MongoDB) so every visitor sees the same hero. */
export async function syncPosters(list: HeroPoster[]): Promise<void> {
  const res = await fetch("/api/admin/posters", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ posters: list.slice(0, MAX_POSTERS) }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "ذخیره پوسترها روی سرور ناموفق بود.");
}

let serverLoaded = false;
/** Pull the saved hero posters once from the server and refresh the local store. */
export async function loadPostersFromServer(force = false): Promise<void> {
  if (serverLoaded && !force) return;
  serverLoaded = true;
  try {
    const res = await fetch("/api/posters", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    const list = (json?.data?.posters ?? json?.posters) as unknown;
    if (!Array.isArray(list)) return;
    if (!list.length) {
      // No saved posters on the server: fall back to the built-in typographic posters.
      try {
        localStorage.removeItem(POSTERS_KEY);
      } catch {
        /* ignore */
      }
      raw = "";
      snapshot = DEFAULT_POSTERS;
      listeners.forEach((l) => l());
      return;
    }
    const clean = (list as HeroPoster[])
      .filter((p) => p && typeof p.id === "string")
      .slice(0, MAX_POSTERS)
      .map((p) => ({ ...blankPoster(), ...p }));
    try {
      localStorage.setItem(POSTERS_KEY, JSON.stringify(clean));
    } catch {
      /* ignore quota */
    }
    raw = "";
    snapshot = clean;
    listeners.forEach((l) => l());
  } catch {
    /* offline: keep local copy */
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === POSTERS_KEY) {
      raw = "\u0000";
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useHeroPosters(): [HeroPoster[], (next: HeroPoster[]) => void] {
  const list = useSyncExternalStore(subscribe, read, () => DEFAULT_POSTERS);
  const set = useCallback((next: HeroPoster[]) => savePosters(next), []);
  useEffect(() => {
    void loadPostersFromServer();
  }, []);
  return [list, set];
}

/** Data Saver preference (videos stay as thumbnails, no auto-advance). */
export function readDataSaver(): boolean {
  try {
    return localStorage.getItem(DATA_SAVER_KEY) === "1";
  } catch {
    return false;
  }
}
export function writeDataSaver(on: boolean) {
  try {
    localStorage.setItem(DATA_SAVER_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}
