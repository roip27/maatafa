// Network first, so updates arrive on the next open; the cache is only for opening offline.
// One saved copy of the page and of each file, always the latest: an old page must never meet newer code.
const C = 'maatafa-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== 'maatafa-rem').map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = self.registration.scope;
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(root)) return;
  const key = e.request.mode === 'navigate' ? root : u.origin + u.pathname;
  e.respondWith(fetch(e.request.mode === 'navigate' ? new Request(u.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' })).then(r => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(key, k))); }
    return r;
  }).catch(() => caches.open(C).then(c => c.match(key)).then(r => r || Response.error())));
});

// Reminders: the push itself is empty. What to say was left here by the page (src/gift-remind.js).
const BOX = 'maatafa-rem', DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
function rel(date) {
  const p = date.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]), n = new Date(), k = Math.round((d - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  return k <= 0 ? 'היום' : k === 1 ? 'מחר' : 'ביום ' + DAYS[d.getDay()];
}
function say(x) {
  if (x.k === 't') return ['זה עובד! 🎉', 'כאן יופיעו התזכורות לאירועים שלך.'];
  if (x.k === 'w') return ['עוד שבוע: ' + x.title, 'יש כבר מה ללבוש? 👗'];
  if (x.k === 'd') return [rel(x.date) + ': ' + x.title, x.amount ? 'תכננתם ' + x.amount.toLocaleString('en-US') + ' ₪. נשאר הסכום, והמזומן כבר מוכן? 💌' : 'סגרתם כמה לשים? והמזומן כבר מוכן? 💌'];
  return [rel(x.date) + ' חוגגים: ' + x.title, x.done ? 'הברכה מוכנה ומחכה לכם באירוע 💛' : 'כבר כתבתם ברכה? העוזר מוכן לכתוב איתכם ✍️'];
}
async function remind() {
  const c = await caches.open(BOX), r = await c.match('./__rem'), list = r ? await r.json() : [], now = Date.now();
  const due = list.filter(x => !x.shown && x.at <= now + 3e5 && x.at > now - 432e5).slice(0, 3);
  for (const x of due) {
    const [t, body] = say(x); x.shown = now;
    await self.registration.showNotification(t, { body, tag: x.k + x.id, icon: './icon2-192.png', badge: './badge.png', lang: 'he', dir: 'rtl', data: { id: x.id, go: { w: 'page', d: 'amount', b: 'bless' }[x.k] || '' } });
  }
  if (due.length) await c.put('./__rem', new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } }));
  // phones require something to be shown for every push
  else await self.registration.showNotification('יש אירוע קרוב', { body: 'הפרטים מחכים ביומן.', tag: 'any', icon: './icon2-192.png', badge: './badge.png', lang: 'he', dir: 'rtl', data: {} });
}
self.addEventListener('push', e => e.waitUntil(remind()));
self.addEventListener('notificationclick', e => {
  e.notification.close(); const d = e.notification.data || {}, url = self.registration.scope + (d.id ? '?ev=' + encodeURIComponent(d.id) + '&go=' + d.go : '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async l => {
    const w = l.find(x => x.url.startsWith(self.registration.scope));
    if (w) { w.postMessage({ maatafa: d }); try { return await w.focus(); } catch (x) {} }
    return self.clients.openWindow(url);
  }));
});
