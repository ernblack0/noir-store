import { z } from "zod";
import { ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache, getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

const schema = z.object({
  promos: z
    .array(
      z.object({
        eyebrow: z.string().trim().max(80).default(""),
        fa: z.string().trim().min(1, "متن فارسی پیام را بنویسید.").max(260),
        en: z.string().trim().max(260).default(""),
      })
    )
    .min(1)
    .max(8),
  support: z.object({
    phone: z.string().trim().max(40).default(""),
    email: z.string().trim().max(120).default(""),
    instagram: z.string().trim().max(80).default(""),
    telegram: z.string().trim().max(80).default(""),
    hours: z.string().trim().max(80).default(""),
  }),
  shippingNote: z.object({
    fa: z.string().trim().max(300).default(""),
    en: z.string().trim().max(300).default(""),
  }),
  tryonLimit: z.coerce.number().int().min(0, "تعداد توکن نمی‌تواند منفی باشد.").max(200, "حداکثر ۲۰۰ توکن در ماه").default(5),
});

export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const body = schema.parse(await readJson(req));
  const db = await getDb();
  await db.collection("settings").updateOne(
    { _id: "site" as never },
    { $set: { ...body, updatedAt: new Date() } },
    { upsert: true }
  );
  clearDataCache();
  return ok(await getSettings());
});
