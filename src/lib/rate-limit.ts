type Bucket = { count: number; resetAt: number; lockedUntil?: number };

const buckets = new Map<string, Bucket>();

/** Cap map growth even if sweep lags behind. */
const MAX_BUCKETS = 10_000;

let lastSweepAt = 0;
const SWEEP_EVERY_MS = 60_000;

function now() {
  return Date.now();
}

function sweepStale(t: number) {
  if (t - lastSweepAt < SWEEP_EVERY_MS && buckets.size < MAX_BUCKETS) return;
  lastSweepAt = t;
  for (const [key, bucket] of buckets) {
    const activeLock = bucket.lockedUntil && bucket.lockedUntil > t;
    if (!activeLock && bucket.resetAt <= t) {
      buckets.delete(key);
    }
  }
  // Emergency trim: drop oldest-by-reset if still oversized.
  if (buckets.size > MAX_BUCKETS) {
    const overflow = buckets.size - MAX_BUCKETS;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

/** Sliding fixed window. Returns null if allowed, or retry-after seconds. */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const t = now();
  sweepStale(t);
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
  opts: {
    maxFailures?: number;
    windowMs?: number;
    lockMs?: number;
    delayMs?: number;
  } = {},
): Promise<{ locked: boolean; retryAfterSec: number }> {
  const maxFailures = opts.maxFailures ?? 5;
  const windowMs = opts.windowMs ?? 15 * 60_000;
  const lockMs = opts.lockMs ?? 15 * 60_000;
  const delayMs = opts.delayMs ?? 500;
  const t = now();
  sweepStale(t);
  let bucket = buckets.get(`auth:${key}`);
  if (
    !bucket ||
    (bucket.resetAt <= t && !(bucket.lockedUntil && bucket.lockedUntil > t))
  ) {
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

type HeaderSource =
  | Headers
  | { get(name: string): string | null }
  | Record<string, string | string[] | undefined>;

function headerGet(headers: HeaderSource, name: string): string | null {
  if (headers && typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name);
  }
  const rec = headers as Record<string, string | string[] | undefined>;
  const direct =
    rec[name] ?? rec[name.toLowerCase()] ?? rec[name.toUpperCase()];
  if (Array.isArray(direct)) return direct[0] ?? null;
  return direct ?? null;
}

/**
 * Caller identity for rate limits. Prefer proxy-set headers over client
 * X-Forwarded-For (first hop is spoofable). When only XFF exists, use the
 * rightmost hop — the one typically appended by the edge proxy.
 */
export function clientKey(req: { headers: HeaderSource }): string {
  const realIp = headerGet(req.headers, "x-real-ip")?.trim();
  if (realIp) return realIp;

  const cf = headerGet(req.headers, "cf-connecting-ip")?.trim();
  if (cf) return cf;

  const fwd = headerGet(req.headers, "x-forwarded-for");
  if (fwd) {
    const hops = fwd
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1]!;
  }

  return "unknown";
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
