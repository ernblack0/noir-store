/**
 * Deterministic Persian number-to-words + currency helpers.
 * Works for whole numbers from 0 up to 999,999,999,999,999 (just under one quadrillion).
 */
const ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه", "ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"];
const TENS = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
const HUNDREDS = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"];
const SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیارد"]; // 10^0, 10^3, 10^6, 10^9, 10^12

export const MAX_WORDS_VALUE = 999_999_999_999_999;

function threeDigits(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest) {
    if (rest < 20) parts.push(ONES[rest]);
    else {
      const t = Math.floor(rest / 10);
      const o = rest % 10;
      parts.push(o ? `${TENS[t]} و ${ONES[o]}` : TENS[t]);
    }
  }
  return parts.join(" و ");
}

/** numberToPersianWords(3000000) → "سه میلیون" · numberToPersianWords(500000) → "پانصد هزار" */
export function numberToPersianWords(input: number | string): string {
  const n = typeof input === "string" ? Number(normalizeAnyDigits(input).replace(/[,٬\s]/g, "")) : input;
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new RangeError("Only whole numbers are supported.");
  if (n < 0) return `منفی ${numberToPersianWords(-n)}`;
  if (n > MAX_WORDS_VALUE) throw new RangeError("Number is too large.");
  if (n === 0) return "صفر";
  const groups: number[] = [];
  let rest = n;
  while (rest > 0) {
    groups.push(rest % 1000);
    rest = Math.floor(rest / 1000);
  }
  const out: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i]) continue;
    const words = threeDigits(groups[i]);
    out.push(i ? (i === 1 && groups[i] === 1 ? "هزار" : `${words} ${SCALES[i]}`) : words);
  }
  return out.join(" و ");
}

export type CurrencyUnit = "toman" | "rial";
export const UNIT_LABEL: Record<CurrencyUnit, string> = { toman: "تومان", rial: "ریال" };

function normalizeAnyDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Keeps only digits (Persian/Arabic digits are converted). */
export function digitsOnly(s: string): string {
  return normalizeAnyDigits(s).replace(/\D/g, "");
}

/** Live 3-digit grouping for an input: "3000000" → "3,000,000". */
export function groupDigits(s: string): string {
  const d = digitsOnly(s);
  return d ? Intl.NumberFormat("en-US").format(Number(d)) : "";
}

export function tomanToUnit(toman: number, unit: CurrencyUnit): number {
  return unit === "rial" ? toman * 10 : toman;
}

/** Converts what the admin typed (in the chosen unit) to Toman, the unit stored in the database. */
export function unitToToman(value: number, unit: CurrencyUnit): number {
  return unit === "rial" ? value / 10 : value;
}

/** "سه میلیون تومان" — the unit is always the one that was selected, never guessed. */
export function priceCaption(value: number, unit: CurrencyUnit): string {
  return `${numberToPersianWords(value)} ${UNIT_LABEL[unit]}`;
}

export interface PriceCheck {
  toman: number;
  caption: string;
  /** "سی میلیون ریال (معادل سه میلیون تومان)" when Rial mode is selected */
  equivalent?: string;
  warning?: string;
}

/** Validates consistency between the typed number and the selected unit. */
export function checkPrice(raw: string, unit: CurrencyUnit): PriceCheck | null {
  const d = digitsOnly(raw);
  if (!d) return null;
  const value = Number(d);
  if (!Number.isSafeInteger(value) || value > MAX_WORDS_VALUE) return { toman: 0, caption: "", warning: "عدد بیش از حد بزرگ است." };
  const toman = unitToToman(value, unit);
  const res: PriceCheck = { toman, caption: priceCaption(value, unit) };
  if (unit === "rial") {
    if (value % 10 !== 0) res.warning = "مبلغ ریالی باید به ۰ ختم شود تا تومان کامل باشد.";
    else res.equivalent = `معادل ${priceCaption(toman, "toman")}`;
  } else if (toman >= 1_000_000_000) {
    res.warning = "این مبلغ بیش از یک میلیارد تومان است؛ درست وارد شده؟";
  } else if (toman < 100_000) {
    res.warning = "این مبلغ برای یک محصول لباس کم به نظر می‌رسد؛ درست وارد شده؟";
  }
  return res;
}
