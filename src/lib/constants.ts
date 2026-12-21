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
};

export const LOW_STOCK_THRESHOLD = 3;
export const MAX_PRODUCT_IMAGES = 6;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const SESSION_COOKIE = "noir_session";
export const SESSION_DAYS = 30;
