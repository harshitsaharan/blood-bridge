// Blood Bridge Service Worker
// Cache version — bump this string to force a full cache refresh
const CACHE_NAME = 'bb-cache-v2';

// Local app shell assets
const LOCAL_ASSETS = [
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'dashboard.html',
  'camps.html',
  'offline.html'
];

// CDN assets we also want available offline
const CDN_ASSETS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
];

const ALL_ASSETS = [...LOCAL_ASSETS, ...CDN_ASSETS];

// ─── INSTALL ────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache local assets — if one fails, don't block the whole install
      const localResults = await Promise.allSettled(
        LOCAL_ASSETS.map((url) => cache.add(url))
      );
      localResults.forEach((result, i) => {
        if (result.status === 'rejected') {
          console.warn(`[SW] Failed to cache local asset: ${LOCAL_ASSETS[i]}`, result.reason);
        }
      });

      // Cache CDN assets with CORS-safe requests
      const cdnResults = await Promise.allSettled(
        CDN_ASSETS.map((url) =>
          fetch(new Request(url, { mode: 'cors', credentials: 'omit' })).then((res) => {
            if (!res.ok) throw new Error(`Bad status ${res.status} for ${url}`);
            return cache.put(url, res);
          })
        )
      );
      cdnResults.forEach((result, i) => {
        if (result.status === 'rejected') {
          console.warn(`[SW] Failed to cache CDN asset: ${CDN_ASSETS[i]}`, result.reason);
        }
      });
    })
  );
});

// ─── ACTIVATE ───────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((oldCache) => {
            console.log(`[SW] Deleting old cache: ${oldCache}`);
            return caches.delete(oldCache);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH ──────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests and browser-extension requests
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  const isNavigation =
    event.request.mode === 'navigate' ||
    (event.request.method === 'GET' &&
      event.request.headers.get('accept') &&
      event.request.headers.get('accept').includes('text/html'));

  event.respondWith(
    // Network-first strategy
    fetch(event.request)
      .then((networkResponse) => {
        // Clone and store fresh copy in cache (only for successful responses)
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      })
      .catch(async () => {
        // Network failed — try cache
        const cached = await caches.match(event.request);
        if (cached) return cached;

        // Nothing in cache — for navigation requests serve offline page
        if (isNavigation) {
          const offlinePage = await caches.match('offline.html');
          if (offlinePage) return offlinePage;
        }

        // Last resort: empty 503
        return new Response('Service unavailable', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain' }
        });
      })
  );
});

// ─── MESSAGES ───────────────────────────────────────────────────────────────
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
