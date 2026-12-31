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
  /** only collection_00_all may show every product */
  aggregatesAll: boolean;
  /** plain-language note for the admin: exactly where on the site this section appears */
  whereFa: string;
  whereEn: string;
}

export const SLOT_META: Record<SlotKey, SlotMeta> = {
  hero_posters: { key: "hero_posters", code: "HERO", fa: "پوسترهای هیرو", en: "Hero posters", aggregatesAll: false, whereFa: "بالای صفحه اصلی؛ اولین چیزی که مشتری می‌بیند (پوسترساز هیرو)", whereEn: "Top of the home page; the first thing visitors see (Hero poster builder)" },
  scroll_showcase: { key: "scroll_showcase", code: "SHOWCASE", fa: "نمایش اسکرولی محصول", en: "Scroll showcase", aggregatesAll: false, whereFa: "صفحه اصلی، بلافاصله زیر هیرو؛ استیج محصولات که با اسکرول جابه‌جا می‌شود", whereEn: "Home page, right under the hero; the product stage that moves with scroll" },
  lookbooks: { key: "lookbooks", code: "LOOKBOOK", fa: "لوک‌بوک (ورق بزنید)", en: "Lookbook", aggregatesAll: false, whereFa: "صفحه اصلی، بخش «لوک‌بوک» — قبل از بخش محصولات NOIR", whereEn: "Home page, the Lookbook section — before the NOIR products grid" },
  collection_00_all: { key: "collection_00_all", code: "00 / ALL", fa: "همه‌ی محصولات NOIR", en: "All products", aggregatesAll: true, whereFa: "پایین صفحه اصلی، بخش «محصولات NOIR» — همه‌ی محصولات بدون استثنا اینجا دیده می‌شوند", whereEn: "Bottom of the home page, the NOIR products grid — every product always appears here" },
  collection_01_jackets: { key: "collection_01_jackets", code: "01 / JACKETS", fa: "کاپشن و کت", en: "Jackets", aggregatesAll: false, whereFa: "کارت «۰۱ / کاپشن و کت» در کالکشن‌های ادیتوریال + تب کاپشن در بخش «محصولات NOIR»", whereEn: "The “01 / JACKETS” editorial collection card + the Jackets tab in the NOIR products grid" },
  collection_02_tshirts: { key: "collection_02_tshirts", code: "02 / T-SHIRTS", fa: "تیشرت", en: "T-shirts", aggregatesAll: false, whereFa: "کارت «۰۲ / تیشرت» در کالکشن‌های ادیتوریال + تب تیشرت در بخش «محصولات NOIR»", whereEn: "The “02 / T-SHIRTS” editorial collection card + the T-shirts tab in the NOIR products grid" },
  collection_03_trousers: { key: "collection_03_trousers", code: "03 / TROUSERS", fa: "شلوار", en: "Trousers", aggregatesAll: false, whereFa: "کارت «۰۳ / شلوار» در کالکشن‌های ادیتوریال + تب شلوار در بخش «محصولات NOIR»", whereEn: "The “03 / TROUSERS” editorial collection card + the Trousers tab in the NOIR products grid" },
  atelier_curated: { key: "atelier_curated", code: "CURATED", fa: "منتخب NOIR ATELIER — کمتر، بهتر، ماندگارتر", en: "Curated by NOIR Atelier", aggregatesAll: false, whereFa: "بخش «منتخب NOIR ATELIER» در کالکشن‌های ادیتوریال (چهار محصول اول نمایش داده می‌شود)", whereEn: "The “Curated by NOIR Atelier” block inside editorial collections (first four products show)" },
};

/** Order in which sections claim products. Earlier sections win when reuse is not allowed. */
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

/** Products saved before slots existed (`slots` undefined) keep working: they appear in their category slot, the showcase and the lookbook, and may be reused. */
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
 * Builds the content of every section with the anti-duplication rule:
 * - collection_00_all is the ONLY slot that lists every product.
 * - every other slot lists only products assigned to it.
 * - a product already shown in an earlier section is skipped unless it has allowReuse (legacy products are reusable).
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
  const used = new Set<string>();
  for (const slot of CLAIM_ORDER) {
    if (slot === "hero_posters") continue;
    for (const p of products) {
      if (!productSlots(p).includes(slot)) continue;
      const reusable = isLegacy(p) || Boolean(p.allowReuse);
      if (used.has(p.id) && !reusable) continue;
      plan[slot as keyof SlotPlan].push(p);
      used.add(p.id);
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
