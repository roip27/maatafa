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
  // What they once gave, turned into a fair return for this event: the gift in today's prices, relative to
  // what the sites suggest today for the event and party they came with, applied to this event's amount.
  function giveBack(s, tier, amount) {
    var g = s.theyGave; if (!g || !(g.amount > 0)) return null;
    var now = new Date().getFullYear(), years = Math.max(0, now - (g.year || now));
    var today = g.amount * Math.pow(window.GIFT_DATA.sites.calculatzia.giftIndexYearly || 1.06, years), norm = 0;
    ['-01-12', '-07-13'].forEach(function (d) {
      var S = sites({ eventType: g.eventType || 'wedding', relation: s.relation, venue: 'hall', level: 'standard', region: s.region, date: now + d, adults: g.adults || 2, teens: 0, kids: g.kids || 0 }, tier);
      norm += S.list.reduce(function (a, o) { return a + o.v; }, 0) / S.list.length / 2;
    });
    return { today: today, value: amount * today / norm };
  }
  var THEIR = { wedding: 'חתונה', bar_mitzvah: 'בר/בת מצווה', brit: 'ברית', henna: 'חינה', birthday: 'יום הולדת', other: 'אירוע אחר' };
  var nis = function (n) { return (Math.round(n / 10) * 10).toLocaleString('en-US') + ' ₪'; };
  // equal weight to the average and to the fair return
  function blend(s, tier, R, P, notes) {
    var b = giveBack(s, tier, R); if (!b) return null; var g = s.theyGave;
    P.push({ label: 'מה שהם נתנו לכם (חצי מהמשקל)', delta: (b.value - R) / 2 });
    notes.push('הם נתנו לכם ' + g.amount.toLocaleString('en-US') + ' ₪ ב־' + g.year + ' (' + THEIR[g.eventType || 'wedding'] + '). במחירי היום זה כ־' + nis(b.today) + ', ובהתאמה לאירוע הזה ולהרכב שלכם: כ־' + nis(b.value) + '.');
    return b;
  }
  function ownWith(s, own, tier) {
    var P = own.factors.slice(0, -1), notes = own.notes.slice(), R = P.reduce(function (a, p) { return a + p.delta; }, 0), b = blend(s, tier, R, P, notes); if (!b) return own;
    var r = (R + b.value) / 2, rec = r50(r), chai = Math.max(18, Math.ceil(rec / 18) * 18);
    return Object.assign({}, own, { rec: rec, chai: chai, min: Math.min(rec, own.min, r50(b.value)), generous: Math.max(rec + 50, own.generous, r50(b.value)), notes: notes,
      factors: P.concat([{ label: 'עיגול ל־50', delta: rec - r }]), chaiFactors: P.concat([{ label: 'עיגול לח״י', delta: chai - r }]) });
  }
  // own = the app's own result, h = helpers from the app: base tier and tier -> [low, high]
  function apply(s, own, h) {
    var tier = h.tier(s), S = sites(s, tier); if (!S) return ownWith(s, own, tier);
    var vals = S.list.map(function (o) { return o.v; }), n = vals.length, avg = vals.reduce(function (a, b) { return a + b; }, 0) / n;
    var P = [{ label: n === 1 ? 'לפי ' + NAME[S.list[0].id] + ' (האתר היחיד עם האירוע)' : 'ממוצע ' + n + ' אתרים', delta: avg }], R = avg, F = 1;
    var mul = function (t, f) { if (Math.abs(f - 1) < 1e-9) return; P.push({ label: t, delta: R * (f - 1) }); R *= f; F *= f; };
    var mid = function (t) { var a = h.range(s.eventType, t); return a[0] + a[1]; };
    mul('כמה אתם בקשר', mid(own.tier) / mid(Math.min(7, Math.max(1, tier))));
    if (!s.attending) mul('לא מגיעים, שולחים מתנה', window.GIFT_DATA.sites.calculatzia.notAttending);
    if (s.venue === 'abroad') mul('מקום: חו"ל', .8);
    if (s.secondEvent) mul('אירוע שני של אותה משפחה', .75);
    var lo = Math.min.apply(null, vals) * F, hi = Math.max.apply(null, vals) * F; if (n === 1) { lo *= .85; hi *= 1.15; }
    var notes = n > 1 ? ['לפני התאמות: ' + S.list.map(function (o) { return NAME[o.id] + ' ' + o.v.toLocaleString('en-US'); }).join(' · ') + ' ₪'] : [];
    var back = blend(s, tier, R, P, notes); if (back) { lo = Math.min(lo, back.value); hi = Math.max(hi, back.value); R = (R + back.value) / 2; }
    if (s.giftValue > 0) { P.push({ label: 'מתנה נוספת שאתם מביאים', delta: -s.giftValue }); R -= s.giftValue; lo -= s.giftValue; hi -= s.giftValue; }
    R = Math.max(0, R);
    var rec = r50(R), chai = Math.max(18, Math.ceil(rec / 18) * 18);
    if (own.noNorm) notes.push('לקרבה כזאת אין נורמה מקובלת, והסכום הוא החלטה שלך.');
    return Object.assign({}, own, {
      min: Math.min(rec, r50(lo)), rec: rec, generous: Math.max(rec + 50, r50(hi)), chai: chai,
      factors: P.concat([{ label: 'עיגול ל־50', delta: rec - R }]), chaiFactors: P.concat([{ label: 'עיגול לח״י', delta: chai - R }]),
      plate: s.attending ? S.plate : undefined, confidence: n >= 3 ? 'high' : n === 2 ? 'medium' : 'low', notes: notes, sites: S.list
    });
  }
  window.GIFT_ENGINE = { apply: apply, sites: sites, label: label };
})();
