import { ok, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const rows = await (await getDb()).collection("orders").aggregate([{ $unwind: "$items" }, { $group: { _id: "$items.id", qty: { $sum: "$items.qty" } } }, { $sort: { qty: -1 } }]).toArray();
  return ok({ sold: Object.fromEntries(rows.map((r, i) => [String(r._id), rows.length - i])) });
});
