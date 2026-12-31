import assert from "node:assert/strict";
import { test } from "node:test";
import { SLOT_META, buildSlotPlan } from "./slots";
import type { ProductDTO } from "./types";

const mk = (id: string, kind: string, extra: Partial<ProductDTO> = {}): ProductDTO => ({
  id, kind, name: { fa: id, en: id }, price: 1_000_000, color: "sand", colors: ["sand"], brand: "NOIR", info: { fa: "", en: "" }, image: null, images: [], stock: {}, ...extra,
});

test("only collection_00_all aggregates every product", () => {
  const ps = [mk("a", "jacket", { slots: ["collection_00_all", "collection_01_jackets"] }), mk("b", "tee", { slots: ["collection_00_all"] })];
  const plan = buildSlotPlan(ps);
  assert.equal(plan.collection_00_all.length, 2);
  assert.deepEqual(plan.collection_01_jackets.map((p) => p.id), ["a"]);
  assert.equal(plan.collection_02_tshirts.length, 0);
});

test("every ticked section shows the product (nothing is moved or hidden)", () => {
  const slots = ["collection_00_all", "scroll_showcase", "collection_01_jackets", "lookbooks"] as ProductDTO["slots"];
  const plan = buildSlotPlan([mk("a", "jacket", { slots }), mk("b", "jacket", { slots: ["collection_00_all", "lookbooks"] })]);
  assert.deepEqual(plan.scroll_showcase.map((p) => p.id), ["a"]);
  assert.deepEqual(plan.collection_01_jackets.map((p) => p.id), ["a"]);
  assert.deepEqual(plan.lookbooks.map((p) => p.id), ["a", "b"]);
  assert.deepEqual(plan.collection_00_all.map((p) => p.id), ["a", "b"]);
});

test("legacy products (no slots) keep appearing in showcase, lookbook and their category", () => {
  const plan = buildSlotPlan([mk("old", "jacket")]);
  assert.equal(plan.scroll_showcase.length, 1);
  assert.equal(plan.lookbooks.length, 1);
  assert.equal(plan.collection_01_jackets.length, 1);
});

test("every section tells the admin where it appears on the site", () => {
  const codes = Object.values(SLOT_META).map((m) => m.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const m of Object.values(SLOT_META)) {
    assert.ok(m.whereFa.trim().length > 10, `${m.key} needs a Persian location note`);
    assert.ok(m.whereEn.trim().length > 10, `${m.key} needs an English location note`);
  }
  assert.equal(SLOT_META.collection_00_all.aggregatesAll, true);
  assert.equal(SLOT_META.hero_posters.aggregatesAll, false);
});
