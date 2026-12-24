// Friends (connected by an invitation link) and events shared with them.
// A shared event (shared/{event}) carries only its details: never amounts, closeness, party size or the journal.
// Friends who come together with me share one envelope: each of the group keeps its own copy of the plan in
// shared/{event}~{uid}, readable only by the group, and the copy with the highest revision is the current one.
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
  var same = function (a, b) { a = a || {}; b = b || {}; var k = Object.keys(Object.assign({}, a, b)); return k.every(function (x) { return x === 'names' || (a[x] || '') === (b[x] || ''); }); };
  function full(e, to) { var n = {}; to.forEach(function (m) { var f = S.get().friends.find(function (x) { return x.id === m; }); if (f) n[m] = f.name; }); return Object.assign(details(e), { names: n }); }
  var find = function (id) { return S.get().events.find(function (x) { return x.id === id; }); };
  var isFriend = function (id) { return S.get().friends.some(function (f) { return f.id === id; }); };
  // the friends in the group of an event; seen only by the group itself
  var withOf = function (d) { var h = d && docs.find(function (x) { return x.id === d.id + '~' + d.owner && x.owner === d.owner; }); return h ? h.members.filter(function (m) { return m !== d.owner; }) : []; };
  // ---- one envelope for a group ----
  var KEEP = F.concat(['relation', 'friendRelation', 'contact', 'adults', 'teens', 'kids', 'attending', 'secondEvent', 'giftValue', 'theyGave']);
  function canon(v) { if (Array.isArray(v)) return '[' + v.map(canon).join() + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined && v[k] !== null && v[k] !== ''; }).map(function (k) { return k + ':' + canon(v[k]); }).join() + '}'; return JSON.stringify(v === undefined ? null : v); }
  function pack(e) { var i = {}; KEEP.forEach(function (k) { if (e.input[k] !== undefined) i[k] = e.input[k]; }); return { input: i, title: e.title, personName: e.personName, venueName: e.venueName, location: e.location, stops: e.stops, result: e.result, chosen: e.chosen, planned: e.planned, gaveActual: e.gaveActual, bless: e.bless && e.bless.text ? { text: e.bless.text, body: e.bless.body, sign: e.bless.sign, style: e.bless.style } : undefined }; }
  function hash(p) { var s = canon(p), a = 5381, b = 52711; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 ^ c) >>> 0; } return a.toString(36) + b.toString(36); }
  // what a friend sent is checked before it is used; null when it is not a plan
  function parse(d) {
    try {
      var p = JSON.parse(d.details.party), num = function (v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v < 1e7 ? v : undefined; }, str = function (v, n) { return typeof v === 'string' && v ? v.slice(0, n) : undefined; }, i = {}, ok = true;
      KEEP.forEach(function (k) { var v = p.input[k]; if (v === undefined || v === null) return; if (k === 'theyGave') { if (typeof v !== 'object') return; var g = {}; Object.keys(v).forEach(function (q) { if (typeof v[q] !== 'object') g[q] = v[q]; }); i[k] = g; } else if (typeof v !== 'object') i[k] = v; });
      ['adults', 'teens', 'kids'].forEach(function (k) { if (!(Number.isInteger(i[k]) && i[k] >= (k === 'adults' ? 1 : 0) && i[k] < 100)) ok = false; });
      if (!ok || typeof p.title !== 'string' || !S.valid(Object.assign({ title: p.title, personName: String(p.personName || '') }, i)) || !(d.details.rev > 0)) return null;
      var c = S.calc(i), r = p.result || {}, o = { input: i, title: p.title.slice(0, 120), personName: String(p.personName || '').slice(0, 80), venueName: str(p.venueName, 80), location: str(p.location, 120), stops: S.stops(p.stops), chosen: num(p.chosen) === undefined ? c.rec : p.chosen, planned: num(p.planned), gaveActual: num(p.gaveActual), result: {} };
      ['min', 'rec', 'generous', 'chai'].forEach(function (k) { o.result[k] = num(r[k]) === undefined ? c[k] : r[k]; });
      if (p.bless && str(p.bless.text, 1600)) o.bless = { text: str(p.bless.text, 1600), body: str(p.bless.body, 1500), sign: str(p.bless.sign, 60), style: str(p.bless.style, 10) };
      return o;
    } catch (x) { return null; }
  }
  // the group of an event (by the owner's event id), when I am in it
  function group(id) {
    var m = me && docs.find(function (x) { return x.id === id; }); if (!m || (m.owner !== me.id && !isFriend(m.owner))) return null;
    var head = docs.find(function (x) { return x.id === id + '~' + m.owner && x.owner === m.owner; }); if (!head || head.members.indexOf(me.id) < 0) return null;
    var best = null; docs.forEach(function (x) { if (x.id !== id + '~' + x.owner || head.members.indexOf(x.owner) < 0) return; var rev = x.details && x.details.rev; if (best && (rev < best.rev || (rev === best.rev && x.owner < best.owner))) return; var p = parse(x); if (p) best = { rev: rev, owner: x.owner, name: x.ownerName, p: p }; });
    return best && { id: id, owner: m.owner, ownerName: m.ownerName, members: head.members, best: best, own: docs.find(function (x) { return x.id === id + '~' + me.id && x.owner === me.id; }) };
  }
  // the members are written only when they change, so that someone who joins at the same moment is not dropped
  function send(id, members, p, rev) {
    var own = mineDoc(id + '~' + me.id), d = { owner: me.id, ownerName: me.name, details: { party: JSON.stringify(p), rev: rev } };
    if (!own || own.members.slice().sort().join() !== members.slice().sort().join()) d.members = members; return api.share(id + '~' + me.id, d);
  }
  var quiet = function (x) { console.error('party', x); };
  // keeps my event and the group's plan the same: my change goes out, a friend's newer change comes in
  function sync(id) {
    if (!me || !synced || S.get().cloud !== 'synced') return;
    var e = find(id); if (!e || (e.sharedFrom && (!e.party || (e.cancelled && !e.cancelledByOwner)))) return;
    var g = group(e.sharedFrom || e.id); if (!g) return;
    var p = pack(e), h = hash(p), b = g.best, prev = e.prev || 0;
    if (e.psig && h !== e.psig) { var rev = Math.max(b.rev, prev) + 1; send(g.id, g.members, p, rev).catch(quiet); S.put(Object.assign({}, e, { prev: rev, psig: h })); return; }
    if (b.rev > prev || !e.psig || (b.rev === prev && b.owner !== me.id)) {
      var n = Object.assign({}, e, b.p, { input: Object.assign({}, b.p.input), prev: b.rev }), nh = hash(pack(n)); n.psig = nh;
      if (nh === h && b.rev === prev && e.psig) { /* nothing new */ } else { if (n.input.date !== e.input.date && e.reminderAt) n.reminderAt = S.remind(n.input.date); S.put(n); if (nh !== h && b.owner !== me.id) say(String(b.name || 'חבר').slice(0, 60) + ' עדכן את "' + n.title + '"'); return; }
    }
    if (prev > b.rev || (g.own && g.own.members.slice().sort().join() !== g.members.slice().sort().join())) send(g.id, g.members, p, prev).catch(quiet);
  }
  // a plan that a friend made for both of us, before I joined it
  function plan(id) { var g = group(id); return g && g.owner !== me.id ? { owner: g.ownerName, p: g.best.p } : null; }
  function join(id) {
    var g = group(id); if (!g || g.owner === me.id) return null;
    var old = S.get().events.find(function (x) { return x.sharedFrom === id; }), e = Object.assign({}, old || { id: S.id(), createdAt: new Date().toISOString(), reminderAt: S.remind(g.best.p.input.date) }, g.best.p, { sharedFrom: id, party: true, prev: g.best.rev, cancelled: undefined, cancelledByOwner: undefined });
    if (old && old.input.date !== e.input.date) e.reminderAt = S.remind(e.input.date);
    e.psig = hash(pack(e)); S.put(e); answer(id, 'yes'); return e.id;
  }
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
      if (!e.sharedFrom) return sync(e.id); var d = docs.find(function (x) { return x.id === e.sharedFrom && x.owner !== me.id; }); if (!d || !S.valid(d.details)) return;
      if (e.party && withOf(d).indexOf(me.id) < 0) { S.put(Object.assign({}, e, { party: undefined, prev: undefined, psig: undefined })); say('מעכשיו המעטפה של "' + e.title + '" היא רק שלך.'); return; }
      if (e.party) { var off = !!d.details.cancelled; if (off !== !!e.cancelledByOwner) S.put(Object.assign({}, e, { cancelled: off || undefined, cancelledByOwner: off || undefined })); return sync(e.id); }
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
    var fr = S.get().friends, g = d.going || {}, n = d.details && d.details.names || {}, w = withOf(d), mine = d.owner === me.id || S.get().events.some(function (e) { return e.sharedFrom === d.id && e.party; });
    w = mine && w.length ? w.concat(d.owner) : [];
    return d.members.filter(function (m) { return m !== me.id; }).map(function (m) {
      var f = fr.find(function (x) { return x.id === m; });
      return { id: m, w: w.indexOf(m) >= 0, name: String(f && f.name || (m === d.owner ? d.ownerName : n[m]) || 'חבר').slice(0, 60), v: g[m] === 'yes' || g[m] === 'no' ? g[m] : m === d.owner ? 'yes' : '' };
    });
  }
  function resend() {
    var d = read(DIRTY, {}); if (!synced || S.get().cloud !== 'synced') return;
    Object.keys(d).forEach(function (id) { var e = S.get().events.find(function (x) { return x.id === id; }); if (e) put(e); else { delete d[id]; write(DIRTY, d); } });
  }
  var mineDoc = function (id) { return me && docs.find(function (x) { return x.id === id && x.owner === me.id; }); };
  function put(e) { pub(e); sync(e.id); }
  function pub(e) {
    var d = mineDoc(e.id), n = details(e); if (!d || same(d.details, n)) { var q = read(DIRTY, {}); if (q[e.id] && d) { delete q[e.id]; write(DIRTY, q); } return; }
    var m = read(DIRTY, {}); m[e.id] = 1; write(DIRTY, m);
    api.share(e.id, { owner: me.id, ownerName: me.name, details: full(e, d.members) }).then(function () { var m = read(DIRTY, {}); delete m[e.id]; write(DIRTY, m); }, function (x) { console.error('share update', x); });
  }
  function del(id) {
    [id, me && id + '~' + me.id].forEach(function (k) { if (k && mineDoc(k)) api.unshare(k).catch(function (x) { console.error('unshare', x); }); });
    // my copy of a group's plan, once its event is gone from my journal
    if (me && synced && S.get().cloud !== 'connecting') docs.forEach(function (x) { var g = x.id.split('~'); if (g[1] === me.id && x.owner === me.id && !S.get().events.some(function (e) { return e.id === g[0] || e.sharedFrom === g[0]; })) api.unshare(x.id).catch(quiet); });
  }
  // w: which of them come together with me and share the envelope
  async function share(e, to, w) {
    w = (w || []).filter(function (x) { return to.indexOf(x) >= 0; });
    // an event link that is still open keeps the event waiting for whoever opens it
    var ev0 = find(e.id) || e, open = ev0.linked > Date.now() - 7 * 864e5 ? ev0.linkedGroup ? 2 : 1 : 0;
    var had = mineDoc(e.id); if (!to.length && !had && !open) return true;
    try {
      var own = me.id && mineDoc(e.id + '~' + me.id), g = group(e.id), cur = find(e.id) || e;
      if (!to.length && !open) await limit(api.unshare(e.id)); else await limit(api.share(e.id, { owner: me.id, ownerName: me.name, members: [me.id].concat(to), details: full(cur, to) }));
      if (w.length || open === 2) {
        cur = find(e.id) || cur; var p = pack(cur), rev = Math.max(cur.prev || 0, g ? g.best.rev : 0) + 1;
        S.put(Object.assign({}, cur, { prev: rev, psig: hash(p) })); await limit(send(e.id, [me.id].concat(w), p, rev));
      } else if (own) await limit(api.unshare(own.id));
      return true;
    } catch (x) { console.error('share', x); say('השיתוף לא הצליח. בדקו את החיבור ונסו שוב.'); return false; }
  }
  async function invite() {
    try { if (!tok || tok.at < Date.now() - 864e5) tok = { t: await limit(api.createInvite()), at: Date.now() }; return location.origin + location.pathname + '?invite=' + tok.t; }
    catch (x) { console.error('invite', x); say('יצירת ההזמנה לא הצליחה. בדקו את החיבור ונסו שוב.'); return null; }
  }
  // a link that connects a new friend and brings this event along
  async function link(e, together) {
    try {
      var t = await limit(api.createInvite(e.id, together)), cur = find(e.id) || e, id = e.id, F_ = window.GIFT_FRIENDS;
      S.put(Object.assign({}, cur, { linked: Date.now(), linkedGroup: together || (cur.linked > Date.now() - 7 * 864e5 && cur.linkedGroup) || undefined }));
      if (!await share(find(id), F_.to(id), F_.withMe(id))) return null; return location.origin + location.pathname + '?invite=' + t;
    } catch (x) { console.error('event link', x); say('יצירת הקישור לא הצליחה. בדקו את החיבור ונסו שוב.'); return null; }
  }
  async function enter(i) {
    if (!i.event) return; if (docs.some(function (d) { return d.id === i.event && d.owner === i.from; }) && !i.group) return;
    // the group first, so that the event opens with its plan
    if (i.group && !docs.some(function (d) { return d.id === i.event + '~' + i.from; })) await limit(api.enter(i.event + '~' + i.from, i.token));
    if (!docs.some(function (d) { return d.id === i.event; })) await limit(api.enter(i.event, i.token));
    write(HID, S.get().hidden.filter(function (h) { return h !== i.event; })); S.set({ hidden: read(HID, []) });
  }
  function drop() { write(INV, null); S.set({ invite: null }); }
  async function look(n) {
    var i = S.get().invite; if (!i || i.name || !me || !synced) return;
    try {
      var v = await limit(api.getInvite(i.token));
      if (!v || v.expires < Date.now()) { drop(); return say('ההזמנה כבר לא בתוקף. בקשו קישור חדש.'); }
      if (v.from === me.id) { drop(); return say('זה קישור ההזמנה שלך. צריך לשלוח אותו לחבר.'); }
      if (S.get().friends.some(function (f) { return f.id === v.from; })) { drop(); if (!v.event) return say('אתם כבר מחוברים: ' + v.name); return enter({ token: i.token, from: v.from, event: v.event, group: v.group }).catch(function (x) { console.error('enter', x); say('לא הצלחנו להוסיף את האירוע. בקשו קישור חדש.'); }); }
      S.set({ invite: { token: i.token, from: v.from, name: String(v.name).slice(0, 60), event: v.event, group: v.group } });
    } catch (x) {
      // right after signing in the connection may drop for a moment: the invitation is kept and tried again
      console.warn('invite read', x); n = n || 0; if (n === 3) say('פותחים את ההזמנה, החיבור איטי...'); var u = me;
      if (n < 12) setTimeout(function () { if (me === u && !(S.get().invite || {}).name) look(n + 1); }, Math.min(1000 * (n + 1), 5000)); else say('לא הצלחנו לפתוח את ההזמנה. היא נשמרה, ותיפתח בפעם הבאה שתיכנסו.');
    }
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
    try { await limit(api.accept(i)); if (i.event) try { await enter(i); } catch (x) { console.error('enter', x); drop(); say('התחברתם, אבל האירוע לא נוסף. בקשו מ־' + i.name + ' לצרף אותך.'); return true; } drop(); if (i.event) return true; say('התחברתם: ' + i.name); return true; }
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
    start: start, user: user, put: put, del: del, share: share, invite: invite, link: link, accept: accept, decline: decline, ask: ask, ask0: ask0, unask: function (id) { return limit(api.unask(id)).catch(function (x) { console.error('unask', x); say('הביטול לא הצליח. נסו שוב.'); }); }, unfriend: unfriend,
    people: people, answer: answer, plan: plan, join: join,
    withMe: function (id) { var d = mineDoc(id), t = this.to(id); return withOf(d).filter(function (m) { return t.indexOf(m) >= 0; }); },
    // a friend moved me into the group after I had already saved the event for myself
    moved: function (today) { var s = read(SEEN, []); var e = me && S.get().events.find(function (e) { return e.sharedFrom && !e.party && !e.cancelled && e.input.date >= today && s.indexOf('g:' + e.sharedFrom) < 0 && plan(e.sharedFrom); }); return e ? docs.find(function (x) { return x.id === e.sharedFrom; }) : null; }, seen: function (id) { seen(id); S.set({}); },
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
