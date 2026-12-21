import { ApiError, ok, route } from "@/lib/api";
import { getProduct, getProductComments } from "@/lib/data";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const product = await getProduct(id);
  if (!product) throw new ApiError("محصول پیدا نشد.", 404);
  const comments = await getProductComments(id);
  return ok({ product, comments });
});
