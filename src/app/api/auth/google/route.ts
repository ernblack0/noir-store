import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ApiError, route } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id) throw new ApiError("ورود با گوگل هنوز تنظیم نشده است.", 503);
  const state = crypto.randomBytes(16).toString("hex");
  const base = process.env.APP_URL || new URL(req.url).origin;
  const q = new URLSearchParams({ client_id: id, redirect_uri: `${base}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state });
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
  res.cookies.set("g_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
});
