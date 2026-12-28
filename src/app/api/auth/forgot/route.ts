import crypto from "node:crypto";
import { hashPassword } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";

export const POST = route(async (req: Request) => {
  const { email: raw } = (await readJson(req)) as { email?: string };
  const email = String(raw || "").trim().toLowerCase();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`forgot:${ip}`, 5, 10 * 60 * 1000) || !checkRateLimit(`forgot:${email}`, 1, 2 * 60 * 1000)) {
    throw new ApiError("کمی صبر کنید و دوباره امتحان کنید.", 429);
  }
  const users = (await getDb()).collection("users");
  const user = await users.findOne({ email });
  if (user) {
    const abc = "abcdefghjkmnpqrstuvwxyz23456789";
    const code = Array.from({ length: 10 }, () => abc[crypto.randomInt(abc.length)]).join("");
    await users.updateOne({ _id: user._id }, { $set: { resetHash: await hashPassword(code), resetExpires: new Date(Date.now() + 15 * 60000), resetTries: 0 } });
    await sendMail(email, "رمز موقت NOIR", `رمز موقت شما: ${code}\nاین رمز ۱۵ دقیقه اعتبار دارد. اگر درخواست نداده‌اید، این ایمیل را نادیده بگیرید.`);
  }
  return ok({ ok: true });
});
