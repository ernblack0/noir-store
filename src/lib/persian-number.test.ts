import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPrice, groupDigits, numberToPersianWords as w, priceCaption } from "./persian-number";

test("basic words", () => {
  assert.equal(w(0), "صفر");
  assert.equal(w(7), "هفت");
  assert.equal(w(15), "پانزده");
  assert.equal(w(21), "بیست و یک");
  assert.equal(w(100), "صد");
  assert.equal(w(305), "سیصد و پنج");
  assert.equal(w(1000), "هزار");
  assert.equal(w(2000), "دو هزار");
});

test("price examples from the brief", () => {
  assert.equal(priceCaption(500_000, "toman"), "پانصد هزار تومان");
  assert.equal(priceCaption(3_000_000, "toman"), "سه میلیون تومان");
  assert.equal(priceCaption(30_000_000, "toman"), "سی میلیون تومان");
  assert.equal(w(1_250_000), "یک میلیون و دویست و پنجاه هزار");
  assert.equal(w(12_345_678), "دوازده میلیون و سیصد و چهل و پنج هزار و ششصد و هفتاد و هشت");
  assert.equal(w(2_000_000_000), "دو میلیارد");
});

test("unit selector prevents 30,000,000 being read as three million toman", () => {
  const rial = checkPrice("30,000,000", "rial")!;
  assert.equal(rial.caption, "سی میلیون ریال");
  assert.equal(rial.equivalent, "معادل سه میلیون تومان");
  assert.equal(rial.toman, 3_000_000);
  const toman = checkPrice("30,000,000", "toman")!;
  assert.equal(toman.caption, "سی میلیون تومان");
  assert.equal(toman.toman, 30_000_000);
});

test("grouping and Persian digit input", () => {
  assert.equal(groupDigits("۳۰۰۰۰۰۰"), "3,000,000");
  assert.equal(groupDigits("1234"), "1,234");
  assert.equal(groupDigits(""), "");
  assert.equal(w("۵۰۰٬۰۰۰"), "پانصد هزار");
});

test("warnings and limits", () => {
  assert.ok(checkPrice("30,000", "toman")!.warning);
  assert.ok(checkPrice("5,000,000,000", "toman")!.warning);
  assert.ok(checkPrice("1,234,565", "rial")!.warning);
  assert.throws(() => w(1.5));
  assert.equal(w(-5), "منفی پنج");
});
