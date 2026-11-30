import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

/**
 * MVP: store under /public/uploads.
 * Env hooks for S3/R2 (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY, S3_PUBLIC_URL)
 * are reserved for production — when S3_BUCKET is set, callers should prefer remote upload
 * (stubbed here with a clear message so deploy can wire AWS SDK / R2 later).
 */
export function isRemoteStorageEnabled(): boolean {
  return Boolean(process.env.S3_BUCKET && process.env.S3_ENDPOINT);
}

export async function saveUpload(
  file: File,
): Promise<{ url: string; storage: "local" | "s3" }> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = path.extname(file.name) || ".jpg";
  const name = `${Date.now()}-${randomUUID()}${ext}`;

  if (isRemoteStorageEnabled()) {
    // Hook only — implement with @aws-sdk/client-s3 in deploy.
    // Fall through to local so MVP always works.
    console.warn(
      "[storage] S3_BUCKET set but remote upload not wired yet; saving locally",
    );
  }

  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes);
  return { url: `/uploads/${name}`, storage: "local" };
}
