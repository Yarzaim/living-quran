if (typeof window !== "undefined") {
  throw new Error("src/lib/quran-foundation.ts must only be imported on the server.");
}

import { getCfDefaultCache, getCfEnv } from "@/lib/cloudflare";

export type QfEnvironment = "production" | "prelive";
export type QfFailureStep = "oauth2_token" | "content_api";

export const MAX_QF_CACHE_AGE_MS = 6 * 24 * 60 * 60 * 1000; // Strictly under 7 days (6 days)
const TOKEN_REFRESH_BUFFER_MS = 60 * 1000; // Refresh 60s before 3,600s expiry
const MAX_429_RETRIES = 3;
const MAX_RESPONSE_CACHE_ENTRIES = 200;

/**
 * Builds Cache-Control and X-QF-Fetched-At headers anchored to the original
 * upstream QF fetch time so copying across server, CDN, and Service Worker
 * never resets age or exceeds MAX_QF_CACHE_AGE_MS (< 7 days).
 */
export function buildQfCacheHeaders(
  fetchedAtMs: number,
  maxAgeMs: number = MAX_QF_CACHE_AGE_MS
): Record<string, string> {
  const cappedAgeMs = Math.min(maxAgeMs, MAX_QF_CACHE_AGE_MS);
  const remainingSec = Math.max(
    0,
    Math.floor((fetchedAtMs + cappedAgeMs - Date.now()) / 1000)
  );
  return {
    "Cache-Control": remainingSec > 0 ? `public, s-maxage=${remainingSec}` : "no-store",
    "X-QF-Fetched-At": String(Math.floor(fetchedAtMs)),
  };
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
  scope: string;
}

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
  expiresAt: number;
}

export class QfConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QfConfigError";
  }
}

export interface QfSafeDiagnostic {
  step: QfFailureStep;
  status: number;
  errorCode?: string;
  scopeHint?: string;
  environment: QfEnvironment;
  endpoint?: string;
}

export class QfApiError extends Error {
  status: number;
  step: QfFailureStep;
  errorCode?: string;
  scopeHint?: string;
  environment: QfEnvironment;
  endpoint?: string;

  constructor(
    message: string,
    options: {
      status: number;
      step: QfFailureStep;
      environment: QfEnvironment;
      errorCode?: string;
      scopeHint?: string;
      endpoint?: string;
    }
  ) {
    super(message);
    this.name = "QfApiError";
    this.status = options.status;
    this.step = options.step;
    this.environment = options.environment;
    this.errorCode = options.errorCode;
    this.scopeHint = options.scopeHint;
    this.endpoint = options.endpoint;
  }

  toSafePayload(): QfSafeDiagnostic {
    return {
      step: this.step,
      status: this.status,
      ...(this.errorCode ? { errorCode: this.errorCode } : {}),
      ...(this.scopeHint ? { scopeHint: this.scopeHint } : {}),
      environment: this.environment,
      ...(this.endpoint ? { endpoint: this.endpoint } : {}),
    };
  }
}

// Persist caches across Next.js dev HMR reloads using globalThis
const globalForQf = globalThis as unknown as {
  __qfTokenCache?: Map<string, CachedToken>;
  __qfResponseCache?: Map<string, CacheEntry<unknown>>;
};

const tokenCache = globalForQf.__qfTokenCache ?? new Map<string, CachedToken>();
const responseCache = globalForQf.__qfResponseCache ?? new Map<string, CacheEntry<unknown>>();

if (!globalForQf.__qfTokenCache) globalForQf.__qfTokenCache = tokenCache;
if (!globalForQf.__qfResponseCache) globalForQf.__qfResponseCache = responseCache;

