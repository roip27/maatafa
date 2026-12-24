// Reminders on the phone. The worker keeps only this device's push address and the times to wake it;
// what to say (names, amounts) is kept on the device and is put together by sw.js.
(function () {
  var URL_ = 'https://maatafa-scan.roip27.workers.dev/', CFG = 'maatafa.rem', SIG = 'maatafa.rem.sig', BOX = 'maatafa-rem', S, timer, state = 'off', busy = false;
  var DEF = { on: false, w: true, wt: '19:00', d: true, dt: '18:00', b: true, bt: '15:00', sat: true, amt: true };
  var DRESS = ['wedding', 'henna', 'bar_mitzvah', 'bat_mitzvah'];
  function cfg() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(CFG) || '{}')); } catch (e) { return Object.assign({}, DEF); } }
  function save(c) { try { localStorage.setItem(CFG, JSON.stringify(c)); } catch (e) {} }
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  var alone = function () { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); };
  var can = function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; };
  // the moment of a reminder, or null. Nothing goes out from Friday afternoon to the end of Saturday
  function when(date, back, hm, kind, sat) {
    var p = date.split('-').map(Number), t = String(hm).split(':').map(Number), d = new Date(p[0], p[1] - 1, p[2] - back, t[0], t[1]);
    if (sat) {
      if (d.getDay() === 6) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 12, 0);
      else if (d.getDay() === 5 && d.getHours() >= 14) d = kind === 'd' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, t[0], t[1]) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0);
    }
    return d.getTime();
  }
  function plan(events, c, now) {
    var o = [];
    events.forEach(function (e) {
      var i = e.input; if (e.cancelled || i.attending === false || !/^\d{4}-\d\d-\d\d$/.test(i.date)) return;
      var add = function (kind, back, hm) { var at = when(i.date, back, hm, kind, c.sat); if (at > now) o.push({ k: kind, id: e.id, at: at, date: i.date, title: e.title, amount: kind === 'd' && c.amt ? (e.planned != null ? e.planned : e.chosen) : 0, done: kind === 'b' && !!(e.bless && e.bless.text) }); };
      if (c.w && DRESS.indexOf(i.eventType) >= 0) add('w', 7, c.wt);
      if (c.d) add('d', 1, c.dt);
      if (c.b) add('b', 0, i.daytime ? '10:00' : c.bt);
    });
    return o.sort(function (a, b) { return a.at - b.at; }).slice(0, 60);
  }
  async function call(b) {
    var tk = window.GIFT_BACKEND && window.GIFT_BACKEND.token && await window.GIFT_BACKEND.token(); if (!tk) throw new Error('signin');
    var r = await fetch(URL_, { method: 'POST', headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json' }, body: JSON.stringify({ push: b }) }), j = await r.json(); if (!j.ok) throw new Error(j.error || 'push'); return j;
  }
  async function keep(list) { var c = await caches.open(BOX); await c.put('./__rem', new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } })); }
  async function had() { try { var r = await (await caches.open(BOX)).match('./__rem'); return r ? await r.json() : []; } catch (e) { return []; } }
  var sub0 = async function () { var r = await navigator.serviceWorker.ready; return r.pushManager.getSubscription(); };
  var raw = function (s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); };
  async function sync() {
    var c = cfg(); if (!S || !c.on || busy || !can() || Notification.permission !== 'granted' || ['synced', 'saving'].indexOf(S.get().cloud) < 0) return;
    busy = true;
    try {
      var s = await sub0(), l = plan(S.get().events, c, Date.now()), times = l.map(function (x) { return x.at; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      if (!s) { var k = (await call({ act: 'key' })).key; s = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw(k) }); }
      var old = (await had()).filter(function (x) { return x.at <= Date.now() && x.at > Date.now() - 432e5 && !x.shown && S.get().events.some(function (e) { return e.id === x.id && !e.cancelled; }); });
      await keep(old.concat(l)); var g = s.endpoint.slice(-40) + times.join();
      if (localStorage.getItem(SIG) !== g) { await call({ act: 'set', sub: s.endpoint, times: times }); localStorage.setItem(SIG, g); }
      state = 'on';
    } catch (e) { console.warn('reminders', e); state = 'wait'; }
    busy = false; S.set({});
  }
  function later() { clearTimeout(timer); timer = setTimeout(sync, 2500); }
  window.GIFT_REMIND = {
    plan: plan, cfg: cfg, sync: sync,
    start: function (store) { S = store; var last; S.on(function () { var s = S.get(); if (s.events !== last || state === 'wait') { last = s.events; if (cfg().on) later(); } }); later(); },
    // on | off | blocked | ios (must be opened from the home screen) | none
    status: function () { if (IOS && !alone()) return 'ios'; if (!can()) return 'none'; if (Notification.permission === 'denied') return 'blocked'; return cfg().on && Notification.permission === 'granted' ? 'on' : 'off'; },
    set: function (p) { save(Object.assign(cfg(), p)); S.set({}); later(); },
    on: async function () {
      // asked straight from the tap: phones refuse otherwise
      var p = await Notification.requestPermission(); if (p !== 'granted') { S.set({}); return false; }
      save(Object.assign(cfg(), { on: true })); try { localStorage.removeItem(SIG); } catch (e) {} await sync(); return state === 'on';
    },
    off: async function () {
      save(Object.assign(cfg(), { on: false })); S.set({});
      try { localStorage.removeItem(SIG); var s = await sub0(); if (s) { await call({ act: 'off', sub: s.endpoint }).catch(function () {}); await s.unsubscribe(); } await keep([]); } catch (e) { console.warn('reminders off', e); }
    },
    test: async function () { var s = await sub0(); if (!s) { await sync(); s = await sub0(); } var l = await had(); await keep([{ k: 't', id: '', at: Date.now(), date: '', title: '' }].concat(l.filter(function (x) { return x.k !== 't'; }))); await call({ act: 'test', sub: s.endpoint }); }
  };
})();
