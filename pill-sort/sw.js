// Pill Sort: full offline copy. Bump VERSION whenever any file in this folder changes.
const PREFIX = 'pill-sort-';
const VERSION = 'v1';
const CACHE = PREFIX + VERSION;
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
// Other apps share this origin, so only ever delete our own old caches.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Cache first: weak plane wifi must never make the game hang.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: true })
      || (e.request.mode === 'navigate' && await c.match('./index.html'));
    return hit || fetch(e.request);
  })());
});
