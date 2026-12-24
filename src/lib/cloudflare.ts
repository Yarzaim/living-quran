if (typeof window !== "undefined") {
  throw new Error("src/lib/cloudflare.ts must only be imported on the server.");
}

import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface CfRateLimiter {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
}

export interface CfKvNamespace {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export interface LivingQuranCfEnv {
  SYNC_DELTA_LIMITER?: CfRateLimiter;
  SYNC_SNAPSHOT_LIMITER?: CfRateLimiter;
  QF_CACHE_KV?: CfKvNamespace;
  QF_CLIENT_ID?: string;
  QF_CLIENT_SECRET?: string;
  QF_ENV?: string;
  QF_CONTENT_SCOPES?: string;
  DATA_FALLBACK_MODE?: string;
}

/**
 * Safely retrieves the Cloudflare Workers env bindings when running inside
 * OpenNext Cloudflare / Wrangler, or returns null in standard Node.js runtime.
 */
export async function getCfEnv(): Promise<LivingQuranCfEnv | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    if (ctx && ctx.env) {
      return ctx.env as unknown as LivingQuranCfEnv;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns Cloudflare's built-in free Edge Cache API (`caches.default`) when
 * running in a Workers isolate, or null on Node.js.
 */
export function getCfDefaultCache(): Cache | null {
  try {
    const cfCaches = globalThis.caches as unknown as { default?: Cache } | undefined;
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}
