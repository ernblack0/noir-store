import { colorDef } from "./constants";
import type { ProductDTO } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/آ/g, "ا").replace(/[\u200c\u064b-\u0652]/g, "").trim();
function dist(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const words = (p: ProductDTO) => [p.name.fa, p.name.en, p.info.fa, p.brand, p.kind, ...p.colors.flatMap((c) => Object.values(colorDef(c).name))].join(" ").split(/\s+/).filter(Boolean);
const near = (q: string, w: string) => norm(w).includes(q) || (q.length > 2 && dist(q, norm(w)) <= (q.length > 4 ? 2 : 1));

export function smartSearch(products: ProductDTO[], query: string) {
  const qs = norm(query).split(/\s+/);
  return products.filter((p) => qs.every((q) => words(p).some((w) => near(q, w))));
}

export function suggest(products: ProductDTO[], query: string) {
  if (!query.trim()) return "";
  const vocab = [...new Set(products.flatMap((p) => [p.name.fa, p.name.en].join(" ").split(/\s+/)))];
  let changed = false;
  const out = query.trim().split(/\s+/).map((raw) => {
    const q = norm(raw);
    if (vocab.some((w) => norm(w).includes(q))) return raw;
    const hit = vocab.filter((w) => near(q, w)).sort((a, b) => dist(q, norm(a)) - dist(q, norm(b)))[0];
    if (hit) changed = true;
    return hit ?? raw;
  });
  return changed ? out.join(" ") : "";
}
