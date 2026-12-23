// Checks the town, street and venue that were read from an invitation against public lists, and corrects near misses.
// Towns and streets: the official lists on data.gov.il (only the town is sent). Venues: OpenStreetMap data through Photon (town, street and venue; never for an event at home).
(function () {
  var GOV = 'https://data.gov.il/api/3/action/datastore_search?limit=', TOWNS = '5c78e9fa-c2e2-4771-93ff-7f400a12f7ba', STREETS = '9ad3862c-8391-4b2f-84a4-2d4c68625f4b', MAP = 'https://photon.komoot.io/';
  var LIKE = ['סםשט', 'בכ', 'דר', 'וזןי', 'החת', 'נג', 'צע'], mem = {};
  var norm = function (s) { return String(s || '').replace(/["'׳״`´’”*]/g, '').replace(/\([^)]*\)/g, ' ').replace(/[^א-תa-z0-9]+/gi, ' ').replace(/וו/g, 'ו').replace(/יי/g, 'י').toLowerCase().trim(); };
  var KIND = /^(רחוב|רח|שדרות|שדרת|שד|דרך|סמטת|סמ|שביל|משעול|מבוא|כיכר|ככר) /;
  var street = function (s) { return norm(s).replace(KIND, ''); }, noThe = function (s) { return s.replace(/(^| )ה(?=[א-ת]{2})/g, '$1'); };
  var core = function (s) { var w = norm(s), v; do { v = w; w = w.replace(/^(אולמי|אולם|אולמות|גן|גני|מתחם|אירועים|האירועים|ארועים|בית כנסת|בית הכנסת|כנסת|הכנסת|מסעדת|המסעדה|מסעדה|מלון|באולמי|באולם|במלון|במסעדת|בגן) /, '').replace(/ (אירועים|ארועים|אולמות|מסעדה)$/, ''); } while (v !== w); return w; };
  // edit distance; letters that decorated fonts mix up count as half
  function dist(a, b) {
    var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { var q = [i]; for (j = 1; j <= b.length; j++) { var x = a[i - 1], y = b[j - 1], c = x === y ? 0 : LIKE.some(function (g) { return g.indexOf(x) >= 0 && g.indexOf(y) >= 0; }) ? .5 : 1; q[j] = Math.min(p[j - 1] + c, p[j] + 1, q[j - 1] + 1); } p = q; }
    return p[b.length];
  }
  var room = function (n) { return n < 4 ? 0 : n < 6 ? 1 : n < 10 ? 1.5 : 2; };
  // the one closest name, or several when it is a tie
  function near(s, list, key) {
    var m = room(s.length), best = m + .02, hits = [];
    list.forEach(function (t) { var k = key(t); if (Math.abs(k.length - s.length) > m) return; var d = dist(s, k); if (d < best - .01) { best = d; hits = [t]; } else if (Math.abs(d - best) < .02 && hits.length) hits.push(t); });
    return hits;
  }
  async function get(u, o) { var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 7000); try { var r = await fetch(u, Object.assign({ signal: c.signal }, o)); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
  async function rows(id, n, extra) { var j = await get(GOV + n + '&resource_id=' + id + extra); if (!j.success) throw new Error('data.gov.il'); return j.result.records; }
  async function towns() { return mem.t || (mem.t = (await rows(TOWNS, 3000, '&fields=' + encodeURIComponent('סמל_ישוב,שם_ישוב'))).map(function (r) { return { id: r['סמל_ישוב'], name: String(r['שם_ישוב']).replace(/\*/g, '').trim() }; }).filter(function (r) { return +r.id; })); }
  async function streets(id) { return mem[id] || (mem[id] = (await rows(STREETS, 6000, '&fields=' + encodeURIComponent('שם_רחוב') + '&filters=' + encodeURIComponent(JSON.stringify({ 'סמל_ישוב': +id })))).map(function (r) { return String(r['שם_רחוב']).trim(); })); }
  var tkey = function (s) { return norm(s).replace(/^(מושב|קיבוץ|ישוב) /, '').replace(/^קרית? /, 'קרית '); };
  function findTown(c, list) {
    var k = tkey(c), e = list.filter(function (t) { return tkey(t.name) === k; }); if (e.length) return { hit: e[0] };
    if (k === 'מודיעין') return { hit: list.find(function (t) { return /מכבים/.test(t.name); }) };
    e = list.filter(function (t) { return tkey(t.name).indexOf(k + ' ') === 0; }); if (e.length === 1) return { hit: e[0] };
    e = near(k, list, function (t) { return tkey(t.name); }); return e.length === 1 ? { hit: e[0], fixed: true } : {};
  }
  function findStreet(s, list) {
    var k = street(s), n = noThe(k), e = list.filter(function (t) { return noThe(street(t)) === n; }); if (e.length) return { hit: e[0] };
    // names of people are often listed in full: סוקולוב -> סוקולוב נחום
    var w = n.split(' '); e = list.filter(function (t) { var h = noThe(street(t)).split(' '); return w.every(function (x) { return h.indexOf(x) >= 0; }); }); if (e.length && k.length > 2) return { hit: e[0] };
    e = near(k, list, street); if (e.length === 1) return { hit: e[0], fixed: true };
    // too short to correct on its own: only offer
    if (!e.length && k.length > 2) e = list.filter(function (t) { var h = street(t); return Math.abs(h.length - k.length) <= 1 && dist(k, h) <= 1; });
    return { maybe: e.length > 3 ? [] : e };
  }
  // what the map has for these words, in this town
  async function look(path, town) {
    var j = await get(MAP + path), k = tkey(town);
    return (j.features || []).map(function (f) { var p = f.properties; return { name: p.name || '', kind: p.osm_value || '', key: p.osm_key || '', street: p.street || '', no: p.housenumber || '', city: p.city || p.town || p.village || (p.osm_key === 'place' ? p.name : '') || '', at: f.geometry && f.geometry.coordinates }; })
      .filter(function (x) { var c = tkey(x.city); return !c || c === k || c.indexOf(k + ' ') === 0 || k.indexOf(c + ' ') === 0; });
  }
  var BOX = '&lang=default&bbox=34.2,29.4,35.9,33.4', placeLike = function (x) { return x.name && !/^(highway|place|boundary|railway|natural|waterway)$/.test(x.key); };
  // {city, address, venue, home} -> the same with corrections, and lines for the person
  async function run(a) {
    var o = { city: a.city, address: a.address, venue: a.venue, ok: [], fixed: [], warn: [], maybe: [], map: false }, town, st = null;
    try {
      if (a.city) { var t = findTown(a.city, await towns()); town = t.hit; if (town && t.fixed) { o.city = town.name; o.fixed.push([a.city, town.name]); } else if (!town) {
        // perhaps a neighbourhood: when the map knows only one, its town is added
        var h = (await get(MAP + 'api/?limit=8&q=' + encodeURIComponent(a.city) + BOX)).features || [], in_ = {}; h.forEach(function (f) { var p = f.properties; if (p.osm_key === 'place' && p.city && norm(p.name) === norm(a.city)) in_[p.city] = 1; });
        var only = Object.keys(in_), ht = only.length === 1 && findTown(only[0], await towns()).hit; if (ht) { town = ht; o.hood = a.city; o.city = a.city + ', ' + ht.name; } else o.warn.push('"' + a.city + '" לא נמצא ברשימת היישובים. אם זו שכונה, הוסיפו את שם העיר'); } }
      var m = /^(.*?[א-ת][^0-9]*?)[\s,]*(\d.*)?$/.exec(a.address || '');
      if (town && m && tkey(m[1]) !== tkey(town.name)) {
        var L = await streets(town.id), s = m[1].trim(), f = findStreet(s, L); st = f.hit || null;
        if (L.length > 3 || st) {
          if (st && f.fixed) { var bare = st.replace(/^(רחוב|רח'?|שדרות|שדרת|שד'?|דרך|סמטת|סמ'?|שביל|משעול|מבוא|כיכר|ככר) /, ''), to = KIND.test(norm(s) + ' ') ? s.split(' ')[0] + ' ' + bare : st; o.address = to + (m[2] ? ' ' + m[2] : ''); o.fixed.push([s, to]); }
          else if (st) o.ok.push('הרחוב'); else o.warn.push('לא מצאנו את "' + s + '" ברשימת הרחובות של ' + town.name + (f.maybe && f.maybe.length ? '. אולי ' + f.maybe.join(' או ') : ''));
        }
      }
    } catch (e) { console.warn('check address', e); o.off = true; }
    if (a.home || !town || !(a.venue || st)) return o;
    try {
      var v = core(a.venue), key = function (x) { return core(x.name); }, uniq = function (l) { var s = {}; return l.filter(function (x) { var k = key(x); return k && !s[k] && (s[k] = 1); }); };
      var L1 = v ? (await look('api/?limit=8&q=' + encodeURIComponent(a.venue + ' ' + town.name) + BOX, town.name)).filter(placeLike) : [], hit = L1.find(function (x) { return noThe(key(x)) === noThe(v); }); o.map = true;
      if (hit) {
        if (!st && hit.street) { if (!a.address) { o.address = (hit.street + ' ' + hit.no).trim(); o.added = o.address; } o.ok.push('המקום'); }
        else if (st && hit.street && noThe(street(hit.street)) !== noThe(street(st))) o.warn.push('לפי המפה, ' + hit.name + ' נמצא ברחוב ' + hit.street + '. בדקו את הכתובת');
        else o.ok.push('המקום');
      } else {
        var by = []; if (st) { // other event venues close to the address
          var g = (await look('api/?limit=5&q=' + encodeURIComponent(street(o.address) + ' ' + town.name) + BOX, town.name)).find(function (x) { return x.at && (x.key === 'highway' || x.no); });
          if (g) by = (await look('reverse?limit=6&radius=0.4&lang=default&osm_tag=amenity:events_venue&lat=' + g.at[1] + '&lon=' + g.at[0], town.name)).filter(placeLike);
        }
        var c = v ? near(v, uniq(L1.filter(function (x) { return !st || !x.street || noThe(street(x.street)) === noThe(street(st)); }).concat(by)), key) : [];
        if (c.length === 1) { o.venue = c[0].name; o.fixed.push([a.venue, o.venue]); }
        else { o.maybe = uniq(by).map(function (x) { return x.name; }).slice(0, 3); o.unknown = !!v; }
      }
    } catch (e) { console.warn('check venue', e); }
    return o;
  }
  window.GIFT_CHECK = { run: run, _: { findTown: findTown, findStreet: findStreet, core: core, near: near, dist: dist } };
})();
