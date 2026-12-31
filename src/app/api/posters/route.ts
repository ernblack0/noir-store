import { ok, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import type { HeroPoster } from "@/lib/hero-posters";

const MAX_POSTERS = 5;

export const dynamic = "force-dynamic";

/** Public hero posters saved by the admin. An empty list means "use the built-in typographic posters". */
export const GET = route(async () => {
  try {
    const db = await getDb();
    const doc = await db.collection("settings").findOne({ _id: "hero_posters" as never });
    const list = Array.isArray(doc?.posters) ? (doc!.posters as HeroPoster[]).slice(0, MAX_POSTERS) : [];
    return ok({ posters: list });
  } catch {
    return ok({ posters: [] });
  }
});