function sanitizeEnvValue(value: string | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getQfConfig() {
  const clientId = sanitizeEnvValue(process.env.QF_CLIENT_ID);
  const clientSecret = sanitizeEnvValue(process.env.QF_CLIENT_SECRET);
  const rawEnv = (sanitizeEnvValue(process.env.QF_ENV).toLowerCase() || "production") as QfEnvironment;
  const env: QfEnvironment = rawEnv === "prelive" ? "prelive" : "production";
  const scopes =
    sanitizeEnvValue(process.env.QF_CONTENT_SCOPES) ||
    "content.quran.read content.translations.read content.tafsirs.read content.audio.read content.metadata.read";

  const rawFallback = sanitizeEnvValue(process.env.DATA_FALLBACK_MODE).toLowerCase();
  const fallbackMode: "alquran_cloud" | null =
    rawFallback === "alquran_cloud" ? "alquran_cloud" : null;

  const authBaseUrl =
    env === "prelive"
      ? "https://prelive-oauth2.quran.foundation"
      : "https://oauth2.quran.foundation";

  const apiBaseUrl =
    env === "prelive"
      ? "https://apis-prelive.quran.foundation/content/api/v4"
      : "https://apis.quran.foundation/content/api/v4";

  const searchBaseUrl =
    env === "prelive"
      ? "https://apis-prelive.quran.foundation"
      : "https://apis.quran.foundation";

  return {
    clientId,
    clientSecret,
    env,
    scopes,
    fallbackMode,
    authBaseUrl,
    apiBaseUrl,
    searchBaseUrl,
    isConfigured: Boolean(clientId && clientSecret),
    hasPartialCredentials: Boolean((clientId && !clientSecret) || (!clientId && clientSecret)),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Safely parses OAuth2 / API error code without leaking secrets, tokens, or raw headers.
 */
function parseSafeErrorInfo(rawBody: string): { code?: string; description?: string } {
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: string;
      error_description?: string;
      message?: string;
    };
    const code = typeof parsed.error === "string" ? parsed.error : undefined;
    const description =
      typeof parsed.error_description === "string"
        ? parsed.error_description
        : typeof parsed.message === "string"
        ? parsed.message
        : undefined;
    return { code, description };
  } catch {
    return {};
  }
}

function buildScopeHint(
  step: QfFailureStep,
  status: number,
  errorCode: string | undefined,
  scopes: string,
  env: QfEnvironment
): string | undefined {
  if (errorCode === "invalid_scope") {
    return `OAuth2 rejected QF_CONTENT_SCOPES="${scopes}" in ${env}. Verify the exact granular scopes approved for your app in the Quran Foundation Developer Portal (e.g. content.quran.read or legacy content).`;
  }
  if (step === "oauth2_token" && (status === 401 || errorCode === "invalid_client")) {
    return `Verify QF_CLIENT_ID, QF_CLIENT_SECRET, and that QF_ENV="${env}" matches the environment where these credentials were issued (never mix prelive and production credentials).`;
  }
  if (step === "content_api" && status === 403) {
    return `Access forbidden for QF_CONTENT_SCOPES="${scopes}". Ensure your app has been granted the required granular Content API scopes for this endpoint.`;
  }
  if (step === "content_api" && status === 401) {
    return `Content API rejected the access token after retry. Confirm QF_ENV="${env}" matches your OAuth2 credentials.`;
  }
  return undefined;
}

/**
 * Obtains and caches an OAuth2 Client Credentials access token (3,600s lifespan)
 * from the official Quran Foundation OAuth2 server using granular scopes.
 */
async function getAccessToken(
  forceRefresh = false,
  overrideScopes?: string
): Promise<string> {
  const { clientId, clientSecret, env, scopes: defaultScopes, authBaseUrl, isConfigured } =
    getQfConfig();
  const scopes = overrideScopes ?? defaultScopes;

  if (!isConfigured) {
    throw new QfConfigError(
      "Missing QF_CLIENT_ID or QF_CLIENT_SECRET in server environment (.env.local)."
    );
  }

  const cacheKey = `${env}:${clientId}:${scopes}`;
  const existing = tokenCache.get(cacheKey);
  const now = Date.now();

  if (!forceRefresh && existing && now < existing.expiresAt - TOKEN_REFRESH_BUFFER_MS) {
    return existing.accessToken;
  }

  // RFC 6749 §2.3.1 client_secret_basic encoding (Web-standard btoa, no Node Buffer)
  const basicAuth = btoa(
    `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`
  );
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: scopes,
  });

  const tokenRes = await fetch(`${authBaseUrl}/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    const rawBody = await tokenRes.text().catch(() => "");
    const { code } = parseSafeErrorInfo(rawBody);
    const scopeHint = buildScopeHint("oauth2_token", tokenRes.status, code, scopes, env);

    throw new QfApiError(
      `Quran Foundation OAuth2 token request failed (HTTP ${tokenRes.status}${
        code ? `: ${code}` : ""
      }).`,
      {
        status: tokenRes.status,
        step: "oauth2_token",
        environment: env,
        errorCode: code,
        scopeHint,
        endpoint: "/oauth2/token",
      }
    );
  }

  const json = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
  };

  if (!json.access_token) {
    throw new QfApiError("Quran Foundation OAuth2 response missing access_token.", {
      status: 502,
      step: "oauth2_token",
      environment: env,
      endpoint: "/oauth2/token",
    });
  }

  const expiresInSec = typeof json.expires_in === "number" ? json.expires_in : 3600;
  const cached: CachedToken = {
    accessToken: json.access_token,
    expiresAt: now + expiresInSec * 1000,
    scope: json.scope ?? scopes,
  };

  tokenCache.set(cacheKey, cached);
  return cached.accessToken;
}

/**
 * Fetches JSON from Quran Foundation Content API v4 with:
 * - Official x-auth-token + x-client-id headers
 * - Server-side 7-day TTL caching (never committed to git)
 * - Automatic HTTP 401 token invalidation & single retry
 * - Automatic HTTP 429 Retry-After / exponential backoff
 */
export async function qfFetchJson<T>(
  endpointPath: string,
  options?: {
    ttlMs?: number;
    bypassCache?: boolean;
    baseUrl?: string;
  }
): Promise<{ data: T; cachedAt: string; fetchedAtMs: number; fromCache: boolean }> {
  const { clientId, env, scopes, apiBaseUrl, isConfigured } = getQfConfig();

  if (!isConfigured) {
    throw new QfConfigError(
      "Missing QF_CLIENT_ID or QF_CLIENT_SECRET in server environment (.env.local)."
    );
  }

  const normalizedPath = endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`;
  const effectiveBaseUrl = options?.baseUrl ?? apiBaseUrl;
  const cacheKey = `${env}:${effectiveBaseUrl}${normalizedPath}`;
  const ttlMs = Math.min(options?.ttlMs ?? MAX_QF_CACHE_AGE_MS, MAX_QF_CACHE_AGE_MS);

  const cfCacheReq = new Request(
    `https://qf-cache.internal/${encodeURIComponent(cacheKey)}`,
    { method: "GET" }
  );

  if (!options?.bypassCache) {
    const nowCheck = Date.now();
    // 1. Check Cloudflare KV (if bound) or free Edge Cache API (`caches.default`)
    const cfEnv = await getCfEnv();
    if (cfEnv?.QF_CACHE_KV) {
      try {
        const kvRaw = (await cfEnv.QF_CACHE_KV.get(cacheKey, "json")) as
          | CacheEntry<T>
          | null;
        if (kvRaw && typeof kvRaw.cachedAt === "number") {
          if (nowCheck < kvRaw.expiresAt && nowCheck - kvRaw.cachedAt < MAX_QF_CACHE_AGE_MS) {
            return {
              data: kvRaw.data,
              cachedAt: new Date(kvRaw.cachedAt).toISOString(),
              fetchedAtMs: kvRaw.cachedAt,
              fromCache: true,
            };
          }
          await cfEnv.QF_CACHE_KV.delete(cacheKey).catch(() => {});
        }
      } catch {
        // Non-fatal: continue to edge cache / origin
      }
    } else {
      const cfCache = getCfDefaultCache();
      if (cfCache) {
        try {
          const hit = await cfCache.match(cfCacheReq);
          if (hit) {
            const parsed = (await hit.json()) as CacheEntry<T>;
            if (
              parsed &&
              typeof parsed.cachedAt === "number" &&
              nowCheck < parsed.expiresAt &&
              nowCheck - parsed.cachedAt < MAX_QF_CACHE_AGE_MS
            ) {
              return {
                data: parsed.data,
                cachedAt: new Date(parsed.cachedAt).toISOString(),
                fetchedAtMs: parsed.cachedAt,
                fromCache: true,
              };
            }
            // Expired — delete immediately, never serve stale QF content
            await cfCache.delete(cfCacheReq).catch(() => {});
          }
        } catch {
          // Non-fatal: continue to local fallback / origin
        }
      }
    }

    // 2. Local Node / warm isolate bounded LRU fallback
    const cached = responseCache.get(cacheKey) as CacheEntry<T> | undefined;
    if (cached) {
      if (nowCheck < cached.expiresAt && nowCheck - cached.cachedAt < MAX_QF_CACHE_AGE_MS) {
        responseCache.delete(cacheKey);
        responseCache.set(cacheKey, cached);
        return {
          data: cached.data,
          cachedAt: new Date(cached.cachedAt).toISOString(),
          fetchedAtMs: cached.cachedAt,
          fromCache: true,
        };
      }
      responseCache.delete(cacheKey);
    }
  }

  let hasRetriedAuth = false;
  let rateLimitAttempt = 0;

  while (true) {
    const token = await getAccessToken(hasRetriedAuth);
    const url = `${effectiveBaseUrl}${normalizedPath}`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        "x-auth-token": token,
        "x-client-id": clientId,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    // Handle HTTP 401: invalidate token and retry once
    if (res.status === 401 && !hasRetriedAuth) {
      hasRetriedAuth = true;
      continue;
    }

    // Handle HTTP 429: respect Retry-After header or exponential backoff
    if (res.status === 429 && rateLimitAttempt < MAX_429_RETRIES) {
      rateLimitAttempt += 1;
      const retryAfterHeader = res.headers.get("retry-after");
      const retryAfterSec = retryAfterHeader ? Number.parseFloat(retryAfterHeader) : Number.NaN;
      const delayMs = Number.isFinite(retryAfterSec)
        ? Math.min(10_000, Math.max(250, retryAfterSec * 1000))
        : 500 * 2 ** (rateLimitAttempt - 1);
      await sleep(delayMs);
      continue;
    }

    if (!res.ok) {
      const rawBody = await res.text().catch(() => "");
      const { code } = parseSafeErrorInfo(rawBody);
      const cleanPath = normalizedPath.split("?")[0];
      const scopeHint = buildScopeHint("content_api", res.status, code, scopes, env);

      throw new QfApiError(
        `Quran Foundation Content API failed (HTTP ${res.status}${
          code ? `: ${code}` : ""
        }) on ${cleanPath}.`,
        {
          status: res.status,
          step: "content_api",
          environment: env,
          errorCode: code,
          scopeHint,
          endpoint: cleanPath,
        }
      );
    }

    const data = (await res.json()) as T;
    const now = Date.now();

    const entryToStore: CacheEntry<T> = {
      data,
      cachedAt: now,
      expiresAt: now + ttlMs,
    };

    // Persist to Cloudflare KV (if bound) or free Edge Cache API with strict <6d TTL
    const ttlSec = Math.max(60, Math.floor(ttlMs / 1000));
    const cfEnvForWrite = await getCfEnv();
    if (cfEnvForWrite?.QF_CACHE_KV) {
      await cfEnvForWrite.QF_CACHE_KV.put(cacheKey, JSON.stringify(entryToStore), {
        expirationTtl: ttlSec,
      }).catch(() => {});
    } else {
      const cfCache = getCfDefaultCache();
      if (cfCache) {
        await cfCache
          .put(
            cfCacheReq,
            new Response(JSON.stringify(entryToStore), {
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": `public, max-age=${ttlSec}`,
                "X-QF-Fetched-At": String(Math.floor(now)),
              },
            })
          )
          .catch(() => {});
      }
    }

    // Purge expired entries and cap cache size to prevent unbounded memory growth (e.g. /api/search)
    if (responseCache.size >= MAX_RESPONSE_CACHE_ENTRIES) {
      for (const [k, entry] of responseCache.entries()) {
        if (now >= entry.expiresAt) {
          responseCache.delete(k);
        }
      }
      while (responseCache.size >= MAX_RESPONSE_CACHE_ENTRIES) {
        const oldestKey = responseCache.keys().next().value;
        if (oldestKey === undefined) break;
        responseCache.delete(oldestKey);
      }
    }

    responseCache.set(cacheKey, entryToStore);

    return {
      data,
      cachedAt: new Date(now).toISOString(),
      fetchedAtMs: now,
      fromCache: false,
    };
  }
}

