import { ObjectId } from "mongodb";
import { z } from "zod";
import { ApiError, ok, readJson, requireUser, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { toSessionUser } from "@/lib/auth";
import { normalizeDigits } from "@/lib/format";

export const dynamic = "force-dynamic";

const addressSchema = z.object({
  fullName: z.string().trim().max(80).default(""),
  phone: z
    .string()
    .trim()
    .transform(normalizeDigits)
    .refine((v) => v === "" || /^09\d{9}$/.test(v), "شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.")
    .default(""),
  city: z.string().trim().max(60).default(""),
  address: z.string().trim().max(400).default(""),
  postalCode: z.string().trim().transform(normalizeDigits).pipe(z.string().max(12)).default(""),
});

const patchSchema = z.object({
  name: z.string().trim().min(1, "نام نمی‌تواند خالی باشد.").max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.]{3,30}$/, "نام کاربری: ۳ تا ۳۰ حرف انگلیسی، عدد، نقطه یا _")
    .optional(),
  address: addressSchema.optional(),
});

/** Updates the signed-in user's display name, username (only if still empty) and default address. */
export const PATCH = route(async (req: Request) => {
  const session = await requireUser();
  const body = patchSchema.parse(await readJson(req));
  const users = (await getDb()).collection("users");
  const _id = new ObjectId(session.id);
  const current = await users.findOne({ _id });
  if (!current) throw new ApiError("حساب پیدا نشد.", 404);

  const set: Record<string, unknown> = {};
  if (body.name !== undefined) set.name = body.name;

  if (body.username !== undefined && body.username !== current.username) {
    if (current.username) throw new ApiError("نام کاربری بعد از ساخت قابل تغییر نیست.", 409);
    if (await users.findOne({ username: body.username })) throw new ApiError("این نام کاربری گرفته شده است.", 409);
    set.username = body.username;
  }

  if (body.address !== undefined) {
    const a = body.address;
    const filled = [a.fullName, a.phone, a.city, a.address, a.postalCode].some(Boolean);
    if (filled) {
      if (a.fullName.length < 3) throw new ApiError("نام و نام خانوادگی گیرنده را کامل بنویسید.", 422);
      if (!a.phone) throw new ApiError("شماره موبایل گیرنده را وارد کنید.", 422);
      if (a.city.length < 2) throw new ApiError("شهر را وارد کنید.", 422);
      if (a.address.length < 10) throw new ApiError("نشانی را کامل‌تر بنویسید.", 422);
      set.address = a;
    } else {
      await users.updateOne({ _id }, { $unset: { address: "" } });
    }
  }

  if (Object.keys(set).length) await users.updateOne({ _id }, { $set: set });
  const fresh = await users.findOne({ _id });
  return ok(toSessionUser(fresh as Record<string, unknown>));
});
