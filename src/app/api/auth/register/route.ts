import { z } from "zod";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { hashPassword, isValidEmail, setSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string().min(8).max(200),
  name: z.string().trim().max(80).optional(),
  adminCode: z.string().optional(),
});

export const POST = route(async (req: Request) => {
  const body = schema.parse(await readJson(req));
  if (!isValidEmail(body.email)) throw new ApiError("ایمیل معتبر وارد کنید.", 422);

  let role: "admin" | "customer" = "customer";
  if (body.adminCode && body.adminCode.length > 0) {
    const expected = process.env.ADMIN_SETUP_CODE;
    if (!expected || body.adminCode !== expected) {
      throw new ApiError("کد دسترسی مدیر اشتباه است.", 403);
    }
    role = "admin";
  }

  const db = await getDb();
  const existing = await db.collection("users").findOne({ email: body.email });
  if (existing) throw new ApiError("این ایمیل قبلاً ثبت شده است.", 409);

  const passwordHash = await hashPassword(body.password);
  const result = await db.collection("users").insertOne({
    email: body.email,
    name: body.name || "",
    passwordHash,
    role,
    createdAt: new Date(),
  });

  await setSessionCookie(String(result.insertedId));
  return ok({ email: body.email, name: body.name || "", role }, 201);
});
