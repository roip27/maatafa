// Fills the event form from a photo of the invitation. The photo is made smaller here, read by the worker, and never stored.
(function () {
  var URL_ = 'https://maatafa-scan.roip27.workers.dev/', EV = ['wedding', 'bar_mitzvah', 'bat_mitzvah', 'brit', 'brita', 'henna', 'bachelor', 'round_birthday', 'birthday', 'housewarming', 'challah', 'other'];
  var VEN = ['hall', 'restaurant', 'home', 'rented', 'synagogue', 'abroad'], LEV = ['standard', 'premium', 'luxury'];
  // towns by the app's areas; a town that is not here leaves the area to the person
  var TOWNS = {
    center: 'תל אביב,תל אביב יפו,יפו,רמת גן,גבעתיים,בני ברק,חולון,בת ים,ראשון לציון,פתח תקווה,פתח תקוה,רחובות,נס ציונה,לוד,רמלה,קריית אונו,קרית אונו,אור יהודה,יהוד,גבעת שמואל,ראש העין,שוהם,מודיעין,יבנה,אזור,סביון,גני תקווה,באר יעקב,גדרה,מזכרת בתיה,אלעד,כפר חב״ד,בית דגן,קריית עקרון',
    sharon: 'נתניה,הרצליה,רעננה,כפר סבא,הוד השרון,רמת השרון,חדרה,כפר יונה,אבן יהודה,תל מונד,קדימה,קדימה צורן,פרדס חנה,פרדס חנה כרכור,קיסריה,בנימינה,אור עקיבא,טייבה,טירה,קלנסואה,עמק חפר,געש,שפיים,יקום,זכרון יעקב,זיכרון יעקב,כפר ויתקין,בית יצחק',
    jerusalem: 'ירושלים,מבשרת ציון,בית שמש,מעלה אדומים,אבו גוש,ביתר עילית,גבעת זאב,אפרת,מוצא',
    haifa: 'חיפה,קריית אתא,קרית אתא,קריית ביאליק,קרית ביאליק,קריית מוצקין,קרית מוצקין,קריית ים,קרית ים,קריית חיים,קרית חיים,נשר,טירת כרמל,טירת הכרמל,עתלית,דלית אל כרמל,עוספיא,רכסים,יגור,קריית טבעון,קרית טבעון',
    north: 'נהריה,עכו,כרמיאל,צפת,טבריה,עפולה,נצרת,נוף הגליל,נצרת עילית,מעלות,מעלות תרשיחא,קריית שמונה,קרית שמונה,ראש פינה,יקנעם,יקנעם עילית,מגדל העמק,בית שאן,שלומי,כפר ורדים,שפרעם,טמרה,סחנין,מג׳דל שמס,קצרין,רגבה,לוחמי הגטאות,שבי ציון,מטולה,חצור הגלילית,יסוד המעלה,כפר תבור,נהלל,גשר הזיו,כברי,עברון,סער,בוסתן הגליל,אום אל פחם',
    south: 'באר שבע,אשדוד,אשקלון,קריית גת,קרית גת,קריית מלאכי,קרית מלאכי,שדרות,נתיבות,אופקים,דימונה,ערד,אילת,ירוחם,מצפה רמון,רהט,גן יבנה,להבים,מיתר,עומר,ים המלח,עין בוקק'
  };
  var plain = function (s) { return s.replace(/["'׳״`´’”]/g, '').replace(/[-־–,.]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(מושב|קיבוץ|עיר|העיר|ישוב|יישוב|כפר נופש) /, ''); };
  // letters that decorated fonts mix up; a town that differs only in up to two of these is that town
  var LIKE = ['סםשט', 'בכ', 'דר', 'וזןי', 'החת', 'נג'];
  function town(city) {
    var c = plain(city), hit = []; if (c.length < 4 || area(c)) return city;
    Object.keys(TOWNS).forEach(function (k) { TOWNS[k].split(',').forEach(function (t) {
      var p = plain(t), n = 0; if (p.length !== c.length) return;
      for (var i = 0; i < p.length; i++) if (p[i] !== c[i]) n += LIKE.some(function (g) { return g.indexOf(p[i]) >= 0 && g.indexOf(c[i]) >= 0; }) ? 1 : 9;
      if (n <= 2) hit.push(t);
    }); });
    return hit.length === 1 ? hit[0] : city;
  }
  function area(city) { var c = plain(city); return c && Object.keys(TOWNS).find(function (k) { return TOWNS[k].split(',').some(function (t) { return plain(t) === c; }); }) || ''; }
  var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  var MSG = { signin: 'כדי למלא מתוך הזמנה צריך להיכנס עם Google.', limit: 'אפשר לקרוא עד 30 הזמנות ביום. נסו שוב מחר, או מלאו ידנית.', quota: 'קריאת ההזמנות נגמרה להיום. אפשר למלא ידנית.', bad_image: 'לא הצלחנו לפתוח את התמונה. נסו תמונה אחרת.', none: 'לא מצאנו פרטי אירוע בתמונה. נסו תמונה חדה יותר, או מלאו ידנית.', failed: 'הקריאה לא הצליחה. נסו שוב, או מלאו ידנית.' };
  var txt = function (v, n) { return String(typeof v === 'string' || typeof v === 'number' ? v : '').replace(/\s+/g, ' ').trim().slice(0, n); }, two = function (n) { return ('0' + n).slice(-2); };
  function gem(s) { // the day of a Hebrew date, e.g. ט"ז = 16
    var w = txt(s, 60).replace(/["'׳״`´’”]/g, '').split(' ').filter(function (x) { return !/^(יום|ליל|ערב|אור|ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)$/.test(x); })[0] || '';
    var V = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ל: 30 }, t = 0;
    if (!/^[א-ל]{1,2}$/.test(w)) return 0; for (var c of w) { if (!V[c]) return 0; t += V[c]; } return t <= 30 ? t : 0;
  }
  function hday(d) { try { return Number(new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric' }).format(d)); } catch (e) { return 0; } }
  // Hebrew dates: "י׳ בסיוון תשפ״ז" -> {d, m: names of the month in the calendar, y or 0}
  var HM = [['תשרי', 'Tishri'], ['(?:מר)?חשוו?ן', 'Heshvan'], ['כסלי?ו', 'Kislev'], ['טבת', 'Tevet'], ['שבט', 'Shevat'], ['אדר (?:א|ראשון)', 'Adar I'], ['אדר (?:ב|שני)', 'Adar II'], ['אדר', 'Adar,Adar I,Adar II'], ['ניסן', 'Nisan'], ['איי?ר', 'Iyar'], ['סיוו?ן', 'Sivan'], ['תמוז', 'Tamuz'], ['(?:מנחם )?אב', 'Av'], ['אלול', 'Elul']];
  function hebs(s) {
    s = ' ' + String(s || '').slice(0, 3000).replace(/["'׳״`´’”]/g, '').replace(/[^א-ת0-9]+/g, ' ') + ' '; var out = [];
    HM.forEach(function (m) {
      var re = new RegExp(' ([א-ל]{1,2}) (?:ימים |יום )?(?:לחודש |לחדש |בחודש |בחדש )?[בלכ]?' + m[0] + '(?= )(?: (?:שנת |ה)?(תש[א-צ]{1,2})(?= ))?', 'g'), k;
      while ((k = re.exec(s))) { var d = gem(k[1]), y = 0; if (k[2]) { y = 5700; for (var c of k[2].slice(2)) y += { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ל: 30, מ: 40, נ: 50, ס: 60, ע: 70, פ: 80, צ: 90 }[c] || 0; } if (d && !(out[0] && out[0].at === k.index)) out.push({ d: d, m: m[1].split(','), y: y, at: k.index }); }
    });
    return out;
  }
  // the day that has this Hebrew date and falls on the written weekday; without a year, the next one
  function fromHeb(h, w, now) {
    var f = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' }), x = h.y ? new Date(h.y - 3761, 7, 25, 12) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    for (var i = 0; i < (h.y ? 430 : 1100); i++, x.setDate(x.getDate() + 1)) {
      if (x.getDay() + 1 !== w) continue; var p = {}; f.formatToParts(x).forEach(function (q) { p[q.type] = q.value; });
      if (+p.day === h.d && h.m.indexOf(p.month) >= 0 && (!h.y || parseInt(p.year || p.relatedYear, 10) === h.y)) return new Date(x);
    }
    return null;
  }
  function hebDate(r, now) {
    var w = +r.weekday, L = hebs(r.hebrew_date).concat(hebs(r.text)); if (!L.length) return { warn: [] };
    if (!(w >= 1 && w <= 7)) return { warn: ['בהזמנה יש רק תאריך עברי. בחרו את התאריך הלועזי'] };
    try { for (var h of L) { var x = fromHeb(h, w, now); if (!x) continue;
      var eve = /(^|[^א-ת])אור ל/.test(txt(r.hebrew_date, 80) + '\n' + (typeof r.text === 'string' ? r.text : '')); if (eve) x.setDate(x.getDate() - 1);
      return { date: iso(x), warn: ['התאריך הלועזי חושב מהתאריך העברי שבהזמנה' + (eve ? ', ולפי "אור ל" האירוע הוא בערב שלפני' : '') + '. בדקו שהוא נכון'] };
    } } catch (e) { console.error('hebrew date', e); }
    return { warn: ['התאריך העברי שקראנו לא מתאים ליום בשבוע שבהזמנה. בחרו את התאריך'] };
  }
  var iso = function (x) { return x.getFullYear() + '-' + two(x.getMonth() + 1) + '-' + two(x.getDate()); };
  // the date, with a warning when the weekday or the Hebrew date in the invitation says otherwise
  function date(r, now) {
    var d = +r.day, m = +r.month, y = +r.year, w = +r.weekday; if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return hebDate(r, now);
    if (y > 0 && y < 100) y += 2000; var mk = function (y) { var x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 ? x : null; }, x, warn = [];
    if (!(y >= 2000 && y <= now.getFullYear() + 5)) { // no year: the next such date, on the right weekday if one is written
      y = now.getFullYear(); var old = mk(y - 1), c = [y, y + 1, y + 2].map(mk).filter(function (q) { return q && q >= new Date(now.getFullYear(), now.getMonth(), now.getDate()); });
      x = w && c.find(function (q) { return q.getDay() + 1 === w; });
      if (!x && w && old && old.getDay() + 1 === w) { x = old; warn.push('השנה לא כתובה, ולפי יום ' + DAYS[w - 1] + ' זו הזמנה מ־' + (y - 1) + '. אם האירוע השנה, תקנו את התאריך'); }
      else { x = x || c[0]; warn.push('השנה לא כתובה בהזמנה, אז בדקו אותה'); }
    } else x = mk(y);
    if (!x) return { warn: ['התאריך בהזמנה לא ברור'] };
    if (w >= 1 && w <= 7 && x.getDay() + 1 !== w) warn.push('בהזמנה כתוב יום ' + DAYS[w - 1] + ', אבל התאריך שקראנו יוצא ביום ' + DAYS[x.getDay()] + '. בדקו את התאריך');
    else { var g = gem(r.hebrew_date), h = hday(x), n = new Date(x); n.setDate(n.getDate() + 1); if (g && h && g !== h && g !== hday(n)) warn.push('התאריך הלועזי לא מתאים לתאריך העברי שבהזמנה. בדקו אותו'); }
    return { date: iso(x), warn: warn };
  }
  // an invitation to several places: a synagogue and then a meal. Two times at one place are one stop
  function stops(r) {
    var L = [], key = function (s) { return plain(s).replace(/^(אולמי|אולם|בית כנסת|בית הכנסת|מסעדת|גן|גני) /, ''); };
    (Array.isArray(r.stops) ? r.stops : []).slice(0, 5).forEach(function (s) {
      if (!s || typeof s !== 'object') return; var t = /^(\d{1,2}):(\d{2})$/.exec(txt(s.time, 5));
      var p = { label: txt(s.label, 30), kind: s.kind, name: txt(s.name, 80), address: txt(s.address, 70), city: txt(s.city, 40), time: t && +t[1] < 24 ? two(+t[1]) + ':' + t[2] : '' }, k = key(p.name); if (!p.name && !p.address) return;
      var e = L.find(function (x) { var q = key(x.name); return k && q ? q === k || q.indexOf(k) >= 0 || k.indexOf(q) >= 0 : p.address && p.address === x.address; });
      if (e) { e.address = e.address || p.address; e.city = e.city || p.city; e.time = e.time || p.time; } else L.push(p);
    });
    if (L.length < 2) return null; var v = key(txt(r.venue_name, 80)), m = L.findIndex(function (x) { return v && key(x.name) && (key(x.name).indexOf(v) >= 0 || v.indexOf(key(x.name)) >= 0); });
    if (m < 0) L.forEach(function (x, i) { if (x.kind === 'meal' || x.kind === 'party') m = i; }); if (m < 0) m = L.length - 1; L[m].main = true; return L;
  }
  var join = function (a, c) { return !a ? c || '' : !c || a.indexOf(c) >= 0 ? a : a + ', ' + c; };
  function fields(r, now) {
    r = r || {}; var o = { input: {}, warn: [], filled: [], missing: [] }, put = function (ok, name) { (ok ? o.filled : o.missing).push(name); return ok; };
    // a henna whose text also mentions the wedding is easily taken for one (and a decorated ח may be misread)
    var all = typeof r.text === 'string' ? r.text : '';
    if (r.event_type === 'wedding' && /(^|[^א-ת])(ה?חינה|(ערב|ליל|מסיבת) [א-ת]ינה|(רגע|יום|ערב|קצת|לילה) לפני ה?(חופה|חתונה))(?![א-ת])/.test(all) && !/מתחתנ|נישוא|כלולות|חתונת/.test(all)) r = Object.assign({}, r, { event_type: 'henna' });
    // a town that is not in the copied text was made up
    if (all && plain(all).indexOf(plain(txt(r.city, 40))) < 0) r = Object.assign({}, r, { city: '' });
    if (r.city) { var fix = town(txt(r.city, 40)); if (fix !== txt(r.city, 40)) r = Object.assign({}, r, { city: fix, address: txt(r.address, 70).replace(txt(r.city, 40), fix) }); }
    if (put(EV.indexOf(r.event_type) >= 0, 'סוג האירוע')) o.input.eventType = r.event_type;
    var d = date(r, now || new Date()); o.warn = d.warn; if (put(!!d.date, 'תאריך')) o.input.date = d.date;
    var t = /^(\d{1,2}):(\d{2})$/.exec(txt(r.start_time, 5)); if (t && +t[1] < 24) o.input.daytime = +t[1] >= 5 && +t[1] < 16;
    var n = txt(r.names, 80); if (put(n, 'של מי האירוע')) o.personName = n;
    var v = txt(r.venue_name, 80), a = join(txt(r.address, 70), txt(r.city, 40)); o.raw = { address: txt(r.address, 70), city: txt(r.city, 40) };
    if (put(v, 'שם המקום')) o.venueName = v; if (put(a, 'כתובת')) o.location = a;
    if (VEN.indexOf(r.venue_type) >= 0) o.input.venue = r.venue_type; var g = area(txt(r.city, 40)); if (put(g, 'אזור')) o.input.region = g;
    if (LEV.indexOf(r.venue_level) >= 0 && v) { o.input.level = r.venue_level; o.input.luxury = r.venue_level !== 'standard'; o.level = true; }
    var st = stops(r); if (st) { o.stops = st; var mn = st.find(function (x) { return x.main; }); if (!v) { v = o.venueName = mn.name; } }
    o.empty = !o.input.date && !o.personName && !o.venueName; return o;
  }
  async function shrink(file, side, max) {
    side = side || 1600; max = max || 2e6;
    var u = URL.createObjectURL(file); try {
      var i = new Image(); i.src = u; await i.decode(); var k = Math.min(1, side / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
      for (var q = .88; ; q -= .15) { var s = c.toDataURL('image/jpeg', q); if (s.length < max) return s; if (q < .4) { if (side < 700) return s; return await shrink(file, side * .75, max); } }
    } finally { URL.revokeObjectURL(u); }
  }
  var fail = function (k) { return Object.assign(new Error(k), { say: MSG[k] || MSG.failed }); };
  async function read(file, step) {
    var tk = window.GIFT_BACKEND.token && await window.GIFT_BACKEND.token(); if (!tk) throw fail('signin');
    var img; try { img = await shrink(file); } catch (e) { throw fail('bad_image'); }
    var ab = new AbortController(), tm = setTimeout(function () { ab.abort(); }, 45000), j;
    try { var r = await fetch(URL_, { method: 'POST', signal: ab.signal, headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json' }, body: JSON.stringify({ image: img }) }); j = await r.json(); }
    catch (e) { console.error('scan', e); throw fail('failed'); } finally { clearTimeout(tm); }
    if (!j.ok) throw fail(j.error); var o = fields(j.data); if (o.empty) throw fail('none');
    if (window.GIFT_CHECK && (o.raw.city || o.raw.address)) {
      if (step) step('check'); var k = await window.GIFT_CHECK.run({ city: o.raw.city, address: o.raw.address, venue: o.venueName || '', home: o.input.venue === 'home' || o.input.venue === 'abroad' });
      if (o.input.venue !== 'abroad') { o.check = k; if (k.venue) o.venueName = k.venue; o.location = join(k.address, k.city); var g = area(k.city || ''); if (g) o.input.region = g; if (k.added && o.missing.indexOf('כתובת') >= 0) { o.missing.splice(o.missing.indexOf('כתובת'), 1); o.filled.push('כתובת'); } }
    }
    if (o.stops) { // the other places are checked too, and every place is kept as one line
      for (var s of o.stops) {
        if (s.main) { s.name = o.venueName || s.name; s.location = o.location || join(s.address, s.city); if (!o.location) o.location = s.location; continue; }
        if (window.GIFT_CHECK && (s.city || s.address)) { var q = await window.GIFT_CHECK.run({ city: s.city, address: s.address, venue: s.name }); s.name = q.venue || s.name; s.address = q.address; s.city = q.city; if (o.check) { o.check.fixed = o.check.fixed.concat(q.fixed); o.check.warn = o.check.warn.concat(q.warn); } }
        s.location = join(s.address, s.city);
      }
      o.stops = o.stops.map(function (s) { return s.main ? { main: true, label: s.label, time: s.time } : { label: s.label, time: s.time, name: s.name, location: s.location }; });
    }
    return o;
  }
  window.GIFT_SCAN = {
    // a small copy to keep with the event
    small: function (file) { return shrink(file, 1400, 6e5); }, on: function () { return !!URL_; }, read: read, fields: fields };
})();
