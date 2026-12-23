// Google sign-in and per-user storage for the shared site. These settings are public by design;
// the Firestore rules (users/{uid} is readable and writable only by that uid) protect the data.
(function () {
  var CONFIG = {
    apiKey: 'AIzaSyBum8UYmp3dNkpvU7jPhOaJNz2GLpIJzWs', authDomain: 'maatafa-78873.firebaseapp.com', projectId: 'maatafa-78873',
    storageBucket: 'maatafa-78873.firebasestorage.app', messagingSenderId: '791401409562', appId: '1:791401409562:web:071f4daf8b3164fd25f5a3'
  };
  var V = 'https://www.gstatic.com/firebasejs/10.12.2/', A, F, auth, db;
  window.GIFT_BACKEND = {
    // calls onUser(null) when signed out, or onUser({id, email, col}) when signed in
    connect: async function (onUser) {
      var m = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
      A = m[1]; F = m[2]; var app = m[0].initializeApp(CONFIG); auth = A.getAuth(app); auth.languageCode = 'he'; db = F.getFirestore(app);
      A.onAuthStateChanged(auth, function (u) {
        if (!u) return onUser(null);
        var path = ['users', u.uid, 'journal'];
        onUser({
          id: u.uid, email: u.email || '', col: {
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
