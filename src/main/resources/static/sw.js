/**
 * Life OS service worker — minimal, transparent.
 *
 * Strategy:
 *   - Static assets (HTML/CSS/JS/fonts/icons): cache-first, refresh in background
 *   - API calls (/api/*): network-first, fall back to cache when offline
 *   - Anything else: pass through
 *
 * Bump CACHE_VERSION when you ship a new build to evict old assets.
 */

const CACHE_VERSION = "lifeos-v45";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Web Push ────────────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  let data = { title: "Life OS", body: "", url: "/" };
  try { data = { ...data, ...event.data.json() }; } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url },
      tag: "lifeos", // collapse stacked nudges into one
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(url); return c.focus(); }
      }
      return clients.openWindow(url);
    })
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Skip cross-origin requests entirely (Tailwind CDN, Google Fonts, etc.)
  if (url.origin !== self.location.origin) return;

  // API: network first, fall back to cache
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Cache successful GET responses for offline read-through
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // App code (HTML/JS/CSS/JSON) and navigations: NETWORK FIRST.
  // Cache-first here was the source of every "stale build" bug — the page
  // could load a mix of old and new ES modules that no longer agree, which
  // crashes the app's JavaScript. Network-first guarantees a consistent set
  // when online; the cache is only a fallback for offline.
  const isAppCode =
    request.mode === "navigate" ||
    /\.(?:js|mjs|css|html|json)$/i.test(url.pathname);

  if (isAppCode) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Everything else (icons, fonts, images): cache first, refresh in background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
