// ProofGrid Offline-First Service Worker (Workbox-compatible caching strategy)
const CACHE_VERSION = "proofgrid-v1";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const API_CACHE = `${CACHE_VERSION}-api`;
const MEDIA_CACHE = `${CACHE_VERSION}-media`;

const PRECACHE_URLS = [
  "/",
  "/jobs",
  "/roadmaps",
  "/opensource",
  "/mentorship",
  "/portfolio",
  "/chat",
  "/mock-interview",
  "/book-studio",
  "/manifest.json",
  "/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(url).catch(() => {
            /* skip route if unavailable during install */
          })
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !key.startsWith(CACHE_VERSION))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Media / downloaded book audio/video/VTT summaries: CacheFirst
  if (
    url.pathname.includes("/media/") ||
    url.pathname.endsWith(".mp3") ||
    url.pathname.endsWith(".mp4") ||
    url.pathname.endsWith(".vtt") ||
    url.pathname.endsWith(".m3u8")
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      })
    );
    return;
  }

  // API GET routes: NetworkFirst with cached fallback
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) cache.put(request, fresh.clone());
          return fresh;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ offline: true, message: "Serving offline mode from IndexedDB" }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
      })
    );
    return;
  }

  // App pages & static assets: StaleWhileRevalidate
  event.respondWith(
    caches.open(STATIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((fresh) => {
          if (fresh.ok && (request.destination === "document" || request.destination === "script" || request.destination === "style" || request.destination === "image" || request.destination === "font")) {
            cache.put(request, fresh.clone());
          }
          return fresh;
        })
        .catch(() => cached || caches.match("/"));
      return cached || networkPromise;
    })
  );
});

// Background Sync notification bridge for FIFO sync_queue
self.addEventListener("sync", (event) => {
  if (event.tag === "proofgrid-sync-queue") {
    event.waitUntil(
      self.clients.matchAll({ type: "window" }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: "TRIGGER_SYNC_QUEUE" }));
      })
    );
  }
});
