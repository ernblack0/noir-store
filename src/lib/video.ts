/**
 * In-browser video compression — no external website, no server cost, the original file never leaves the device
 * until it is already small. The clip is redrawn on a canvas and re-recorded at a lower resolution and bitrate
 * (posters play muted, so audio is not kept). This keeps the site fast and uploads light.
 */
export type CompressVideoOptions = {
  /** longest side in pixels (default 1280) */
  maxDim?: number;
  /** words shown per second target (default 24) */
  fps?: number;
  /** video bitrate in bits per second (default 1.6 Mbps) */
  bitrate?: number;
  /** trim clips longer than this many seconds (default 30) */
  maxSeconds?: number;
  /** 0..1 progress callback */
  onProgress?: (ratio: number) => void;
};

export const VIDEO_MAX_MB = 16;
const ALLOWED_VIDEO = ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"];

/** True for MP4, WebM and phone MOV/M4V clips (phones often send an empty MIME type, so the extension is checked too). */
export function isVideoFile(file: File): boolean {
  return ALLOWED_VIDEO.includes(file.type) || (file.type === "" && /\.(mp4|webm|mov|m4v)$/i.test(file.name));
}

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const list = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  return list.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

/** Re-encode a video at a smaller size in the browser. Returns the compressed clip (WebM). */
export async function compressVideo(file: File, opts: CompressVideoOptions = {}): Promise<Blob> {
  const { maxDim = 1280, fps = 24, bitrate = 1_600_000, maxSeconds = 30, onProgress } = opts;
  if (!isVideoFile(file)) throw new Error("فرمت ویدیو باید MP4، WebM یا MOV باشد.");
  const mime = pickMime();
  if (!mime || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) {
    throw new Error("مرورگر شما فشرده‌سازی ویدیو را پشتیبانی نمی‌کند. با کروم یا اج امتحان کنید.");
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("این ویدیو قابل خواندن نیست."));
    });

    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
    const w = even(vw * scale);
    const h = even(vh * scale);
    const duration = Math.min(maxSeconds, Number.isFinite(video.duration) && video.duration > 0 ? video.duration : maxSeconds);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("مرورگر شما از پردازش ویدیو پشتیبانی نمی‌کند.");
    ctx.imageSmoothingQuality = "high";

    const stream = canvas.captureStream(fps);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start(250);
    await video.play();

    await new Promise<void>((resolve) => {
      let raf = 0;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        resolve();
      };
      const draw = () => {
        if (done) return;
        ctx.drawImage(video, 0, 0, w, h);
        const t = video.currentTime || 0;
        onProgress?.(Math.min(1, t / duration));
        if (video.ended || t >= duration) return finish();
        raf = requestAnimationFrame(draw);
      };
      video.onended = finish;
      raf = requestAnimationFrame(draw);
      // Safety stop for browsers that stall on the last frame.
      window.setTimeout(finish, (duration + 8) * 1000);
    });

    video.pause();
    recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    await stopped;
    const compiled = new Blob(chunks, { type: mime.split(";")[0] });
    if (!compiled.size) throw new Error("فشرده‌سازی ویدیو ناموفق بود.");
    onProgress?.(1);
    return compiled;
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
  }
}

/** Small JPEG still from a video file (used as thumbnail / poster). */
export function videoStill(file: Blob, at = 0.4, width = 1280): Promise<string> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const cleanup = () => URL.revokeObjectURL(url);
    v.onloadeddata = () => {
      v.currentTime = Math.min(at, Math.max(0, (v.duration || 1) / 2));
    };
    v.onseeked = () => {
      try {
        const w = Math.min(width, v.videoWidth || width);
        const c = document.createElement("canvas");
        c.width = w;
        c.height = Math.round((w * (v.videoHeight || w)) / (v.videoWidth || w));
        c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
        cleanup();
        resolve(c.toDataURL("image/jpeg", 0.78));
      } catch {
        cleanup();
        resolve("");
      }
    };
    v.onerror = () => {
      cleanup();
      resolve("");
    };
    v.src = url;
  });
}

export const formatMB = (bytes: number) => `${(bytes / (1024 * 1024)).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} MB`;
