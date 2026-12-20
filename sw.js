const CACHE = 'bereans-shell-studyword-c67-v1';
const ROOT = new URL('./', self.location.href).href;
const ASSETS = ['./study-embed.js', './', './index.html', './platform-links.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './strongs-hebrew.js', './strongs-greek.js', './strongs-attribution.txt', './kjv-tagged.js', './crosswire-attribution.txt', './cross-references.js', './cross-reference-attribution.txt', './treasury-kjv.js', './treasury-attribution.txt', './easton.js', './easton-attribution.txt'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(path => new Request(new URL(path, ROOT), {cache: 'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(ROOT)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request, {cache: 'no-cache'});
      if (response.ok) {
        try { await cache.put(request, response.clone()); } catch (_) {}
        return response;
      }
      if (response.status < 500) return response;
    } catch (_) {}
    const saved = await cache.match(request);
    if (saved) return saved;
    if (request.mode === 'navigate') {
      const page = await cache.match(new URL('./index.html', ROOT));
      if (page) return page;
    }
    return new Response('Offline: resource not available.', {status: 503});
  })());
});
