import type { Lang, Localized } from "./types";

export function toman(value: number, lang: Lang): string {
  const n = Math.round(Number(value) || 0);
  return n.toLocaleString(lang === 0 ? "fa-IR" : "en-US") + (lang === 0 ? "\u00a0تومان" : "\u00a0Toman");
}

export function pick(value: Localized | undefined | null, lang: Lang): string {
  if (!value) return "";
  return lang === 0 ? value.fa || value.en : value.en || value.fa;
}

export function normalizeSearch(input: string): string {
  return input
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\-_]/g, "")
    .trim();
}

export function formatDate(iso: string, lang: Lang): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString(lang === 0 ? "fa-IR" : "en-GB", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

export function cartCount(items: { qty: number }[]): number {
  return items.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
}

/** Converts Persian/Arabic-Indic digits to ASCII so phone numbers and codes validate. */
export function normalizeDigits(input: string): string {
  return input.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
