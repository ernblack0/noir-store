# NOIR — فروشگاه آنلاین پوشاک مردانه (Next.js + MongoDB)

نسخه کامل و واقعی دموی NOIR V14: فرانت‌اند Next.js (App Router) + TypeScript، بک‌اند Route Handlers، دیتابیس MongoDB Atlas و پنل مدیریت کامل در مسیر `/admin`.

---

## ۱) چه چیزی ساخته شد

| بخش | وضعیت |
| --- | --- |
| صفحه اصلی (هیرو موج طلایی، نوار تبلیغاتی چرخشی، دسته‌بندی‌ها، استیج محصول، کالکشن‌های ادیتوریال، لوک‌بوک، مزایا، گرید محصولات، فوتر) | مطابق هویت بصری دمو |
| صفحه محصول `/product/[id]` با گالری عکس، انتخاب رنگ/سایز، موجودی واقعی، نظرات کاربران | ✔ |
| سبد خرید (مهمان: مرورگر، کاربر واردشده: ذخیره در MongoDB)، ثبت سفارش با اطلاعات ارسال، کد پیگیری | ✔ |
| علاقه‌مندی‌ها (Favorites) | ✔ |
| حساب کاربری: ثبت‌نام، ورود، خروج، لیست سفارش‌ها | ✔ |
| جستجو، پیگیری مرسوله، تأیید دریافت و بازخورد ارسال، درباره ما | ✔ |
| پشتیبانی: پاسخ خودکار به سوالات پرتکرار + ثبت تیکت و پاسخ مدیر (نمایش پاسخ در سایت) | ✔ |
| پنل مدیریت `/admin`: داشبورد آماری، محصولات (افزودن/ویرایش/حذف + آپلود چند عکس + رنگ + موجودی هر رنگ/سایز)، سفارش‌ها و تغییر وضعیت، مشتریان، پشتیبانی، نظرات، دسته‌بندی‌ها، تنظیمات سایت (پیام‌های تبلیغاتی و راه‌های ارتباطی) | ✔ |
| زبان فارسی/انگلیسی + تم روشن/تاریک | ✔ |
| امنیت: bcrypt (cost 12)، کوکی HttpOnly امضاشده با HMAC، کنترل نقش مدیر سمت سرور در همه APIهای ادمین، اعتبارسنجی Zod، محدودیت تلاش ورود | ✔ |
| سئو: متادیتای داینامیک هر محصول، `sitemap.xml`، `robots.txt` (پنل مدیریت noindex) | ✔ |
| آدرس پنل مدیر | `/admin` |

### عکس‌های محصول
- گرافیک‌های نمایشی دمو (مدل سه‌بعدی و SVG لباس‌ها) از محصولات حذف شدند.
- عکس واقعی از پنل مدیریت → محصولات → «محصول جدید/ویرایش» آپلود می‌شود (تا ۶ عکس برای هر محصول، فشرده‌سازی خودکار در مرورگر، حداکثر ۴ مگابایت).
- عکس‌ها در MongoDB (کالکشن `media`) ذخیره می‌شوند و با `/api/media/<id>` سرو می‌شوند؛ پس با Vercel هم بدون فضای ذخیره‌سازی جداگانه کار می‌کنند.
- اگر محصولی عکس نداشته باشد، یک قاب برند NOIR با پیام «بدون تصویر» نمایش داده می‌شود (نه گرافیک دمو).

### فیلم‌نامه مهاجرت (خلاصه)
1. کل دمو (یک فایل HTML شامل React بسته‌بندی‌شده، three.js و CSS) باز و همه بخش‌ها، کلاس‌های CSS، ساختار محصولات، رنگ‌ها، سایزها، جریان سبد/سفارش/پشتیبانی/ادمین استخراج شد.
2. CSS اصلی دمو (`globals.css`) بدون حذف ویژگی‌ها منتقل شد و لایه‌های تکمیلی (`noir-additions.css`) برای تصاویر واقعی، فرم پرداخت، پنل مدیریت و حالت‌های خالی اضافه شد.
3. منطق دمو که با `localStorage` و API شبیه‌سازی‌شده کار می‌کرد، با APIهای واقعی Next.js و MongoDB جایگزین شد.
4. صحنه سه‌بعدی سنگین (three.js/R3F) به موج سبک Canvas 2D تبدیل شد (همان هویت طلایی، حجم صفحه ~۱۰۰KB کمتر) و استیج محصول به نمایش عکس واقعی محصول تغییر کرد.
5. باگ‌های امنیتی و UX دمو رفع شد (پایین را ببینید).

