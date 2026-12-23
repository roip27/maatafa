// Friends (connected by an invitation link) and events shared with them.
// A shared event carries only its details: never amounts, closeness, party size or the journal.
(function () {
  var S, me = null, api = null, offs = [], links = [], docs = [], sent = [], asks = [], synced = false, tok = null, HID = 'maatafa.hidden', INV = 'maatafa.invite', DIRTY = 'maatafa.shareDirty';
  var read = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var write = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var F = ['eventType', 'date', 'daytime', 'venue', 'luxury', 'level', 'region'];
  function say(t) { S.notice(t); setTimeout(function () { S.notice(''); }, 6000); }
  function limit(p) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, 10000); })]); }
  function details(e) {
    var d = { title: String(e.title || '').slice(0, 120), personName: String(e.personName || '').slice(0, 80), venueName: String(e.venueName || '').slice(0, 80), location: String(e.location || '').slice(0, 120), cancelled: !!e.cancelled };
    F.forEach(function (k) { if (e.input[k] !== undefined) d[k] = e.input[k]; }); return d;
  }
  var same = function (a, b) { var k = Object.keys(Object.assign({}, a, b)); return k.every(function (x) { return (a[x] || '') === (b[x] || ''); }); };
  function publish() {
    var seen = {}, fr = [];
    links.forEach(function (l) { var o = l.members.find(function (m) { return m !== me.id; }); if (o && !seen[o]) { seen[o] = 1; fr.push({ id: o, name: String(l.names && l.names[o] || 'חבר').slice(0, 60) }); } });
    fr.sort(function (a, b) { return a.name.localeCompare(b.name, 'he'); });
    S.set({ friends: fr, shares: docs, sent: sent.filter(function (r) { return typeof r.to === 'string'; }), asks: asks.filter(function (r) { return r.from !== me.id && !seen[r.from]; }) });
  }
  // events of mine that came from a friend follow the friend's changes; my amounts and party stay mine
  function follow() {
    if (!me || !synced || S.get().cloud !== 'synced') return;
    S.get().events.forEach(function (e) {
      if (!e.sharedFrom) return; var d = docs.find(function (x) { return x.id === e.sharedFrom && x.owner !== me.id; }); if (!d || !S.valid(d.details)) return;
      var n = d.details, mine = details(e), want = Object.assign({}, n, { cancelled: n.cancelled || (!!e.cancelled && !e.cancelledByOwner) });
      if (same(mine, want)) return;
      var input = Object.assign({}, e.input); F.forEach(function (k) { if (n[k] === undefined) delete input[k]; else input[k] = n[k]; });
      var r = S.calc(input), follows = e.planned === undefined || e.planned === e.chosen;
      S.put(Object.assign({}, e, { input: input, title: n.title, personName: n.personName, venueName: n.venueName || undefined, location: n.location || undefined,
        result: { min: r.min, rec: r.rec, generous: r.generous, chai: r.chai }, chosen: r.rec, planned: follows ? r.rec : e.planned,
        cancelled: want.cancelled || undefined, cancelledByOwner: n.cancelled || undefined }));
    });
  }
  function resend() {
    var d = read(DIRTY, {}); if (!synced || S.get().cloud !== 'synced') return;
    Object.keys(d).forEach(function (id) { var e = S.get().events.find(function (x) { return x.id === id; }); if (e) put(e); else { delete d[id]; write(DIRTY, d); } });
  }
  var mineDoc = function (id) { return me && docs.find(function (x) { return x.id === id && x.owner === me.id; }); };
  function put(e) {
    var d = mineDoc(e.id), n = details(e); if (!d || same(d.details, n)) { var q = read(DIRTY, {}); if (q[e.id] && d) { delete q[e.id]; write(DIRTY, q); } return; }
    var m = read(DIRTY, {}); m[e.id] = 1; write(DIRTY, m);
    api.share(e.id, { owner: me.id, ownerName: me.name, members: d.members, details: n }).then(function () { var m = read(DIRTY, {}); delete m[e.id]; write(DIRTY, m); }, function (x) { console.error('share update', x); });
  }
  function del(id) { if (mineDoc(id)) api.unshare(id).catch(function (x) { console.error('unshare', x); }); }
  async function share(e, to) {
    var had = mineDoc(e.id); if (!to.length && !had) return true;
    try {
      if (!to.length) await limit(api.unshare(e.id)); else await limit(api.share(e.id, { owner: me.id, ownerName: me.name, members: [me.id].concat(to), details: details(e) }));
      return true;
    } catch (x) { console.error('share', x); say('השיתוף לא הצליח. בדקו את החיבור ונסו שוב.'); return false; }
  }
  async function invite() {
    try { if (!tok || tok.at < Date.now() - 864e5) tok = { t: await limit(api.createInvite()), at: Date.now() }; return location.origin + location.pathname + '?invite=' + tok.t; }
    catch (x) { console.error('invite', x); say('יצירת ההזמנה לא הצליחה. בדקו את החיבור ונסו שוב.'); return null; }
  }
  function drop() { write(INV, null); S.set({ invite: null }); }
  async function look() {
    var i = S.get().invite; if (!i || i.name || !me || !synced) return;
    try {
      var v = await limit(api.getInvite(i.token));
      if (!v || v.expires < Date.now()) { drop(); return say('ההזמנה כבר לא בתוקף. בקשו קישור חדש.'); }
      if (v.from === me.id) { drop(); return say('זה קישור ההזמנה שלך. צריך לשלוח אותו לחבר.'); }
      if (S.get().friends.some(function (f) { return f.id === v.from; })) { drop(); return say('אתם כבר מחוברים: ' + v.name); }
      S.set({ invite: { token: i.token, from: v.from, name: String(v.name).slice(0, 60) } });
    } catch (x) { console.error('invite read', x); drop(); say('לא הצלחנו לפתוח את ההזמנה. נסו שוב מהקישור.'); }
  }
  // the first waiting request, in the same shape as an opened invitation link
  function ask0() { var r = me && (S.get().asks || [])[0]; return r ? { req: r.id, from: r.from, name: String(r.name || '').slice(0, 60), email: String(r.fromEmail || '').slice(0, 100) } : null; }
  async function decline() { if (S.get().invite) return drop(); var r = ask0(); if (r) try { await limit(api.unask(r.req)); } catch (x) { console.error('decline', x); } }
  async function ask(to) {
    to = to.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(to)) { say('כתובת המייל לא נראית תקינה.'); return false; }
    if (me.email && to === me.email.toLowerCase()) { say('זה המייל שלך. צריך את המייל של החבר.'); return false; }
    try { await limit(api.ask(to)); return true; } catch (x) { console.error('ask', x); say('שליחת הבקשה לא הצליחה. נסו שוב.'); return false; }
  }
  async function accept() {
    var i = S.get().invite && S.get().invite.name ? S.get().invite : ask0();
    try { await limit(api.accept(i)); drop(); say('התחברתם: ' + i.name); return true; }
    catch (x) { console.error('accept', x); say('ההתחברות לא הצליחה. נסו שוב.'); return false; }
  }
  async function unfriend(id) {
    try {
      for (var l of links.filter(function (l) { return l.members.indexOf(id) >= 0; })) await limit(api.unlink(l.id));
      for (var d of docs.filter(function (d) { return d.owner === me.id && d.members.indexOf(id) >= 0; })) {
        var to = d.members.filter(function (m) { return m !== id && m !== me.id; });
        await limit(to.length ? api.share(d.id, { owner: me.id, ownerName: me.name, members: [me.id].concat(to), details: d.details }) : api.unshare(d.id));
      }
    } catch (x) { console.error('unfriend', x); say('ההסרה לא הושלמה. נסו שוב.'); }
  }
  function user(u) {
    offs.forEach(function (f) { f(); }); offs = []; me = u; api = u && u.social; links = []; docs = []; sent = []; asks = []; synced = false; tok = null;
    S.set({ friends: [], shares: [], sent: [], asks: [], social: u ? 'connecting' : 'signedout' }); if (!api) return;
    var gotL = false, gotD = false, ready = function () { if (me !== u) return; publish(); if (gotL && gotD && !synced) { synced = true; S.set({ social: 'on' }); look(); } if (synced) { follow(); resend(); } };
    var bad = function (e) { if (me !== u) return; console.error('friends', e); S.set({ social: 'off' }); };
    offs.push(api.links(function (l) { links = l; gotL = true; ready(); }, bad), api.shares(function (d) { docs = d; gotD = true; ready(); }, bad),
      api.asked(function (r) { sent = r; if (me === u) publish(); }, bad), api.asks(function (r) { asks = r; if (me === u) publish(); }, bad));
  }
  function start(store) {
    S = store; var t = new URLSearchParams(location.search).get('invite');
    if (t) { if (/^[\w-]{16,40}$/.test(t)) write(INV, t); history.replaceState(null, '', location.pathname); }
    t = read(INV, null); S.set({ friends: [], shares: [], sent: [], asks: [], hidden: read(HID, []), invite: t ? { token: t } : null });
    var last = ''; S.on(function () { var c = S.get().cloud; if (c !== last) { last = c; if (c === 'synced') setTimeout(function () { follow(); resend(); }, 0); } });
  }
  window.GIFT_FRIENDS = {
    start: start, user: user, put: put, del: del, share: share, invite: invite, accept: accept, decline: decline, ask: ask, ask0: ask0, unask: function (id) { return limit(api.unask(id)).catch(function (x) { console.error('unask', x); say('הביטול לא הצליח. נסו שוב.'); }); }, unfriend: unfriend,
    to: function (id) { var d = mineDoc(id); return d ? d.members.filter(function (m) { return m !== me.id && S.get().friends.some(function (f) { return f.id === m; }); }) : []; },
    // events friends shared that I have not added or hidden, and that are still ahead
    incoming: function (today) {
      var s = S.get(); return (s.shares || []).filter(function (d) {
        return me && d.owner !== me.id && s.friends.some(function (f) { return f.id === d.owner; }) && S.valid(d.details) && d.details.date >= today && s.hidden.indexOf(d.id) < 0 && !s.events.some(function (e) { return e.sharedFrom === d.id; });
      }).sort(function (a, b) { return a.details.date.localeCompare(b.details.date); });
    },
    owner: function (id) { var d = docs.find(function (x) { return x.id === id; }); return d && d.owner !== (me && me.id) ? d.ownerName : ''; },
    hide: function (id) { var h = S.get().hidden.concat(id).slice(-300); write(HID, h); S.set({ hidden: h }); }
  };
})();
