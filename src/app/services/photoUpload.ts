/**
 * Every photo is shrunk on the phone before it is uploaded.
 *
 * Why (Jake, 2026-12-11, "Choose a photo" -> "Upload failed (413)"): the
 * backend runs as a Vercel function, and Vercel rejects request bodies past
 * ~4.5 MB BEFORE Express ever sees them — measured live against
 * /api/v1/ai/log-photo: 4 MiB multipart reached Express (401 JSON), 4.4 MiB
 * got a text/plain 413 "FUNCTION_PAYLOAD_TOO_LARGE". Express's own limits
 * (multer 20 MB, JSON 10 MB) never get a say. A raw iPhone screenshot PNG or
 * camera photo easily crosses that, and because the 413 is not JSON the UI
 * could only show a useless fallback.
 *
 * So: decode in the browser (which also turns iPhone HEIC into something the
 * server accepts, honours EXIF orientation, and drops EXIF/location on
 * re-encode), resize to a sane long side, and walk JPEG quality — then
 * dimensions — down until the bytes fit a budget that is comfortably under
 * the measured ceiling, even for 5 photos in one request.
 */

/** Total photo bytes allowed in one request: well under the measured
 *  Vercel ceiling (4 MiB passed, 4.4 MiB was rejected), leaving room for
 *  multipart boundaries and the other form fields. */
export const PHOTO_REQUEST_BUDGET_BYTES = 3_500_000;
/** One photo never needs more than this, however few are being sent. */
export const PHOTO_MAX_BYTES = 1_000_000;

export const PHOTO_TOO_LARGE = 'That photo was too large to upload — choose a smaller one.';
export const PHOTO_UNREADABLE = 'That photo could not be read on this phone — try another one.';

export interface ShrinkOptions {
  /** Long side in pixels (1600 keeps a meal readable for the AI). */
  maxDimension?: number;
  /** Byte budget for this one photo. */
  maxBytes?: number;
}

/** Per-photo budget when `count` photos share one request (5 -> 700 KB). */
export function photoBudgetPerFile(count: number): number {
  const n = Math.max(1, Math.floor(count) || 1);
  return Math.min(PHOTO_MAX_BYTES, Math.floor(PHOTO_REQUEST_BUDGET_BYTES / n));
}

/** Fit w x h inside `maxDimension` on the long side; never upscale. */
export function fitDimensions(width: number, height: number, maxDimension: number): { width: number; height: number } {
  const scale = Math.min(1, maxDimension / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const QUALITIES = [0.85, 0.78, 0.7, 0.6, 0.5];
const SCALES = [1, 0.8, 0.64, 0.5, 0.4, 0.3];

/**
 * The sizing ladder, with the encoder injected so it is testable without a
 * canvas: try the full size at falling JPEG quality, then smaller
 * dimensions, and return the first encode inside the budget. Null when
 * nothing fits (the caller says so plainly instead of uploading anyway).
 */
export async function encodeWithinBudget(
  source: { width: number; height: number },
  { maxDimension = 1200, maxBytes = PHOTO_MAX_BYTES }: ShrinkOptions,
  encode: (width: number, height: number, quality: number) => Promise<Blob | null>,
): Promise<Blob | null> {
  const base = fitDimensions(source.width, source.height, maxDimension);
  for (const scale of SCALES) {
    const width = Math.max(1, Math.round(base.width * scale));
    const height = Math.max(1, Math.round(base.height * scale));
    for (const quality of QUALITIES) {
      const blob = await encode(width, height, quality);
      if (blob && blob.size <= maxBytes) return blob;
      if (!blob) return null; // encoder itself is broken; more tries won't help
    }
  }
  return null;
}

type Decoded = { width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void };

async function decode(file: File): Promise<Decoded | null> {
  if (typeof createImageBitmap === 'function') {
    // 'from-image' applies EXIF orientation (a sideways phone photo stays
    // upright). Older Safari rejects the option — fall back, then to <img>.
    for (const options of [{ imageOrientation: 'from-image' } as ImageBitmapOptions, undefined]) {
      try {
        const bitmap = await createImageBitmap(file, options);
        return {
          width: bitmap.width, height: bitmap.height,
          draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
          close: () => bitmap.close(),
        };
      } catch { /* try the next way in */ }
    }
  }
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode(); // browsers apply EXIF orientation to <img> by default
      if (!img.naturalWidth) return null;
      return {
        width: img.naturalWidth, height: img.naturalHeight,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        close: () => {},
      };
    } finally { URL.revokeObjectURL(url); }
  } catch { return null; }
}

const PASSTHROUGH_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * One upload-ready photo: a JPEG File inside the budget, named .jpg.
 * A photo this phone cannot decode is only sent as-is when it is already
 * small and a format the server accepts — never a huge raw file.
 */
export async function shrinkPhoto(file: File, options: ShrinkOptions = {}): Promise<File> {
  const maxBytes = options.maxBytes ?? PHOTO_MAX_BYTES;
  const decoded = await decode(file);
  if (!decoded) {
    if (file.size <= maxBytes && PASSTHROUGH_TYPES.includes(file.type)) return file;
    throw new Error(PHOTO_UNREADABLE);
  }
  try {
    const blob = await encodeWithinBudget(decoded, options, (width, height, quality) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return Promise.resolve(null);
      ctx.fillStyle = '#fff'; // transparent PNGs would otherwise go black
      ctx.fillRect(0, 0, width, height);
      decoded.draw(ctx, width, height);
      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    });
    if (!blob) throw new Error(PHOTO_TOO_LARGE);
    const base = (file.name || 'photo').replace(/\.[^.]*$/, '') || 'photo';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } finally { decoded.close(); }
}

/** Photos sharing one request, each inside its share of the budget. */
export async function shrinkPhotos(files: File[], options: ShrinkOptions = {}): Promise<File[]> {
  const maxBytes = options.maxBytes ?? photoBudgetPerFile(files.length);
  const out: File[] = [];
  for (const file of files) out.push(await shrinkPhoto(file, { ...options, maxBytes }));
  return out;
}

/** Shrunk photo as a data URL, for the JSON photo endpoints (base64 adds a
 *  third again, so callers budget the binary size, not the string). */
export async function shrinkPhotoDataUrl(file: File, options: ShrinkOptions = {}): Promise<string> {
  const shrunk = await shrinkPhoto(file, options);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(PHOTO_UNREADABLE));
    reader.readAsDataURL(shrunk);
  });
}
