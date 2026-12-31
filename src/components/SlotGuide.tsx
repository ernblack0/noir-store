"use client";

import { SLOT_GUIDE, type SlotKey } from "@/lib/slots";

/**
 * Visual map of the home page for the admin.
 * Real screenshots of each section, numbered in the same order visitors scroll them.
 * The section currently being edited is highlighted so the manager sees exactly where the product lands.
 */
export function SlotGuide({ lang, selected }: { lang: 0 | 1; selected: SlotKey[] }) {
  return (
    <div className="slot-guide" aria-label={lang === 0 ? "نقشه بخش‌های صفحه اصلی" : "Home page section map"}>
      <div className="slot-guide-head">
        <b>{lang === 0 ? "نقشه صفحه اصلی — محصول شما کجا دیده می‌شود؟" : "Home page map — where your product shows"}</b>
        <small>
          {lang === 0
            ? "صفحه اصلی از بالا به پایین ۵ بخش دارد. شماره عکس‌ها = شماره بخش‌ها. هر تیک = نمایش در همان بخش."
            : "The home page has 5 sections from top to bottom. Photo numbers match section numbers. Each tick = shown in that section."}
        </small>
      </div>
      <ol className="slot-guide-steps">
        {SLOT_GUIDE.map((g) => {
          const on = g.slots.some((s) => selected.includes(s));
          return (
            <li key={g.key} data-on={on ? "1" : undefined}>
              <figure>
                <img src={g.image} alt={`${g.step}. ${lang === 0 ? g.titleFa : g.titleEn}`} loading="lazy" decoding="async" />
                <span className="slot-guide-num" aria-hidden="true">{g.step.toLocaleString(lang === 0 ? "fa-IR" : "en-US")}</span>
              </figure>
              <div>
                <b>{lang === 0 ? g.titleFa : g.titleEn}</b>
                <small>{lang === 0 ? g.textFa : g.textEn}</small>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