/**
 * Fetches a Quran Foundation Content Sync delta/bootstrap payload using `content.sync.read`.
 * Never cached on the server (sync tokens and removals must always be fresh).
 */
export async function qfFetchSyncDelta<T>(queryString: string): Promise<T> {
  const { clientId, env, apiBaseUrl, isConfigured } = getQfConfig();
  if (!isConfigured) {
    throw new QfConfigError(
      "Missing QF_CLIENT_ID or QF_CLIENT_SECRET in server environment (.env.local)."
    );
  }

  let hasRetriedAuth = false;
  let rateLimitAttempt = 0;

  while (true) {
    const token = await getAccessToken(hasRetriedAuth, "content.sync.read");
    const url = `${apiBaseUrl}/resources/sync?${queryString}`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        "x-auth-token": token,
        "x-client-id": clientId,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (res.status === 401 && !hasRetriedAuth) {
      hasRetriedAuth = true;
      continue;
    }

    if (res.status === 429 && rateLimitAttempt < MAX_429_RETRIES) {
      rateLimitAttempt += 1;
      const retryAfterHeader = res.headers.get("retry-after");
      const retryAfterSec = retryAfterHeader ? Number.parseFloat(retryAfterHeader) : Number.NaN;
      const delayMs = Number.isFinite(retryAfterSec)
        ? Math.min(10_000, Math.max(250, retryAfterSec * 1000))
        : 500 * 2 ** (rateLimitAttempt - 1);
      await sleep(delayMs);
      continue;
    }

    if (!res.ok) {
      const rawBody = await res.text().catch(() => "");
      const { code } = parseSafeErrorInfo(rawBody);
      throw new QfApiError(
        `Quran Foundation Content Sync failed (HTTP ${res.status}${code ? `: ${code}` : ""}).`,
        {
          status: res.status,
          step: "content_api",
          environment: env,
          errorCode: code,
          endpoint: "/resources/sync",
        }
      );
    }

    return (await res.json()) as T;
  }
}

