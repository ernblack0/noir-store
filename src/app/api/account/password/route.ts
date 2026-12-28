import { ObjectId } from "mongodb";
import { z } from "zod";
import { ApiError, ok, readJson, requireUser, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  current: z.string().max(200).optional().default(""),
  next: z.string().min(8, "رمز جدید حداقل ۸ حرف باشد.").max(200),
});

/** Changes the password. Accounts created with Google (no password yet) can set one without a current password. */
export const POST = route(async (req: Request) => {
  const session = await requireUser();
  if (!checkRateLimit(`pw:${session.id}`, 8, 10 * 60 * 1000)) {
    throw new ApiError("تلاش‌ها زیاد بود. چند دقیقه بعد دوباره امتحان کنید.", 429);
  }
  const body = schema.parse(await readJson(req));
  const users = (await getDb()).collection("users");
  const _id = new ObjectId(session.id);
  const user = await users.findOne({ _id });
  if (!user) throw new ApiError("حساب پیدا نشد.", 404);

  if (user.passwordHash) {
    if (!body.current || !(await verifyPassword(body.current, String(user.passwordHash)))) {
      throw new ApiError("رمز فعلی اشتباه است.", 401);
    }
    if (body.current === body.next) throw new ApiError("رمز جدید باید با رمز فعلی فرق داشته باشد.", 422);
  }

  await users.updateOne(
    { _id },
    { $set: { passwordHash: await hashPassword(body.next) }, $unset: { resetHash: "", resetExpires: "", resetTries: "" } }
  );
  return ok({ ok: true });
});
