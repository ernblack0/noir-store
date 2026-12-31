import { ObjectId } from "mongodb";
import { ApiError, ok, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache } from "@/lib/data";

export const dynamic = "force-dynamic";

export const DELETE = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) throw new ApiError("شناسه نظر نامعتبر است.", 422);
  const db = await getDb();
  const result = await db.collection("comments").deleteOne({ _id: new ObjectId(id) });
  if (!result.deletedCount) throw new ApiError("نظر پیدا نشد.", 404);
  clearDataCache();
  return ok({ ok: true });
});
