// Math Magic Service Worker
// Version bump this string to force cache refresh after updates
const CACHE_NAME = 'math-magic-v1';

// Assets to pre-cache on install
const PRECACHE_ASSETS = [
  './Math-magic.html',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;600;700;800&family=Space+Grotesk:wght@300;400;500;600;700&display=swap'
];

// ─── INSTALL: pre-cache core assets ──────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Cache local assets reliably; Google Fonts may fail in some regions — ignore errors
      return cache.addAll([
        './Math-magic.html',
        './manifest.json'
      ]).then(() => {
        // Try to cache fonts too, but don't fail install if blocked
        return cache.add('https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;600;700;800&family=Space+Grotesk:wght@300;400;500;600;700&display=swap')
          .catch(() => {});
      });
    }).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE: clean up old caches ───────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH: cache-first for local, network-first for external ─────────────────
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // For same-origin requests (our game files) — cache first, fallback to network
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => caches.match('./Math-magic.html'));
      })
    );
    return;
  }

  // For Google Fonts — cache first, then network, silent fail offline
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => new Response('', { status: 408 }));
      })
    );
    return;
  }

  // Everything else — network only
  event.respondWith(fetch(event.request).catch(() => new Response('Offline', { status: 503 })));
});
