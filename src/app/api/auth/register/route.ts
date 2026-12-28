import { z } from "zod";
import { ApiError, ok, readJson, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { hashPassword, isValidEmail, setSessionCookie, toSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string().min(8).max(200),
  name: z.string().trim().max(80).optional(),
});

export const POST = route(async (req: Request) => {
  const body = schema.parse(await readJson(req));
  if (!isValidEmail(body.email)) throw new ApiError("ایمیل معتبر وارد کنید.", 422);


  const db = await getDb();
  const existing = await db.collection("users").findOne({ email: body.email });
  if (existing) throw new ApiError("این ایمیل قبلاً ثبت شده است.", 409);

  const username = body.name?.toLowerCase() || "";
  if (username && !/^[a-z0-9_.]{3,30}$/.test(username)) throw new ApiError("نام کاربری: ۳ تا ۳۰ حرف انگلیسی، عدد، نقطه یا _", 422);
  if (username && (await db.collection("users").findOne({ username }))) throw new ApiError("این نام کاربری گرفته شده است.", 409);

  const passwordHash = await hashPassword(body.password);
  const doc = {
    email: body.email,
    name: body.name || "",
    ...(username && { username }),
    passwordHash,
    role: "customer",
    createdAt: new Date(),
  };
  const result = await db.collection("users").insertOne(doc);

  await setSessionCookie(String(result.insertedId));
  return ok(toSessionUser({ ...doc, _id: result.insertedId }), 201);
});
