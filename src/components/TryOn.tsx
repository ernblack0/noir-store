"use client";
import { useState } from "react";

function shrink(file: File) {
  return new Promise<string>((done, fail) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * k;
      c.height = img.height * k;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      done(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = fail;
    img.src = URL.createObjectURL(file);
  });
}

export function TryOn({ productId, color, t }: { productId: string; color: string; t: (fa: string, en: string) => string }) {
  const [me, setMe] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cut, setCut] = useState(50);

  const wear = async (photo: string) => {
    setMe(photo);
    setResult("");
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/tryon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, photo, color }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json.image);
      setCut(50);
    } catch (e) {
      setError((e as Error).message || t("خطا در ارتباط.", "Connection error."));
    }
    setBusy(false);
  };

  return (
    <details className="tryon">
      <summary>✨ {t("پرو آنلاین با هوش مصنوعی", "AI try-on")}</summary>
      <p>{t("یک عکس روبه‌رو و واضح بدهید. عکس برای ساخت تصویر به سرویس هوش مصنوعی ارسال می‌شود.", "Use a clear front photo. It is sent to an AI service to create the image.")}</p>
      <label className="tryon-pick">
        {t("انتخاب عکس و پوشیدن لباس", "Choose a photo and wear it")}
        <input hidden type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) wear(await shrink(f));
        }} />
      </label>
      {error && <p role="alert">{error} <a href="/?panel=account">{t("ورود به حساب", "Sign in")}</a></p>}
      {me && (
        <div className={busy ? "tryon-stage busy" : "tryon-stage"} dir="ltr">
          <img src={result || me} alt="" />
          {result && <img src={me} alt="" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }} />}
          {busy && <b role="status">{t("در حال پوشاندن لباس…", "Dressing you…")}</b>}
        </div>
      )}
      {result && (
        <>
          <input dir="ltr" type="range" aria-label={t("قبل و بعد", "Before and after")} value={cut} onChange={(e) => setCut(+e.target.value)} />
          <p>{t("چپ: قبل · راست: بعد. تصویر ساختهٔ هوش مصنوعی است و اندازهٔ واقعی را تضمین نمی‌کند.", "Left: before, right: after. AI image; not a fit guarantee.")}</p>
          <a className="buy" href={result} download="noir-tryon.png">{t("ذخیرهٔ عکس", "Save image")}</a>
          <button type="button" onClick={() => wear(me)}>{t("دوباره بساز", "Try again")}</button>
        </>
      )}
    </details>
  );
}
