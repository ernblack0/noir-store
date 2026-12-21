import { z } from "zod";
import { ObjectId } from "mongodb";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

const schema = z.object({
  q: z.string().trim().min(1).max(600),
  lang: z.enum(["fa", "en"]).optional().default("fa"),
});

async function autoAnswer(question: string, lang: "fa" | "en"): Promise<string | null> {
  const settings = await getSettings();
  const contact = [
    settings.support.phone ? (lang === "en" ? `Phone: ${settings.support.phone}` : `تلفن: ${settings.support.phone}`) : "",
    settings.support.email ? `Email: ${settings.support.email}` : "",
    settings.support.instagram ? `Instagram: ${settings.support.instagram}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const rules: [RegExp, string, string][] = [
    [/ارسال|کی می|ship|deliver/i, "ارسال ۲ تا ۵ روز کاری طول می‌کشد.", "Shipping takes 2–5 working days."],
    [/مرجوع|تعویض|پس |return|exchange/i, "تا ۱۵ روز امکان مرجوعی دارید.", "Returns are accepted within 15 days."],
    [/سایز|اندازه|size/i, "سایزهای M، L و XL داریم. بین دو سایز، بزرگ‌تر را بگیرید.", "We carry M, L and XL. Between sizes, take the larger."],
    [/پیگیری|کجاست|track/i, "کد پیگیری را در بخش «پیگیری مرسوله» وارد کنید.", "Enter your code in the “Track order” section."],
  ];
  const hit = rules.find(([re]) => re.test(question));
  if (hit) return lang === "en" ? hit[2] : hit[1];
  if (/پرداخت|pay/i.test(question)) {
    return lang === "en"
      ? "Orders are recorded on the site and our team calls you to arrange payment and delivery." + (contact ? ` Contact: ${contact}` : "")
      : "سفارش در سایت ثبت می‌شود و همکاران ما برای هماهنگی پرداخت و ارسال با شما تماس می‌گیرند." + (contact ? ` راه ارتباط: ${contact}` : "");
  }
  return null;
}

export const GET = route(async (req: Request) => {
  const url = new URL(req.url);
  const ids = (url.searchParams.get("ids") || "").split(",").filter((id) => ObjectId.isValid(id));
  if (!ids.length) return ok([]);
  const db = await getDb();
  const rows = await db
    .collection("tickets")
    .find({ _id: { $in: ids.map((id) => new ObjectId(id)) } })
    .toArray();
  return ok(rows.map((r) => ({ id: String(r._id), q: String(r.q), reply: r.reply ? String(r.reply) : null })));
});

export const POST = route(async (req: Request) => {
  const body = schema.parse(await readJson(req));
  const lang = body.lang;
  const answer = await autoAnswer(body.q, lang);
  if (answer) return ok({ id: null, answer });

  const user = await getCurrentUser();
  const db = await getDb();
  const result = await db.collection("tickets").insertOne({
    q: body.q,
    lang,
    reply: null,
    userId: user?.id ?? null,
    email: user?.email ?? null,
    date: new Date(),
  });
  return ok({
    id: String(result.insertedId),
    answer:
      lang === "en"
        ? "Your message was sent to our team. The reply appears here."
        : "پیام شما برای تیم پشتیبانی ارسال شد؛ پاسخ همین‌جا نمایش داده می‌شود.",
  });
});
