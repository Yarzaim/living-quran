const SHELL_CACHE = "living-quran-shell-v5";
const API_CACHE = "living-quran-api-v3";
// Strictly under 7 days (6 days) across server, CDN, and Service Worker combined
const MAX_QF_AGE_MS = 6 * 24 * 60 * 60 * 1000;
// Legacy caches (including living-quran-audio-v1) are intentionally excluded so activate deletes them
const ACTIVE_CACHES = new Set([SHELL_CACHE, API_CACHE]);
const IS_LOCAL_DEV =
  self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

const PRECACHE_URLS = [
  "/manifest.json",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
];

function getOriginalFetchedAtMs(response) {
  if (!response) return NaN;
  const raw = response.headers.get("X-QF-Fetched-At");
  if (!raw) return NaN;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : NaN;
}

function isExpiredQfResponse(response, nowMs = Date.now()) {
  const fetchedAtMs = getOriginalFetchedAtMs(response);
  if (!Number.isFinite(fetchedAtMs)) return true;
  return nowMs - fetchedAtMs >= MAX_QF_AGE_MS;
}

async function pruneExpiredApiCache() {
  try {
    const cache = await caches.open(API_CACHE);
    const keys = await cache.keys();
    const nowMs = Date.now();
    await Promise.all(
      keys.map(async (req) => {
        const res = await cache.match(req);
        if (!res || isExpiredQfResponse(res, nowMs)) {
          await cache.delete(req);
        }
      })
    );
  } catch {
    // Ignore storage errors
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!ACTIVE_CACHES.has(key)) {
              return caches.delete(key);
            }
            return Promise.resolve();
          })
        )
      )
      .then(() => pruneExpiredApiCache())
      .then(() => self.clients.claim())
  );
});

/**
 * Validates that a Quran API response is genuinely successful and unexpired before caching.
 * Failed, non-200, unconfigured, error, or expired responses are NEVER cached.
 */
async function isCacheableQuranApiResponse(pathname, response) {
  if (!response || !response.ok || response.status !== 200) return false;
  if (isExpiredQfResponse(response)) return false;
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) return false;
  try {
    const data = await response.clone().json();
    if (!data || typeof data !== "object") return false;
    if (data.error || data.configured === false) return false;
    if (pathname.startsWith("/api/surah/")) {
      return Array.isArray(data.verses) && data.verses.length > 0;
    }
    return true;
  } catch {
    return false;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept Range streaming requests (206 Partial Content), audio proxy, sync streams, or search queries
  if (
    request.headers.has("range") ||
    url.pathname.startsWith("/api/audio-proxy") ||
    url.pathname.startsWith("/api/sync/") ||
    url.pathname.startsWith("/api/translation-audio-sources") ||
    url.pathname.startsWith("/api/search")
  ) {
    return;
  }

  // 1. Quran API JSON (/api/surah/* and /api/resources):
  // Network-First; cache ONLY verified 200 content with X-QF-Fetched-At < 6 days;
  // NEVER serve expired entries even offline (delete expired entries immediately).
  if (
    url.pathname.startsWith("/api/surah/") ||
    url.pathname === "/api/resources"
  ) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (await isCacheableQuranApiResponse(url.pathname, response)) {
            const copy = response.clone();
            caches
              .open(API_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(API_CACHE);
          const cached = await cache.match(request);
          if (cached) {
            if (isExpiredQfResponse(cached)) {
              await cache.delete(request);
              return null;
            }
            return cached;
          }
          return null;
        })
        .then(
          (res) =>
            res ||
            new Response(
              JSON.stringify({
                configured: false,
                error: "Could not load Quran data while offline.",
              }),
              {
                status: 503,
                headers: { "Content-Type": "application/json" },
              }
            )
        )
    );
    return;
  }

  // 2. Hashed static assets (/_next/static/*, /icons/*, /manifest.json)
  if (IS_LOCAL_DEV && url.pathname.startsWith("/_next/static/")) {
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.open(SHELL_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response.ok && response.status === 200) {
                cache.put(request, response.clone()).catch(() => {});
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // 3. HTML navigations: Network-First (always fetches latest build HTML when online)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => {
          if (response.ok && response.status === 200) {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put("/", copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches
            .open(SHELL_CACHE)
            .then((cache) => cache.match("/") || cache.match(request))
        )
    );
  }
});
