/**
 * NOIR admin + seed script
 *
 * Usage: npm run admin                              (creates/updates admin + categories + settings)
 *        npm run admin -- --password NewPass123!   (changes the admin password)
 *        npm run admin -- --email boss@noir.shop --password NewPass123!
 *        npm run admin -- --demo                   (also adds the 6 starter products without photos)
 *
 * Needs MONGODB_URI (and MONGODB_DB) in .env.local.
 * Default admin: admin@noir.shop / NoirAdmin1404!
 */
import { MongoClient } from "mongodb";
import bcrypt from "bcryptjs";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is missing. Add it to .env.local first.");
  process.exit(1);
}

const args = process.argv.slice(2);
function flagValue(name) {
  const i = args.indexOf(name);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith("--")) return args[i + 1];
  const pref = args.find((a) => a.startsWith(name + "="));
  return pref ? pref.slice(name.length + 1) : "";
}

const DEFAULT_EMAIL = "admin@noir.shop";
const DEFAULT_PASSWORD = "NoirAdmin1404!";
const email = (flagValue("--email") || process.env.ADMIN_EMAIL || DEFAULT_EMAIL).trim().toLowerCase();
const password = flagValue("--password") || process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD;
const withDemo = args.includes("--demo");

const client = await MongoClient.connect(uri);
const db = client.db(process.env.MONGODB_DB || "noir");

const categories = [
  { key: "jacket", name: { fa: "کاپشن و کت", en: "Jackets" }, order: 1 },
  { key: "tee", name: { fa: "تیشرت", en: "T-shirts" }, order: 2 },
  { key: "trousers", name: { fa: "شلوار", en: "Trousers" }, order: 3 },
];

for (const c of categories) {
  await db.collection("categories").updateOne(
    { key: c.key },
    { $setOnInsert: { ...c, createdAt: new Date() } },
    { upsert: true }
  );
}
console.log("✓ categories ready");

if (password.length < 8) {
  console.error("Password must be at least 8 characters.");
  await client.close();
  process.exit(1);
}
const passwordHash = await bcrypt.hash(password, 12);
const existing = await db.collection("users").findOne({ email });
if (existing) {
  await db.collection("users").updateOne({ email }, { $set: { passwordHash, role: "admin" } });
  console.log(`✓ admin account updated: ${email}`);
} else {
  await db.collection("users").insertOne({
    email,
    name: "NOIR Admin",
    passwordHash,
    role: "admin",
    createdAt: new Date(),
  });
  console.log(`✓ admin account created: ${email}`);
}

console.log("");
console.log("==================================================");
console.log("  NOIR admin login");
console.log("  Panel : http://localhost:3000/admin");
console.log(`  Email : ${email}`);
console.log(`  Pass  : ${password}`);
console.log("==================================================");
console.log("");

if (withDemo) {
  const demo = [
    ["bomber", "jacket", "بامبر چرم", "Leather Bomber", 54600000, "cognac", "NOIR Atelier", "چرم طبیعی، زیپ دوطرفه", "Full-grain leather, two-way zip"],
    ["rider", "jacket", "کت موتوری", "Rider Jacket", 59800000, "black", "NOIR Atelier", "چرم بره، فیت جذب", "Lambskin, slim fit"],
    ["tee", "tee", "تیشرت سنگین", "Heavy Tee", 3900000, "sand", "NOIR Basics", "نخ پنبه ۲۴۰ گرمی", "240gsm cotton"],
    ["pocket", "tee", "تیشرت جیب‌دار", "Pocket Tee", 4500000, "olive", "NOIR Basics", "پنبه، فیت آزاد", "Cotton, relaxed fit"],
    ["pleat", "trousers", "شلوار پیلی‌دار", "Pleated Trousers", 12800000, "chocolate", "NOIR Studio", "پشم سبک، دمپا راسته", "Light wool, straight leg"],
    ["chino", "trousers", "شلوار کتان", "Chino", 9800000, "sand", "NOIR Studio", "کتان کشی، فیت معمولی", "Stretch cotton, regular fit"],
  ];
  const allColors = ["cognac", "black", "chocolate", "sand", "olive"];
  let order = (await db.collection("products").countDocuments()) + 1;
  for (const [slug, kind, fa, en, price, color, brand, infoFa, infoEn] of demo) {
    const exists = await db.collection("products").findOne({ slug });
    if (exists) continue;
    const res = await db.collection("products").insertOne({
      slug,
      kind,
      name: { fa, en },
      info: { fa: infoFa, en: infoEn },
      brand,
      price,
      color,
      colors: allColors,
      images: [],
      order: order++,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const id = String(res.insertedId);
    const rows = [];
    for (const c of allColors) {
      for (const s of ["M", "L", "XL"]) rows.push({ productId: id, color: c, size: s, qty: s === "XL" ? 3 : 8 });
    }
    await db.collection("inventory").insertMany(rows);
    console.log(`✓ demo product added: ${en}`);
  }
  console.log("! Demo products have no photos. Add real photos from /admin → محصولات.");
}

// Indexes
await Promise.all([
  db.collection("users").createIndex({ email: 1 }, { unique: true }),
  db.collection("inventory").createIndex({ productId: 1, color: 1, size: 1 }, { unique: true }),
  db.collection("carts").createIndex({ userId: 1 }, { unique: true }),
  db.collection("favorites").createIndex({ userId: 1 }, { unique: true }),
  db.collection("orders").createIndex({ code: 1 }, { unique: true }),
  db.collection("categories").createIndex({ key: 1 }, { unique: true }),
]);
console.log("✓ indexes ready");
await db.collection("settings").updateOne(
  { _id: "site" },
  {
    $setOnInsert: {
      promos: [
        { eyebrow: "NOIR / THE NEW STANDARD", fa: "استایل متفاوت، انتخابی ماندگار؛ کالکشن جدید مردانه NOIR را کشف کن.", en: "A considered wardrobe. Discover the latest NOIR menswear collection." },
        { eyebrow: "NOIR / FIND YOUR FORM", fa: "از تیشرت روزمره تا لایه‌های زمستانی؛ استایل خودت را بساز.", en: "From everyday essentials to elevated layers. Find your signature look." },
      ],
      support: { phone: "", email: "", instagram: "", telegram: "", hours: "هر روز ۹ تا ۲۱" },
      shippingNote: { fa: "ارسال ۲ تا ۵ روز کاری در سراسر کشور؛ مرجوعی تا ۱۵ روز.", en: "Delivery in 2–5 working days; 15-day returns." },
    },
  },
  { upsert: true }
);
console.log("✓ site settings ready");
await client.close();
process.exit(0);
