import { ApiError, ok, requireAdmin, route } from "@/lib/api";
import { getUsdRate } from "@/lib/usd-rate";

export const dynamic = "force-dynamic";

/** Admin only. Cheap to poll every 2 s because the server caches the upstream call for 2 s. */
export const GET = route(async () => {
  await requireAdmin();
  try {
    return ok(await getUsdRate());
  } catch (e) {
    throw new ApiError((e as Error).message, 502);
  }
});
