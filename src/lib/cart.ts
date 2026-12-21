import { z } from "zod";
import { ApiError } from "./api";
import { getProducts, isSize, isColor } from "./data";
import type { CartItem } from "./types";

const itemSchema = z.object({
  id: z.string().min(1),
  color: z.string().min(1),
  size: z.string().min(1),
  qty: z.coerce.number().int().min(1).max(20),
});

export const itemsSchema = z.array(itemSchema).max(50);

export async function sanitizeItems(input: unknown): Promise<CartItem[]> {
  const parsed = itemsSchema.parse(input);
  const products = await getProducts();
  const map = new Map(products.map((p) => [p.id, p]));
  const merged = new Map<string, CartItem>();
  for (const item of parsed) {
    const p = map.get(item.id);
    if (!p || !isColor(item.color) || !isSize(item.size) || !p.colors.includes(item.color)) {
      throw new ApiError("یکی از محصولات سبد خرید دیگر موجود نیست.", 409);
    }
    const max = p.stock[item.color]?.[item.size] ?? 0;
    const key = `${item.id}/${item.color}/${item.size}`;
    const prev = merged.get(key);
    const qty = Math.min(item.qty + (prev?.qty ?? 0), 20);
    merged.set(key, { ...item, qty: Math.min(qty, max > 0 ? max : qty) });
  }
  return [...merged.values()];
}
