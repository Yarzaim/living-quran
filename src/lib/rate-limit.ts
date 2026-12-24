if (typeof window !== "undefined") {
  throw new Error("src/lib/rate-limit.ts must only be imported on the server.");
}

import { getCfEnv } from "@/lib/cloudflare";

interface Bucket {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 2000;

const globalForRl = globalThis as unknown as {
  __lqRateLimitBuckets?: Map<string, Bucket>;
};

const buckets = globalForRl.__lqRateLimitBuckets ?? new Map<string, Bucket>();
if (!globalForRl.__lqRateLimitBuckets) {
  globalForRl.__lqRateLimitBuckets = buckets;
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function checkRateLimit(options: {
  namespace: string;
  key: string;
  limit: number;
  windowMs: number;
  cfBindingName?: "SYNC_DELTA_LIMITER" | "SYNC_SNAPSHOT_LIMITER";
}): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  // Prefer Cloudflare Workers' free native Rate Limiting binding when available
  if (options.cfBindingName) {
    const cfEnv = await getCfEnv();
    const limiter = cfEnv?.[options.cfBindingName];
    if (limiter && typeof limiter.limit === "function") {
      try {
        const result = await limiter.limit({
          key: `${options.namespace}:${options.key}`,
        });
        return {
          allowed: result.success,
          remaining: result.success ? Math.max(0, options.limit - 1) : 0,
          retryAfterSec: result.success ? 0 : Math.max(1, Math.ceil(options.windowMs / 1000)),
        };
      } catch {
        // Fall through to in-memory limiter if binding errors unexpectedly
      }
    }
  }

  const now = Date.now();
  const windowStart = now - options.windowMs;
  const fullKey = `${options.namespace}:${options.key}`;

  // Bound memory if many unique IPs hit the endpoint
  if (buckets.size >= MAX_TRACKED_KEYS && !buckets.has(fullKey)) {
    for (const [k, b] of buckets.entries()) {
      const fresh = b.timestamps.filter((t) => t > windowStart);
      if (fresh.length === 0) buckets.delete(k);
    }
    while (buckets.size >= MAX_TRACKED_KEYS) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  const bucket = buckets.get(fullKey) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

  if (bucket.timestamps.length >= options.limit) {
    const oldestInWindow = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + options.windowMs - now) / 1000)
    );
    buckets.set(fullKey, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  buckets.set(fullKey, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, options.limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}
