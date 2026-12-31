import type { ProductDTO } from "./types";

/** Every place on the storefront that can hold content. */
export const SLOT_KEYS = [
  "hero_posters",
  "scroll_showcase",
  "lookbooks",
  "collection_00_all",
  "collection_01_jackets",
  "collection_02_tshirts",
  "collection_03_trousers",
  "atelier_curated",
] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

/** Slots a product can be assigned to (hero posters are managed in the poster builder). */
export const PRODUCT_SLOT_KEYS = SLOT_KEYS.filter((k) => k !== "hero_posters") as Exclude<SlotKey, "hero_posters">[];

export interface SlotMeta {
  key: SlotKey;
  /** short code shown in the admin UI */
  code: string;
  fa: string;
  en: string;
  /** only collection_00_all shows every product automatically */
  aggregatesAll: boolean;
  /** plain-language note for the admin: exactly where on the site this section appears */
  whereFa: string;
  whereEn: string;
}

export const SLOT_META: Record<SlotKey, SlotMeta> = {
  hero_posters: { key: "hero_posters", code: "HERO", fa: "پوسترهای هیرو", en: "Hero posters", aggregatesAll: false, whereFa: "بخش ۱ — بالای صفحه اصلی (از پوسترساز هیرو)", whereEn: "Section 1 — top of the home page (Hero poster builder)" },
  scroll_showcase: { key: "scroll_showcase", code: "SHOWCASE", fa: "استیج محصول (اسکرول انیمیشن)", en: "Product stage (scroll showcase)", aggregatesAll: false, whereFa: "بخش ۲ — زیر هیرو؛ استیج محصول بزرگ", whereEn: "Section 2 — under the hero; big product stage" },
  lookbooks: { key: "lookbooks", code: "LOOKBOOK", fa: "لوک‌بوک (ورق بزنید)", en: "Lookbook", aggregatesAll: false, whereFa: "بخش ۴ — بعد از کالکشن‌ها؛ کارت‌های قوسی‌شکل", whereEn: "Section 4 — after the collections; arched cards" },
  collection_00_all: { key: "collection_00_all", code: "00 / ALL", fa: "همه‌ی محصولات NOIR", en: "All products", aggregatesAll: true, whereFa: "بخش ۵ — گرید «محصولات NOIR»؛ همیشه همه را نشان می‌دهد", whereEn: "Section 5 — “NOIR products” grid; always shows every product" },
  collection_01_jackets: { key: "collection_01_jackets", code: "01 / JACKETS", fa: "کاپشن و کت", en: "Jackets", aggregatesAll: false, whereFa: "بخش ۳ — کارت «کاپشن و کت» + تب کاپشن در گرید", whereEn: "Section 3 — Jackets card + Jackets tab in the grid" },
  collection_02_tshirts: { key: "collection_02_tshirts", code: "02 / T-SHIRTS", fa: "تیشرت", en: "T-shirts", aggregatesAll: false, whereFa: "بخش ۳ — کارت «تیشرت» + تب تیشرت در گرید", whereEn: "Section 3 — T-shirts card + T-shirts tab in the grid" },
  collection_03_trousers: { key: "collection_03_trousers", code: "03 / TROUSERS", fa: "شلوار", en: "Trousers", aggregatesAll: false, whereFa: "بخش ۳ — کارت «شلوار» + تب شلوار در گرید", whereEn: "Section 3 — Trousers card + Trousers tab in the grid" },
  atelier_curated: { key: "atelier_curated", code: "CURATED", fa: "منتخب NOIR ATELIER — کمتر، بهتر، ماندگارتر", en: "Curated by NOIR Atelier", aggregatesAll: false, whereFa: "بخش ۳ — نوار «منتخب NOIR ATELIER» زیر کالکشن‌ها (۴ محصول اول)", whereEn: "Section 3 — Curated by NOIR Atelier row under the collections (first 4)" },
};

