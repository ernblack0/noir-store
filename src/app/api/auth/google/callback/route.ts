import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, route } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const url = new URL(req.url);
  const base = process.env.APP_URL || url.origin;
  const code = url.searchParams.get("code");
  const state = (await cookies()).get("g_state")?.value;
  if (!code) return NextResponse.redirect(`${base}/?panel=account`);
  if (!state || state !== url.searchParams.get("state")) throw new ApiError("درخواست نامعتبر است.", 400);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${base}/api/auth/google/callback`, grant_type: "authorization_code" }),
  });
  const token = await res.json();
  // The ID token comes straight from Google over TLS, so reading its payload is enough.
  const me = token.id_token ? JSON.parse(Buffer.from(token.id_token.split(".")[1], "base64url").toString()) : null;
  if (!me?.email || !me.email_verified) throw new ApiError("ورود با گوگل ناموفق بود.", 401);
  const email = String(me.email).toLowerCase();
  const users = (await getDb()).collection("users");
  const user = await users.findOne({ email });
  let id = user?._id;
  if (!user) id = (await users.insertOne({ email, name: String(me.name || ""), role: "customer", emailVerified: true, createdAt: new Date() })).insertedId;
  else if (!user.emailVerified && user.role !== "admin") await users.updateOne({ _id: user._id }, { $unset: { passwordHash: "" }, $set: { emailVerified: true } });
  await setSessionCookie(String(id));
  return NextResponse.redirect(`${base}/?panel=account`);
});
