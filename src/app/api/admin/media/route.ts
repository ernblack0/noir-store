import { ApiError, ok, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { MAX_IMAGE_BYTES } from "@/lib/constants";

export const dynamic = "force-dynamic";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export const POST = route(async (req: Request) => {
  await requireAdmin();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError("فایل ارسال نشد.", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError("عکسی انتخاب نشده است.", 400);
  if (!ALLOWED.includes(file.type)) throw new ApiError("فرمت عکس باید JPG، PNG یا WebP باشد.", 415);
  if (file.size === 0) throw new ApiError("فایل خالی است.", 400);
  if (file.size > MAX_IMAGE_BYTES) throw new ApiError("حجم عکس بیش از حد مجاز است (حداکثر ۴ مگابایت).", 413);

  const buffer = Buffer.from(await file.arrayBuffer());
  const db = await getDb();
  const result = await db.collection("media").insertOne({
    contentType: file.type,
    size: buffer.length,
    data: buffer,
    createdAt: new Date(),
  });
  const id = String(result.insertedId);
  return ok({ id, url: `/api/media/${id}` }, 201);
});
