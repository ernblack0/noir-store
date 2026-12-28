import { hashPassword, setSessionCookie, verifyPassword } from "@/lib/auth";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";

export const POST = route(async (req: Request) => {
  const b = (await readJson(req)) as { email?: string; code?: string; password?: string };
  const email = String(b.email || "").trim().toLowerCase();
  const code = String(b.code || "").trim().slice(0, 200);
  const next = String(b.password || "").slice(0, 200) || code;
  if (next.length < 8) throw new ApiError("رمز جدید حداقل ۸ حرف باشد.", 422);
  if (!checkRateLimit(`reset:${email}`, 10, 10 * 60 * 1000)) throw new ApiError("تلاش‌ها زیاد بود.", 429);
  const users = (await getDb()).collection("users");
  const user = await users.findOneAndUpdate({ email, resetExpires: { $gt: new Date() }, resetTries: { $lt: 5 } }, { $inc: { resetTries: 1 } });
  if (!user || !(await verifyPassword(code, String(user.resetHash)))) throw new ApiError("رمز موقت اشتباه یا منقضی است.", 401);
  await users.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(next), emailVerified: true }, $unset: { resetHash: "", resetExpires: "", resetTries: "" } });
  await setSessionCookie(String(user._id));
  return ok({ ok: true });
});
