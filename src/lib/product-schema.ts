import { z } from "zod";
import { COLORS, SIZES } from "./constants";
import { PRODUCT_SLOT_KEYS } from "./slots";

const localized = z.object({
  fa: z.string().trim().min(1, "نام فارسی را وارد کنید.").max(140),
  en: z.string().trim().min(1, "نام انگلیسی را وارد کنید.").max(140),
});

const colorRe = new RegExp(`^(${COLORS.map((c) => c.id).join("|")}|#[0-9a-f]{6}(~[^~/|.$]{1,30})?)$`);

export const productInputSchema = z
  .object({
    kind: z.string().trim().min(1, "دسته‌بندی را انتخاب کنید.").max(40),
    name: localized,
    info: z.object({
      fa: z.string().trim().max(600).default(""),
      en: z.string().trim().max(600).default(""),
    }),
    brand: z.string().trim().min(1, "نام برند را وارد کنید.").max(60),
    price: z.coerce.number().int().min(1000, "قیمت را درست وارد کنید.").max(50_000_000_000),
    color: z.string().regex(colorRe),
    colors: z.array(z.string().regex(colorRe)).min(1, "حداقل یک رنگ انتخاب کنید."),
    images: z.array(z.string().max(300)).max(8).default([]),
    videos: z.array(z.string().max(300)).max(4).default([]),
    inventory: z.record(z.string(), z.record(z.string(), z.coerce.number().int().min(0).max(9999))).default({}),
    sku: z.string().trim().max(40).default(""),
    oldPrice: z.coerce.number().int().min(0).default(0),
    reorder: z.coerce.number().int().min(0).max(9999).default(5),
    featured: z.boolean().optional().default(false),
    slots: z.array(z.enum(PRODUCT_SLOT_KEYS as [string, ...string[]])).max(10).default(["collection_00_all"]),
    allowReuse: z.boolean().optional().default(false),
  })
  .superRefine((value, ctx) => {
    if (!value.colors.includes(value.color)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["color"], message: "رنگ اصلی باید یکی از رنگ‌های انتخاب‌شده باشد." });
    }
    for (const image of value.images) {
      if (!/^(\/api\/media\/[a-f0-9]{24}$|\/img\/|https:\/\/)/.test(image)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["images"], message: "آدرس عکس نامعتبر است." });
      }
    }
    for (const video of value.videos) {
      if (!/^(\/api\/media\/[a-f0-9]{24}$|\/img\/|https:\/\/)/.test(video)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["videos"], message: "آدرس ویدیو نامعتبر است." });
      }
    }
  });

export function normalizeInventory(
  colors: string[],
  inventory: Record<string, Record<string, number>>
): { color: string; size: string; qty: number }[] {
  const rows: { color: string; size: string; qty: number }[] = [];
  for (const color of colors) {
    for (const size of SIZES) {
      const qty = inventory[color]?.[size];
      rows.push({ color, size, qty: Math.max(0, Math.min(9999, Math.trunc(Number(qty) || 0))) });
    }
  }
  return rows;
}
