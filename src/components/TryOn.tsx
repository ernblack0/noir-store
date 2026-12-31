"use client";
import { useEffect, useRef, useState } from "react";

/** Load an image (same-origin or CORS-enabled) and return its element. */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

/** Resize the user's photo with orientation, white backdrop and high JPEG quality. */
async function preparePerson(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const c = document.createElement("canvas");
    c.width = Math.round((img.naturalWidth || img.width) * k);
    c.height = Math.round((img.naturalHeight || img.height) * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.93);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Turn the product photo into a clean, isolated garment image:
 * remove the flat background (flood-fill from the edges), trim empty space and centre the
 * garment on a plain studio backdrop. This stops the product-photo backdrop and stray parts
 * from bleeding into the try-on result.
 */
async function prepareGarment(url: string): Promise<string | null> {
  try {
    const img = await loadImage(url);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    const k = Math.min(1, 1024 / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k));
    const h = Math.max(1, Math.round(h0 * k));

    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h);
    const p = d.data;

    // Background colour = average of the four corners.
    const corners = [0, w - 1, (h - 1) * w, (h - 1) * w + w - 1];
    const bg = [0, 1, 2].map((ch) => Math.round(corners.reduce((s, i) => s + p[i * 4 + ch], 0) / corners.length));
    const tol = 36;
    const near = (o: number) => Math.abs(p[o] - bg[0]) <= tol && Math.abs(p[o + 1] - bg[1]) <= tol && Math.abs(p[o + 2] - bg[2]) <= tol;

    const seen = new Uint8Array(w * h);
    const stack: number[] = [];
    for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
    while (stack.length) {
      const i = stack.pop()!;
      if (i < 0 || i >= w * h || seen[i]) continue;
      seen[i] = 1;
      const o = i * 4;
      if (p[o + 3] < 16 || !near(o)) continue;
      p[o + 3] = 0;
      stack.push(i - w, i + w, i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1);
    }
    g.putImageData(d, 0, 0);

    let l = w, r = 0, top = h, bot = 0;
    for (let i = 0; i < w * h; i++) {
      if (p[i * 4 + 3] > 24) {
        l = Math.min(l, i % w);
        r = Math.max(r, i % w);
        top = Math.min(top, (i / w) | 0);
        bot = Math.max(bot, (i / w) | 0);
      }
    }
    const bw = r - l + 1;
    const bh = bot - top + 1;
    // If the cut-out failed (garment photo has a busy background), send the plain resized photo.
    if (!(bw > 0 && bh > 0) || bw * bh < w * h * 0.08) {
      const plain = document.createElement("canvas");
      plain.width = w;
      plain.height = h;
      const pg = plain.getContext("2d")!;
      pg.fillStyle = "#f4f0ea";
      pg.fillRect(0, 0, w, h);
      pg.drawImage(img, 0, 0, w, h);
      return plain.toDataURL("image/jpeg", 0.93);
    }

    const out = document.createElement("canvas");
    out.width = 1024;
    out.height = 1024;
    const og = out.getContext("2d")!;
    const grad = og.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, "#fbf8f3");
    grad.addColorStop(1, "#eee8df");
    og.fillStyle = grad;
    og.fillRect(0, 0, 1024, 1024);
    const scale = Math.min(880 / bw, 880 / bh);
    const dw = bw * scale;
    const dh = bh * scale;
    og.imageSmoothingQuality = "high";
    og.drawImage(c, l, top, bw, bh, (1024 - dw) / 2, (1024 - dh) / 2, dw, dh);
    return out.toDataURL("image/jpeg", 0.94);
  } catch {
    return null;
  }
}

type Step = "idle" | "prepare" | "dress" | "finish";

