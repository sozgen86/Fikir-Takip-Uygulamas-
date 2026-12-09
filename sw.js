/* Fikir Takip — çevrimdışı önbellek.
   Kodda değişiklik yaptığında CACHE sürümünü artır (örn. v2), telefon yeni sürümü alır. */
const CACHE = 'fikir-takip-v1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Önce önbellekten hızlıca ver, arka planda ağdan güncelle (stale-while-revalidate)
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate';
  const cacheKey = isPage ? './index.html' : req;

  event.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(cacheKey, { ignoreSearch: isPage }).then(cached => {
        const network = fetch(req)
          .then(res => {
            if (res && res.ok && res.type === 'basic') cache.put(cacheKey, res.clone());
            return res;
          })
          .catch(() => cached);
        if (cached) {
          event.waitUntil(network.then(() => undefined));
          return cached;
        }
        return network;
      })
    )
  );
});