/**
 * Streams a Quran Foundation Content Sync snapshot directly from QF without buffering
 * multi-megabyte JSON payloads in server memory.
 */
export async function qfFetchSyncSnapshotStream(
  group: string,
  id: number
): Promise<Response> {
  const { clientId, env, apiBaseUrl, isConfigured } = getQfConfig();
  if (!isConfigured) {
    throw new QfConfigError(
      "Missing QF_CLIENT_ID or QF_CLIENT_SECRET in server environment (.env.local)."
    );
  }

  let hasRetriedAuth = false;
  let rateLimitAttempt = 0;

  while (true) {
    const token = await getAccessToken(hasRetriedAuth, "content.sync.read");
    const url = `${apiBaseUrl}/resources/snapshots/${encodeURIComponent(group)}/${id}`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        "x-auth-token": token,
        "x-client-id": clientId,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (res.status === 401 && !hasRetriedAuth) {
      hasRetriedAuth = true;
      continue;
    }

    if (res.status === 429 && rateLimitAttempt < MAX_429_RETRIES) {
      rateLimitAttempt += 1;
      await sleep(500 * 2 ** (rateLimitAttempt - 1));
      continue;
    }

    if (!res.ok) {
      const rawBody = await res.text().catch(() => "");
      const { code } = parseSafeErrorInfo(rawBody);
      throw new QfApiError(
        `Quran Foundation snapshot fetch failed (HTTP ${res.status}${code ? `: ${code}` : ""}).`,
        {
          status: res.status,
          step: "content_api",
          environment: env,
          errorCode: code,
          endpoint: `/resources/snapshots/${group}/${id}`,
        }
      );
    }

    return res;
  }
}