/** Visual map of the home page, in the exact order visitors scroll it. Used by the admin guide. */
export const SLOT_GUIDE: { step: number; key: string; slots: SlotKey[]; image: string; titleFa: string; titleEn: string; textFa: string; textEn: string }[] = [
  { step: 1, key: "hero", slots: ["hero_posters"], image: "/guide/1-hero.jpg", titleFa: "پوسترهای هیرو", titleEn: "Hero posters", textFa: "بالای صفحه اصلی؛ اولین عکس یا ویدیو.", textEn: "Top of the home page; first image or video." },
  { step: 2, key: "showcase", slots: ["scroll_showcase"], image: "/guide/2-showcase.jpg", titleFa: "استیج محصول (اسکرول انیمیشن)", titleEn: "Product stage (scroll showcase)", textFa: "زیر هیرو؛ محصول بزرگ وسط صحنه.", textEn: "Under the hero; one big product on stage." },
  { step: 3, key: "collections", slots: ["collection_01_jackets", "collection_02_tshirts", "collection_03_trousers", "atelier_curated"], image: "/guide/3-collections.jpg", titleFa: "کالکشن‌های ادیتوریال", titleEn: "Editorial collections", textFa: "چهار کارت کالکشن + نوار «منتخب NOIR ATELIER».", textEn: "Four collection cards + “Curated by NOIR Atelier” row." },
  { step: 4, key: "lookbook", slots: ["lookbooks"], image: "/guide/4-lookbook.jpg", titleFa: "لوک‌بوک (ورق بزنید)", titleEn: "Lookbook", textFa: "بعد از کالکشن‌ها؛ کارت‌های قوسی‌شکل.", textEn: "After the collections; arched swipe cards." },
  { step: 5, key: "products", slots: ["collection_00_all", "collection_01_jackets", "collection_02_tshirts", "collection_03_trousers"], image: "/guide/5-products.jpg", titleFa: "گرید «محصولات NOIR»", titleEn: "“NOIR products” grid", textFa: "پایین صفحه؛ گرید همه محصولات با تب‌ها.", textEn: "Bottom of the page; full product grid with tabs." },
];

/** Order in which sections claim products. Kept for reference; products now show in every ticked section. */
export const CLAIM_ORDER: SlotKey[] = [
  "scroll_showcase",
  "collection_01_jackets",
  "collection_02_tshirts",
  "collection_03_trousers",
  "atelier_curated",
  "lookbooks",
];

const KIND_TO_SLOT: [RegExp, SlotKey][] = [
  [/jacket|coat|blazer|outer|کاپشن|کت/i, "collection_01_jackets"],
  [/tee|shirt|top|تیشرت|پیراهن/i, "collection_02_tshirts"],
  [/trouser|pant|jean|bottom|شلوار/i, "collection_03_trousers"],
];

/** The collection slot that matches a category key (used for products created before slots existed). */
export function slotForKind(kind: string): SlotKey | null {
  return KIND_TO_SLOT.find(([re]) => re.test(kind))?.[1] ?? null;
}

/** Products saved before slots existed (`slots` undefined) keep working: they appear in their category slot, the showcase and the lookbook. */
export function isLegacy(p: Pick<ProductDTO, "slots">): boolean {
  return p.slots === undefined;
}

export function productSlots(p: ProductDTO): SlotKey[] {
  if (!isLegacy(p)) return p.slots!;
  const s: SlotKey[] = ["scroll_showcase", "lookbooks"];
  const k = slotForKind(p.kind);
  if (k) s.push(k);
  return s;
}

export type SlotPlan = Record<Exclude<SlotKey, "hero_posters">, ProductDTO[]>;

/**
 * Builds the content of every section.
 * Simple rule the admin can trust: every ticked section shows the product.
 * - collection_00_all is the ONLY slot that always lists every product.
 * - every other slot lists the products ticked for it (no product is silently moved or hidden).
 */
export function buildSlotPlan(products: ProductDTO[]): SlotPlan {
  const plan: SlotPlan = {
    scroll_showcase: [],
    lookbooks: [],
    collection_00_all: [...products],
    collection_01_jackets: [],
    collection_02_tshirts: [],
    collection_03_trousers: [],
    atelier_curated: [],
  };
  for (const p of products) {
    const slots = productSlots(p);
    for (const slot of Object.keys(plan) as (keyof SlotPlan)[]) {
      if (slot === "collection_00_all") continue;
      if (slots.includes(slot)) plan[slot].push(p);
    }
  }
  return plan;
}

/** Sections where a product currently appears (used for the admin badges). */
export function sectionsOf(p: ProductDTO, plan: SlotPlan): SlotKey[] {
  return (Object.keys(plan) as (keyof SlotPlan)[]).filter((k) => plan[k].some((x) => x.id === p.id));
}

/** Count of products per slot, for admin badges. */
export function slotCounts(plan: SlotPlan): Record<keyof SlotPlan, number> {
  return Object.fromEntries((Object.keys(plan) as (keyof SlotPlan)[]).map((k) => [k, plan[k].length])) as Record<keyof SlotPlan, number>;
}
