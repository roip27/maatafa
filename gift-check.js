// Checks the town, street and venue that were read from an invitation against public lists, and corrects near misses.
// Towns and streets: the official lists on data.gov.il (only the town is sent). Venues: OpenStreetMap through Overpass (town, street and venue; never for an event at home).
(function () {
  var GOV = 'https://data.gov.il/api/3/action/datastore_search?limit=', TOWNS = '5c78e9fa-c2e2-4771-93ff-7f400a12f7ba', STREETS = '9ad3862c-8391-4b2f-84a4-2d4c68625f4b', MAP = 'https://overpass-api.de/api/interpreter';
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
    var m = room(s.length), best = m + .01, hits = [];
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
    e = near(k, list, street); return e.length === 1 ? { hit: e[0], fixed: true } : { maybe: e.slice(0, 3) };
  }
  var rx = function (s) { return norm(s).split(' ').map(function (w) { return w.replace(/^קרית$/, 'קריי?ת').replace(/ו/g, 'וו?').replace(/י(?!\?)/g, 'יי?'); }).join('.{1,3}'); };
  async function places(town, st, venue) {
    var c = core(venue).split(' ').sort(function (a, b) { return b.length - a.length; })[0] || '', S = '[~"^(amenity|tourism|leisure|building|shop|club)$"~"."]';
    var q = '[out:json][timeout:6];area["boundary"="administrative"]["name"~"^' + rx(town.split(' - ')[0]) + '"]["admin_level"~"^(7|8|9)$"]->.t;' + (st ? 'way["highway"]["name"~"' + rx(street(st)) + '"](area.t)->.s;nwr["name"]' + S + '(around.s:150);out tags center 400;' : '') + 'out count;'
      + '(nwr["name"]["amenity"~"^(events_venue|conference_centre|community_centre|theatre)$"](area.t);nwr["name"]["tourism"="hotel"](area.t);' + (c.length > 2 ? 'nwr["name"~"' + rx(c) + '"]' + S + '(area.t);' : '') + ');out tags center 400;';
    var j = await get(MAP, { method: 'POST', body: new URLSearchParams({ data: q }) }), k = j.elements.findIndex(function (x) { return x.type === 'count'; });
    return { by: j.elements.slice(0, k), all: j.elements.slice(k + 1) };
  }
  var nm = function (x) { return x.tags['name:he'] || x.tags.name; }, hall = function (x) { return /^(events_venue|conference_centre)$/.test(x.tags.amenity || '') || /אירועים|אולמי/.test(nm(x)); };
  // {city, address, venue, home} -> the same with corrections, and lines for the person
  async function run(a) {
    var o = { city: a.city, address: a.address, venue: a.venue, ok: [], fixed: [], warn: [], maybe: [], map: false }, town, st = null;
    try {
      if (a.city) { var t = findTown(a.city, await towns()); town = t.hit; if (town && t.fixed) { o.city = town.name; o.fixed.push([a.city, town.name]); } else if (!town) o.warn.push('היישוב "' + a.city + '" לא נמצא ברשימת היישובים'); }
      var m = /^(.*?[א-ת][^0-9]*?)[\s,]*(\d.*)?$/.exec(a.address || '');
      if (town && m && tkey(m[1]) !== tkey(town.name)) {
        var L = await streets(town.id), s = m[1].trim(), f = findStreet(s, L); st = f.hit || null;
        if (L.length > 3 || st) {
          if (st && f.fixed) { var pre = KIND.exec(s.replace(/["'׳״]/g, '') + ' '), to = ((pre && !KIND.test(norm(st) + ' ') ? s.split(' ')[0] + ' ' : '') + st).trim(); o.address = to + (m[2] ? ' ' + m[2] : ''); o.fixed.push([s, to]); }
          else if (st) o.ok.push('הרחוב'); else o.warn.push('לא מצאנו את "' + s + '" ברשימת הרחובות של ' + town.name + (f.maybe && f.maybe.length ? '. אולי ' + f.maybe.join(' או ') : ''));
        }
      }
    } catch (e) { console.warn('check address', e); o.off = true; }
    if (a.home || !town || !(a.venue || st)) return o;
    try {
      var P = await places(town.name, st, a.venue), v = core(a.venue), same = function (x) { return [x.tags.name, x.tags['name:he'], x.tags.alt_name].some(function (n) { return n && noThe(core(n)) === noThe(v); }); }, key = function (x) { return core(nm(x)); }; o.map = true;
      var uniq = function (l) { var s = {}; return l.filter(function (x) { var k = key(x); return k && !s[k] && (s[k] = 1); }); }, hit = v && P.by.find(same), far = v && !hit && P.all.find(same);
      if (hit) o.ok.push('המקום');
      else if (far) { var fs = far.tags['addr:street']; if (!a.address && fs) { o.address = (fs + ' ' + (far.tags['addr:housenumber'] || '')).trim(); o.added = o.address; o.ok.push('המקום'); } else if (st && fs && noThe(street(fs)) !== noThe(street(st))) o.warn.push('לפי המפה, ' + nm(far) + ' נמצא ברחוב ' + fs + '. בדקו את הכתובת'); else if (!st) o.ok.push('המקום'); }
      else if (v) {
        var c = near(v, uniq(P.by), key); if (!c.length) c = near(v, uniq(P.all.filter(hall)), key);
        if (c.length === 1) { o.venue = nm(c[0]); o.fixed.push([a.venue, o.venue]); }
        else { o.maybe = uniq(P.by.filter(hall)).map(nm).slice(0, 3); o.unknown = true; }
      }
    } catch (e) { console.warn('check venue', e); }
    return o;
  }
  window.GIFT_CHECK = { run: run, _: { findTown: findTown, findStreet: findStreet, core: core, near: near, dist: dist } };
})();
