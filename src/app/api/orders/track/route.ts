import { ApiError, ok, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") || "").trim().toUpperCase();
  if (!code) throw new ApiError("کد پیگیری را وارد کنید.", 422);
  const db = await getDb();
  const order = await db.collection("orders").findOne({ code });
  if (!order) throw new ApiError("کد پیگیری پیدا نشد.", 404);
  const date = order.date instanceof Date ? order.date : new Date(String(order.date));
  const autoStep = Math.min(2, Math.max(0, Math.floor((Date.now() - date.getTime()) / 864e5)));
  const step = order.received ? 3 : typeof order.status === "number" ? order.status : autoStep;
  return ok({
    code,
    step,
    status: step,
    total: Number(order.total) || 0,
    date: date.toISOString(),
    items: (order.items ?? []).map((it: Record<string, unknown>) => ({
      name: it.name,
      color: it.color,
      size: it.size,
      qty: it.qty,
      price: it.price,
    })),
  });
});
