// Pages from before 1.8.1 ask for this file. They are out of date, so they are replaced with the current page.
(async () => {
  let n = 0; try { n = +sessionStorage.getItem('maatafa.up') || 0; sessionStorage.setItem('maatafa.up', n + 1); } catch (e) {}
  if (n > 3) { document.body.innerHTML = '<p dir="rtl" style="font:18px sans-serif;padding:32px;line-height:1.6">יש גרסה חדשה של מעטפה. סגרו את האפליקציה ופתחו אותה שוב כשיש חיבור לאינטרנט.</p>'; return; }
  try { for (const k of await caches.keys()) await caches.delete(k); const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) {}
  await new Promise(r => setTimeout(r, 300 + n * 1500));
  const u = new URL(location.href); u.searchParams.set('u', Date.now().toString(36)); location.replace(u);
})();
