// Google sign-in and per-user storage for the shared site. These settings are public by design;
// the Firestore rules (users/{uid} is readable and writable only by that uid) protect the data.
(function () {
  var CONFIG = {
    apiKey: 'AIzaSyBum8UYmp3dNkpvU7jPhOaJNz2GLpIJzWs', authDomain: 'maatafa-78873.firebaseapp.com', projectId: 'maatafa-78873',
    storageBucket: 'maatafa-78873.firebasestorage.app', messagingSenderId: '791401409562', appId: '1:791401409562:web:071f4daf8b3164fd25f5a3'
  };
  var V = 'https://www.gstatic.com/firebasejs/10.12.2/', A, F, auth, db;
  // friends and shared events; the Firestore rules allow each of these only to the people involved
  function social(u, name) {
    var mail = (u.email || '').toLowerCase();
    var list = function (snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); };
    var mine = function (c) { return F.query(F.collection(db, c), F.where('members', 'array-contains', u.uid)); };
    return {
      createInvite: async function () {
        var b = crypto.getRandomValues(new Uint8Array(15)), t = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_');
        await F.setDoc(F.doc(db, 'invites', t), { from: u.uid, name: name, expires: F.Timestamp.fromMillis(Date.now() + 7 * 864e5) }); return t;
      },
      getInvite: async function (t) { var d = await F.getDoc(F.doc(db, 'invites', t)); if (!d.exists()) return null; var v = d.data(); return { from: v.from, name: v.name, expires: v.expires.toMillis() }; },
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
      share: function (id, d) { return F.setDoc(F.doc(db, 'shared', id), d); },
      unshare: function (id) { return F.deleteDoc(F.doc(db, 'shared', id)); }
    };
  }
  window.GIFT_BACKEND = {
    // calls onUser(null) when signed out, or onUser({id, email, col}) when signed in
    connect: async function (onUser) {
      var m = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
      A = m[1]; F = m[2]; var app = m[0].initializeApp(CONFIG); auth = A.getAuth(app); auth.languageCode = 'he'; db = F.getFirestore(app);
      A.onAuthStateChanged(auth, function (u) {
        if (!u) return onUser(null);
        var path = ['users', u.uid, 'journal'], name = String(u.displayName || (u.email || '').split('@')[0] || 'חבר').slice(0, 60);
        onUser({
          id: u.uid, email: u.email || '', name: name, social: social(u, name), col: {
            doc: function (id) { var r = F.doc.apply(null, [db].concat(path, id)); return { set: function (v) { return F.setDoc(r, v); }, delete: function () { return F.deleteDoc(r); } }; },
            onSnapshot: function (ok, bad) { return F.onSnapshot(F.collection.apply(null, [db].concat(path)), { includeMetadataChanges: true }, ok, bad); }
          }
        });
      });
    },
    signIn: function () { var p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return A.signInWithPopup(auth, p); },
    signOut: function () { return A.signOut(auth); }
  };
})();