### مشکلات دمو که رفع شد
- ثبت‌نام مدیر با کد ثابت `noir-demo` و هش رمز ساده و قابل‌حدس → bcrypt + کد راه‌اندازی از متغیر محیطی.
- ذخیره همه داده‌ها در `localStorage` مرورگر (از بین رفتن با پاک‌کردن مرورگر، قابل دستکاری) → MongoDB.
- شمردن موجودی از روی سفارش‌ها بدون کاهش واقعی و بدون جلوگیری از فروش بیش از موجودی → کاهش اتمیک `inventory` با rollback.
- ثبت سفارش بدون آدرس/شماره تماس و بدون احراز هویت → ورود اجباری، فرم ارسال، اعتبارسنجی سرور.
- دکمه‌های نمایشی و پیام «این نسخه نمایشی است» در پشتیبانی → پشتیبانی واقعی با ثبت تیکت و پاسخ مدیر.
- «درگاه پرداخت فعال نیست؛ سفارش ثبت می‌شود» به‌صورت گیج‌کننده → توضیح شفاف فرایند (ثبت سفارش، تماس برای هماهنگی پرداخت/ارسال) در فرم و FAQ.
- ترتیب تصادفی محصولات در هر بارگذاری → ترتیب ثابت و قابل مدیریت.
- متن جایگزین (alt) نداشتن عکس‌ها، نبود حالت خالی/خطا/لودینگ، و ناهماهنگی موجودی در کارت و صفحه محصول → رفع شد.
- دکمه‌های هدایت‌کننده به `/admin` بدون مسیر واقعی → پنل واقعی `/admin`.
- جداسازی تم/زبان ناهماهنگ بین فروشگاه و پنل → هر دو از یک منبع می‌خوانند.

---

## ۲) اجرای محلی

```bash
npm install
cp .env.example .env.local   # فقط MONGODB_URI را بگذارید
npm run admin                # ساخت مدیر + دسته‌بندی‌ها + تنظیمات
npm run dev                  # http://localhost:3000  |  پنل: http://localhost:3000/admin
```

**ورود پنل مدیریت (پیش‌فرض):** ایمیل `admin@noir.shop` و رمز `NoirAdmin1404!`
- تغییر رمز: `npm run admin -- --password رمزجدیدشما`
- تغییر ایمیل و رمز: `npm run admin -- --email boss@noir.shop --password رمزجدیدشما`
- افزودن ۶ محصول نمونه بدون عکس: `npm run admin -- --demo`
- `npm run seed` هم همان کار `npm run admin` را انجام می‌دهد.

برای تست سریع بدون MongoDB Atlas می‌توانید یک کلاستر رایگان Atlas بسازید (مرحله ۳) یا از MongoDB محلی استفاده کنید.

### متغیرهای محیطی
| نام | توضیح |
| --- | --- |
| `MONGODB_URI` | رشته اتصال Atlas (فقط سمت سرور) |
| `MONGODB_DB` | نام دیتابیس؛ پیش‌فرض `noir` |
| `AUTH_SECRET` | رشته تصادفی طولانی برای امضای کوکی نشست |
| `ADMIN_SETUP_CODE` | کد ساخت مدیر جدید از صفحه ورود پنل (اختیاری) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | ایمیل و رمز مدیر اول برای `npm run seed` |
| `NEXT_PUBLIC_SITE_URL` | آدرس نهایی سایت (برای sitemap و متادیتا) |

> هیچ‌کدام از این مقادیر با پیشوند `NEXT_PUBLIC_` نیستند (به‌جز آدرس سایت) و هرگز به مرورگر ارسال نمی‌شوند. `.env.local` در `.gitignore` است.

### ساخت مدیر
- روش ۱ (پیشنهادی): `npm run admin` را اجرا کنید. اگر `ADMIN_EMAIL` / `ADMIN_PASSWORD` در `.env.local` نباشد، حساب `admin@noir.shop` با رمز `NoirAdmin1404!` ساخته می‌شود.
- روش ۲: در `/admin` تب «ساخت مدیر جدید» را بزنید و کد `ADMIN_SETUP_CODE` (پیش‌فرض `NOIR-ADMIN-1404`) را وارد کنید.

