import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getCurrentUser } from "./auth";
import type { SessionUser } from "./types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json({ error: first?.message || "Invalid input" }, { status: 422 });
  }
  const message = err instanceof Error ? err.message : "Unexpected error";
  if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) {
    console.error("[api] configuration error:", message);
    return NextResponse.json({ error: "سرویس به‌درستی تنظیم نشده است." }, { status: 503 });
  }
  console.error("[api] error:", err);
  return NextResponse.json({ error: "خطای سرور. دوباره تلاش کنید." }, { status: 500 });
}

type Handler<C> = (req: Request, ctx: C) => Promise<NextResponse>;

export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError("درخواست نامعتبر است.", 400);
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError("ابتدا وارد حساب کاربری شوید.", 401);
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError("برای این کار باید مدیر وارد شود.", 401);

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail) {
    throw new ApiError("تنظیمات دسترسی مدیر انجام نشده است.", 503);
  }

  if (
    user.role !== "admin" ||
    user.email.trim().toLowerCase() !== adminEmail
  ) {
    throw new ApiError("دسترسی غیرمجاز.", 403);
  }

  return user;
}
