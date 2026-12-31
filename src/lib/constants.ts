import type { ColorDef, SiteSettings, Localized } from "./types";

export const COLORS: ColorDef[] = [
  { id: "cognac", name: { fa: "کنیاکی", en: "Cognac" }, hex: "#8A5134" },
  { id: "black", name: { fa: "مشکی", en: "Black" }, hex: "#2a2a29" },
  { id: "chocolate", name: { fa: "شکلاتی", en: "Chocolate" }, hex: "#4a2f24" },
  { id: "sand", name: { fa: "شنی", en: "Sand" }, hex: "#C9AD87" },
  { id: "olive", name: { fa: "زیتونی", en: "Olive" }, hex: "#5C6041" },
];

export const SIZES = ["M", "L", "XL"] as const;

export const DEFAULT_CATEGORIES: { key: string; name: Localized; order: number }[] = [
  { key: "jacket", name: { fa: "کاپشن و کت", en: "Jackets" }, order: 1 },
  { key: "tee", name: { fa: "تیشرت", en: "T-shirts" }, order: 2 },
  { key: "trousers", name: { fa: "شلوار", en: "Trousers" }, order: 3 },
];

export const ORDER_STATUS: { fa: string; en: string }[] = [
  { fa: "ثبت شده", en: "New" },
  { fa: "آماده‌سازی", en: "Packing" },
  { fa: "ارسال شده", en: "Shipped" },
  { fa: "تحویل شده", en: "Delivered" },
];

export const DEFAULT_SETTINGS: SiteSettings = {
  promos: [
    {
      eyebrow: "NOIR / THE NEW STANDARD",
      fa: "استایل متفاوت، انتخابی ماندگار؛ کالکشن جدید مردانه NOIR را کشف کن.",
      en: "A considered wardrobe. Discover the latest NOIR menswear collection.",
    },
    {
      eyebrow: "NOIR / FIND YOUR FORM",
      fa: "از تیشرت روزمره تا لایه‌های زمستانی؛ استایل خودت را بساز.",
      en: "From everyday essentials to elevated layers. Find your signature look.",
    },
    {
      eyebrow: "NOIR / SELECTED FOR YOU",
      fa: "جزئیات مهم‌اند؛ رنگ، فرم و کیفیت را در کالکشن NOIR ببین.",
      en: "Details make the difference. Explore the NOIR edit.",
    },
    {
      eyebrow: "NOIR / LIMITED EDITION",
      fa: "انتخاب‌های منتخب این فصل را از دست نده؛ همین حالا محصولات را ببین.",
      en: "Explore this season’s selected pieces. Shop the collection.",
    },
  ],
  support: {
    phone: "",
    email: "",
    instagram: "",
    telegram: "",
    hours: "هر روز ۹ تا ۲۱",
  },
  shippingNote: {
    fa: "ارسال ۲ تا ۵ روز کاری در سراسر کشور؛ مرجوعی تا ۱۵ روز.",
    en: "Delivery in 2–5 working days; 15-day returns.",
  },
  tryonLimit: 5,
};

export const DEFAULT_TRYON_LIMIT = 5;
export const MAX_TRYON_LIMIT = 200;

export const LOW_STOCK_THRESHOLD = 3;
export const MAX_PRODUCT_IMAGES = 8;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const SESSION_COOKIE = "noir_session";
export const SESSION_DAYS = 30;

const NAMED = "ffffff:سفید:White,111111:مشکی:Black,808080:خاکستری:Grey,c62828:قرمز:Red,6d1f2c:زرشکی:Burgundy,e8739a:صورتی:Pink,ef7d22:نارنجی:Orange,f2c230:زرد:Yellow,2e8b57:سبز:Green,5c6041:زیتونی:Olive,1f3a66:سرمه‌ای:Navy,3f7fe0:آبی:Blue,7ec8e3:آبی روشن:Sky,7b4bb3:بنفش:Purple,6b4226:قهوه‌ای:Brown,c9ad87:شنی:Sand,f1e9da:کرم:Cream".split(",").map((x) => x.split(":"));
const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
export function colorDef(id: string): ColorDef {
  const [code, label] = id.split("~");
  if (label) return { id, hex: code, name: { fa: label, en: label } };
  const preset = COLORS.find((c) => c.id === id);
  if (preset || !/^#[0-9a-f]{6}$/.test(id)) return preset || COLORS[3];
  const v = rgb(id.slice(1));
  const dist = (h: string) => rgb(h).reduce((s, n, i) => s + (n - v[i]) ** 2, 0);
  const [, fa, en] = NAMED.reduce((a, b) => (dist(b[0]) < dist(a[0]) ? b : a));
  return { id, hex: id, name: { fa, en } };
}
export const PHOTO_SLOTS = ["جلو (کاور)", "پشت", "پهلو", "جزئیات"];


export const manualColors = (colors: string[]) => colors.filter((c) => c.startsWith("#"));
