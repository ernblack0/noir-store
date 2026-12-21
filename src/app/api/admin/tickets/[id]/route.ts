import { z } from "zod";
import { ObjectId } from "mongodb";
import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

const schema = z.object({ reply: z.string().trim().min(1, "پاسخ را بنویسید.").max(600) });

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) throw new ApiError("شناسه پیام نامعتبر است.", 422);
  const body = schema.parse(await readJson(req));
  const db = await getDb();
  const result = await db.collection("tickets").updateOne(
    { _id: new ObjectId(id) },
    { $set: { reply: body.reply, repliedAt: new Date() } }
  );
  if (!result.matchedCount) throw new ApiError("پیام پیدا نشد.", 404);
  return ok({ ok: true });
});
