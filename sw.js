const CACHE_NAME = "shohag-due-v6";

const LOCAL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./favicon.ico",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png"
];

const CDN_ASSETS = [
  {
    url: "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css",
    integrity: "sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH"
  },
  {
    url: "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css",
    integrity: "sha384-XGjxtQfXaH2tnPFa9x+ruJTuLE3Aa6LhHSWRr1XeTyhezb4abCG4ccI5AkVDxqC+"
  },
  {
    url: "https://unpkg.com/vue@3.5.47/dist/vue.global.prod.js",
    integrity: "sha384-W2ojk88ZUPvbiuvpgICaVwPJaPCQ75znd7mMIK7bXKpHI77z7qd+ExTAvIcuXJug"
  },
  {
    url: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
  }
];

const CACHEABLE_HOSTS = new Set([
  self.location.host,
  "cdn.jsdelivr.net",
  "unpkg.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com"
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(LOCAL_ASSETS);
      await Promise.allSettled(
        CDN_ASSETS.map(async ({ url, integrity }) => {
          const response = await fetch(url, {
            mode: "cors",
            credentials: "omit",
            referrerPolicy: "no-referrer",
            ...(integrity ? { integrity } : {})
          });
          if (response && (response.ok || response.type === "opaque")) {
            await cache.put(url, response);
          }
        })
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
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (
    url.host === "script.google.com" ||
    url.host.endsWith(".script.google.com") ||
    url.host === "script.googleusercontent.com" ||
    url.host.endsWith(".googleusercontent.com")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("./index.html").then((cached) => cached || caches.match("./")))
    );
    return;
  }

  if (!CACHEABLE_HOSTS.has(url.host)) return;

  const isSameOrigin = url.origin === self.location.origin;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      if (isSameOrigin) {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && (networkResponse.ok || networkResponse.type === "opaque")) {
            cache.put(request, networkResponse.clone());
            return networkResponse;
          }
        } catch (err) {
          // Fall back to cache when offline
        }
        const cachedSame = await cache.match(request, { ignoreSearch: true });
        return cachedSame || Response.error();
      }

      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === "opaque")) {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkResponse = await networkPromise;
      return networkResponse || Response.error();
    })
  );
});
