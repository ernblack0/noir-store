import { ok, route } from "@/lib/api";
import { getProducts } from "@/lib/data";
import { normalizeSearch } from "@/lib/format";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const q = normalizeSearch(url.searchParams.get("q") || "");
  let products = await getProducts();
  if (kind && kind !== "all") products = products.filter((p) => p.kind === kind);
  if (q) {
    products = products.filter((p) => {
      const hay = normalizeSearch([p.name.fa, p.name.en, p.brand, p.info.fa, p.kind].join(" "));
      return q.split(/\s+/).every((word) => hay.includes(word));
    });
  }
  return ok(products);
});
