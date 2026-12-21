import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) return new Response("Not found", { status: 404 });
  try {
    const db = await getDb();
    const doc = await db.collection("media").findOne({ _id: new ObjectId(id) });
    if (!doc?.data) return new Response("Not found", { status: 404 });
    const bytes: Uint8Array = doc.data.buffer ? new Uint8Array(doc.data.buffer) : new Uint8Array(doc.data);
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": String(doc.contentType || "image/jpeg"),
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("[media] error:", err);
    return new Response("Server error", { status: 500 });
  }
}
