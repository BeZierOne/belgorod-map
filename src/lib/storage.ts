import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

/**
 * Private local storage under data/uploads (not Next static public/).
 * Bytes are served only via /api/media/* with visibility checks.
 */
export function isRemoteStorageEnabled(): boolean {
  return Boolean(process.env.S3_BUCKET && process.env.S3_ENDPOINT);
}

const UPLOAD_ROOT = path.join(process.cwd(), "data", "uploads");

const IMAGE_TYPES: Array<{
  ext: string;
  mime: string;
  match: (buf: Buffer) => boolean;
}> = [
  {
    ext: ".jpg",
    mime: "image/jpeg",
    match: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: ".png",
    mime: "image/png",
    match: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    ext: ".gif",
    mime: "image/gif",
    match: (b) =>
      b.length >= 6 &&
      b[0] === 0x47 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x38 &&
      (b[4] === 0x37 || b[4] === 0x39) &&
      b[5] === 0x61,
  },
  {
    ext: ".webp",
    mime: "image/webp",
    match: (b) =>
      b.length >= 12 &&
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP",
  },
];

export class UploadError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function detectImage(buf: Buffer) {
  return IMAGE_TYPES.find((t) => t.match(buf)) ?? null;
}

export function absoluteUploadPath(storageKey: string): string {
  const base = path.resolve(UPLOAD_ROOT);
  const resolved = path.resolve(UPLOAD_ROOT, storageKey);
  if (!resolved.startsWith(base + path.sep) && resolved !== base) {
    throw new UploadError("Некорректный путь", 400);
  }
  return resolved;
}

export function mimeForStorageKey(storageKey: string): string {
  const ext = path.extname(storageKey).toLowerCase();
  return IMAGE_TYPES.find((t) => t.ext === ext)?.mime ?? "application/octet-stream";
}

export async function saveUpload(
  file: File,
  opts: { maxBytes: number },
): Promise<{ storageKey: string; mime: string; storage: "local" | "s3" }> {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new UploadError("Пустой файл");
  }
  if (file.size > opts.maxBytes) {
    throw new UploadError(
      `Файл слишком большой (макс. ${Math.floor(opts.maxBytes / (1024 * 1024))} МБ)`,
      413,
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.byteLength > opts.maxBytes) {
    throw new UploadError("Файл слишком большой", 413);
  }

  const detected = detectImage(bytes);
  if (!detected) {
    throw new UploadError("Допустимы только JPEG, PNG, GIF или WebP");
  }

  if (isRemoteStorageEnabled()) {
    console.warn(
      "[storage] S3_BUCKET set but remote upload not wired yet; saving locally",
    );
  }

  const storageKey = `${Date.now()}-${randomUUID()}${detected.ext}`;
  await mkdir(UPLOAD_ROOT, { recursive: true });
  await writeFile(absoluteUploadPath(storageKey), bytes);
  return { storageKey, mime: detected.mime, storage: "local" };
}

export async function deleteUpload(storageKey: string | null | undefined) {
  if (!storageKey) return;
  // Legacy public/ paths are ignored; only private keys are deleted.
  if (storageKey.includes("..") || storageKey.startsWith("/") || storageKey.includes("\\")) {
    return;
  }
  try {
    await unlink(absoluteUploadPath(storageKey));
  } catch {
    // missing file is fine
  }
}

export function photoMediaUrl(photoId: string) {
  return `/api/media/photos/${photoId}`;
}

export function correctionMediaUrl(correctionId: string) {
  return `/api/media/corrections/${correctionId}`;
}