---

## ۳) اتصال به MongoDB Atlas

1. در [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) یک کلاستر رایگان (M0) بسازید.
2. در بخش **Database Access** یک کاربر بسازید (رمز قوی).
3. در **Network Access** برای شروع `0.0.0.0/0` را اضافه کنید (یا IP های Vercel؛ چون Vercel IP ثابت ندارد معمولاً `0.0.0.0/0` لازم است).
4. از **Connect → Drivers** رشته اتصال را کپی و در متغیر `MONGODB_URI` بگذارید (نام دیتابیس `noir`).
5. ایندکس‌ها هنگام اولین درخواست و در `seed` خودکار ساخته می‌شوند.

### کالکشن‌ها
`products`, `inventory` (موجودی هر رنگ × سایز), `users`, `carts`, `favorites`, `orders`, `categories`, `comments` (نظرات محصول), `tickets` (پشتیبانی), `delivery_reviews`, `settings`, `media`.

---

## ۴) اجرا روی GitHub و Vercel

```bash
cd noir
git init
git add .
git commit -m "NOIR full-stack store"
# یک ریپازیتوری Private در GitHub بسازید، سپس:
git remote add origin https://github.com/<USERNAME>/<REPO>.git
git branch -M main
git push -u origin main
```

سپس در [Vercel](https://vercel.com/new):
1. ریپازیتوری Private گیت‌هاب را Import کنید (Framework: Next.js — تنظیمات پیش‌فرض درست است).
2. در **Settings → Environment Variables** این‌ها را برای Production (و در صورت تمایل Preview) ثبت کنید:
   `MONGODB_URI`, `MONGODB_DB`, `AUTH_SECRET`, `ADMIN_SETUP_CODE`, `NEXT_PUBLIC_SITE_URL` (آدرس نهایی مثل `https://noir.vercel.app`).
3. Deploy کنید.
4. مدیر را بسازید: یا متغیرهای `ADMIN_EMAIL`/`ADMIN_PASSWORD` را موقتاً اضافه و `npm run seed` را از سیستم خودتان با همان `MONGODB_URI` اجرا کنید، یا در `/admin` با `ADMIN_SETUP_CODE` حساب مدیر بسازید.
5. برای هر تغییر جدید: `git push` → Vercel خودکار Deploy می‌کند.

---

## ۵) API ها (خلاصه)

عمومی:
- `GET /api/products?kind=&q=` ، `GET /api/products/[id]`
- `GET|POST /api/products/[id]/comments`
- `POST /api/auth/register|login|logout` ، `GET /api/auth/me`
- `GET|PUT|POST /api/cart` (نیازمند ورود)
- `GET|POST /api/favorites` (نیازمند ورود)
- `GET|POST /api/orders` (نیازمند ورود) ، `GET /api/orders/track?code=`
- `POST /api/delivery-reviews`
- `GET|POST /api/support`
- `GET /api/media/[id]`

مدیر (همه سمت سرور با `requireAdmin` محافظت می‌شوند):
- `GET /api/admin/overview`
- `POST /api/admin/products` ، `PUT|DELETE /api/admin/products/[id]`
- `POST /api/admin/media`
- `PATCH /api/admin/orders/[code]`
- `PATCH /api/admin/tickets/[id]`
- `DELETE /api/admin/comments/[id]`
- `POST|PATCH|DELETE /api/admin/categories`
- `PUT /api/admin/settings`

---

## ۶) ساختار پروژه

```
noir/
├─ src/app/                 صفحات و API Route Handlers
│  ├─ page.tsx              فروشگاه
│  ├─ product/[id]/page.tsx صفحه محصول
│  ├─ admin/page.tsx        پنل مدیریت
│  └─ api/…                 بک‌اند
├─ src/components/          Storefront، ProductView، BagDrawer، AdminApp، AdminProducts، AdminSettings، ShopProvider، HeroWave، Icon
├─ src/lib/                 اتصال MongoDB، احراز هویت، اعتبارسنجی، لایه داده، ابزارها
├─ scripts/seed.mjs         ساخت مدیر/دسته‌بندی/تنظیمات
├─ .env.example
└─ README.md
```
