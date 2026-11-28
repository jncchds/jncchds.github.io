// App shell cache. Google APIs (cross-origin) are never cached here; code photos are kept by the
// app itself in the "acode-images" cache, which this worker leaves alone.
const CACHE = 'acode-shell-20261128220640';
const SHELL = ['./', './index.html', './app.js', './sync.js', './codec.js', './config.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './privacy.html', './vendor/zxing-full.js', './vendor/zxing_full.wasm'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('acode-shell-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Cache first, refreshed in the background: the app opens instantly and offline, and a new version
// shows up on the next launch.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const refresh = fetch(e.request)
      .then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; })
      .catch(() => null);
    if (cached) { e.waitUntil(refresh); return cached; }
    return (await refresh) || (await cache.match('./index.html')) || Response.error();
  }));
});
