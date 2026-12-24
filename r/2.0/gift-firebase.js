// Google sign-in and per-user storage for the shared site. These settings are public by design;
// the Firestore rules (users/{uid} is readable and writable only by that uid) protect the data.
(function () {
  var CONFIG = {
    apiKey: 'AIzaSyBum8UYmp3dNkpvU7jPhOaJNz2GLpIJzWs', authDomain: 'maatafa-78873.firebaseapp.com', projectId: 'maatafa-78873',
    storageBucket: 'maatafa-78873.firebasestorage.app', messagingSenderId: '791401409562', appId: '1:791401409562:web:071f4daf8b3164fd25f5a3'
  };
  var V = 'https://www.gstatic.com/firebasejs/10.12.2/', A, F, auth, db;
  // Sign-in in the same tab, with no pop-up: needs REDIRECT listed under the web client's authorized redirect URIs.
  var CLIENT = '791401409562-8673ffq5e0um54u5jq1n2cn9fa83kg37.apps.googleusercontent.com', REDIRECT = 'https://roip27.github.io/maatafa/', SAME_TAB = true, WAY = 'maatafa.signin';
  var UA = navigator.userAgent, IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  var alone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  // browsers inside other apps: Google refuses to sign in there
  var INAPP = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp|Twitter|; wv\)/.test(UA) || (IOS && !alone && !/Safari\//.test(UA));
  var rnd = function () { return Array.from(crypto.getRandomValues(new Uint8Array(20)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); };
  function leave() {
    var w = { state: rnd(), nonce: rnd(), at: Date.now() }; localStorage.setItem(WAY, JSON.stringify(w));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CLIENT, redirect_uri: REDIRECT, response_type: 'token id_token', scope: 'openid email profile', state: w.state, nonce: w.nonce, prompt: 'select_account', hl: 'he' }));
    return new Promise(function () {});
  }
  // back from Google: check that this is the sign-in that we started, then hand the token to Firebase
  async function back() {
    var h = new URLSearchParams(location.hash.slice(1)), t = h.get('id_token'); if (!t && !(h.get('error') && h.get('state'))) return;
    history.replaceState(null, '', location.pathname + location.search);
    var w = null; try { w = JSON.parse(localStorage.getItem(WAY)); localStorage.removeItem(WAY); } catch (e) {}
    if (!t) { if (h.get('error') !== 'access_denied') throw new Error('google: ' + h.get('error')); return; }
    var claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), function (x) { return x.charCodeAt(0); })));
    if (!w || w.state !== h.get('state') || w.nonce !== claims.nonce || Date.now() - w.at > 36e5) throw new Error('sign-in state mismatch');
    try { await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(t)); }
    catch (e) { var a = h.get('access_token'); if (!a) throw e; console.warn('id token refused, trying the access token', e); await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(null, a)); }
  }

  // phones freeze a page in the background and the live connection can die quietly: reconnect on return
  function wake() {
    var hid = 0, on = false;
    var again = function () { if (on) return; on = true; F.disableNetwork(db).then(function () { return F.enableNetwork(db); }).catch(function (e) { console.error('reconnect', e); }).then(function () { on = false; }); };
    document.addEventListener('visibilitychange', function () { if (document.hidden) hid = Date.now(); else if (hid && Date.now() - hid > 15000) again(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) again(); });
  }

  // friends and shared events; the Firestore rules allow each of these only to the people involved
  function social(u, name) {
    var mail = (u.email || '').toLowerCase();
    var list = function (snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); };
    var mine = function (c) { return F.query(F.collection(db, c), F.where('members', 'array-contains', u.uid)); };
    return {
      createInvite: async function (ev, group) {
        var b = crypto.getRandomValues(new Uint8Array(15)), t = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_');
        await F.setDoc(F.doc(db, 'invites', t), Object.assign({ from: u.uid, name: name, expires: F.Timestamp.fromMillis(Date.now() + 7 * 864e5) }, ev ? { event: ev, group: !!group } : null)); return t;
      },
      getInvite: async function (t) { var d = await F.getDoc(F.doc(db, 'invites', t)); if (!d.exists()) return null; var v = d.data(); return { from: v.from, name: v.name, expires: v.expires.toMillis(), event: v.event, group: v.group }; },
      accept: async function (i) {
        var n = {}, d; n[i.from] = i.name; n[u.uid] = name; d = { members: [i.from, u.uid], names: n }; if (i.req) d.request = i.req; else d.invite = i.token;
        await F.setDoc(F.doc(db, 'links', i.from + '_' + u.uid), d); if (i.req) await F.deleteDoc(F.doc(db, 'requests', i.req));
      },
      ask: function (to) { return F.setDoc(F.doc(db, 'requests', u.uid + '_' + to.replace(/[^a-z0-9.@_+-]/g, '')), { from: u.uid, name: name, fromEmail: mail, to: to }); },
      unask: function (id) { return F.deleteDoc(F.doc(db, 'requests', id)); },
      asked: function (ok, bad) { return F.onSnapshot(F.query(F.collection(db, 'requests'), F.where('from', '==', u.uid)), function (s) { ok(list(s)); }, bad); },
      asks: function (ok, bad) { return F.onSnapshot(F.query(F.collection(db, 'requests'), F.where('to', '==', mail)), function (s) { ok(list(s)); }, bad); },
      links: function (ok, bad) { return F.onSnapshot(mine('links'), function (s) { ok(list(s)); }, bad); },
      unlink: function (id) { return F.deleteDoc(F.doc(db, 'links', id)); },
      shares: function (ok, bad) { return F.onSnapshot(mine('shared'), function (s) { ok(list(s)); }, bad); },
      // the owner's fields only, so the friends' answers in "going" stay
      share: function (id, d) { return F.setDoc(F.doc(db, 'shared', id), d, { mergeFields: Object.keys(d) }); },
      // joining an event with the link that its owner sent
      enter: function (id, t) { return F.updateDoc(F.doc(db, 'shared', id), 'members', F.arrayUnion(u.uid), new F.FieldPath('via', u.uid), t); },
      going: function (id, v) { return F.updateDoc(F.doc(db, 'shared', id), new F.FieldPath('going', u.uid), v); },
      unshare: function (id) { return F.deleteDoc(F.doc(db, 'shared', id)); }
    };
  }
  window.GIFT_BACKEND = {
    // calls onUser(null) when signed out, or onUser({id, email, col}) when signed in
    connect: async function (onUser) {
      var m = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
      A = m[1]; F = m[2]; var app = m[0].initializeApp(CONFIG); auth = A.getAuth(app); auth.languageCode = 'he'; db = F.getFirestore(app); wake(); var failed = null; try { await back(); } catch (e) { failed = e; }
      A.onAuthStateChanged(auth, function (u) {
        if (!u) return onUser(null);
        var path = ['users', u.uid, 'journal'], name = String(u.displayName || (u.email || '').split('@')[0] || 'חבר').slice(0, 60);
        onUser({
          id: u.uid, email: u.email || '', name: name, photo: /^https:/.test(u.photoURL || '') ? u.photoURL : '', social: social(u, name), col: {
            doc: function (id) { var r = F.doc.apply(null, [db].concat(path, id)); return { set: function (v) { return F.setDoc(r, v); }, delete: function () { return F.deleteDoc(r); } }; },
            // the invitation photos: kept apart from the journal, so that they load only when an event is opened
            photo: function (id) { var r = F.doc(db, 'users', u.uid, 'invites', id); return { get: async function () { var d = await F.getDoc(r); return d.exists() ? d.data().image : null; }, set: function (v) { return F.setDoc(r, { image: v, at: new Date().toISOString() }); }, delete: function () { return F.deleteDoc(r); } }; },
            onSnapshot: function (ok, bad) { return F.onSnapshot(F.collection.apply(null, [db].concat(path)), { includeMetadataChanges: true }, ok, bad); }
          }
        });
      });
      if (failed) throw failed;
    },
    signIn: function () {
      if (INAPP) return Promise.reject({ code: 'app/in-app-browser' });
      if (SAME_TAB && (IOS || alone || /[?&]signin=tab/.test(location.search)) && location.origin + location.pathname === REDIRECT) return leave();
      var p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      return A.signInWithPopup(auth, p).catch(function (e) { if (SAME_TAB && e && e.code === 'auth/popup-blocked') return leave(); throw e; });
    },
    token: async function () { return auth && auth.currentUser ? auth.currentUser.getIdToken() : null; },
    signOut: function () { return A.signOut(auth); }
  };
})();
