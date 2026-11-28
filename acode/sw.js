// App shell cache. scripts/publish.sh stamps VERSION (here, in index.html's ?v= links and the cache
// name), so a page and its scripts always come from the same version:
//   - the page (index.html) comes from the network first and from the cache only offline;
//   - scripts and the .wasm are requested with ?v=<version>, so the cache holds one exact copy per
//     version and a new page never runs with old scripts.
// Google APIs (cross-origin) are never cached here; code photos are kept by the app itself in the
// "acode-images" cache, which this worker leaves alone.
const VERSION = '20261129003926';
const CACHE = 'acode-shell-' + VERSION;
const V = '?v=' + VERSION;
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './privacy.html',
  './config.js' + V, './codec.js' + V, './sync.js' + V, './app.js' + V, './vendor/zxing-full.js' + V, './vendor/zxing_full.wasm' + V];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('acode-shell-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  e.respondWith(caches.open(CACHE).then(async cache => {
    if (page) {
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res.ok) cache.put('./index.html', res.clone());
        return res;
      } catch (err) {
        return (await cache.match('./index.html')) || Response.error();
      }
    }
    // Versioned files: exact match (query included), else network, then keep it.
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || Response.error();
    }
  }));
});
