import { mkdir, unlink, writeFile, readFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";

/**
 * Prefer durable Postgres blobs (StoredFile) so Cursor/hosted deploys work
 * without a writable disk or S3. Legacy local files under data/uploads still read.
 */
export function isRemoteStorageEnabled(): boolean {
  return Boolean(process.env.S3_BUCKET && process.env.S3_ENDPOINT);
}

const UPLOAD_ROOT = path.join(process.cwd(), "data", "uploads");
const DB_PREFIX = "db:";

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

function isDbKey(storageKey: string) {
  return storageKey.startsWith(DB_PREFIX);
}

function dbId(storageKey: string) {
  return storageKey.slice(DB_PREFIX.length);
}

/** Normalize Photo.url / attachmentUrl to a storage key, or null if unusable. */
export function normalizeStorageKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (raw.startsWith(DB_PREFIX)) return raw;
  if (raw.startsWith("/uploads/")) return raw.slice("/uploads/".length);
  if (raw.startsWith("/")) return null;
  return raw;
}

export async function saveUpload(
  file: File,
  opts: { maxBytes: number },
): Promise<{ storageKey: string; mime: string; storage: "db" | "local" | "s3" }> {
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
      "[storage] S3_BUCKET set but remote upload not wired yet; using Postgres blob",
    );
  }

  // Durable default for Cursor hosting (ephemeral/read-only FS).
  const row = await prisma.storedFile.create({
    data: { mime: detected.mime, data: bytes },
  });
  return {
    storageKey: `${DB_PREFIX}${row.id}`,
    mime: detected.mime,
    storage: "db",
  };
}

export async function readUpload(
  storageKey: string,
): Promise<{ bytes: Buffer; mime: string }> {
  if (isDbKey(storageKey)) {
    const row = await prisma.storedFile.findUnique({
      where: { id: dbId(storageKey) },
    });
    if (!row) throw new UploadError("Файл не найден", 404);
    return { bytes: Buffer.from(row.data), mime: row.mime };
  }

  const buf = await readFile(absoluteUploadPath(storageKey));
  return { bytes: buf, mime: mimeForStorageKey(storageKey) };
}

export async function deleteUpload(storageKey: string | null | undefined) {
  if (!storageKey) return;
  if (isDbKey(storageKey)) {
    try {
      await prisma.storedFile.delete({ where: { id: dbId(storageKey) } });
    } catch {
      // missing is fine
    }
    return;
  }
  if (storageKey.includes("..") || storageKey.startsWith("/") || storageKey.includes("\\")) {
    return;
  }
  try {
    await unlink(absoluteUploadPath(storageKey));
  } catch {
    // missing file is fine
  }
}

/** Keep local disk helper for tools/scripts; unused by saveUpload on host. */
export async function saveUploadLocalOnly(
  bytes: Buffer,
  ext: string,
): Promise<string> {
  await mkdir(UPLOAD_ROOT, { recursive: true });
  const storageKey = `${Date.now()}-${randomUUID()}${ext}`;
  await writeFile(absoluteUploadPath(storageKey), bytes);
  return storageKey;
}

export function photoMediaUrl(photoId: string) {
  return `/api/media/photos/${photoId}`;
}

export function correctionMediaUrl(correctionId: string) {
  return `/api/media/corrections/${correctionId}`;
}
