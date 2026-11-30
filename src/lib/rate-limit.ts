type Bucket = { count: number; resetAt: number; lockedUntil?: number };

const buckets = new Map<string, Bucket>();

function now() {
  return Date.now();
}

/** Sliding fixed window. Returns null if allowed, or retry-after seconds. */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const t = now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= t) {
    buckets.set(key, { count: 1, resetAt: t + windowMs });
    return { ok: true };
  }
  if (existing.count >= limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - t) / 1000)),
    };
  }
  existing.count += 1;
  return { ok: true };
}

/** Auth failures: delay + lockout after too many misses. */
export async function registerAuthFailure(
  key: string,
  opts: { maxFailures?: number; windowMs?: number; lockMs?: number; delayMs?: number } = {},
): Promise<{ locked: boolean; retryAfterSec: number }> {
  const maxFailures = opts.maxFailures ?? 5;
  const windowMs = opts.windowMs ?? 15 * 60_000;
  const lockMs = opts.lockMs ?? 15 * 60_000;
  const delayMs = opts.delayMs ?? 500;
  const t = now();
  let bucket = buckets.get(`auth:${key}`);
  if (!bucket || (bucket.resetAt <= t && !(bucket.lockedUntil && bucket.lockedUntil > t))) {
    bucket = { count: 0, resetAt: t + windowMs };
  }
  if (bucket.lockedUntil && bucket.lockedUntil > t) {
    await sleep(delayMs);
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - t) / 1000)),
    };
  }
  bucket.count += 1;
  if (bucket.count >= maxFailures) {
    bucket.lockedUntil = t + lockMs;
    bucket.resetAt = t + lockMs;
  } else {
    bucket.resetAt = Math.max(bucket.resetAt, t + windowMs);
  }
  buckets.set(`auth:${key}`, bucket);
  await sleep(delayMs);
  return {
    locked: Boolean(bucket.lockedUntil && bucket.lockedUntil > t),
    retryAfterSec: bucket.lockedUntil
      ? Math.max(1, Math.ceil((bucket.lockedUntil - t) / 1000))
      : 0,
  };
}

export function clearAuthFailures(key: string) {
  buckets.delete(`auth:${key}`);
}

/** True when this identity is currently locked out. */
export function isAuthLocked(key: string): boolean {
  const bucket = buckets.get(`auth:${key}`);
  return Boolean(bucket?.lockedUntil && bucket.lockedUntil > now());
}

export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
