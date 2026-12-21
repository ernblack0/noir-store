import { z } from "zod";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

const schema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(30),
  text: z.string().trim().max(600).optional().default(""),
  received: z.boolean().optional().default(false),
});

export const POST = route(async (req: Request) => {
  const body = schema.parse(await readJson(req));
  const db = await getDb();
  const order = await db.collection("orders").findOne({ code: body.code });
  if (!order) throw new ApiError("کد پیگیری پیدا نشد.", 404);
  if (body.received) {
    await db.collection("orders").updateOne({ code: body.code }, { $set: { received: true, status: 3 } });
  }
  if (body.text.length >= 2) {
    await db.collection("delivery_reviews").insertOne({ code: body.code, text: body.text, date: new Date() });
  }
  return ok({ ok: true });
});
