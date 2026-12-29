// Torque Valley: full offline copy. Bump VERSION whenever any file in this folder changes.
const PREFIX = 'torque-valley-';
const VERSION = 'v2';
const CACHE = PREFIX + VERSION;
// files.json is the same list; the game uses it to confirm everything is stored.
const FILES = ['./', './index.html', './style.css', './manifest.json', './files.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './vendor/three.min.js', './js/core.js', './js/world.js', './js/data.js', './js/events.js', './js/cars.js', './js/gfx.js', './js/scenery.js', './js/physics.js', './js/audio.js', './js/game.js', './js/ui.js', './js/main.js', './CREDITS.md', './cars/brute.webp', './cars/compact.webp', './cars/corsaro.webp', './cars/lamps-service.webp', './cars/lamps.webp', './cars/minivan.webp', './cars/models.bin', './cars/pickup.webp', './cars/pico.webp', './cars/police-decal.webp', './cars/police.webp', './cars/ridge.webp', './cars/sedan.webp', './cars/suv.webp', './cars/taxi-decal.webp', './cars/taxi.webp', './cars/wagon.webp', './img/grass.webp', './img/ground.webp'];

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
