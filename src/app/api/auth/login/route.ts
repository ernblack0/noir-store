import { z } from "zod";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { isValidEmail, setSessionCookie, verifyPassword } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string().min(1).max(200),
});

export const POST = route(async (req: Request) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`login:${ip}`, 15, 10 * 60 * 1000)) {
    throw new ApiError("تلاش‌های ورود زیاد بود. چند دقیقه بعد دوباره امتحان کنید.", 429);
  }
  const body = schema.parse(await readJson(req));
  if (!isValidEmail(body.email)) throw new ApiError("ایمیل یا رمز اشتباه است.", 401);

  const db = await getDb();
  const user = await db.collection("users").findOne({ email: body.email });
  if (!user || !(await verifyPassword(body.password, String(user.passwordHash)))) {
    throw new ApiError("ایمیل یا رمز اشتباه است.", 401);
  }
  await setSessionCookie(String(user._id));
  return ok({
    email: String(user.email),
    name: String(user.name || ""),
    role: user.role === "admin" ? "admin" : "customer",
  });
});
