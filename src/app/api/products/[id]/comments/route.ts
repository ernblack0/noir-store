import { z } from "zod";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { clearDataCache, getProduct, getProductComments } from "@/lib/data";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(1).max(40),
  text: z.string().trim().min(2).max(600),
  stars: z.coerce.number().int().min(1).max(5),
});

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return ok(await getProductComments(id));
});

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const product = await getProduct(id);
  if (!product) throw new ApiError("محصول پیدا نشد.", 404);
  const body = schema.parse(await readJson(req));
  const db = await getDb();
  await db.collection("comments").insertOne({
    productId: id,
    name: body.name,
    text: body.text,
    stars: body.stars,
    date: new Date(),
  });
  clearDataCache();
  return ok(await getProductComments(id), 201);
});
