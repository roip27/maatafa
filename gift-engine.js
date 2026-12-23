// Averages the four sites' own formulas (constants live in gift-data.js) for the app's inputs.
(function () {
  var r50 = function (n) { return Math.max(50, Math.round(n / 50) * 50); };
  var EV = { wedding: 'wedding', bar_mitzvah: 'bar', bat_mitzvah: 'bar', brit: 'brit', brita: 'brit', henna: 'henna', birthday: 'birthday', round_birthday: 'birthday', other: 'other' };
  var NAME = { calculatzia: 'calculatzia', karamel: 'קרמל', wedly: 'Wedly', tachles: "תכל'ס כמה" };
  var MONTH = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  var REL = { close_friend: 'close', best_friend: 'best', cousin: 'near', uncle: 'near', nephew: 'near', relative: 'far', inlaw: 'near', sibling: 'first', parent: 'first', child: 'first', grandparent: 'first', grandchild: 'first', great_grandchild: 'first', manager: 'manager', neighbor: 'neighbor' };
  function closeness(relation, tier) { return REL[relation] || (tier <= 1 ? 'acquaintance' : tier <= 2 ? 'colleague' : tier <= 3 ? 'friend' : tier <= 4 ? 'close' : tier < 6 ? 'near' : 'first'); }
  function scene(s) {
    var d = new Date(s.date + 'T12:00:00'), ok = !isNaN(d.getTime()), wd = ok ? d.getDay() : 2, m = ok ? d.getMonth() + 1 : new Date().getMonth() + 1;
    return {
      region: s.region === 'haifa' ? 'north' : s.region,
      day: wd === 4 && !s.daytime ? 'thursday' : wd === 5 ? 'friday' : wd === 6 ? 'saturday' : 'midweek',
      season: m >= 4 && m <= 10 ? 'summer' : 'winter',
      venue: { hall: 'hall', restaurant: 'restaurant', home: 'home', synagogue: 'synagogue' }[s.venue] || 'hall',
      level: ['hall', 'restaurant', 'rented'].indexOf(s.venue) >= 0 ? s.level || (s.luxury ? 'luxury' : 'standard') : 'standard'
    };
  }
  function sites(s, tier) {
    var D = window.GIFT_DATA && window.GIFT_DATA.sites, ev = EV[s.eventType]; if (!D || !ev) return null;
    var c = closeness(s.relation, tier), x = scene(s), ad = Math.max(1, s.adults) + s.teens, k = s.kids, out = [], plates = [];
    var fam = c === 'far' || c === 'near' || c === 'first', acq = c === 'acquaintance' || c === 'neighbor' || c === 'colleague' || c === 'manager';
    var C = D.calculatzia, K = D.karamel, W = D.wedly, T = D.tachles;
    if (C && C.active && C.event[ev]) {
      var p = C.region[x.region] * C.level[x.level] * C.venue[x.venue] * C.season[x.season] * C.day[x.day] * C.event[ev];
      plates.push(p); out.push({ id: 'calculatzia', v: r50(p * (ad + k * C.kid) * C.closeness[acq ? 'acquaintance' : c]) });
    }
    if (K && K.active && K.event[ev]) {
      var kc = c === 'friend' ? 'distant' : c === 'best' ? 'close' : c === 'near' || c === 'far' ? 'extended' : c;
      out.push({ id: 'karamel', v: r50(K.event[ev] * (ad + k * K.kid) * K.closeness[kc]) });
    }
    if (W && W.active && W.range[ev] && ad <= 2 && !k) {
      var wr = W.range[ev][fam ? 'family' : acq ? 'coworker' : c === 'friend' ? 'friend' : 'closeFriend'];
      var f = (ad === 2 ? W.couple : 1) * W.vibe[x.venue === 'home' || x.venue === 'synagogue' ? 'modest' : x.level === 'standard' ? 'standard' : 'luxury'];
      var lo = 50 * Math.round(wr[0] * f / 50), hi = 50 * Math.round(wr[1] * f / 50); if (hi <= lo) hi = lo + 50;
      out.push({ id: 'wedly', v: (lo + hi) / 2 });
    }
    if (T && T.active && C && C.event[ev]) {
      var kind = ev === 'wedding' ? 'wedding' : 'event', g = C.region, avg = (g.center + g.sharon + g.jerusalem + g.north + g.south) / 5;
      var q = T.plate[kind] * g[x.region] / avg * C.level[x.level] * C.venue[x.venue] * C.season[x.season] * C.day[x.day];
      q = Math.min(T.max, Math.max(T.min[kind], Math.round(q / 10) * 10)); plates.push(q);
      var b = T.blessing[fam ? 'family' : acq ? 'acquaintance' : c === 'friend' ? 'friend' : 'close'];
      out.push({ id: 'tachles', v: 50 * Math.ceil((q * ad + q * T.kid * k + q * b * (1 + T.extraAdult * (ad - 1))) / 50) });
    }
    if (!out.length) return null;
    return { list: out, plate: plates.length && (x.venue === 'hall' || x.venue === 'restaurant') && s.venue !== 'abroad' ? Math.round(plates.reduce(function (a, b) { return a + b; }, 0) / plates.length) : undefined };
  }
  function label() { var d = window.GIFT_DATA && window.GIFT_DATA.updated.split('-'); return d ? MONTH[+d[1] - 1] + ' ' + d[0] : 'דצמבר 2026'; }
  // own = the app's own result, h = helpers from the app: base tier and tier -> [low, high]
  function apply(s, own, h) {
    var tier = h.tier(s), S = sites(s, tier); if (!S) return own;
    var vals = S.list.map(function (o) { return o.v; }), n = vals.length, avg = vals.reduce(function (a, b) { return a + b; }, 0) / n;
    var P = [{ label: n === 1 ? 'לפי ' + NAME[S.list[0].id] + ' (האתר היחיד עם האירוע)' : 'ממוצע ' + n + ' אתרים', delta: avg }], R = avg, F = 1;
    var mul = function (t, f) { if (Math.abs(f - 1) < 1e-9) return; P.push({ label: t, delta: R * (f - 1) }); R *= f; F *= f; };
    var mid = function (t) { var a = h.range(s.eventType, t); return a[0] + a[1]; };
    mul('כמה אתם בקשר', mid(own.tier) / mid(Math.min(7, Math.max(1, tier))));
    if (!s.attending) mul('לא מגיעים, שולחים מתנה', window.GIFT_DATA.sites.calculatzia.notAttending);
    if (s.venue === 'abroad') mul('מקום: חו"ל', .8);
    if (s.secondEvent) mul('אירוע שני של אותה משפחה', .75);
    var lo = Math.min.apply(null, vals) * F, hi = Math.max.apply(null, vals) * F; if (n === 1) { lo *= .85; hi *= 1.15; }
    if (own.reciprocity > R) { P.push({ label: 'מה שהם שמו לכם ב־' + s.theyGave.year + ', צמוד למדד', delta: own.reciprocity - R }); R = own.reciprocity; }
    if (s.giftValue > 0) { P.push({ label: 'מתנה נוספת שאתם מביאים', delta: -s.giftValue }); R -= s.giftValue; lo -= s.giftValue; hi -= s.giftValue; }
    R = Math.max(0, R);
    var rec = r50(R), chai = Math.max(18, Math.ceil(rec / 18) * 18);
    var notes = n > 1 ? ['לפני התאמות: ' + S.list.map(function (o) { return NAME[o.id] + ' ' + o.v.toLocaleString('en-US'); }).join(' · ') + ' ₪'] : [];
    if (own.noNorm) notes.push('לקרבה כזאת אין נורמה מקובלת, והסכום הוא החלטה שלך.');
    return Object.assign({}, own, {
      min: Math.min(rec, r50(lo)), rec: rec, generous: Math.max(rec + 50, r50(hi)), chai: chai,
      factors: P.concat([{ label: 'עיגול ל־50', delta: rec - R }]), chaiFactors: P.concat([{ label: 'עיגול לח״י', delta: chai - R }]),
      plate: s.attending ? S.plate : undefined, confidence: n >= 3 ? 'high' : n === 2 ? 'medium' : 'low', notes: notes, sites: S.list
    });
  }
  window.GIFT_ENGINE = { apply: apply, sites: sites, label: label };
})();
