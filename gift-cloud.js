// Keeps the journal in the user's private cloud space (window.GIFT_BACKEND), with this browser as a cache.
// Every change is written locally first, queued, then sent; the queue survives reloads and offline use.
(function () {
  var PEND = 'maatafa.pending', OWNER = 'maatafa.owner', S, col, busy = false, timer, bar, off, me = null, B = window.GIFT_BACKEND;
  var read = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var write = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var pend = read(PEND, {}), seq = 0, clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var WAIT = 'עוד לא נשמר ברשת. הנתונים שמורים במכשיר, ננסה שוב.';
  var LIST = { ev: 'events', rc: 'received' };
  function status(c) { if (S && S.get().cloud !== c) S.set({ cloud: c }); }
  function notice(t) {
    if (!t) { if (bar) bar.remove(); bar = null; return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'update'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
    bar.textContent = t;
  }
  function queue(key, item) { pend[key] = { item: item ? clone(item) : null, n: Date.now() + '-' + (++seq) }; write(PEND, pend); flush(); }
  async function flush() {
    if (!col || busy) return; busy = true; clearTimeout(timer); var use = col, slow = setTimeout(function () { status('error'); notice(WAIT); }, 10000);
    try {
      for (var key; (key = Object.keys(pend)[0]);) {
        status('saving'); var p = pend[key];
        if (use !== col) break;
        if (p.item) await use.doc(key).set({ kind: key.slice(0, 2), item: p.item }); else await use.doc(key).delete();
        if (pend[key] && pend[key].n === p.n) { delete pend[key]; write(PEND, pend); }
      }
      if (use === col) { status('synced'); notice(''); }
    } catch (e) {
      console.error('cloud save', e); status('error'); notice(WAIT);
      timer = setTimeout(flush, 15000);
    }
    clearTimeout(slow); busy = false; if (use !== col) flush();
  }
  function merge(snap) {
    if (snap.metadata && snap.metadata.fromCache) return;
    var out = { events: {}, received: {} };
    snap.docs.forEach(function (d) { var v = d.data(), l = v && LIST[v.kind]; if (l && v.item && v.item.id) out[l][v.item.id] = clone(v.item); });
    var id = merge.id;
    if (read(OWNER, null) !== id) { // first connection in this browser: bring over what was saved only here
      ['ev', 'rc'].forEach(function (k) { S.get()[LIST[k]].forEach(function (it) { if (!out[LIST[k]][it.id] && !pend[k + '_' + it.id]) pend[k + '_' + it.id] = { item: clone(it), n: 'm' + (++seq) }; }); });
      write(PEND, pend); write(OWNER, id);
    }
    Object.keys(pend).forEach(function (key) { var l = out[LIST[key.slice(0, 2)]], i = key.slice(3); if (pend[key].item) l[i] = clone(pend[key].item); else delete l[i]; });
    S.set({ events: Object.values(out.events), received: Object.values(out.received) }); S.save();
    if (Object.keys(pend).length) flush(); else if (!busy) { status('synced'); notice(''); }
  }
  function onUser(u) {
    if (off) { off(); off = null; } if (me !== u) pics = {}; me = u; col = null; clearTimeout(timer);
    try { if (window.GIFT_FRIENDS) window.GIFT_FRIENDS.user(u); } catch (e) { console.error('friends', e); S.set({ social: 'off' }); }
    if (!u) return status('signedout');
    var owner = read(OWNER, null);
    if (owner && owner !== u.id) { pend = {}; write(PEND, null); write(OWNER, null); S.set({ events: [], received: [] }); S.save(); write(OWNER, u.id); }
    status('connecting'); merge.id = u.id; col = u.col;
    off = col.onSnapshot(function (s) { if (me === u) merge(s); }, function (e) { console.error('cloud read', e); status('error'); });
  }
  async function start(store) {
    S = store; S.set({ cloud: 'connecting' }); window.addEventListener('online', flush);
    try { await B.connect(onUser); } catch (e) {
      console.error('cloud', e); if (!/sign-in|google|auth/.test(String(e && (e.code || e.message)))) return status('error');
      notice('הכניסה לא הושלמה. נסו שוב. (' + String(e.code || e.message).slice(0, 60) + ')'); setTimeout(function () { notice(''); }, 20000);
    }
  }
  async function signIn() {
    try { await B.signIn(); notice(''); } catch (e) {
      var k = e && e.code || ''; if (/popup-closed|cancelled-popup/.test(k)) return; console.error('sign in', e);
      if (k === 'app/in-app-browser') return S.set({ inapp: true });
      notice(/popup-blocked/.test(k) ? 'הדפדפן חסם את חלון הכניסה. צריך לאשר חלונות קופצים ולנסות שוב.' : 'הכניסה לא הצליחה. כדאי לפתוח את הקישור בדפדפן Chrome או Safari ולנסות שוב.');
      setTimeout(function () { notice(''); }, 8000);
    }
  }
  async function signOut() {
    if (Object.keys(pend).length) { notice('יש נתונים שעוד לא נשמרו ברשת. אפשר לצאת כשהשמירה תסתיים.'); setTimeout(function () { notice(''); }, 6000); return; }
    await B.signOut(); write(OWNER, null); S.set({ events: [], received: [] }); S.save();
  }
  var TEXT = {
    connecting: 'מתחבר לשמירה ברשת...', saving: 'שומר ברשת...',
    synced: 'היומן נשמר אוטומטית ברשת ומופיע בכל מכשיר שבו נכנסים עם אותו חשבון Google.',
    signedout: 'כניסה עם חשבון Google שומרת את היומן ברשת, כך שהוא לא הולך לאיבוד ומופיע בכל מכשיר. בלי כניסה הוא נשמר רק במכשיר הזה.',
    error: 'אין כרגע חיבור לשמירה ברשת. הנתונים שמורים במכשיר הזה ויישלחו כשהחיבור יחזור.'
  };
  // invitation photos, one for each event, in the person's own space
  var pics = {}, photo = {
    get: async function (id) { if (id in pics) return pics[id]; if (!col || !col.photo) throw new Error('offline'); return pics[id] = await col.photo(id).get(); },
    put: async function (id, v) { if (!col || !col.photo) throw new Error('offline'); pics[id] = v; try { await Promise.race([col.photo(id).set(v), new Promise(function (_, no) { setTimeout(function () { no(new Error('slow')); }, 15000); })]); } catch (e) { console.error('photo', e); notice('תמונת ההזמנה לא נשמרה ברשת. בדקו את החיבור ונסו שוב.'); setTimeout(function () { notice(''); }, 8000); throw e; } },
    del: function (id) { delete pics[id]; if (col && col.photo) col.photo(id).delete().catch(function (e) { console.error('photo', e); }); }
  };
  window.GIFT_CLOUD = {
    photo: photo,
    start: start, notice: notice, signIn: signIn, signOut: signOut, profile: function () { return me && { name: me.name, email: me.email || '', photo: me.photo || '' }; }, email: function () { return me && me.email || ''; }, text: function (c) { return TEXT[c] || TEXT.connecting; },
    put: function (k, it) { queue(k + '_' + it.id, it); }, del: function (k, id) { if (k === 'ev') photo.del(id); queue(k + '_' + id, null); }
  };
})();
