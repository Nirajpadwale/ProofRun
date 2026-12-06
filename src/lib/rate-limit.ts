interface RateLimitWindow {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitWindow>();

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Extracts best-effort client IP from forwarding headers for rate limiting.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/**
 * Sliding-window in-memory rate limiter for auth, upload, and AI routes.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitDecision {
  if (process.env.VITEST) {
    return { allowed: true, remaining: maxRequests, retryAfterSec: 0 };
  }

  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);

  if (buckets.size > 2000) {
    for (const [k, v] of buckets.entries()) {
      if (
        v.timestamps.length === 0 ||
        (v.timestamps[v.timestamps.length - 1] ?? 0) <= cutoff
      ) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}
