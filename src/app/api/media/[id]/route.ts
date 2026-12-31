import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!ObjectId.isValid(id)) return new Response("Not found", { status: 404 });
  try {
    const db = await getDb();
    const doc = await db.collection("media").findOne({ _id: new ObjectId(id) });
    if (!doc?.data) return new Response("Not found", { status: 404 });
    const bytes: Uint8Array = doc.data.buffer ? new Uint8Array(doc.data.buffer) : new Uint8Array(doc.data);
    const type = String(doc.contentType || "image/jpeg");
    const total = bytes.byteLength;
    const baseHeaders: Record<string, string> = {
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    };

    // Range requests let browsers stream and loop video without downloading it again.
    const range = req.headers.get("range");
    const m = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
      let end = m[1] && m[2] ? Number(m[2]) : total - 1;
      if (!Number.isFinite(start) || start < 0) start = 0;
      if (!Number.isFinite(end) || end >= total) end = total - 1;
      if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
      const part = bytes.subarray(start, end + 1);
      return new Response(Buffer.from(part), {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${total}`,
          "Content-Length": String(part.byteLength),
        },
      });
    }

    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: { ...baseHeaders, "Content-Length": String(total) },
    });
  } catch (err) {
    console.error("[media] error:", err);
    return new Response("Server error", { status: 500 });
  }
}
