/**
 * Browser-side image prep for Pip: photos are shrunk to a JPEG before upload
 * (keeps requests small and strips EXIF location data), plus a tiny thumbnail
 * for the chat history.
 */
async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through to <img> (some formats) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type ImageProblem = "heic" | "pdf" | "not-image" | "too-big" | "unreadable";

/** Why a picked file can't be sent to Pip, or null when it looks fine. Checked before decoding. */
export function imageProblem(file: File): ImageProblem | null {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (/hei[cf]/.test(type) || /\.hei[cf]$/.test(name)) return "heic";
  if (type && !type.startsWith("image/")) return "not-image";
  if (file.size > 40 * 1024 * 1024) return "too-big";
  return null;
}

/** First image file in a drop or paste, if any. */
export function imageFromTransfer(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const f of Array.from(data.files)) if (f.type.startsWith("image/") || /\.(hei[cf]|pdf)$/i.test(f.name) || f.type === "application/pdf") return f;
  return null;
}

/** Resize so the longest side is at most `max` px and encode as JPEG. */
export async function toJpegDataUrl(file: Blob, max: number, quality: number): Promise<string> {
  const src = await loadBitmap(file);
  const w = "naturalWidth" in src ? src.naturalWidth : src.width;
  const h = "naturalHeight" in src ? src.naturalHeight : src.height;
  if (!w || !h) throw new Error("unreadable image");
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  if ("close" in src) src.close();
  return canvas.toDataURL("image/jpeg", quality);
}
