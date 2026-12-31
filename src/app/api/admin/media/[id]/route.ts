import { ObjectId } from "mongodb";
import { ApiError, ok, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

/** Admin: delete an uploaded media file (image or video) that is no longer used. */
export const DELETE = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) throw new ApiError("شناسه فایل نامعتبر است.", 422);
  await (await getDb()).collection("media").deleteOne({ _id: new ObjectId(id) });
  return ok({ ok: true });
});
