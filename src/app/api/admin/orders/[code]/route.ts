import { z } from "zod";
import { ApiError, ok, readJson, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

const schema = z.object({ status: z.coerce.number().int().min(0).max(3) });

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  await requireAdmin();
  const { code } = await ctx.params;
  const body = schema.parse(await readJson(req));
  const db = await getDb();
  const result = await db.collection("orders").updateOne(
    { code: decodeURIComponent(code).toUpperCase() },
    { $set: { status: body.status, received: body.status === 3, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw new ApiError("سفارش پیدا نشد.", 404);
  return ok({ ok: true });
});
