import { ApiError, ok, requireAdmin, route } from "@/lib/api";
import { getDb } from "@/lib/mongo";
import { MAX_IMAGE_BYTES } from "@/lib/constants";
import { VIDEO_MAX_MB } from "@/lib/video";

export const dynamic = "force-dynamic";
// Video uploads can be up to 16 MB after browser compression.
export const maxDuration = 60;

const ALLOWED_IMAGES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const ALLOWED_VIDEOS = ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"];
const MAX_VIDEO_BYTES = VIDEO_MAX_MB * 1024 * 1024;

export const POST = route(async (req: Request) => {
  await requireAdmin();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError("فایل ارسال نشد.", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError("فایلی انتخاب نشده است.", 400);
  const isVideo = ALLOWED_VIDEOS.includes(file.type);
  if (!ALLOWED_IMAGES.includes(file.type) && !isVideo) throw new ApiError("فرمت مجاز: JPG، PNG، WebP برای عکس و MP4، WebM یا MOV برای ویدیو.", 415);
  if (file.size === 0) throw new ApiError("فایل خالی است.", 400);
  if (isVideo && file.size > MAX_VIDEO_BYTES) throw new ApiError(`حجم ویدیو بیش از حد مجاز است (حداکثر ${VIDEO_MAX_MB} مگابایت).`, 413);
  if (!isVideo && file.size > MAX_IMAGE_BYTES) throw new ApiError("حجم عکس بیش از حد مجاز است (حداکثر ۴ مگابایت).", 413);

  const buffer = Buffer.from(await file.arrayBuffer());
  const db = await getDb();
  const result = await db.collection("media").insertOne({
    contentType: file.type,
    size: buffer.length,
    data: buffer,
    createdAt: new Date(),
  });
  const id = String(result.insertedId);
  return ok({ id, url: `/api/media/${id}`, type: isVideo ? "video" : "image", size: buffer.length }, 201);
});
