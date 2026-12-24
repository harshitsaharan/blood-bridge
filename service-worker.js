// Blood Bridge Service Worker (Subpath / GitHub Pages Safe)
// Cache version — bump this string to force a full cache refresh
const CACHE_NAME = 'bb-cache-v11';

// Local app shell assets (all relative paths for subpath hosting)
const LOCAL_ASSETS = [
  './',
  './index.html',
  './login.html',
  './login.js',
  './admin.html',
  './admin.js',
  './style.css',
  './config.js',
  './supabase-service.js',
  './app.js',
  './dashboard.html',
  './dashboard.js',
  './camps.html',
  './camps.js',
  './offline.html',
  './manifest.json',
  './assets/icons/icon-192.png'
];

// CDN assets we also want available offline
const CDN_ASSETS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
];

// ─── INSTALL ────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const localResults = await Promise.allSettled(
        LOCAL_ASSETS.map((url) => cache.add(url))
      );
      localResults.forEach((result, i) => {
        if (result.status === 'rejected') {
          console.warn(`[SW] Failed to cache local asset: ${LOCAL_ASSETS[i]}`, result.reason);
        }
      });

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
    }).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE ───────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((oldCache) => caches.delete(oldCache))
      )
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH ──────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  // Never cache Supabase Auth, REST, RPC, Storage, or Realtime traffic
  const reqUrl = new URL(event.request.url);
  if (
    reqUrl.hostname.endsWith('.supabase.co') ||
    reqUrl.pathname.includes('/auth/v1/') ||
    reqUrl.pathname.includes('/rest/v1/') ||
    reqUrl.pathname.includes('/realtime/v1/') ||
    reqUrl.pathname.includes('/functions/v1/')
  ) {
    return;
  }

  const isNavigation =
    event.request.mode === 'navigate' ||
    (event.request.headers.get('accept') &&
      event.request.headers.get('accept').includes('text/html'));

  event.respondWith(
    fetch(reqUrl.origin === self.location.origin ? new Request(event.request, { cache: 'no-cache' }) : event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && reqUrl.origin === self.location.origin) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;

        if (isNavigation) {
          const offlinePage = await caches.match('./offline.html');
          if (offlinePage) return offlinePage;
        }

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
