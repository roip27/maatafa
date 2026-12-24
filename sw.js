// Network first, so updates arrive on the next open; the cache is only for opening offline.
// One saved copy of the page and of each file, always the latest: an old page must never meet newer code.
const C = 'maatafa-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = self.registration.scope;
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(root)) return;
  const key = e.request.mode === 'navigate' ? root : u.origin + u.pathname;
  e.respondWith(fetch(e.request.mode === 'navigate' ? new Request(u.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' })).then(r => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(key, k))); }
    return r;
  }).catch(() => caches.open(C).then(c => c.match(key)).then(r => r || Response.error())));
});
