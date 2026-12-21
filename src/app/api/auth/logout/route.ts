import { ok, route } from "@/lib/api";
import { clearSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const POST = route(async () => {
  await clearSessionCookie();
  return ok({ ok: true });
});
