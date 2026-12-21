import { ok, requireAdmin, route } from "@/lib/api";
import { getAdminOverview } from "@/lib/data";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireAdmin();
  return ok(await getAdminOverview());
});