export function TryOn({
  productId,
  color,
  image,
  t,
}: {
  productId: string;
  color: string;
  image?: string;
  t: (fa: string, en: string) => string;
}) {
  const [me, setMe] = useState("");
  const [result, setResult] = useState("");
  const [garment, setGarment] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState("");
  const [compare, setCompare] = useState(false);
  const [cut, setCut] = useState(50);
  const [left, setLeft] = useState<number | null>(null);
  const [limit, setLimit] = useState(5);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/tryon", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const d = j?.data ?? j;
        if (d && typeof d.remaining === "number") {
          setLeft(d.remaining);
          setLimit(d.limit);
        }
      })
      .catch(() => {});
  }, []);

  // Warm the cleaned garment image as soon as the product page opens (same product/colour).
  useEffect(() => {
    let alive = true;
    setGarment(null);
    if (!image) return;
    prepareGarment(image).then((g) => {
      if (alive) setGarment(g);
    });
    return () => {
      alive = false;
    };
  }, [image]);

  const wear = async (photo: string) => {
    setResult("");
    setError("");
    setBusy(true);
    setCompare(false);
    setCut(50);
    setStep("prepare");
    try {
      // Make sure the garment reference is ready before the request starts.
      let clean = garment;
      if (!clean && image) {
        clean = await prepareGarment(image);
        setGarment(clean);
      }
      setStep("dress");
      const timer = setTimeout(() => setStep("finish"), 12000);
      const res = await fetch("/api/tryon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, photo, color, garment: clean || undefined }),
      });
      clearTimeout(timer);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json.data?.image ?? json.image);
      const r = json.data?.remaining ?? json.remaining;
      if (typeof r === "number") setLeft(r);
      setStep("idle");
    } catch (e) {
      setStep("idle");
      setError((e as Error).message || t("خطا در ارتباط.", "Connection error."));
    }
    setBusy(false);
  };

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    setError("");
    try {
      const photo = await preparePerson(f);
      setMe(photo);
      await wear(photo);
    } catch {
      setError(t("این عکس قابل خواندن نیست. یک عکس JPG یا PNG انتخاب کنید.", "This image cannot be read. Choose a JPG or PNG photo."));
    }
  };

  const stepText =
    step === "prepare"
      ? t("آماده‌سازی عکس و لباس…", "Preparing photo and garment…")
      : step === "dress"
        ? t("لباس را روی تن شما می‌نشینیم…", "Dressing the garment on you…")
        : step === "finish"
          ? t("تنظیم نور، چین‌ها و جزئیات نهایی…", "Matching light, folds and final details…")
          : "";

  return (
    <details className="tryon">
      <summary>✨ {t("پرو آنلاین با هوش مصنوعی", "AI try-on")}</summary>
      <div className="tryon-body">
        {left !== null && (
          <p className="tryon-quota" data-empty={left === 0 ? "1" : undefined}>
            <span style={{ "--w": `${limit > 0 ? (left / limit) * 100 : 0}%` } as React.CSSProperties} />
            {limit <= 0
              ? t("پرو آنلاین موقتاً غیرفعال است.", "AI try-on is temporarily off.")
              : t(`${left.toLocaleString("fa-IR")} از ${limit.toLocaleString("fa-IR")} توکن این ماه باقی مانده — هر ماه ${limit.toLocaleString("fa-IR")} توکن شارژ می‌شود`, `${left} of ${limit} tokens left this month — ${limit} free every month`)}
          </p>
        )}

        <ul className="tryon-tips">
          <li>{t("عکس تمام‌قد یا تا کمر، روبه‌رو", "Front photo, full body or waist-up")}</li>
          <li>{t("نور یکنواخت و پس‌زمینه‌ی ساده", "Even light, plain background")}</li>
          <li>{t("لباس بالاتنه در کادر کامل باشد", "Upper body fully in frame")}</li>
          <li>{t("بدون عکس گروهی یا اشخاص دیگر", "No group photos or other people")}</li>
        </ul>

        {image && (
          <div className="tryon-garment">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={garment || image} alt="" />
            <span>
              <b>{t("لباس انتخاب‌شده", "Selected garment")}</b>
              <small>{t("پس‌زمینه‌ی عکس محصول حذف می‌شود تا فقط خود لباس روی تن شما بنشیند.", "The product background is removed so only the garment sits on your body.")}</small>
            </span>
          </div>
        )}

        <label className="tryon-pick" data-busy={busy ? "1" : undefined}>
          {busy ? <span className="spinner" /> : <span aria-hidden="true">＋</span>}
          {busy ? stepText : t("انتخاب عکس و پوشیدن لباس", "Choose a photo and wear it")}
          <small>{t(`عکس فقط برای همین پرو استفاده می‌شود. هر کاربر ماهانه ${limit.toLocaleString("fa-IR")} توکن دارد.`, `Your photo is used only for this try-on. Every user gets ${limit} tokens each month.`)}</small>
          <input
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || left === 0 || limit <= 0}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              pickFile(f);
            }}
          />
        </label>

        {error && (
          <p className="tryon-error" role="alert">
            {error} <a href="/?panel=account">{t("ورود به حساب", "Sign in")}</a>
          </p>
        )}

        {me && (
          <div className={busy ? "tryon-stage busy" : "tryon-stage"} dir="ltr" ref={stageRef}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={result && !compare ? result : me} alt="" />
            {result && compare && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={me} alt="" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }} />
            )}
            {busy && (
              <b role="status">
                <span className="spinner" />
                {stepText}
              </b>
            )}
            {result && compare && (
              <>
                <span className="tryon-tag left">{t("قبل", "Before")}</span>
                <span className="tryon-tag right">{t("بعد", "After")}</span>
              </>
            )}
          </div>
        )}

        {result && (
          <div className="tryon-tools">
            <button type="button" aria-pressed={compare} onClick={() => setCompare((c) => !c)}>
              {compare ? t("نمایش نتیجه", "Show result") : t("مقایسه با عکس اصلی", "Compare with original")}
            </button>
            <a className="buy" href={result} download="noir-tryon.png">
              {t("ذخیرهٔ عکس", "Save image")}
            </a>
            <button type="button" onClick={() => wear(me)} disabled={busy || left === 0}>
              {t("دوباره بساز", "Try again")}
            </button>
          </div>
        )}
        {result && compare && (
          <>
            <input
              dir="ltr"
              className="tryon-slider"
              type="range"
              aria-label={t("قبل و بعد", "Before and after")}
              value={cut}
              onChange={(e) => setCut(+e.target.value)}
            />
            <p className="tryon-note">{t("چپ: عکس اصلی · راست: نتیجه.", "Left: original photo · Right: result.")}</p>
          </>
        )}
        {result && <p className="tryon-note">{t("تصویر ساختهٔ هوش مصنوعی است و اندازهٔ واقعی را تضمین نمی‌کند.", "AI image; not a fit guarantee.")}</p>}
      </div>
    </details>
  );
}
