const SHELL_CACHE = "living-quran-shell-v2";
const API_CACHE = "living-quran-api-v1";
const AUDIO_CACHE = "living-quran-audio-v1";
const ACTIVE_CACHES = new Set([SHELL_CACHE, API_CACHE, AUDIO_CACHE]);
const IS_LOCAL_DEV =
  self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

const PRECACHE_URLS = [
  "/",
  "/manifest.json",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
];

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
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept Range streaming requests (206 Partial Content) or ephemeral search queries
  if (
    request.headers.has("range") ||
    url.pathname.startsWith("/api/audio-proxy") ||
    url.pathname.startsWith("/api/search")
  ) {
    return;
  }

  // 1. Quran API JSON (/api/surah/* and /api/resources): Network-First with CacheStorage fallback
  if (
    url.pathname.startsWith("/api/surah/") ||
    url.pathname === "/api/resources"
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.status === 200) {
            const copy = response.clone();
            caches
              .open(API_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.open(API_CACHE).then((cache) => cache.match(request))
        )
        .then(
          (res) =>
            res ||
            new Response(
              JSON.stringify({
                configured: false,
                error: "Offline — this Surah has not been saved on this device yet.",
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

  // 2. Static assets (/_next/static/*, /icons/*, /manifest.json)
  // On localhost dev, bypass SW cache for /_next/static/* so HMR/edits are never stale!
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

  // 3. HTML navigations: Network-First falling back to cached "/" shell
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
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
        .catch(() => caches.open(SHELL_CACHE).then((cache) => cache.match("/")))
    );
  }
});
