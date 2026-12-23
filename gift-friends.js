// Friends (connected by an invitation link) and events shared with them.
// A shared event carries only its details: never amounts, closeness, party size or the journal.
(function () {
  var S, me = null, api = null, offs = [], links = [], docs = [], sent = [], asks = [], synced = false, tok = null, HID = 'maatafa.hidden', INV = 'maatafa.invite', DIRTY = 'maatafa.shareDirty', ANS = 'maatafa.answers', SEEN = 'maatafa.seenShares', tried = {}, fails = 0, again;
  var read = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var write = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var F = ['eventType', 'date', 'daytime', 'venue', 'luxury', 'level', 'region'];
  function say(t) { S.notice(t); setTimeout(function () { S.notice(''); }, 6000); }
  function limit(p) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, 10000); })]); }
  function details(e) {
    var d = { title: String(e.title || '').slice(0, 120), personName: String(e.personName || '').slice(0, 80), venueName: String(e.venueName || '').slice(0, 80), location: String(e.location || '').slice(0, 120), cancelled: !!e.cancelled };
    F.forEach(function (k) { if (e.input[k] !== undefined) d[k] = e.input[k]; }); if (e.stops && e.stops.length > 1) d.stops = JSON.stringify(e.stops).slice(0, 3000); return d;
  }
  // names: who else is attached, so that the friends can see each other's names
  var same = function (a, b) { var k = Object.keys(Object.assign({}, a, b)); return k.every(function (x) { return x === 'names' || (a[x] || '') === (b[x] || ''); }); };
  function full(e, to) { var n = {}; to.forEach(function (m) { var f = S.get().friends.find(function (x) { return x.id === m; }); if (f) n[m] = f.name; }); return Object.assign(details(e), { names: n }); }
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
      S.put(Object.assign({}, e, { input: input, title: n.title, personName: n.personName, venueName: n.venueName || undefined, location: n.location || undefined, stops: S.stops(n.stops),
        result: { min: r.min, rec: r.rec, generous: r.generous, chai: r.chai }, chosen: r.rec, planned: follows ? r.rec : e.planned,
        cancelled: want.cancelled || undefined, cancelledByOwner: n.cancelled || undefined }));
    });
  }
  // tell the friends whether we are coming: from the journal, or else from the answer given on the card
  function mine0(d) {
    var e = S.get().events.find(function (x) { return x.sharedFrom === d.id || (d.owner === me.id && x.id === d.id); });
    if (e) return e.cancelledByOwner || (e.cancelled && d.owner === me.id) ? null : e.cancelled || e.input.attending === false ? 'no' : 'yes';
    return read(ANS, {})[d.id] || null;
  }
  function tell() {
    if (!me || !synced || S.get().cloud !== 'synced') return;
    docs.forEach(function (d) {
      var v = mine0(d), k = d.id + v; if (!v || (d.going || {})[me.id] === v || tried[k]) return; tried[k] = 1;
      api.going(d.id, v).then(function () { delete tried[k]; }, function (x) { console.warn('going', x); });
    });
  }
  function answer(id, v) { var a = read(ANS, {}); a[id] = v; write(ANS, a); delete tried[id + v]; seen(id); tell(); S.set({}); }
  function seen(id) { var s = read(SEEN, []); if (s.indexOf(id) < 0) write(SEEN, s.concat(id).slice(-300)); }
  // who else is attached to an event of mine or to a shared one: [{name, v: 'yes' | 'no' | ''}]
  function people(id, from) {
    var d = me && docs.find(function (x) { return x.id === (from || id); }); if (!d) return [];
    var fr = S.get().friends, g = d.going || {}, n = d.details && d.details.names || {};
    return d.members.filter(function (m) { return m !== me.id; }).map(function (m) {
      var f = fr.find(function (x) { return x.id === m; });
      return { id: m, name: String(f && f.name || (m === d.owner ? d.ownerName : n[m]) || 'חבר').slice(0, 60), v: g[m] === 'yes' || g[m] === 'no' ? g[m] : m === d.owner ? 'yes' : '' };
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
    api.share(e.id, { owner: me.id, ownerName: me.name, members: d.members, details: full(e, d.members) }).then(function () { var m = read(DIRTY, {}); delete m[e.id]; write(DIRTY, m); }, function (x) { console.error('share update', x); });
  }
  function del(id) { if (mineDoc(id)) api.unshare(id).catch(function (x) { console.error('unshare', x); }); }
  async function share(e, to) {
    var had = mineDoc(e.id); if (!to.length && !had) return true;
    try {
      if (!to.length) await limit(api.unshare(e.id)); else await limit(api.share(e.id, { owner: me.id, ownerName: me.name, members: [me.id].concat(to), details: full(e, to) }));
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
    offs.forEach(function (f) { f(); }); offs = []; if (me !== u) tried = {}; me = u; api = u && u.social; links = []; docs = []; sent = []; asks = []; synced = false; tok = null;
    S.set({ friends: [], shares: [], sent: [], asks: [], social: u ? 'connecting' : 'signedout' }); if (!api) return;
    var gotL = false, gotD = false, ready = function () { if (me !== u) return; publish(); if (gotL && gotD && !synced) { synced = true; S.set({ social: 'on' }); look(); } if (synced) { fails = 0; follow(); resend(); tell(); } };
    var bad = function (e) { if (me !== u) return; console.error('friends', e); S.set({ social: 'off' }); clearTimeout(again); if (fails++ < 4) again = setTimeout(function () { if (me === u) user(u); }, 5000 * fails); };
    offs.push(api.links(function (l) { links = l; gotL = true; ready(); }, bad), api.shares(function (d) { docs = d; gotD = true; ready(); }, bad),
      api.asked(function (r) { sent = r; if (me === u) publish(); }, bad), api.asks(function (r) { asks = r; if (me === u) publish(); }, bad));
  }
  function start(store) {
    S = store; var t = new URLSearchParams(location.search).get('invite');
    if (t) { if (/^[\w-]{16,40}$/.test(t)) write(INV, t); history.replaceState(null, '', location.pathname); }
    t = read(INV, null); S.set({ friends: [], shares: [], sent: [], asks: [], hidden: read(HID, []), invite: t ? { token: t } : null });
    var last = ''; S.on(function () { var c = S.get().cloud; if (c !== last) { last = c; if (c === 'synced') setTimeout(function () { follow(); resend(); tell(); }, 0); } });
  }
  window.GIFT_FRIENDS = {
    start: start, user: user, put: put, del: del, share: share, invite: invite, accept: accept, decline: decline, ask: ask, ask0: ask0, unask: function (id) { return limit(api.unask(id)).catch(function (x) { console.error('unask', x); say('הביטול לא הצליח. נסו שוב.'); }); }, unfriend: unfriend,
    people: people, answer: answer, seen: function (id) { seen(id); S.set({}); },
    mine: function (id) { var d = me && docs.find(function (x) { return x.id === id; }); return d ? read(ANS, {})[id] || (d.going || {})[me.id] || '' : ''; },
    // a newly shared event that I have not looked at or answered yet
    fresh: function (today) { var s = read(SEEN, []), f = this; return f.incoming(today).find(function (d) { return !d.details.cancelled && s.indexOf(d.id) < 0 && !f.mine(d.id); }); },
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
