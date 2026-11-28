
(function () {
  var PRESETS = ['Подтягивания с весом', 'Жим лёжа', 'Жим гантелей на наклонной скамье', 'Жим стоя', 'Махи гантелей в стороны', 'Тяга штанги в наклоне', 'Приседания', 'Становая тяга'];
  var WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  var LS_KEY = 'trainlog-v1';
  var BK_KEY = 'trainlog-backup';

  var app = document.getElementById('app');
  var nav = document.getElementById('nav');

  function ic(n, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return dstr(new Date()); }
  function pd(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function fmtShort(s) { var d = pd(s); return d.getDate() + ' ' + MON[d.getMonth()]; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function fmtNum(n) { return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10).replace('.', ','); }
  function fmtInt(n) { return Math.round(n).toLocaleString('ru-RU'); }
  function num(s) { return parseFloat(String(s).replace(',', '.')); }
  function e1rm(kg, reps) { return reps <= 1 ? kg : kg * (1 + reps / 30); }
  function fmtSet(st) { return fmtNum(st.kg) + ' × ' + st.reps; }
  function fmtSets(sets) {
    var out = [], i = 0;
    while (i < sets.length) {
      var j = i;
      while (j + 1 < sets.length && sets[j + 1].kg === sets[i].kg && sets[j + 1].reps === sets[i].reps) j++;
      out.push(fmtSet(sets[i]) + (j > i ? ' ×' + (j - i + 1) : ''));
      i = j + 1;
    }
    return out.join(' · ');
  }

  var state = { sessions: {}, body: [], cal: {}, plan: defaultPlan(), goals: { protein: 0, kcal: 0, fat: 0, carbs: 0 }, foods: [], recipes: [], programs: [], mmap: {}, exset: {}, checkins: {}, cycle: null, cycles: [] };
  var ui = { meal: null, tab: 'today', date: todayStr(), metric: 'e1rm', exercise: null, swap: null, nfMore: false, nfDup: null, nfForce: false, nfEditId: null, impLog: null, lbl: null, insReply: null, qa: false, addG: '', addAll: false, drafts: {}, newEx: '', bwKg: '', kcalIn: '', protIn: '', goalEdit: false, fold: {}, confirmDel: null, importPending: null, loaded: false, progName: '', mmDays: 7, undo: null, cyPre: 'p6', cyNext: false, cyAsk: null, noteOpen: null, dlHide: false, ci: null, sm: {}, exCfg: null, restore: null, importNote: '', mmSel: null, foodOpen: false, foodQ: '', foodSel: null, foodG: '', foodNew: false, nf: newNf(''), nfNote: '', codeIn: '', fatIn: '', carbIn: '', gd: { k: '', p: '', f: '', c: '' }, nutRange: 14, nutMetric: 'k', recMode: '', rec: null, pend: null, sub: '', range: 'all' };
  var msgTimer = null;
  var installEvt = null;

  /* ---------- messages ---------- */
  function setMsg(t, lvl) {
    var el = document.getElementById('msg');
    el.innerHTML = (lvl && t ? face(lvl) : '') + '<span>' + esc(t) + '</span>';
    el.hidden = !t;
    clearTimeout(msgTimer);
    if (t) msgTimer = setTimeout(function () { el.hidden = true; el.textContent = ''; }, 4500);
  }
  /* ---------- persistence (память браузера) ---------- */
  var SNAP_DB = 'trainlog-db', SNAP_KEEP = 7, SESS_KEY = 'trainlog-sess', RESTEND_KEY = 'trainlog-rest-end', ADV_KEY = 'trainlog-adv';
  var noSave = false, loadProblem = null, saveInfo = { t: 0, ok: null }, snapTimer = 0, snapCache = [];
  function hash(str) { var h = 0x811c9dc5; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function idbRun(mode, fn, done) {
    var fin = false;
    function end(v) { if (!fin) { fin = true; if (done) done(v); } }
    try {
      if (!window.indexedDB) { end(null); return; }
      var rq = indexedDB.open(SNAP_DB, 1);
      rq.onupgradeneeded = function () { try { rq.result.createObjectStore('snaps', { keyPath: 'id' }); } catch (e) { /* already there */ } };
      rq.onerror = rq.onblocked = function () { end(null); };
      rq.onsuccess = function () {
        var db = rq.result, res;
        try {
          var tx = db.transaction('snaps', mode);
          res = fn(tx.objectStore('snaps'));
          tx.oncomplete = function () { db.close(); end(res && res.result !== undefined ? res.result : true); };
          tx.onerror = tx.onabort = function () { try { db.close(); } catch (e) { /* closed */ } end(null); };
        } catch (e) { try { db.close(); } catch (e2) { /* closed */ } end(null); }
      };
    } catch (e) { end(null); }
  }
  function snapPut(id, json) { idbRun('readwrite', function (os) { os.put({ id: id, t: Date.now(), json: json }); }, null); }
  function stateHasData() { return Object.keys(state.sessions).length > 0 || state.body.length > 0 || Object.keys(state.cal).length > 0; }
  function scheduleSnap() { clearTimeout(snapTimer); snapTimer = setTimeout(snapNow, 2000); }
  function snapNow() {
    clearTimeout(snapTimer); snapTimer = 0;
    {
      if (noSave || !stateHasData()) return;
      var json = JSON.stringify(state);
      snapPut('latest', json); snapPut('d-' + todayStr(), json);
      idbRun('readonly', function (os) { return os.getAllKeys(); }, function (keys) {
        var drop = (Array.isArray(keys) ? keys : []).filter(function (k) { return String(k).indexOf('d-') === 0; }).sort().reverse().slice(SNAP_KEEP);
        if (drop.length) idbRun('readwrite', function (os) { drop.forEach(function (k) { os.delete(k); }); }, function () { loadSnaps(null); });
        else loadSnaps(null);
      });
    }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && snapTimer) snapNow(); });
  window.addEventListener('pagehide', function () { if (snapTimer) snapNow(); });
  function loadSnaps(cb) {
    idbRun('readonly', function (os) { return os.getAll(); }, function (rows) {
      var out = [];
      (Array.isArray(rows) ? rows : []).forEach(function (r) {
        try {
          var st = sanitize(JSON.parse(r.json));
          out.push({ id: r.id, t: r.t, json: r.json, sum: summary(st), has: Object.keys(st.sessions).length > 0 || st.body.length > 0 || Object.keys(st.cal).length > 0 });
        } catch (e) { /* broken snapshot is skipped */ }
      });
      out.sort(function (x, y) { return y.t - x.t; });
      snapCache = out;
      if (cb) cb();
    });
  }
  function saveLocal() {
    if (noSave) { setMsg('Запись остановлена: сначала реши, что делать с нечитаемыми данными (плашка сверху).'); return; }
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); saveInfo.t = Date.now(); saveInfo.ok = true; }
    catch (e) { saveInfo.ok = false; setMsg('Не удалось сохранить: память браузера недоступна или заполнена. Сохрани копию в Профиле, в разделе «Резервная копия».'); }
    scheduleSnap();
  }
  function loadLocal() {
    var raw = null;
    try { raw = localStorage.getItem(LS_KEY); } catch (e) { loadProblem = 'nostorage'; return; }
    if (!raw) { loadProblem = 'empty'; return; }
    try {
      var v = JSON.parse(raw);
      if (!v || !v.sessions || typeof v.sessions !== 'object') throw new Error('shape');
      state = { sessions: v.sessions, body: v.body || [], cal: v.cal || {}, plan: cleanPlan(v.plan), goals: cleanGoals(v.goals), foods: cleanFoods(v.foods), recipes: cleanRecipes(v.recipes), programs: cleanPrograms(v.programs), mmap: cleanMmap(v.mmap), exset: cleanExset(v.exset), checkins: cleanCheckins(v.checkins), cycle: cleanCycle(v.cycle), cycles: cleanCycles(v.cycles) };
    } catch (e) {
      loadProblem = 'corrupt'; noSave = true;
      try { localStorage.setItem('trainlog-corrupt', raw); } catch (e2) { /* no room */ }
    }
  }
  function persistUi() {
    try { localStorage.setItem(SESS_KEY, JSON.stringify({ ts: Date.now(), date: ui.date, drafts: ui.drafts, sm: ui.sm })); } catch (e) { /* не страшно */ }
  }
  function restoreUi() {
    try {
      var o = JSON.parse(localStorage.getItem(SESS_KEY) || 'null');
      if (!o || !isFinite(o.ts) || Date.now() - o.ts > 8 * 3600000) return false;
      if (o.drafts && typeof o.drafts === 'object') Object.keys(o.drafts).forEach(function (k) { var d = o.drafts[k]; if (d && typeof d.kg === 'string' && typeof d.reps === 'string') ui.drafts[k] = { kg: d.kg.slice(0, 8), reps: d.reps.slice(0, 5) }; });
      if (o.sm && typeof o.sm === 'object') Object.keys(o.sm).forEach(function (k) { var m = o.sm[k]; if (m && typeof m === 'object') ui.sm[k] = { t: m.t === 'd' ? 'd' : '', rir: isFinite(m.rir) && m.rir !== null && +m.rir >= 0 && +m.rir <= 5 ? Math.round(+m.rir) : null, pain: !!m.pain }; });
      if (typeof o.date === 'string' && DATE_RE.test(o.date) && Date.now() - o.ts < 3 * 3600000) ui.date = o.date;
      return true;
    } catch (e) { return false; }
  }
  function advOn() { try { return localStorage.getItem(ADV_KEY) !== '0'; } catch (e) { return true; } }
  function persistSession(date) {
    var s = state.sessions[date];
    if (s && !s.exercises.length) delete state.sessions[date];
    saveLocal();
  }
  function persistBody() { saveLocal(); }
  function persistCal() { saveLocal(); }
  function persistPlan() { saveLocal(); }
  function persistGoals() { saveLocal(); }
  function persistFoods() { saveLocal(); }
  function persistRecipes() { saveLocal(); }
  function persistPrograms() { saveLocal(); }
  function persistMmap() { saveLocal(); }
  function defaultPlan() { return { week: ['rest', 'train', 'rest', 'train', 'rest', 'train', 'rest'], days: {} }; }
  function cleanPlan(p) {
    var d = defaultPlan();
    if (p && Array.isArray(p.week) && p.week.length === 7) d.week = p.week.map(function (x) { return x === 'train' ? 'train' : 'rest'; });
    if (p && p.days && typeof p.days === 'object') Object.keys(p.days).forEach(function (k) { if (p.days[k] === 'train' || p.days[k] === 'rest') d.days[k] = p.days[k]; });
    return d;
  }

  function cleanGoals(g) {
    function iv(x, lo, hi) { x = x !== null && x !== undefined && isFinite(x) ? Math.round(+x) : 0; return x >= lo && x <= hi ? x : 0; }
    g = g || {};
    return { protein: iv(g.protein, 20, 600), kcal: iv(g.kcal, 800, 10000), fat: iv(g.fat, 10, 400), carbs: iv(g.carbs, 20, 1000) };
  }

  function cleanExset(o) {
    var out = {};
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (k.length > 120 || !v || typeof v !== 'object') return;
      var lo = isFinite(v.lo) ? Math.round(+v.lo) : 0, hi = isFinite(v.hi) ? Math.round(+v.hi) : 0, st = isFinite(v.step) ? +v.step : 0, r = {};
      if (lo >= 1 && hi >= lo && hi <= 60) { r.lo = lo; r.hi = hi; }
      if (st >= 0.25 && st <= 25) r.step = Math.round(st * 100) / 100;
      if (isFinite(v.rest) && v.rest !== null && +v.rest >= 0 && +v.rest <= 600) r.rest = Math.round(+v.rest);
      if (isFinite(v.bo) && +v.bo >= 0.5 && +v.bo <= 0.95) r.bo = Math.round(+v.bo * 100) / 100;
      if (typeof v.off === 'string' && DATE_RE.test(v.off)) r.off = v.off;
      if (typeof v.from === 'string' && DATE_RE.test(v.from)) r.from = v.from;
      if (v.pos === 'late' || v.pos === 'early' || v.pos === 'tech') r.pos = v.pos;
      if (r.lo || r.step || r.rest !== undefined || r.bo || r.off || r.from) out[k] = r;
    });
    return out;
  }
  function cleanCheckins(o) {
    var out = {};
    function iv(x, lo, hi) { return x !== null && x !== undefined && x !== '' && isFinite(x) && +x >= lo && +x <= hi ? Math.round(+x * 2) / 2 : null; }
    if (o && typeof o === 'object') Object.keys(o).forEach(function (d) {
      var v = o[d]; if (!DATE_RE.test(d) || !v || typeof v !== 'object') return;
      var r = { sl: iv(v.sl, 0, 14), en: iv(v.en, 1, 5), so: iv(v.so, 0, 5), st: iv(v.st, 1, 5), pn: v.pn ? 1 : 0 };
      if (r.sl !== null || r.en !== null || r.so !== null || r.st !== null || r.pn) out[d] = r;
    });
    return out;
  }
  function cleanMmap(o) {
    var out = {};
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (k.length > 80) return;
      if (typeof v === 'string') v = { p: [v], s: [] };
      if (!v || !Array.isArray(v.p)) return;
      function ex(l) { var r = []; (Array.isArray(l) ? l : []).forEach(function (g) { (MM_LEGACY[g] || [g]).forEach(function (x) { r.push(x); }); }); return r; }
      v = { p: ex(v.p), s: ex(v.s) };
      var p = v.p.filter(function (g, i, a) { return MM_IDS.indexOf(g) >= 0 && a.indexOf(g) === i; });
      var sc = (Array.isArray(v.s) ? v.s : []).filter(function (g, i, a) { return MM_IDS.indexOf(g) >= 0 && a.indexOf(g) === i && p.indexOf(g) < 0; });
      if (p.length) out[k] = { p: p, s: sc };
    });
    return out;
  }
  function cleanPrograms(a) {
    var out = [];
    (Array.isArray(a) ? a : []).forEach(function (q) {
      if (!q || typeof q.n !== 'string' || !q.n.trim() || !Array.isArray(q.ex)) return;
      var ex = q.ex.filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.trim().slice(0, 80); }).slice(0, 30);
      if (ex.length) out.push({ id: String(q.id || 'p' + out.length).slice(0, 30), n: q.n.trim().slice(0, 40), ex: ex });
    });
    return out;
  }
  function cleanFoods(a) {
    var out = [];
    function opt(x, mx) { return x !== null && x !== undefined && x !== '' && isFinite(x) ? Math.round(Math.min(mx, Math.max(0, +x)) * 10) / 10 : undefined; }
    (Array.isArray(a) ? a : []).forEach(function (f) {
      if (!f || typeof f.n !== 'string' || !f.n.trim() || !isFinite(f.k) || +f.k < 0 || +f.k > 900) return;
      var p = isFinite(f.p) ? Math.min(100, Math.max(0, +f.p)) : 0;
      var o = { id: String(f.id || 'c' + out.length).slice(0, 30), n: f.n.trim().slice(0, 60), k: Math.round(+f.k * 10) / 10, p: Math.round(p * 10) / 10 };
      var fa = opt(f.f, 100), cb = opt(f.c, 100);
      if (fa !== undefined) o.f = fa;
      if (cb !== undefined) o.c = cb;
      if (typeof f.bc === 'string' && f.bc.trim()) o.bc = f.bc.trim().slice(0, 64);
      ['fi', 'su', 'sa', 'sf'].forEach(function (k) { var v = f[k]; if (v !== null && v !== undefined && v !== '' && isFinite(v) && +v >= 0 && +v <= 100) o[k] = Math.round(+v * 100) / 100; });
      if (typeof f.br === 'string' && f.br.trim()) o.br = f.br.trim().slice(0, 40);
      if (typeof f.cat === 'string' && f.cat.trim()) o.cat = f.cat.trim().slice(0, 30);
      if (f.bs === 'ml') o.bs = 'ml';
      if (f.src === 'user' || f.src === 'label' || f.src === 'off' || f.src === 'imp') o.src = f.src;
      if (typeof f.dt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.dt)) o.dt = f.dt;
      out.push(o);
    });
    return out;
  }
  function cleanRecipes(a) {
    var out = [];
    function v(y, mx) { return y !== null && y !== undefined && isFinite(y) ? Math.min(mx, Math.max(0, Math.round(+y * 10) / 10)) : 0; }
    (Array.isArray(a) ? a : []).forEach(function (r) {
      if (!r || typeof r.n !== 'string' || !r.n.trim() || !Array.isArray(r.ing)) return;
      var ing = [];
      r.ing.forEach(function (x) {
        if (!x || typeof x.n !== 'string' || x.g === null || !isFinite(x.g) || +x.g <= 0) return;
        ing.push({ n: x.n.trim().slice(0, 60), g: Math.min(20000, Math.round(+x.g)), k: v(x.k, 20000), p: v(x.p, 2000), f: v(x.f, 2000), c: v(x.c, 4000) });
      });
      if (!ing.length) return;
      var por = r.portions !== null && isFinite(r.portions) ? Math.min(100, Math.max(0.5, +r.portions)) : 1;
      var w = r.w !== null && isFinite(r.w) && +r.w >= 10 ? Math.min(20000, Math.round(+r.w)) : 0;
      out.push({ id: String(r.id || 'r' + out.length).slice(0, 30), n: r.n.trim().slice(0, 60), portions: por, w: w, ing: ing.slice(0, 40) });
    });
    return out.slice(0, 200);
  }

  /* ---------- derived data ---------- */
  function cur() { return state.sessions[ui.date]; }
  function ensure(date) { if (!state.sessions[date]) state.sessions[date] = { date: date, exercises: [] }; return state.sessions[date]; }
  function sortedDates() { return Object.keys(state.sessions).sort(); }
  function exVolume(sets) { var v = 0; sets.forEach(function (st) { v += st.kg * st.reps; }); return v; }
  function sessionVolume(s) { var v = 0; if (s) s.exercises.forEach(function (ex) { v += exVolume(ex.sets); }); return v; }
  function setCount(s) { var n = 0; if (s) s.exercises.forEach(function (ex) { n += ex.sets.length; }); return n; }
  function repCount(s) { var n = 0; if (s) s.exercises.forEach(function (ex) { ex.sets.forEach(function (st) { n += st.reps; }); }); return n; }
  function lastBefore(name, date) {
    var ds = sortedDates().filter(function (d) { return d < date; }).reverse();
    for (var i = 0; i < ds.length; i++) {
      var ex = state.sessions[ds[i]].exercises.find(function (e) { return e.name === name && e.sets.length; });
      if (ex) return { date: ds[i], sets: ex.sets };
    }
    return null;
  }
  function kgStep(kg) { return kg < 20 ? 1 : kg < 100 ? 2.5 : 5; }
  function stepFor(name, kg) { var c = state.exset[name]; return c && c.step ? c.step : kgStep(kg); }
  function rangeFor(name) { var c = state.exset[name]; return c && c.lo ? { lo: c.lo, hi: c.hi } : { lo: 8, hi: 12 }; }
  function wsOr(sets) { var w = sets.filter(function (st) { return !st.d; }); return w.length ? w : sets; }
  function avgRir(sets) {
    var r = sets.filter(function (st) { return st.rir !== undefined && st.rir !== null; });
    if (!r.length) return null;
    return r.reduce(function (a, st) { return a + st.rir; }, 0) / r.length;
  }
  function rirTxt(sets) { var a = avgRir(sets); return a === null ? '' : ' · RIR ≈ ' + fmtNum(Math.round(a * 10) / 10); }
  function targetFor(name, date) {
    if (date >= todayStr() && ui.loaded) {
      var it = insights().items.filter(function (q) { return q.ex === name && q.tgt; })[0];
      if (it) return phaseAdjust(it.tgt, name, date);
    }
    return phaseAdjust(targetBase(name, date), name, date);
  }
  /* двойная прогрессия: сначала повторы внутри диапазона, затем шаг веса */
  function targetBase(name, date) {
    var p = lastBefore(name, date); if (!p) return null;
    var sets = wsOr(p.sets), rg = rangeFor(name), top = 0, n = sets.length;
    sets.forEach(function (st) { top = Math.max(top, st.kg); });
    var tt = sets.filter(function (st) { return st.t === 'top'; });
    if (tt.length) { top = 0; tt.forEach(function (st) { top = Math.max(top, st.kg); }); }
    var topSets = tt.length ? tt : sets.filter(function (st) { return Math.abs(st.kg - top) < 0.01; });
    var minR = Math.min.apply(null, topSets.map(function (st) { return st.reps; }));
    var base = { sets: n, lo: rg.lo, hi: rg.hi };
    function mk(kg, reps, why) { return { kg: kg, reps: reps, sets: base.sets, lo: base.lo, hi: base.hi, why: why }; }
    if (top > 0) {
      var step = stepFor(name, top), ar = avgRir(topSets);
      if (p.sets.some(function (st) { return st.pain; })) return mk(top, Math.min(rg.hi, minR), 'В прошлый раз был дискомфорт: вес не повышаем, работай осторожно');
      if (minR < rg.lo) return mk(top, rg.lo, 'Прошлый раз ниже ' + rg.lo + ' повт.: держи вес и добирай до ' + rg.lo);
      if (topSets.length >= (tt.length ? 1 : Math.min(2, n)) && minR >= rg.hi) {
        if (ar !== null && ar < 1) return mk(top, rg.hi, 'Диапазон закрыт, но запас был мал (RIR ' + fmtNum(Math.round(ar * 10) / 10) + '): повтори этот вес ещё раз');
        return mk(Math.round((top + step) * 100) / 100, rg.lo, 'Повысь вес: все подходы по ' + minR + ' (верх диапазона ' + rg.hi + ')' + (ar !== null ? ', запас RIR ≈ ' + fmtNum(Math.round(ar * 10) / 10) : ''));
      }
      return mk(top, Math.min(rg.hi, minR + 1), minR >= rg.hi ? 'Держи вес и повтори результат' : 'Держи вес и добавь один повтор (диапазон ' + rg.lo + '–' + rg.hi + ')');
    }
    var mx = Math.max.apply(null, sets.map(function (st) { return st.reps; }));
    return mk(0, mx + 1, 'Добавь один повтор к лучшему подходу');
  }
  function goalLine(ex, i) {
    var t = targetFor(ex.name, ui.date); if (!t) return '';
    var cs = ciStatus(state.checkins[ui.date]), cnote = cs && cs.k !== 'ok' ? '<p class="fnote">Сегодня: ' + cs.t.toLowerCase() + '. Цель можно не гнать.</p>' : '';
    var need = (state.exset[ex.name] && state.exset[ex.name].bo) ? 1 : Math.max(1, Math.min(t.sets || 1, 2));
    var hit = ex.sets.filter(function (st) { return !st.d && st.kg >= t.kg - 0.01 && st.reps >= t.reps; }).length >= need;
    var txt = (t.kg > 0 ? fmtNum(t.kg) + ' кг × ' : '') + t.reps + (t.kg > 0 ? '' : ' повт.');
    if (ex.rec === 'd' && !hit) return recBar(ex, i, t, false);
    return '<div class="goal' + (hit ? ' hit' : '') + '">' + ic(hit ? 'trophy' : 'trend') + '<div>' + (hit ? 'Цель выполнена: ' : 'Цель: ') + '<b>' + txt + '</b>' + (need > 1 && !hit ? ' <small>в ' + need + ' подходах</small>' : '') + '</div><span>' + (hit ? 'Отличная работа' : t.why) + '</span></div>' + recBar(ex, i, t, hit) + cnote;
  }
  function defaultsFor(name, date) {
    var s = state.sessions[date];
    var ex = s && s.exercises.find(function (e) { return e.name === name; });
    var l = null;
    if (ex && ex.sets.length) l = ex.sets[ex.sets.length - 1];
    else { var t = targetFor(name, date); if (t) return { kg: t.kg > 0 ? fmtNum(t.kg) : '0', reps: String(t.reps) }; }
    return l ? { kg: fmtNum(l.kg), reps: String(l.reps) } : { kg: '', reps: '' };
  }
  function draftFor(name, date) { return ui.drafts[name] || defaultsFor(name, date); }
  function usedNames() {
    var last = {};
    sortedDates().forEach(function (d) {
      state.sessions[d].exercises.forEach(function (ex) { if (ex.sets.length) last[ex.name] = d; });
    });
    return Object.keys(last).sort(function (a, b) { return last[a] < last[b] ? 1 : last[a] > last[b] ? -1 : 0; });
  }
  function series(name) {
    var out = [];
    sortedDates().forEach(function (d) {
      var ex = state.sessions[d].exercises.find(function (e) { return e.name === name; });
      if (!ex || !ex.sets.length) return;
      var top = 0, est = 0;
      ex.sets.forEach(function (st) { top = Math.max(top, st.kg); est = Math.max(est, e1rm(st.kg, st.reps)); });
      out.push({ date: d, t: pd(d).getTime(), top: top, e1rm: Math.round(est * 10) / 10, vol: exVolume(ex.sets) });
    });
    return out;
  }
  function bestEst(name) {
    var b = 0;
    Object.keys(state.sessions).forEach(function (d) {
      state.sessions[d].exercises.forEach(function (ex) {
        if (ex.name === name) ex.sets.forEach(function (st) { b = Math.max(b, e1rm(st.kg, st.reps)); });
      });
    });
    return b;
  }
  function prevSessionBefore(date) {
    var ds = sortedDates().filter(function (d) { return d < date && sessionVolume(state.sessions[d]) > 0; });
    return ds.length ? ds[ds.length - 1] : null;
  }
  function pct(a, b) {
    if (!b) return null;
    var p = Math.round((a - b) / b * 100);
    return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';
  }
  function eK(e) { return typeof e === 'number' ? e : (e && +e.k) || 0; }
  function eP(e) { return typeof e === 'number' ? 0 : (e && +e.p) || 0; }
  function eF(e) { return typeof e === 'number' ? 0 : (e && +e.f) || 0; }
  function eC(e) { return typeof e === 'number' ? 0 : (e && +e.c) || 0; }
  function dayFat(date) { var t = 0; (state.cal[date] || []).forEach(function (e) { t += eF(e); }); return t; }
  function dayCarbs(date) { var t = 0; (state.cal[date] || []).forEach(function (e) { t += eC(e); }); return t; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function dayKcal(date) { var t = 0; (state.cal[date] || []).forEach(function (e) { t += eK(e); }); return t; }
  function dayProtein(date) { var t = 0; (state.cal[date] || []).forEach(function (e) { t += eP(e); }); return t; }
  function proteinGoal() {
    if (state.goals.protein > 0) return state.goals.protein;
    var bw = state.body.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
    return bw ? Math.max(20, Math.round(bw.kg * 2 / 5) * 5) : 140;
  }
  function protLevel(p, goal) {
    if (!(p > 0)) return 'sleep';
    var r = p / goal;
    return r < 0.35 ? 'low' : r < 0.65 ? 'ok' : r < 0.9 ? 'good' : r < 1 ? 'strong' : 'beast';
  }
  var PCAP = { sleep: 'Белок не записан', low: 'Только начали', ok: 'Набираем', good: 'Хороший темп', strong: 'Почти у цели', beast: 'Цель по белку выполнена' };
  function face(lvl, cls) { return ic('f-' + lvl, 'face fl-' + lvl + (cls ? ' ' + cls : '')); }
  function recentMeals() {
    var out = [], seen = {}, ds = Object.keys(state.cal).sort().reverse();
    for (var i = 0; i < ds.length && out.length < 4; i++) {
      var a = state.cal[ds[i]];
      for (var j = a.length - 1; j >= 0 && out.length < 4; j--) {
        var k = eK(a[j]), p = eP(a[j]), f = eF(a[j]), c = eC(a[j]), key = k + '/' + p + '/' + f + '/' + c;
        if (!seen[key] && (k || p)) { seen[key] = 1; out.push({ k: k, p: p, f: f, c: c }); }
      }
    }
    return out;
  }
  /* ---------- motivation: streak, XP, levels, awards ---------- */
  var RANKS = ['Новичок', 'Любитель', 'Боец', 'Атлет', 'Мастер', 'Легенда'];
  var PRAISE = ['Так держать!', 'Отличный подход!', 'Ещё один в копилку!', 'Сила растёт!', 'Хорошая работа!', 'Не останавливайся!', 'Это засчитано!'];
  function addDays(ds, n) { var d = pd(ds); d.setDate(d.getDate() + n); return dstr(d); }
  function xpNeed(l) { return 50 * (l - 1) * l; }
  function dayXP(ds) { var n = setCount(state.sessions[ds]); return n ? n * 10 + 20 : 0; }
  function totalXP() { var t = 0; Object.keys(state.sessions).forEach(function (d) { t += dayXP(d); }); return t; }
  function lvInfo(xp) {
    var l = 1; while (xp >= xpNeed(l + 1)) l++;
    var lo = xpNeed(l), hi = xpNeed(l + 1);
    return { l: l, rank: RANKS[Math.min(RANKS.length - 1, Math.floor((l - 1) / 2))], xp: xp, into: xp - lo, span: hi - lo, pct: Math.round((xp - lo) / (hi - lo) * 100) };
  }
  function streakInfo() {
    var ds = sortedDates().filter(function (d) { return setCount(state.sessions[d]) > 0; });
    var today = todayStr(), r = { n: 0, best: 0, todayDone: setCount(state.sessions[today]) > 0, days: ds.length };
    if (!ds.length) return r;
    var cur = 0, d = ds[0], guard = 0;
    while (d <= today && guard++ < 1500) {
      if (setCount(state.sessions[d]) > 0) { cur++; if (cur > r.best) r.best = cur; }
      else if (dayType(d) === 'train' && d !== today) cur = 0;
      d = addDays(d, 1);
    }
    r.n = cur;
    return r;
  }
  function allStats() {
    var st = streakInfo(), sets = 0, maxDay = 0, perfect = 0, pd2 = 0, byWeek = {};
    Object.keys(state.sessions).forEach(function (d) {
      var c = setCount(state.sessions[d]); sets += c;
      if (c > 0) { maxDay = Math.max(maxDay, sessionVolume(state.sessions[d])); byWeek[weekStart(d)] = 1; }
    });
    var today = todayStr();
    Object.keys(byWeek).forEach(function (w) {
      var done = 0, planned = 0, ds = [];
      for (var i = 0; i < 7; i++) ds.push(addDays(w, i));
      ds.forEach(function (d) { if (dayType(d) === 'train') planned++; });
      ds.forEach(function (d) { if (dayType(d) === 'train' && setCount(state.sessions[d]) > 0) done++; });
      if (planned > 0 && done >= planned) perfect++;
    });
    Object.keys(state.cal).forEach(function (d) { if (dayProtein(d) >= proteinGoal()) pd2++; });
    return { sets: sets, days: st.days, best: st.best, maxDay: maxDay, perfect: perfect, protDays: pd2, level: lvInfo(totalXP()).l };
  }
  var AWARDS = [
    { id: 'first', n: 'Первый шаг', d: 'Запиши первую тренировку', v: function (a) { return a.days; }, g: 1 },
    { id: 's3', n: 'Серия 3', d: 'Три тренировки подряд без пропусков', v: function (a) { return a.best; }, g: 3 },
    { id: 's7', n: 'Серия 7', d: 'Семь тренировок подряд', v: function (a) { return a.best; }, g: 7 },
    { id: 's14', n: 'Серия 14', d: 'Две недели без пропусков', v: function (a) { return a.best; }, g: 14 },
    { id: 's30', n: 'Серия 30', d: 'Тридцать тренировок подряд', v: function (a) { return a.best; }, g: 30 },
    { id: 'set50', n: '50 подходов', d: 'Выполни 50 подходов', v: function (a) { return a.sets; }, g: 50 },
    { id: 'set250', n: '250 подходов', d: 'Выполни 250 подходов', v: function (a) { return a.sets; }, g: 250 },
    { id: 'set1000', n: '1000 подходов', d: 'Выполни 1000 подходов', v: function (a) { return a.sets; }, g: 1000 },
    { id: 'week', n: 'Идеальная неделя', d: 'Выполни все запланированные тренировки недели', v: function (a) { return a.perfect; }, g: 1 },
    { id: 'ton', n: 'Пять тонн', d: 'Набери 5000 кг объёма за один день', v: function (a) { return a.maxDay; }, g: 5000 },
    { id: 'prot', n: 'Белок в норме', d: 'Выполни цель по белку три дня', v: function (a) { return a.protDays; }, g: 3 },
    { id: 'lv5', n: 'Уровень 5', d: 'Дорасти до пятого уровня', v: function (a) { return a.level; }, g: 5 }
  ];
  function earnedIds() { var a = allStats(); return AWARDS.filter(function (w) { return w.v(a) >= w.g; }).map(function (w) { return w.id; }); }
  function awardsBody() {
    var a = allStats();
    return '<div class="awgrid">' + AWARDS.map(function (w) {
      var v = Math.min(w.g, w.v(a)), ok = v >= w.g;
      return '<div class="aw' + (ok ? '' : ' lock') + '">' + ic('trophy') + '<b>' + w.n + '</b><span>' + w.d + '</span>' +
        (ok ? '' : '<div class="bar"><span style="width:' + Math.round(v / w.g * 100) + '%"></span></div>') + '</div>';
    }).join('') + '</div>';
  }
  function dayHint() {
    var st = streakInfo(), today = todayStr(), planned = dayType(today) === 'train';
    if (!st.days) return 'Запиши первый подход, и серия начнётся.';
    if (st.todayDone) return '<b>Цель дня выполнена.</b> ' + (st.n > 1 ? 'Серия растёт.' : 'Хорошее начало серии.');
    if (planned) return st.n > 0 ? 'Сегодня тренировка: запиши подход и <b>сохрани серию из ' + st.n + '</b>.' : 'Сегодня тренировка: запиши подход и начни новую серию.';
    return 'Сегодня отдых. Серия сохраняется.';
  }
  function duoCard() {
    var st = streakInfo(), lv = lvInfo(totalXP());
    return '<section class="card duo" aria-label="Серия и уровень"><div class="streak' + (st.n ? '' : ' off') + '">' + ic('flame') + '<div>' + st.n + '<small>серия</small></div></div>' +
      '<div class="lv"><b>Ур. ' + lv.l + ' · ' + lv.rank + '<span>' + lv.into + ' / ' + lv.span + ' XP</span></b><div class="bar" role="img" aria-label="До следующего уровня ' + lv.pct + '%"><span style="width:' + lv.pct + '%"></span></div></div></section>';
  }
  function finishView() {
    var s = cur(); if (!s || !setCount(s)) return;
    var st = streakInfo(), lv = lvInfo(totalXP()), recs = 0;
    s.exercises.forEach(function (ex) { var p = exProgress(ex, ui.date); if (p && p.lvl === 'beast') recs++; });
    var n = setCount(s), title = recs ? 'Рекорды! Это было сильно' : n >= 12 ? 'Мощная тренировка!' : 'Тренировка завершена!';
    var o = document.getElementById('fin'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'fin'; o.className = 'fin'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Итоги тренировки');
    o.innerHTML = face(recs ? 'beast' : n >= 12 ? 'strong' : 'good') + '<h2>' + title + '</h2><p>' + fmtShort(ui.date) + '. Ещё один шаг к цели.</p>' +
      '<div class="st"><div class="hot"><b>+' + dayXP(ui.date) + '</b><span>XP</span></div><div><b>' + n + '</b><span>' + plural(n) + '</span></div><div><b>' + fmtK(sessionVolume(s)) + '</b><span>кг объём</span></div></div>' +
      '<div class="st"><div><b>' + st.n + '</b><span>серия</span></div><div><b>' + recs + '</b><span>рекордов</span></div><div><b>' + lv.l + '</b><span>уровень</span></div></div>' +
      '<div class="lvbox"><b>' + lv.rank + '<span>' + lv.into + ' / ' + lv.span + ' XP</span></b><div class="bar"><span style="width:' + lv.pct + '%"></span></div></div>' +
      '<div class="pfbox"><p class="sub">План и факт</p>' + planFact(s) + '</div>' +
      '<div class="pfbox"><p class="sub">Длительность, мин</p><input id="fin-min" inputmode="numeric" maxlength="3" aria-label="Длительность тренировки в минутах" value="' + (s.dur || (s.t0 && Date.now() - s.t0 < 18000000 ? Math.max(1, Math.round((Date.now() - s.t0) / 60000)) : '')) + '"><p class="fnote">Считается от первого подхода. Поправь, если нужно.</p></div>' +
      '<div class="pfbox"><p class="sub">Насколько тяжёлой была тренировка?</p><div class="rpe" role="group" aria-label="Оценка 1–10">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (v) { return '<button data-v="' + v + '" aria-pressed="' + (s.rpe === v) + '">' + v + '</button>'; }).join('') + '</div>' +
      '<textarea id="fin-note" rows="2" maxlength="300" placeholder="Короткая заметка (необязательно)">' + esc(s.note || '') + '</textarea></div>' +
      '<button class="pri" id="fin-x">Продолжить</button>';
    setMsg('');
    document.body.appendChild(o);
    Array.prototype.forEach.call(o.querySelectorAll('.rpe button'), function (bt) {
      bt.onclick = function () { s.rpe = s.rpe === +bt.dataset.v ? undefined : +bt.dataset.v; if (s.rpe === undefined) delete s.rpe; Array.prototype.forEach.call(o.querySelectorAll('.rpe button'), function (x) { x.setAttribute('aria-pressed', String(s.rpe === +x.dataset.v)); }); persistSession(ui.date); };
    });
    document.getElementById('fin-x').onclick = function () { var mn = parseInt(document.getElementById('fin-min').value, 10); if (isFinite(mn) && mn >= 1 && mn <= 600) s.dur = mn; else delete s.dur;
      var nv = document.getElementById('fin-note').value.trim().slice(0, 300); if (nv) s.note = nv; else delete s.note; persistSession(ui.date); o.remove(); render(); };
    document.getElementById('fin-x').focus({ preventScroll: true }); o.scrollTop = 0;
  }
  function weekStart(s) { var d = pd(s), k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return dstr(d); }
  function weeklyVolume(n) {
    var base = pd(weekStart(todayStr())), out = [], idx = {}, i;
    for (i = n - 1; i >= 0; i--) {
      var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 7 * i);
      out.push({ start: dstr(d), vol: 0, sets: 0 });
    }
    out.forEach(function (w, k) { idx[w.start] = k; });
    Object.keys(state.sessions).forEach(function (dd) {
      var k = idx[weekStart(dd)];
      if (k !== undefined) { out[k].vol += sessionVolume(state.sessions[dd]); out[k].sets += setCount(state.sessions[dd]); }
    });
    return out;
  }
  function fmtK(v) { return v >= 1000 ? fmtNum(Math.round(v / 100) / 10) + 'к' : String(Math.round(v)); }

  var WDM = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  function wIdx(date) { return (pd(date).getDay() + 6) % 7; }
  function dayType(date) {
    if (setCount(state.sessions[date]) > 0) return 'train';
    return state.plan.days[date] || state.plan.week[wIdx(date)];
  }
  function weekDates(date) {
    var b = pd(weekStart(date)), out = [];
    for (var i = 0; i < 7; i++) out.push(dstr(new Date(b.getFullYear(), b.getMonth(), b.getDate() + i)));
    return out;
  }

  /* ---------- charts ---------- */
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function lineChart(pts, label) {
    if (!pts.length) return '';
    var W = 360, H = 200, L = 42, R = 18, T = 20, B = 28;
    var mn = Math.min.apply(null, pts.map(function (p) { return p.v; }));
    var mx = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    if (mx === mn) { var pad2 = Math.max(1, Math.abs(mx) * 0.1); mn -= pad2; mx += pad2; }
    var step = niceStep((mx - mn) / 3);
    var lo = Math.floor(mn / step) * step, hi = Math.ceil(mx / step) * step;
    var t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    function X(t) { return t1 === t0 ? L + (W - L - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R); }
    function Y(v) { return T + (hi - v) / (hi - lo) * (H - T - B); }
    var g = '';
    for (var v = lo; v <= hi + step / 2; v += step) {
      var vv = Math.round(v * 100) / 100;
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(vv) + '" y2="' + Y(vv) + '" stroke="var(--line)" stroke-width="1"/>' +
        '<text class="ax" x="' + (L - 6) + '" y="' + (Y(vv) + 4) + '" text-anchor="end">' + fmtNum(vv) + '</text>';
    }
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
    var area = pts.length > 1 ? '<path d="' + d + ' L' + X(t1).toFixed(1) + ' ' + Y(lo) + ' L' + X(t0).toFixed(1) + ' ' + Y(lo) + ' Z" fill="var(--red)" fill-opacity="0.16" stroke="none"/>' : '';
    var line = pts.length > 1 ? '<path d="' + d + '" fill="none" stroke="var(--red-hi)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' : '';
    var dots = pts.map(function (p, i) {
      var last = i === pts.length - 1;
      return '<circle cx="' + X(p.t).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (last ? 5 : 3.5) + '" fill="' + (last ? 'var(--red-hi)' : 'var(--surface)') + '" stroke="var(--red-hi)" stroke-width="2"/>';
    }).join('');
    var lp = pts[pts.length - 1], lx = X(lp.t);
    var lab = '<text class="axv" x="' + lx.toFixed(1) + '" y="' + (Y(lp.v) - 10).toFixed(1) + '" text-anchor="' + (lx > W - 44 ? 'end' : 'middle') + '">' + fmtNum(lp.v) + '</text>';
    var xl = t0 === t1
      ? '<text class="ax" x="' + X(t0) + '" y="' + (H - 8) + '" text-anchor="middle">' + fmtShort(pts[0].date) + '</text>'
      : '<text class="ax" x="' + X(t0) + '" y="' + (H - 8) + '" text-anchor="start">' + fmtShort(pts[0].date) + '</text>' +
        '<text class="ax" x="' + X(t1) + '" y="' + (H - 8) + '" text-anchor="end">' + fmtShort(lp.date) + '</text>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">' + g + area + line + dots + lab + xl + '</svg>';
  }
  function barChart(items, label) {
    var W = 360, H = 190, L = 12, R = 12, T = 24, B = 30;
    var mx = Math.max.apply(null, items.map(function (b) { return b.v; }));
    if (!(mx > 0)) mx = 1;
    var n = items.length, slot = (W - L - R) / n, bw = Math.min(30, slot * 0.62);
    var g = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="var(--line)" stroke-width="1"/>';
    items.forEach(function (b, i) {
      var cx = L + slot * i + slot / 2, h = b.v / mx * (H - T - B), last = i === n - 1, y = H - B - h;
      if (b.v > 0) {
        g += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="var(--red)" fill-opacity="' + (last ? 1 : 0.5) + '"/>' +
          '<text class="' + (last ? 'axv' : 'ax') + '" x="' + cx.toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle">' + fmtK(b.v) + '</text>';
      }
      g += '<text class="ax" x="' + cx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + b.l + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '">' + g + '</svg>';
  }

  /* ---------- views ---------- */
  function stat(icon, label, val) {
    return '<div class="stat">' + ic(icon) + '<b class="num">' + val + '</b><span>' + label + '</span></div>';
  }
  function volLine(s) {
    var v = sessionVolume(s);
    if (!v) return '';
    var d0 = prevSessionBefore(ui.date);
    if (!d0) return '<p class="exvol">' + ic('trend') + '<span>Раньше тренировок с весом не было, сравнивать пока не с чем.</span></p>';
    var pv = sessionVolume(state.sessions[d0]);
    return '<p class="exvol">' + ic('trend') + '<span>К тренировке ' + fmtShort(d0) + ' (' + fmtInt(pv) + ' кг): <b>' + pct(v, pv) + '</b></span></p>';
  }
  function exLine(ex, prev) {
    if (!ex.sets.length) return '';
    var v = exVolume(ex.sets);
    if (!v) return '<p class="exv">Подходы без веса в объём не входят.</p>';
    var pv = prev ? exVolume(prev.sets) : 0;
    return '<p class="exv">Объём упражнения: <b class="num">' + fmtInt(v) + ' кг</b>' + (pv ? ' (' + pct(v, pv) + ' к прошлому разу)' : '') + '</p>';
  }
  /* ---------- 3.2: тип подхода, RIR, диапазон ---------- */
  function setTags(st) {
    var t = '';
    if (st.t === 'top') t += '<b class="tg r">топ-сет</b>';
    if (st.t === 'bo') t += '<b class="tg">бэк-офф</b>';
    if (st.d) t += '<b class="tg">дроп</b>';
    if (st.rir !== undefined && st.rir !== null) t += '<b class="tg r">RIR ' + (st.rir >= 4 ? '4+' : st.rir) + '</b>';
    if (st.pain) t += '<b class="tg p">дискомфорт</b>';
    if (st.rs) t += '<b class="tg">отдых ' + Math.floor(st.rs / 60) + ':' + pad(st.rs % 60) + '</b>';
    return t;
  }
  function warmRows(ex, i) {
    return (ex.warm || []).map(function (st, j) {
      return '<li class="w"><span class="n">Р</span><span class="v">' + fmtNum(st.kg) + '<i>кг ×</i>' + st.reps + '<b class="tg">разминка</b></span>' +
        '<button class="ib ghost" data-act="delset" data-w="1" data-i="' + i + '" data-j="' + j + '" aria-label="Удалить разминочный подход ' + (j + 1) + '">' + ic('trash') + '</button></li>';
    }).join('');
  }
  function smOf(name) { if (!ui.sm[name]) ui.sm[name] = { t: '', rir: null, pain: false }; return ui.sm[name]; }
  function chipBtn(act, attrs, label, on) { return '<button class="chip" data-act="' + act + '" ' + attrs + ' aria-pressed="' + (!!on) + '"' + (on ? ' data-on="1"' : '') + '>' + label + '</button>'; }
  function setMeta(ex) {
    if (!advOn()) return '';
    var m = smOf(ex.name), i = (cur() ? cur().exercises.indexOf(ex) : 0), h = '<div class="smeta"><div class="chiprow" role="group" aria-label="Тип подхода">';
    [['', 'Рабочий'], ['w', 'Разминка'], ['d', 'Дроп']].forEach(function (o) { h += chipBtn('stype', 'data-n="' + esc(ex.name) + '" data-t="' + o[0] + '"', o[1], m.t === o[0]); });
    h += chipBtn('spain', 'data-n="' + esc(ex.name) + '"', 'Дискомфорт', m.pain) + '</div>';
    if (m.t !== 'w') {
      h += '<div class="chiprow" role="group" aria-label="Запас повторов, RIR"><span class="lbl">RIR</span>';
      [[null, '—'], [0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4+']].forEach(function (o) { h += chipBtn('srir', 'data-n="' + esc(ex.name) + '" data-v="' + (o[0] === null ? '' : o[0]) + '"', o[1], m.rir === o[0]); });
      h += '</div>';
    }
    return h + '</div>';
  }
  var EX_RANGES = [[4, 6], [6, 8], [8, 10], [8, 12], [10, 15], [12, 20]], EX_STEPS = [1, 1.25, 2.5, 5];
  function exCfg(ex) {
    var rg = rangeFor(ex.name), pv = lastBefore(ex.name, ui.date), top = 0;
    if (pv) pv.sets.forEach(function (st) { top = Math.max(top, st.kg); });
    var step = stepFor(ex.name, top), open = ui.exCfg === ex.name, n = esc(ex.name);
    var rc = state.exset[ex.name], rcv = rc && rc.rest !== undefined ? rc.rest : null;
    var h = '<div class="excfg"><button class="linkbtn" data-act="excfg" data-n="' + n + '">Диапазон ' + rg.lo + '–' + rg.hi + ' повт. · шаг ' + fmtNum(step) + ' кг' + (rc && rc.bo ? ' · топ-сет' : '') + (rcv !== null ? ' · отдых ' + (rcv ? rcv + ' с' : 'выкл') : '') + ' ' + (open ? '▴' : '▾') + '</button>';
    if (open) {
      h += '<div class="chiprow">' + EX_RANGES.map(function (r) { return chipBtn('exrange', 'data-n="' + n + '" data-lo="' + r[0] + '" data-hi="' + r[1] + '"', r[0] + '–' + r[1], rg.lo === r[0] && rg.hi === r[1]); }).join('') + '</div>' +
        '<div class="chiprow"><span class="lbl">Шаг</span>' + EX_STEPS.map(function (v) { return chipBtn('exstep', 'data-n="' + n + '" data-v="' + v + '"', fmtNum(v) + ' кг', step === v); }).join('') + '</div>' +
        '<div class="chiprow"><span class="lbl">Отдых</span>' + chipBtn('exrest', 'data-n="' + n + '" data-v=""', 'Общий', rcv === null) + [45, 60, 90, 120, 180].map(function (v) { return chipBtn('exrest', 'data-n="' + n + '" data-v="' + v + '"', v + ' с', rcv === v); }).join('') + '</div>' +
        '<div class="chiprow"><span class="lbl">Топ-сет</span>' + chipBtn('exbo', 'data-n="' + n + '" data-v="0"', 'Выкл', !(rc && rc.bo)) + [0.9, 0.85, 0.8, 0.75].map(function (v) { return chipBtn('exbo', 'data-n="' + n + '" data-v="' + v + '"', 'бэк-офф −' + Math.round((1 - v) * 100) + '%', rc && rc.bo === v); }).join('') + '</div>' +
        '<p class="fnote">Топ-сет: первый тяжёлый подход, по нему считаем прогресс. Следующие подходы идут с облегчённым весом (бэк-оффы), и мы сами подставим вес.</p>' +
        '<p class="fnote">Пока не закрыт верх диапазона, вес держим и добавляем повторы. Когда все подходы дошли до верха, предложим следующий шаг.</p>';
    }
    return h + '</div>';
  }
  function saveBanner() {
    var h = '';
    if (ui.restore) {
      var sn = snapCache.filter(function (x) { return x.id === ui.restore; })[0];
      if (sn) { var dt = new Date(sn.t); h += '<section class="card warnb"><p><b>Нашёл автокопию журнала</b> от ' + dt.getDate() + ' ' + MON[dt.getMonth()] + ', ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes()) + ': ' + sn.sum + '. Восстановить?</p><div class="acts"><button class="pri" data-act="snaprestore" data-id="' + esc(sn.id) + '">Восстановить</button><button class="sec" data-act="snapdismiss">Не нужно</button></div></section>'; }
    } else if (loadProblem === 'corrupt' && noSave) {
      h += '<section class="card warnb"><p><b>Записи на телефоне не читаются.</b> Исходный текст сохранён отдельно, ничего не стёрто. Загрузи копию из файла (Профиль, Резервная копия) или начни с чистого журнала.</p><div class="acts"><button class="sec" data-act="startclean">Начать с чистого</button></div></section>';
    }
    if (saveInfo.ok === false) h += '<section class="card warnb"><p><b>Не удалось сохранить на телефон.</b> Пока приложение открыто, записи держатся в памяти. Сохрани копию в Профиле, в разделе «Резервная копия».</p></section>';
    return h;
  }
  function stepper(kind, i, val, label, step) {
    var id = (kind === 'kg' ? 'kg-' : 'rp-') + i;
    return '<div class="f"><span>' + label + '</span><div class="stp">' +
      '<button class="ib" data-act="step" data-f="' + kind + '" data-i="' + i + '" data-d="' + (-step) + '" aria-label="Меньше, ' + label + '">' + ic('minus') + '</button>' +
      '<input id="' + id + '" inputmode="' + (kind === 'kg' ? 'decimal' : 'numeric') + '" autocomplete="off" placeholder="0" aria-label="' + label + '" value="' + esc(val) + '">' +
      '<button class="ib" data-act="step" data-f="' + kind + '" data-i="' + i + '" data-d="' + step + '" aria-label="Больше, ' + label + '">' + ic('plus') + '</button>' +
      '</div></div>';
  }
  function popularNames() {
    var cnt = {}, last = {};
    sortedDates().forEach(function (d) {
      state.sessions[d].exercises.forEach(function (ex) { if (ex.sets.length) { cnt[ex.name] = (cnt[ex.name] || 0) + 1; last[ex.name] = d; } });
    });
    return Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || (last[a] < last[b] ? 1 : -1); });
  }
  var ADD_GROUPS = [['', 'Часто'], ['chest', 'Грудь'], ['back', 'Спина'], ['shoulders', 'Плечи'], ['arms', 'Руки'], ['abs', 'Пресс'], ['legs', 'Ноги']];
  /* ---------- external exercise catalogue: Exercises Dataset + RepDB ---------- */
  var EX_CATALOG = [], EX_CATALOG_BY_NAME = {}, EX_CATALOG_STATUS = 'Загружаем каталог…';
  var EX_CATALOG_URLS = [
    'https://raw.githubusercontent.com/smyrdev/exercises-dataset/main/data/exercises.json',
    'https://exercise-dataset.com/exercises.json'
  ];
  var EX_MUSCLE_MAP = {
    'chest':'chest_mid','pectoralis_major':'chest_mid','pectoralis_minor':'chest_mid',
    'front delts':'delt_front','anterior_deltoid':'delt_front','anterior_deltoids':'delt_front',
    'side delts':'delt_side','lateral_deltoid':'delt_side','lateral_deltoids':'delt_side',
    'rear delts':'delt_rear','posterior_deltoid':'delt_rear','posterior_deltoids':'delt_rear',
    'lats':'lats','latissimus_dorsi':'lats','upper back':'midback','rhomboids':'midback',
    'middle_trapezius':'midback','trapezius':'traps','upper_traps':'traps','traps':'traps',
    'lower back':'lowback','erector_spinae':'lowback','lower_back':'lowback',
    'biceps':'biceps','biceps_brachii':'biceps','triceps':'triceps','triceps_brachii':'triceps',
    'forearms':'forearms','forearm_flexors':'forearms','forearm_extensors':'forearms',
    'abs':'abs_up','rectus_abdominis':'abs_up','transverse_abdominis':'abs_low',
    'obliques':'obliques','external_obliques':'obliques','internal_obliques':'obliques',
    'quads':'quads','quadriceps':'quads','hamstrings':'hamstrings','glutes':'glutes',
    'gluteus_maximus':'glutes','gluteus_medius':'glutes','calves':'calves','gastrocnemius':'calves',
    'soleus':'calves','adductors':'adductors','abductors':'glutes','hip_flexors':'abs_low'
  };
  function catClean(v) { return String(v || '').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim().replace(/\s+/g,' '); }
  function catList(v) { return Array.isArray(v) ? v : (v ? [v] : []); }
  function catMuscles(rec, repdb) {
    var primary = [], secondary = [], volume = rec.volume || {};
    if (!repdb && Object.keys(volume).length) {
      Object.keys(volume).forEach(function (m) {
        var id = EX_MUSCLE_MAP[catClean(m)] || EX_MUSCLE_MAP[String(m).toLowerCase().replace(/ /g,'_')];
        if (!id) return;
        (Number(volume[m]) >= 0.75 ? primary : secondary).push(id);
      });
    }
    var p = repdb ? catList(rec.primary_muscles) : catList(rec.primary_muscle);
    var sec = repdb ? catList(rec.secondary_muscles) : catList(rec.secondary_muscle);
    p.concat(sec).forEach(function (m, i) {
      var id = EX_MUSCLE_MAP[String(m).toLowerCase()] || EX_MUSCLE_MAP[catClean(m)] || EX_MUSCLE_MAP[String(m).toLowerCase().replace(/ /g,'_')];
      if (!id) return;
      if ((i < p.length) && primary.indexOf(id) < 0) primary.push(id);
      else if (secondary.indexOf(id) < 0 && primary.indexOf(id) < 0) secondary.push(id);
    });
    secondary = secondary.filter(function (x) { return primary.indexOf(x) < 0; });
    return { p: primary, s: secondary };
  }
  function catNormalize(rec, source) {
    var rep = source === 'repdb';
    var name = rep ? (rec.name_en || '') : (rec.name || '');
    var equipment = String(rec.equipment || 'body weight').toLowerCase().replace(/_/g,' ');
    var aliases = rep ? [rec.name_de, rec.name_es] : [];
    return {
      id: String(rec.id || ''), name: name, aliases: aliases.filter(Boolean), equipment: equipment,
      category: rec.category || '', difficulty: rec.difficulty || '', met: rec.met == null ? null : rec.met,
      muscles: catMuscles(rec, rep), volume: rec.volume || {},
      instructions: rep ? {en:rec.instructions_en||[],de:rec.instructions_de||[],es:rec.instructions_es||[]} : (rec.instruction_steps || {}),
      descriptions: rep ? {en:rec.description_en||'',de:rec.description_de||'',es:rec.description_es||''} : {},
      images: rep ? (rec.images && rec.images.flat ? rec.images.flat : {}) : {},
      source: source, sourceId: String(rec.id || ''), raw: rec
    };
  }
  function catMerge(a,b) {
    if (!a) return b;
    if (!a.met && b.met) a.met = b.met;
    if (!a.difficulty && b.difficulty) a.difficulty = b.difficulty;
    a.aliases = a.aliases.concat(b.aliases).filter(function(x,i,ar){return x && ar.indexOf(x)===i;});
    if (!a.instructions.ru && b.instructions.ru) a.instructions.ru = b.instructions.ru;
    if (!a.images.main && b.images.main) a.images = b.images;
    Object.keys(b.volume || {}).forEach(function(k){ if(a.volume[k] == null) a.volume[k]=b.volume[k]; });
    ['p','s'].forEach(function(k){ b.muscles[k].forEach(function(id){ if(a.muscles[k].indexOf(id)<0 && (k==='p' || a.muscles.p.indexOf(id)<0)) a.muscles[k].push(id); }); });
    a.sources = (a.sources || [a.source]).concat([b.source]).filter(function(x,i,ar){return ar.indexOf(x)===i;});
    return a;
  }
  function catFetch(url) {
    var cachePromise = ('caches' in window) ? caches.open('trainlog-exercise-catalog-v1') : Promise.resolve(null);
    return cachePromise.then(function(cache){
      return fetch(url).then(function(response){
        if (!response.ok) throw new Error('HTTP '+response.status);
        if (cache) cache.put(url, response.clone()).catch(function(){});
        return response.json();
      }).catch(function(error){
        if (!cache) throw error;
        return cache.match(url).then(function(hit){ if(!hit) throw error; return hit.json(); });
      });
    });
  }
  function catLoad() {
    if (window.__trainlogCatalogLoading) return window.__trainlogCatalogLoading;
    window.__trainlogCatalogLoading = Promise.all(EX_CATALOG_URLS.map(function(url, index) {
      return catFetch(url).then(function(data){
        var list = Array.isArray(data) ? data : (data.exercises || data.data || []);
        return list.map(function(rec){ return catNormalize(rec, index===0?'exercises':'repdb'); });
      }).catch(function(){ return []; });
    })).then(function(parts){
      var by = {};
      parts.forEach(function(list){ list.forEach(function(ex){
        var key = catClean(ex.name) + '|' + catClean(ex.equipment);
        if (by[key]) by[key] = catMerge(by[key], ex); else by[key] = ex;
      }); });
      EX_CATALOG = Object.keys(by).map(function(k){return by[k];});
      EX_CATALOG.forEach(function(ex){
        [ex.name].concat(ex.aliases).forEach(function(n){ if(n) EX_CATALOG_BY_NAME[catClean(n)] = ex; });
      });
      EX_CATALOG_STATUS = EX_CATALOG.length ? ('Каталог: '+EX_CATALOG.length+' упражнений') : 'Каталог недоступен без подключения к интернету';
      if (ui.loaded) render();
      return EX_CATALOG;
    });
    return window.__trainlogCatalogLoading;
  }
  function catalogExercise(name) { return EX_CATALOG_BY_NAME[catClean(name)] || null; }
  function addPool() {
    var popular = popularNames(), seen = {}, out = [];
    popular.concat(usedNames(), PRESETS, EX_CATALOG.map(function(x){return x.name;})).forEach(function (n) { var k = n.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(n); } });
    return out;
  }
  function addMatches() {
    var have = (cur() ? cur().exercises : []).map(function (e) { return e.name.toLowerCase(); });
    var q = nrm(ui.newEx || ''), pool = addPool().filter(function (n) { return have.indexOf(n.toLowerCase()) < 0; });
    if (q) return pool.filter(function (n) { var c = catalogExercise(n); return nrm(n).indexOf(q) >= 0 || (c && c.aliases.some(function(a){return catClean(a).indexOf(catClean(q)) >= 0;})); });
    if (ui.addG) return pool.filter(function (n) { var pr = musclesFor(n).p[0]; return pr && mmGroupOf(pr) === ui.addG; });
    var pop = popularNames().filter(function (n) { return have.indexOf(n.toLowerCase()) < 0; });
    return pop.length >= 6 ? pop : pop.concat(pool.filter(function (n) { return pop.indexOf(n) < 0; }));
  }
  function addRows() {
    var ms = addMatches(), q = (ui.newEx || '').trim(), lim = ui.addAll ? 40 : 6, h = '';
    ms.slice(0, lim).forEach(function (n) {
      var ce = catalogExercise(n), extra = ce ? (ce.category + (ce.difficulty ? ' · ' + ce.difficulty : '') + (ce.met ? ' · MET ' + ce.met : '')) : '';
      var imagePath = ce && ce.images ? (ce.images.main || ce.images.start || '') : '';
      var imageUrl = imagePath ? (imagePath.indexOf('http') === 0 ? imagePath : 'https://exercise-dataset.com/' + imagePath.replace(/^\//,'')) : '';
      h += '<button class="arow" data-act="addquick" data-n="' + esc(n) + '">' + (imageUrl ? '<img class="ex-thumb" loading="lazy" src="' + esc(imageUrl) + '" alt="">' : '') + '<span class="an">' + esc(n) + '<small>' + mmText(musclesFor(n)) + (extra ? ' · ' + esc(extra) : '') + '</small></span>' + ic('plus') + '</button>';
    });
    if (ms.length > lim) h += '<button class="linkbtn" data-act="addmore">Показать ещё ' + (ms.length - lim) + '</button>';
    var exact = ms.some(function (n) { return n.toLowerCase() === q.toLowerCase(); });
    if (q && !exact) h += '<button class="arow new" data-act="addex">' + '<span class="an">Создать «' + esc(q) + '»<small>Потом выберешь, какие мышцы он качает</small></span>' + ic('plus') + '</button>';
    if (!h) h = '<p class="fnote">В этой группе пока ничего нет. Впиши название сверху, и оно появится в списке.</p>';
    return h;
  }
  function addCard(exs) {
    var chips = '<div class="gchips" role="group" aria-label="Группа мышц">' + ADD_GROUPS.map(function (g) {
      return '<button class="chip' + ((ui.addG || '') === g[0] && !ui.newEx ? ' on' : '') + '" data-act="addg" data-g="' + g[0] + '">' + g[1] + '</button>';
    }).join('') + '</div>';
    var body = '<div class="asearch">' + ic('scan') + '<input id="new-ex" autocomplete="off" aria-label="Найти или создать упражнение" placeholder="Найти или создать упражнение" value="' + esc(ui.newEx) + '"></div>' + chips +
      '<p class="fnote" style="margin:6px 0" id="ex-catalog-status">' + esc(EX_CATALOG_STATUS) + '</p><p class="fnote" style="margin:0 0 8px">Exercises Dataset (MIT) · RepDB (с указанием авторства)</p><div class="alist" id="add-list">' + addRows() + '</div>';
    return fold('add', !exs.length, 'plus', 'Добавить упражнение', '', body);
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  function bestOf(sets) { var b = 0; sets.forEach(function (st) { b = Math.max(b, e1rm(st.kg, st.reps)); }); return b; }
  function recentBest(name, date, n) {
    var ds = sortedDates().filter(function (d) { return d < date; }).reverse(), b = 0, c = 0;
    for (var i = 0; i < ds.length && c < n; i++) {
      var ex = state.sessions[ds[i]].exercises.find(function (e) { return e.name === name && e.sets.length; });
      if (ex) { b = Math.max(b, bestOf(ex.sets)); c++; }
    }
    return b;
  }
  function recentSessions(name, date, n) {
    var ds = sortedDates().filter(function (d) { return d < date; }).reverse(), out = [];
    for (var i = 0; i < ds.length && out.length < n; i++) {
      var ex = state.sessions[ds[i]].exercises.find(function (e) { return e.name === name && e.sets.length; });
      if (ex) out.push(ex.sets);
    }
    return out;
  }
  function exProgress(ex, date) {
    if (!ex.sets.length) return null;
    var prevAll = recentSessions(ex.name, date, 1000);
    if (!prevAll.length) return { lvl: 'good', title: 'Первая запись', sub: 'Это точка отсчёта. Дальше будет с чем сравнивать.' };
    var rec = prevAll.slice(0, 3), sets = ex.sets, flat = [], i;
    rec.forEach(function (r) { r.forEach(function (st) { flat.push(st); }); });
    var allSets = []; prevAll.forEach(function (r) { r.forEach(function (st) { allSets.push(st); }); });
    var plain = sets.every(function (st) { return !(st.kg > 0); });
    var maxKg = 0; flat.forEach(function (st) { maxKg = Math.max(maxKg, st.kg); });
    var topKg = 0; sets.forEach(function (st) { topKg = Math.max(topKg, st.kg); });
    // reps at the same or heavier weight in recent sessions
    function repsAt(kg) { var m = -1, tol = Math.max(0.5, kg * 0.025); flat.forEach(function (st) { if (Math.abs(st.kg - kg) <= tol) m = Math.max(m, st.reps); }); return m; }
    var best = bestOf(sets), all = bestOf(allSets), pb = Math.max.apply(null, rec.map(bestOf));
    var volNow = exVolume(sets), volRec = Math.max.apply(null, rec.map(exVolume));
    var repsNow = 0; sets.forEach(function (st) { repsNow += st.reps; });
    var repsRec = Math.max.apply(null, rec.map(function (r) { var t = 0; r.forEach(function (st) { t += st.reps; }); return t; }));
    if (plain) {
      var mxNow = Math.max.apply(null, sets.map(function (st) { return st.reps; })), mxAll = Math.max.apply(null, allSets.map(function (st) { return st.reps; })), mxRec = Math.max.apply(null, flat.map(function (st) { return st.reps; }));
      if (mxNow > mxAll) return { lvl: 'beast', title: 'Новый рекорд', sub: mxNow + ' повт. в подходе, это +' + (mxNow - mxAll) + ' к лучшему результату.' };
      if (mxNow > mxRec) return { lvl: 'strong', title: 'Больше повторений', sub: '+' + (mxNow - mxRec) + ' повт. в лучшем подходе по сравнению с последними занятиями.' };
      if (repsNow > repsRec) return { lvl: 'good', title: 'Больше повторений', sub: '+' + (repsNow - repsRec) + ' повт. в сумме по сравнению с последними занятиями.' };
      if (repsNow === repsRec || mxNow === mxRec) return { lvl: 'ok', title: 'Держишь уровень', sub: 'Столько же повторений, как в лучшем из последних занятий.' };
      return null;
    }
    if (best > all + 0.05) return { lvl: 'beast', title: 'Новый рекорд', sub: 'Расчётный максимум ' + fmtNum(r1(best)) + ' кг, это +' + fmtNum(r1(best - all)) + ' кг к лучшему результату.' };
    if (topKg > maxKg + 0.01) return { lvl: 'strong', title: 'Больше вес', sub: fmtNum(topKg) + ' кг, это +' + fmtNum(r1(topKg - maxKg)) + ' кг к лучшему рабочему весу последних занятий.' };
    var bestRep = null;
    sets.forEach(function (st) {
      var r = repsAt(st.kg);
      if (r >= 0 && st.reps > r && (!bestRep || st.reps - r > bestRep.d)) bestRep = { d: st.reps - r, kg: st.kg };
    });
    if (bestRep) return { lvl: bestRep.d >= 2 ? 'strong' : 'good', title: 'Больше повторений', sub: '+' + bestRep.d + ' повт. при ' + fmtNum(bestRep.kg) + ' кг по сравнению с последними занятиями.' };
    var sameTop = rec.filter(function (r) { var t = 0; r.forEach(function (st) { t = Math.max(t, st.kg); }); return Math.abs(t - topKg) <= Math.max(0.5, topKg * 0.025); });
    if (sameTop.length) {
      var tr = Math.max.apply(null, sameTop.map(function (r) { var t = 0; r.forEach(function (st) { t += st.reps; }); return t; }));
      if (repsNow > tr) return { lvl: 'good', title: 'Больше повторений', sub: '+' + (repsNow - tr) + ' повт. в сумме при тех же весах, всего ' + repsNow + '.' };
    }
    if (best > pb + 0.05) return { lvl: 'good', title: 'Есть прогресс', sub: '+' + fmtNum(r1(best - pb)) + ' кг к расчётному максимуму. Так держать.' };
    if (volRec > 0 && volNow > volRec * 1.025) return { lvl: 'good', title: 'Больше объёма', sub: '+' + fmtInt(volNow - volRec) + ' кг объёма в этом упражнении по сравнению с последними занятиями.' };
    if (Math.abs(best - pb) <= 0.05 || sets.length > 0 && sets.some(function (st) { return flat.some(function (q) { return Math.abs(q.kg - st.kg) < 0.01 && q.reps === st.reps; }); })) return { lvl: 'ok', title: 'Держишь уровень', sub: 'Тот же уровень, что в лучшем из последних занятий.' };
    return null;
  }
  function progBadge(ex) {
    var p = exProgress(ex, ui.date);
    return p ? '<div class="prog">' + face(p.lvl) + '<div><b>' + p.title + '</b><span>' + p.sub + '</span></div></div>' : '';
  }


  /* ---------- food database: [name, kcal, protein, fat, carbs per 100 g, unit, unit grams] ---------- */
  var FOOD_TABLE = [
    ['Рис варёный', 130, 2.7, 0.3, 28], ['Гречка варёная', 110, 4.2, 1.1, 21.3], ['Овсянка на воде', 88, 3, 1.7, 15], ['Макароны варёные', 158, 5.5, 0.9, 31],
    ['Картофель варёный', 82, 2, 0.4, 16.7], ['Хлеб пшеничный', 266, 8, 3.2, 50, 'ломтик', 30], ['Хлеб цельнозерновой', 247, 9, 3.4, 45, 'ломтик', 30],
    ['Курица, грудка варёная', 137, 29.8, 1.8, 0], ['Курица, грудка сырая', 113, 23.6, 1.9, 0], ['Курица, бедро без кожи', 190, 25, 9.5, 0], ['Индейка, филе', 140, 28, 3, 0],
    ['Говядина варёная', 254, 25.8, 16.8, 0], ['Говядина сырая', 187, 18.9, 12.4, 0], ['Свинина постная', 220, 21, 15, 0], ['Яйцо варёное', 155, 12.6, 10.6, 1.1, 'шт', 55],
    ['Творог 5%', 121, 17, 5, 1.8], ['Творог 0–2%', 86, 18, 0.6, 2], ['Греческий йогурт', 97, 9, 5, 4], ['Йогурт натуральный', 60, 4, 3.2, 3.5],
    ['Кефир 1%', 40, 3, 1, 4.1], ['Молоко 2,5%', 52, 2.8, 2.5, 4.7], ['Сметана 15%', 158, 2.6, 15, 3], ['Сыр твёрдый', 360, 25, 28, 0, 'ломтик', 20],
    ['Тунец в собственном соку', 96, 21, 1, 0], ['Лосось', 208, 20, 13.4, 0], ['Треска', 82, 18, 0.7, 0], ['Креветки варёные', 99, 24, 0.3, 0.2],
    ['Банан', 89, 1.1, 0.3, 22.8, 'шт', 120], ['Яблоко', 52, 0.3, 0.2, 13.8, 'шт', 180], ['Апельсин', 47, 0.9, 0.1, 11.8, 'шт', 150],
    ['Огурец', 15, 0.8, 0.1, 2.8], ['Помидор', 18, 0.9, 0.2, 3.9], ['Брокколи', 34, 2.8, 0.4, 6.6], ['Морковь', 35, 1.3, 0.1, 7.6], ['Лук репчатый', 41, 1.4, 0.1, 9.5],
    ['Авокадо', 160, 2, 14.7, 8.5, 'шт', 150], ['Томатная паста', 82, 4.8, 0.3, 16.7, 'ст. л.', 25],
    ['Чечевица варёная', 116, 9, 0.4, 20], ['Нут варёный', 164, 8.9, 2.6, 27.4], ['Фасоль варёная', 127, 8.7, 0.5, 22.8],
    ['Рис сухой', 345, 7, 1, 77], ['Гречка сухая', 313, 12.6, 3.3, 62], ['Макароны сухие', 344, 12, 1.5, 70], ['Овсяные хлопья сухие', 366, 12, 6.2, 60, 'ст. л.', 10],
    ['Арахисовая паста', 588, 25, 50, 20, 'ст. л.', 16], ['Миндаль', 579, 21, 50, 22], ['Грецкий орех', 654, 15, 65, 14],
    ['Масло оливковое', 884, 0, 100, 0, 'ст. л.', 13], ['Масло сливочное', 748, 0.5, 82.5, 0.8], ['Мёд', 329, 0.8, 0, 81.5, 'ч. л.', 8], ['Сахар', 399, 0, 0, 99.8, 'ч. л.', 5],
    ['Протеин сывороточный', 380, 78, 6, 8, 'мерная ложка', 30]
  ];
  var FOODS = FOOD_TABLE.map(function (r, i) { return { id: 'd' + i, n: r[0], k: r[1], p: r[2], f: r[3], c: r[4], u: r[5] || '', ug: r[6] || 0 }; });
  function recTotals(r) { var t = { k: 0, p: 0, f: 0, c: 0, g: 0 }; r.ing.forEach(function (x) { t.k += x.k; t.p += x.p; t.f += x.f; t.c += x.c; t.g += x.g; }); return t; }
  function recWeight(r) { return r.w > 0 ? r.w : Math.max(1, recTotals(r).g); }
  function recFood(r) {
    var t = recTotals(r), w = recWeight(r), m = 100 / w;
    return { id: r.id, n: r.n, k: t.k * m, p: t.p * m, f: t.f * m, c: t.c * m, rec: true, u: 'порц.', ug: Math.max(1, Math.round(w / r.portions)) };
  }
  function allFoods() {
    return state.foods.map(function (f) { var o = Object.assign({}, f); o.own = true; o.u = ''; o.ug = 0; return o; })
      .concat(state.recipes.map(recFood)).concat(FOODS);
  }
  function findFood(id) { return allFoods().filter(function (f) { return f.id === id; })[0]; }
  function nrm(t) { return String(t).toLowerCase().replace(/ё/g, 'е'); }
  function foodMatches(q) { return searchFoods(q, 15); }
  function mv(x, m) { return x === undefined || x === null ? '–' : fmtNum(r1(x * m)); }
  function macTxt(f, m) { m = m || 1; return fmtInt(f.k * m) + ' ккал · Б ' + mv(f.p, m) + ' · Ж ' + mv(f.f, m) + ' · У ' + mv(f.c, m); }
  function foodRows() {
    var m = foodMatches(ui.foodQ);
    if (!m.length) return '<p class="fnote">Ничего не нашлось. Нажми «Свой продукт», чтобы добавить его самому.</p>';
    return (ui.foodQ.trim() ? '' : '<p class="fnote">Сначала твои продукты и рецепты, потом общий список. Впиши название, чтобы найти другой.</p>') + m.map(function (f) {
      return '<div class="frow"><button class="fpick" data-act="foodpick" data-id="' + esc(f.id) + '">' + esc(f.n) +
        '<span>' + (f.rec ? 'рецепт · порция ' + f.ug + ' г · ' : '') + (f.br ? esc(f.br) + ' · ' : '') + 'на ' + per(f) + ': ' + macTxt(f) + (f.own ? ' · мой' : '') + '</span></button>' +
        (f.own ? '<button class="ib ghost" data-act="fooddel" data-id="' + esc(f.id) + '" aria-label="Удалить продукт ' + esc(f.n) + '">' + ic('trash') + '</button>' : '') + '</div>';
    }).join('');
  }
  function foodGrams() { var g = num(ui.foodG); return isFinite(g) && g > 0 ? g : 0; }
  function foodRes(f) {
    var g = foodGrams(), m = g / 100;
    return '<b class="num">' + fmtInt(f.k * m) + '</b><i>ккал</i><small class="mm">Б ' + mv(f.p, m) + ' · Ж ' + mv(f.f, m) + ' · У ' + mv(f.c, m) + ' г</small>' + (NF_EXTRA.some(function (x) { return f[x[0]] !== undefined; }) ? '<small class="mm">' + nutLine(f, m) + '</small>' : '');
  }
  /* ---------- recipes ---------- */
  function recSummary() {
    var r = ui.rec, t = recTotals(r);
    if (!r.ing.length) return 'Добавь ингредиенты, и здесь появятся итоги.';
    var por = num(r.por); if (!(por >= 0.5)) por = 1;
    var w = num(r.w); if (!(w >= 10)) w = t.g;
    return 'Всего: <b>' + fmtInt(t.k) + ' ккал</b> · Б ' + fmtNum(r1(t.p)) + ' · Ж ' + fmtNum(r1(t.f)) + ' · У ' + fmtNum(r1(t.c)) + ' г.<br>' +
      'На порцию (около ' + fmtInt(w / por) + ' г): <b>' + fmtInt(t.k / por) + ' ккал</b> · Б ' + fmtNum(r1(t.p / por)) + ' · Ж ' + fmtNum(r1(t.f / por)) + ' · У ' + fmtNum(r1(t.c / por)) + ' г.';
  }
  function recMatches(q) {
    q = nrm(q).trim();
    var all = allFoods().filter(function (f) { return !f.rec; });
    if (!q) return all.slice(0, 5);
    return all.filter(function (f) { return nrm(f.n).indexOf(q) >= 0; }).slice(0, 10);
  }
  function recRows() {
    var m = recMatches(ui.rec.q);
    if (!m.length) return '<p class="fnote">Ничего не нашлось. Свой продукт можно добавить в базе продуктов, он появится здесь.</p>';
    return m.map(function (f) {
      return '<div class="frow"><button class="fpick" data-act="ringpick" data-id="' + esc(f.id) + '">' + esc(f.n) + '<span>на 100 г: ' + macTxt(f) + '</span></button></div>';
    }).join('');
  }
  function recList() {
    var h = '<div><button class="chip" data-act="recback">' + ic('left') + 'К продуктам</button></div><h3>Мои рецепты</h3>';
    if (!state.recipes.length) h += '<p class="fnote">Рецептов пока нет. Собери блюдо из ингредиентов, и приложение посчитает калории и БЖУ на порцию.</p>';
    else h += '<div class="fl">' + state.recipes.map(function (r) {
      var t = recTotals(r), por = r.portions;
      return '<div class="frow"><button class="fpick" data-act="recuse" data-id="' + esc(r.id) + '">' + esc(r.n) +
        '<span>порция: ' + fmtInt(t.k / por) + ' ккал · Б ' + fmtNum(r1(t.p / por)) + ' · Ж ' + fmtNum(r1(t.f / por)) + ' · У ' + fmtNum(r1(t.c / por)) + '</span></button>' +
        '<div class="fbtns"><button class="ib ghost" data-act="recedit" data-id="' + esc(r.id) + '" aria-label="Изменить рецепт ' + esc(r.n) + '">' + ic('edit') + '</button>' +
        '<button class="ib ghost" data-act="recdel" data-id="' + esc(r.id) + '" aria-label="Удалить рецепт ' + esc(r.n) + '">' + ic('trash') + '</button></div></div>';
    }).join('') + '</div>';
    return h + '<button class="pri wide" data-act="recnew">' + ic('plus') + 'Новый рецепт</button>';
  }
  function recEdit() {
    var r = ui.rec, h = '<div><button class="chip" data-act="reclist">' + ic('left') + 'К рецептам</button></div><h3>' + (r.id ? 'Изменить рецепт' : 'Новый рецепт') + '</h3>' +
      '<div class="f"><span>Название</span><input id="rc-n" autocomplete="off" placeholder="Например, Плов с курицей" value="' + esc(r.n) + '"></div>';
    if (r.ing.length) h += '<ul class="cl ing">' + r.ing.map(function (x, i) {
      return '<li><span><small class="mn">' + esc(x.n) + ', ' + fmtInt(x.g) + ' г</small>' + fmtInt(x.k) + '<i>ккал</i><small class="mm">Б ' + fmtNum(x.p) + ' · Ж ' + fmtNum(x.f) + ' · У ' + fmtNum(x.c) + ' г</small></span>' +
        '<button class="ib ghost" data-act="ringdel" data-i="' + i + '" aria-label="Убрать ' + esc(x.n) + '">' + ic('trash') + '</button></li>';
    }).join('') + '</ul>';
    var sel = r.sel ? findFood(r.sel) : null;
    if (sel) {
      h += '<p class="sub">Ингредиент: ' + esc(sel.n) + '</p><div class="chips">' + [50, 100, 150, 200].map(function (g) { return '<button class="chip" data-act="ringg" data-g="' + g + '">' + g + ' г</button>'; }).join('') + '</div>' +
        '<div class="inline"><div class="f"><span>Вес, г (сырой, как кладёшь в блюдо)</span><input id="rc-g" inputmode="decimal" autocomplete="off" value="' + esc(r.g) + '"></div>' +
        '<button class="pri" data-act="ringadd">' + ic('plus') + 'Добавить</button></div>' +
        '<div><button class="chip" data-act="ringno">' + ic('left') + 'Выбрать другой</button></div>';
    } else {
      h += '<div class="f"><span>Добавить ингредиент</span><input id="rc-q" autocomplete="off" placeholder="Курица, рис, лук…" value="' + esc(r.q) + '"></div><div class="fl" id="rc-list">' + recRows() + '</div>';
    }
    h += '<div class="entry" style="margin:0"><div class="f"><span>Сколько порций</span><input id="rc-por" inputmode="decimal" autocomplete="off" value="' + esc(r.por) + '"></div>' +
      '<div class="f"><span>Вес готового, г</span><input id="rc-w" inputmode="decimal" autocomplete="off" placeholder="необязательно" value="' + esc(r.w) + '"></div></div>' +
      '<p class="fnote">Взвесь готовое блюдо и впиши вес: после варки вода меняет вес, и граммы в порции будут точнее. Если пусто, берётся сумма ингредиентов.</p>' +
      '<p class="fnote" id="rc-tot">' + recSummary() + '</p>' +
      '<div class="acts"><button class="pri" data-act="recsave">Сохранить рецепт</button><button class="sec" data-act="reclist">Отмена</button></div>';
    return h;
  }
  function foodPanel() {
    if (!ui.foodOpen) return '<div class="chips"><button class="chip" data-act="foodtoggle">' + ic('list') + 'Выбрать из базы продуктов</button></div>';
    var h = '<div class="food"><div class="kc"><h3>База продуктов</h3><button class="ib ghost" data-act="foodtoggle" aria-label="Закрыть базу продуктов">' + ic('minus') + '</button></div>';
    var f = ui.foodSel ? findFood(ui.foodSel) : null;
    if (ui.lbl) {
      h += lblHtml();
    } else if (ui.recMode === 'list') {
      h += recList();
    } else if (ui.recMode === 'edit' && ui.rec) {
      h += recEdit();
    } else if (ui.foodNew) {
      h += '<div class="f"><span>Название</span><input id="nf-n" autocomplete="off" placeholder="Например, Протеиновый батончик" value="' + esc(ui.nf.n) + '"></div>' +
        '<div class="entry" style="margin:0"><div class="f"><span>Ккал на ' + nfU() + '</span><input id="nf-k" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.k) + '"></div>' +
        '<div class="f"><span>Белок на ' + nfU() + '</span><input id="nf-p" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.p) + '"></div>' +
        '<div class="f"><span>Жиры на ' + nfU() + '</span><input id="nf-f" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.f) + '"></div>' +
        '<div class="f"><span>Углеводы на ' + nfU() + '</span><input id="nf-c" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.c) + '"></div></div>' +
        '<p class="fnote">Если калории оставить пустыми, они посчитаются по БЖУ.</p>' + nfMoreHtml() +
        '<div class="inline"><div class="f"><span>Штрихкод или код QR (необязательно)</span><input id="nf-b" autocomplete="off" value="' + esc(ui.nf.bc) + '"></div>' +
        '<button class="sec" data-act="scan">' + ic('scan') + 'Скан</button></div>' +
        '<button class="linkbtn" data-act="lblopen">' + 'Заполнить по фото этикетки</button>' + '<p class="fnote" id="nf-note">' + esc(ui.nfNote) + '</p>' + nfDupHtml() +
        '<div class="acts"><button class="pri" data-act="foodsave">Сохранить продукт</button><button class="sec" data-act="foodback">Отмена</button></div>';
    } else if (f) {
      var ch = '';
      if (f.u) for (var n = 1; n <= 3; n++) ch += '<button class="chip" data-act="foodunit" data-g="' + (f.ug * n) + '">' + n + ' ' + esc(f.u) + ' · ' + (f.ug * n) + ' г</button>';
      [100, 150, 200].forEach(function (g) { ch += '<button class="chip" data-act="foodunit" data-g="' + g + '">' + g + ' г</button>'; });
      h += '<div><button class="chip" data-act="foodback">' + ic('left') + 'К списку</button></div>' +
        '<h3>' + esc(f.n) + '</h3><p class="fnote">На ' + per(f) + ': ' + macTxt(f) + (f.bc ? ' · код ' + esc(f.bc) : '') + '</p>' +
        (f.own ? '<p class="fnote">' + nutLine(f) + '</p>' + (provLine(f) ? '<p class="fnote">' + provLine(f) + '</p>' : '') + (validateFood(f).warn.length ? '<p class="fnote">' + ic('alert') + validateFood(f).warn.map(esc).join(' ') + '</p>' : '') + '<div><button class="linkbtn" data-act="foodedit" data-id="' + esc(f.id) + '">Изменить продукт</button></div>' : '') +
        '<div class="chips">' + ch + '</div>' +
        '<div class="f"><span>' + (f.bs === 'ml' ? 'Объём порции, мл' : 'Вес порции, г') + '</span><input id="food-g" inputmode="decimal" autocomplete="off" value="' + esc(ui.foodG) + '"></div>' +
        '<p class="foodres" id="food-res">' + foodRes(f) + '</p>' +
        '<button class="pri wide" data-act="foodadd">' + ic('plus') + 'Добавить в приём пищи</button>';
    } else {
      h += '<div class="f"><span>Поиск</span><input id="food-q" autocomplete="off" placeholder="Рис, курица, банан…" value="' + esc(ui.foodQ) + '"></div>' +
        '<div class="fl" id="food-list">' + foodRows() + '</div>' +
        '<button class="sec wide" data-act="lblopen">' + ic('scan') + 'Фото этикетки</button>' +
        '<div class="acts"><button class="sec" data-act="foodnew">' + ic('plus') + 'Свой продукт</button><button class="sec" data-act="scan">' + ic('scan') + 'Сканировать код</button></div>' +
        '<button class="sec wide" data-act="reclist">' + ic('list') + 'Мои рецепты' + (state.recipes.length ? ' (' + state.recipes.length + ')' : '') + '</button>' +
        '<div class="inline"><div class="f"><span>Или впиши цифры под штрихкодом</span><input id="code-in" inputmode="numeric" autocomplete="off" value="' + esc(ui.codeIn) + '"></div>' +
        '<button class="sec" data-act="codefind">Найти</button></div>';
    }
    return h + '</div>';
  }
  function isOpen(k, def) { return ui.fold[k] === undefined ? !!def : ui.fold[k]; }
  function fold(k, def, icon, title, sum, body) {
    var o = isOpen(k, def);
    return '<section class="card fold' + (o ? ' open' : '') + '"><button class="fh" data-act="fold" data-k="' + k + '" data-def="' + (def ? 1 : 0) + '" aria-expanded="' + o + '">' +
      (icon.charAt(0) === '<' ? icon : ic(icon)) + '<span class="t">' + title + '</span><span class="s">' + sum + '</span>' + ic('right', 'chev') + '</button>' +
      (o ? '<div class="fb">' + body + '</div>' : '') + '</section>';
  }
  function macBox(name, v, g) {
    var pc = g ? Math.min(100, Math.round(v / g * 100)) : 0;
    return '<div class="mac"><span>' + name + '</span><b class="num">' + fmtInt(v) + '</b><i>' + (g ? 'из ' + fmtInt(g) + ' г' : 'грамм') + '</i>' +
      (g ? '<div class="bar" role="img" aria-label="' + name + ': ' + pc + '% от цели"><span style="width:' + pc + '%"></span></div>' : '') + '</div>';
  }
  function nutGoalLine() {
    var g = state.goals;
    if (!(g.kcal || g.fat || g.carbs)) return '<p class="fnote">Цель по белку: <b>' + fmtInt(proteinGoal()) + ' г</b>' + (g.protein ? '' : ' (авто)') + '. <button class="linkbtn" data-act="goaledit">Задать цели на день</button></p>';
    var parts = [];
    if (g.kcal) parts.push(fmtInt(g.kcal) + ' ккал');
    parts.push('Б ' + fmtInt(proteinGoal()));
    if (g.fat) parts.push('Ж ' + fmtInt(g.fat));
    if (g.carbs) parts.push('У ' + fmtInt(g.carbs));
    return '<p class="fnote">Цели на день: <b>' + parts.join(' · ') + '</b> <button class="linkbtn" data-act="goaledit">изменить</button></p>';
  }
  function goalEditor() {
    var d = ui.gd;
    function fld(id, label, v) { return '<div class="f"><span>' + label + '</span><input id="goal-' + id + '" inputmode="numeric" autocomplete="off" value="' + esc(v) + '"></div>'; }
    return '<div class="goaled"><p class="sub">Цели на день</p><div class="entry" style="margin:0">' + fld('k', 'Ккал', d.k) + fld('p', 'Белок, г', d.p) + fld('f', 'Жиры, г', d.f) + fld('c', 'Углеводы, г', d.c) + '</div>' +
      '<p class="fnote">Пустое поле: для белка цель считается сама (2 г на кг веса), для остальных цели не будет.</p>' +
      '<p class="sub">Рассчитать по весу тела</p><div class="chips"><button class="chip" data-act="goalcalc" data-m="-1">Сушка</button><button class="chip" data-act="goalcalc" data-m="0">Поддержка</button><button class="chip" data-act="goalcalc" data-m="1">Набор</button></div>' +
      '<p class="fnote">Это ориентир: ккал = вес × 33, для сушки на 15% меньше, для набора на 10% больше. Белок 2 г и жиры 1 г на кг, остальное в углеводы. Подправь под себя.</p>' +
      '<div class="acts"><button class="pri" data-act="goalsave">Сохранить</button><button class="sec" data-act="goalno">Отмена</button><button class="linkbtn" data-act="goalreset">Сбросить</button></div></div>';
  }
  /* ---------- v3.1: pill style ---------- */
  var MEALS = [{ n: 'Завтрак', i: 'cup' }, { n: 'Обед', i: 'bowl' }, { n: 'Ужин', i: 'steak' }, { n: 'Перекус', i: 'apple' }];
  function autoMeal() {
    if (ui.date !== todayStr()) return null;
    var hr = new Date().getHours();
    return hr < 11 ? 0 : hr < 16 ? 1 : hr < 21 ? 2 : 3;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function stripLabel(ds) { var x = pd(ds), w = WD[x.getDay()]; return w.charAt(0).toUpperCase() + w.slice(1) + ', ' + two(x.getDate()) + '.' + two(x.getMonth() + 1); }
  function dayStrip() {
    var isToday = ui.date === todayStr();
    return '<div class="dstrip" role="group" aria-label="День">' +
      '<button data-act="dayshift" data-n="-1" aria-label="Предыдущий день">' + stripLabel(addDays(ui.date, -1)) + '</button>' +
      '<button class="cur' + (isToday ? '' : ' off') + '" data-act="today" aria-current="date" aria-label="' + (isToday ? 'Сегодня' : 'Вернуться к сегодняшнему дню') + '">' + stripLabel(ui.date) + '</button>' +
      '<button data-act="dayshift" data-n="1" aria-label="Следующий день">' + stripLabel(addDays(ui.date, 1)) + '</button><i class="ind"></i></div>';
  }
  function gauge(pct, big, icon, cap, tab) {
    var r = 40, c = 2 * Math.PI * r, sw = c * 0.75, p = Math.max(0, Math.min(1, pct || 0));
    return '<button class="gauge" data-act="tab" data-t="' + tab + '" aria-label="' + cap + ': ' + big + '"><span class="gwrap"><svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle class="gt" cx="50" cy="50" r="40" stroke-dasharray="' + sw.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(135 50 50)"/>' +
      (p > 0 ? '<circle class="gp" cx="50" cy="50" r="40" stroke-dasharray="' + (sw * p).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(135 50 50)"/>' : '') +
      '</svg><span class="gv">' + big + '</span><span class="gi">' + ic(icon) + '</span></span><span class="gcap">' + cap + '</span></button>';
  }
  function gaugesRow() {
    var k = dayKcal(ui.date), p = dayProtein(ui.date), gk = state.goals.kcal, goal = proteinGoal(), st = streakInfo();
    var ds = weekDates(ui.date), plan = 0, done = 0;
    ds.forEach(function (d) { var dn = setCount(state.sessions[d]) > 0; if (dn) done++; if (dn || dayType(d) === 'train') plan++; });
    return '<div class="gauges">' +
      gauge(gk ? k / gk : 0, fmtInt(k), 'fork', 'Ккал', 'food') +
      gauge(goal ? p / goal : 0, fmtInt(Math.round(p)), 'egg', 'Белок', 'food') +
      gauge(plan ? done / plan : 0, String(done), 'dumbbell', 'Неделя', 'progress') +
      gauge(Math.min(st.n, 7) / 7, String(st.n), 'flame', 'Серия', 'profile') + '</div>';
  }
  function headPill() {
    var st = streakInfo();
    return '<button class="hchip' + (st.n ? '' : ' off') + '" data-act="tab" data-t="profile" aria-label="Серия: ' + st.n + '">' + ic('flame') + st.n + '</button>' +
      ((ui.tab === 'today' || ui.tab === 'food') ? '<button data-act="pickdate" aria-label="Выбрать дату">' + ic('calendar') + '</button>' : '') +
      '<button data-act="sub" data-t="profile" data-s="settings" aria-label="Настройки">' + ic('sliders') + '</button>';
  }
  function arcCard() {
    var k = dayKcal(ui.date), gk = state.goals.kcal, left = gk - k, pct = gk ? Math.min(1, k / gk) : 0, L = Math.PI * 80;
    var big = gk ? fmtInt(Math.abs(left)) : fmtInt(k), cap = gk ? (left >= 0 ? 'осталось' : 'выше цели') : 'ккал за день';
    return '<div class="wcard"><svg class="arc" viewBox="0 0 200 108" aria-hidden="true"><path class="at" d="M20 100 A80 80 0 0 1 180 100"/>' +
      (pct > 0 ? '<path class="ap" d="M20 100 A80 80 0 0 1 180 100" stroke-dasharray="' + (L * pct).toFixed(1) + ' ' + L.toFixed(1) + '"/>' : '') + '</svg>' +
      '<div class="arcv"><b>' + big + '</b><span>' + ic('flame') + cap + '</span></div>' +
      '<div class="arcs"><span>0</span>' + (gk ? '<span>' + fmtInt(gk) + '</span>' : '<button data-act="goaledit">задать цель</button>') + '</div></div>';
  }
  function macCard() {
    var p = dayProtein(ui.date), fa = dayFat(ui.date), cb = dayCarbs(ui.date), g = state.goals;
    return '<div class="wcard"><div class="macl">' + macRow('Белки', 'sp', p, proteinGoal()) + macRow('Жиры', 'sf', fa, g.fat) + macRow('Углеводы', 'sc', cb, g.carbs) + '</div></div>';
  }
  function mealTiles() {
    var arr = state.cal[ui.date] || [], sums = [0, 0, 0, 0];
    arr.forEach(function (e) { if (e && typeof e === 'object' && e.m >= 0 && e.m <= 3) sums[e.m] += eK(e); });
    return '<div class="meals">' + MEALS.map(function (m, i) {
      var sel = ui.meal === i;
      return '<button class="meal' + (sel ? ' sel' : '') + '" data-act="mealsel" data-m="' + i + '" aria-pressed="' + sel + '" aria-label="' + m.n + ': ' + fmtInt(sums[i]) + ' ккал. Добавить">' +
        '<span class="mi2">' + ic(m.i) + '</span><span class="mp">' + ic('plus') + '</span><b>' + fmtInt(sums[i]) + '<i>ккал</i></b><span class="mn2">' + m.n + '</span></button>';
    }).join('') + '</div>';
  }
  function entryLi(e, i) {
    var kk = eK(e), pp = eP(e), ff = eF(e), cc = eC(e), mac = [];
    if (pp) mac.push('Б ' + fmtNum(r1(pp)));
    if (ff) mac.push('Ж ' + fmtNum(r1(ff)));
    if (cc) mac.push('У ' + fmtNum(r1(cc)));
    return '<li><span>' + (e && e.n ? '<small class="mn">' + esc(e.n) + (e.g ? ', ' + fmtInt(e.g) + ' г' : '') + '</small>' : '') + fmtInt(kk) + '<i>ккал</i>' + (mac.length ? '<small class="mm">' + mac.join(' · ') + ' г</small>' : '') + '</span><button class="ib ghost" data-act="kdel" data-k="' + i + '" aria-label="Удалить запись">' + ic('trash') + '</button></li>';
  }
  function entryList(arr) {
    if (!arr.length) return '';
    function slot(e) { return e && typeof e === 'object' && e.m >= 0 && e.m <= 3 ? e.m : 4; }
    if (!arr.some(function (e) { return slot(e) < 4; })) return '<ul class="cl">' + arr.map(entryLi).join('') + '</ul>';
    var out = '';
    for (var m = 0; m < 5; m++) {
      var rows = [], sum = 0;
      arr.forEach(function (e, i) { if (slot(e) === m) { rows.push(entryLi(e, i)); sum += eK(e); } });
      if (rows.length) out += '<p class="mh2">' + (m < 4 ? MEALS[m].n : 'Без приёма') + ' · ' + fmtInt(sum) + ' ккал</p><ul class="cl">' + rows.join('') + '</ul>';
    }
    return out;
  }
  function kcalCard() {
    var arr = state.cal[ui.date] || [], k = dayKcal(ui.date), p = dayProtein(ui.date), goal = proteinGoal(), lvl = protLevel(p, goal), meals = recentMeals(), gk = state.goals.kcal;
    var top = '<div class="nutw">' + arcCard() + macCard() + '</div>' + mealTiles();
    var body = '';
    if (ui.meal !== null) body += '<div class="mealban"><span>Добавляем в: <b>' + MEALS[ui.meal].n + '</b></span><button data-act="mealsel" data-m="-1">Сбросить</button></div>';
    if (gk) body += '<p class="fnote">' + (p > 0 ? 'Белок ' + Math.round(p / goal * 100) + '% от цели' : 'Белок пока не записан') + '</p>';
    else if (p > 0) body += '<p class="fnote"><b>' + PCAP[lvl] + '</b>, ' + Math.round(p / goal * 100) + '% от цели белка</p>';
    body += ui.goalEdit ? goalEditor() : nutGoalLine();
    body += entryList(arr) + foodPanel() +
      (meals.length ? '<div class="chiprow">' + meals.map(function (m) {
        return '<button class="chip" data-act="kquick" data-k="' + m.k + '" data-p="' + m.p + '" data-f="' + m.f + '" data-c="' + m.c + '">' + ic('plus') + (m.k ? fmtInt(m.k) : '') + (m.k && m.p ? ' · ' : '') + (m.p ? fmtNum(r1(m.p)) + ' г' : '') + '</button>';
      }).join('') + '</div>' : '') +
      '<div class="mrow"><input id="kcal-in" inputmode="numeric" autocomplete="off" aria-label="Калории, ккал" placeholder="Ккал" value="' + esc(ui.kcalIn) + '">' +
      '<input id="prot-in" inputmode="decimal" autocomplete="off" aria-label="Белок, г" placeholder="Белок" value="' + esc(ui.protIn) + '">' +
      '<input id="fat-in" inputmode="decimal" autocomplete="off" aria-label="Жиры, г" placeholder="Жиры" value="' + esc(ui.fatIn) + '">' +
      '<input id="carb-in" inputmode="decimal" autocomplete="off" aria-label="Углеводы, г" placeholder="Углев." value="' + esc(ui.carbIn) + '">' +
      '<button class="ib" data-act="kadd" aria-label="Добавить запись">' + ic('plus') + 'Добавить запись</button></div>' +
      '<p class="fnote">Можно вписать только БЖУ, калории посчитаются сами.</p>';
    return top + '<section class="card nutcard" id="nutadd"><div class="nutbody">' + body + '</div></section>';
  }
  function weekStrip() {
    var ds = weekDates(ui.date), today = todayStr();
    var cells = ds.map(function (d, i) {
      var t = dayType(d), dn = setCount(state.sessions[d]) > 0;
      var label = WDM[i] + ' ' + pd(d).getDate() + ': ' + (dn ? 'тренировка выполнена' : t === 'train' ? 'тренировочный день' : 'день отдыха');
      return '<button class="cell ' + t + (dn ? ' done' : '') + (d === ui.date ? ' sel' : '') + (d === today ? ' today' : '') + '" data-act="gotodate" data-d="' + d + '" aria-label="' + label + '"' + (d === ui.date ? ' aria-current="date"' : '') + '>' +
        '<span class="w">' + WDM[i] + '</span><span class="n">' + pd(d).getDate() + '</span>' + ic(t === 'train' ? 'dumbbell' : 'moon') + '</button>';
    }).join('');
    return '<div class="week" role="group" aria-label="Неделя">' + cells + '</div>';
  }
  function dayLine(s) {
    var ds = weekDates(ui.date), done = 0, planned = 0, ws = 0, n = setCount(s);
    ds.forEach(function (d) { var t = dayType(d), c = setCount(state.sessions[d]); if (t === 'train') planned++; if (c > 0) done++; ws += c; });
    return (n ? '<p class="dayl"><b>' + n + '</b> ' + plural(n) + ' · <b>' + repCount(s) + '</b> повт. · <b>' + fmtInt(sessionVolume(s)) + '</b> кг</p>' : '') +
      '<p class="weeknote">Неделя: ' + done + ' из ' + planned + ' тренировок · ' + ws + ' ' + plural(ws) + '</p>';
  }
  function typeLink() {
    if (dayType(ui.date) === 'rest' || setCount(cur()) > 0) return '';
    return '<button class="linkbtn" data-act="settype" data-t="rest">Сделать днём отдыха</button>';
  }
  function typeSeg() {
    var t = dayType(ui.date);
    return '<div class="type" role="group" aria-label="Тип дня">' +
      '<button data-act="settype" data-t="train" aria-pressed="' + (t === 'train') + '">' + ic('dumbbell') + 'Тренировка</button>' +
      '<button data-act="settype" data-t="rest" aria-pressed="' + (t === 'rest') + '">' + ic('moon') + 'Отдых</button></div>';
  }
  function restCard() {
    return '<section class="card empty">' + ic('moon', 'lg') + '<div><h2>День отдыха</h2><p>Тренировки нет.</p></div><button class="sec" data-act="settype" data-t="train">' + ic('dumbbell') + 'Тренировка</button></section>';
  }
  function planBody() {
    return '<div class="plan">' +
      state.plan.week.map(function (t, i) {
        return '<button class="cell ' + t + '" data-act="planday" data-w="' + i + '" aria-pressed="' + (t === 'train') + '" aria-label="' + WDM[i] + ': ' + (t === 'train' ? 'тренировочный день' : 'день отдыха') + '">' +
          '<span class="w">' + WDM[i] + '</span>' + ic(t === 'train' ? 'dumbbell' : 'moon') + '</button>';
      }).join('') + '</div><p class="fnote">Так выглядят все недели по умолчанию. Нажми на день, чтобы переключить тренировку и отдых.</p>';
  }
  function planFold() { return fold('plan', false, 'calendar', 'Расписание недели', '', planBody()); }
  function weekPer(date) {
    var per = {}, tot = 0;
    weekDates(date).forEach(function (d) {
      var ss = state.sessions[d];
      if (ss) ss.exercises.forEach(function (ex) { if (ex.sets.length) { per[ex.name] = (per[ex.name] || 0) + ex.sets.length; tot += ex.sets.length; } });
    });
    return { per: per, tot: tot };
  }
  function plural(n) { var a = n % 100, b = n % 10; return a > 10 && a < 15 ? 'подходов' : b === 1 ? 'подход' : b > 1 && b < 5 ? 'подхода' : 'подходов'; }
  /* ---------- concept 3.0: greeting, strength index, rings, records, profile ---------- */
  var NAME_KEY = 'trainlog-name';
  function userName() { try { var v = localStorage.getItem(NAME_KEY); return v === null ? 'Ян' : v; } catch (e) { return 'Ян'; } }
  function setUserName(v) { try { localStorage.setItem(NAME_KEY, v); } catch (e) { /* not saved */ } }
  function sgn(n) { return n > 0 ? '+' : n < 0 ? '−' : ''; }
  function heroCard() {
    var nm = userName();
    return '<section class="hero hero-art"><div class="hero-copy"><span class="eyebrow">TRAINLOG / DAILY PERFORMANCE</span><h2>' + (nm ? 'Привет, ' + esc(nm) + '!' : 'Привет!') + '</h2><p>' + dayHint() + '</p><div class="hero-mark"><i></i><span>ТВОЙ ПУТЬ К СИЛЬНОЙ ВЕРСИИ СЕБЯ</span></div></div>' +
      '<img class="athlete-art" src="icons/hero-athlete.png" alt="Иллюстрация атлета" loading="eager"></section>';
  }
  function ring(pct, big, small, size) {
    var c = 2 * Math.PI * 52, p = Math.max(0, Math.min(1, pct || 0));
    return '<div class="ring" style="width:' + size + 'px;height:' + size + 'px"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="rt" cx="60" cy="60" r="52"/>' +
      '<circle class="rp" cx="60" cy="60" r="52" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 60 60)"' + (p > 0 ? '' : ' stroke-opacity="0"') + '/></svg>' +
      '<div class="rc"><b>' + big + '</b><span>' + small + '</span></div></div>';
  }
  function macRow(n, cls, v, g) {
    var pc = g ? Math.min(100, Math.round(v / g * 100)) : 0;
    return '<div class="mr"><div class="mh"><span><i class="dot ' + cls + '"></i>' + n + '</span><b class="num">' + fmtInt(v) + '<em>' + (g ? ' / ' + fmtInt(g) + ' г' : ' г') + '</em></b></div>' +
      '<div class="bar" role="img" aria-label="' + n + ': ' + pc + '% от цели"><span class="' + cls + '" style="width:' + pc + '%"></span></div></div>';
  }
  function spark(vals) {
    var W = 160, H = 64, P = 5, mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mx === mn) { mn -= 1; mx += 1; }
    function X(i) { return P + i / (vals.length - 1) * (W - 2 * P); }
    function Y(v) { return P + (mx - v) / (mx - mn) * (H - 2 * P - 4); }
    var d = vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' '), l = vals.length - 1;
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + ' L' + X(l).toFixed(1) + ' ' + H + ' L' + X(0).toFixed(1) + ' ' + H + ' Z" fill="url(#g-area)"/>' +
      '<path d="' + d + '" fill="none" stroke="#FF7A2E" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  /* index of strength: how much the best estimated max grew since the start of the window, averaged over exercises */
  function strengthInfo() {
    var today = todayStr(), ser = {}, first = today;
    usedNames().forEach(function (n) {
      var q = series(n).filter(function (p) { return p.e1rm > 0; });
      if (q.length >= 2) { ser[n] = q; if (q[0].date < first) first = q[0].date; }
    });
    var t0 = addDays(today, -30); if (t0 < first) t0 = first;
    var span = dayDiff(t0, today);
    if (span < 1) return null;
    function best(n, d) { var m = 0; ser[n].forEach(function (p) { if (p.date <= d && p.e1rm > m) m = p.e1rm; }); return m; }
    var E = Object.keys(ser).filter(function (n) { return best(n, t0) > 0 && ser[n][ser[n].length - 1].date > t0; });
    if (!E.length) return null;
    function idx(d) { var t = 0; E.forEach(function (n) { t += best(n, d) / best(n, t0); }); return t / E.length; }
    var pts = [];
    for (var k = 0; k <= 5; k++) pts.push(idx(addDays(t0, Math.round(span * k / 5))));
    return { pct: idx(today) - 1, pts: pts, days: span, n: E.length };
  }
  function strengthFold() {
    var si = strengthInfo(), t = todayStr(), a = addDays(t, -29), n = 0, sets = 0, vol = 0;
    Object.keys(state.sessions).forEach(function (d) {
      if (d >= a && d <= t) { var c = setCount(state.sessions[d]); if (c > 0) { n++; sets += c; vol += sessionVolume(state.sessions[d]); } }
    });
    if (!si && !n) return '';
    var p = si ? Math.round(si.pct * 100) : 0;
    var body = (si
      ? '<div class="str"><div><b class="big">' + sgn(p) + Math.abs(p) + '%</b><span>к силе за ' + si.days + ' ' + pl(si.days, 'день', 'дня', 'дней') + '</span></div>' + spark(si.pts) + '</div>' +
        '<p class="fnote">Растёт расчётный максимум в ' + si.n + ' ' + pl(si.n, 'упражнении', 'упражнениях', 'упражнениях') + '. Считается по лучшему подходу каждого упражнения.</p>'
      : '<p class="fnote">Чтобы посчитать рост силы, нужны хотя бы два занятия с одним упражнением.</p>') +
      '<div class="tiles"><div class="tile">' + ic('dumbbell') + '<span>Тренировок</span><b>' + n + '</b></div><div class="tile">' + ic('repeat') + '<span>Подходов</span><b>' + sets + '</b></div><div class="tile">' + ic('bars') + '<span>Объём, кг</span><b>' + fmtK(vol) + '</b></div></div>' +
      '<p class="fnote">Три плитки за последние 30 дней.</p>';
    return fold('str', false, 'trend', 'Твой прогресс', si ? sgn(p) + Math.abs(p) + '% к силе' : 'за 30 дней: ' + n + ' трен.', body);
  }
  function records() {
    var best = {};
    Object.keys(state.sessions).forEach(function (d) {
      state.sessions[d].exercises.forEach(function (ex) {
        ex.sets.forEach(function (st) {
          if (!(st.kg > 0)) return;
          var e = e1rm(st.kg, st.reps), b = best[ex.name];
          if (!b || e > b.e) best[ex.name] = { n: ex.name, kg: st.kg, reps: st.reps, e: e, d: d };
        });
      });
    });
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return b.e - a.e; });
  }
  function recList(n) {
    var r = records().slice(0, n);
    if (!r.length) return '<p class="fnote">Рекорды появятся после первых подходов с весом.</p>';
    return '<ul class="recs">' + r.map(function (x) {
      return '<li><span class="rn">' + ic('trophy') + esc(x.n) + '</span><b>' + fmtNum(x.kg) + '<i>кг × ' + x.reps + '</i></b></li>';
    }).join('') + '</ul>';
  }
  var RANGES = [['1m', '1М', 30], ['3m', '3М', 90], ['6m', '6М', 180], ['all', 'Всё', 0]];
  function rangeBar() {
    return '<div class="rng" role="group" aria-label="Период">' + RANGES.map(function (r) {
      return '<button data-act="range" data-r="' + r[0] + '" aria-pressed="' + (ui.range === r[0]) + '">' + r[1] + '</button>';
    }).join('') + '</div>';
  }
  function rangePts(pts) {
    var r = RANGES.filter(function (x) { return x[0] === ui.range; })[0];
    if (!r || !r[2]) return pts;
    var from = addDays(todayStr(), -r[2]);
    return pts.filter(function (p) { return p.date >= from; });
  }
  function hasData() { return typeof dataCard === 'function'; }
  function viewProfile() {
    if (ui.sub) return profileSub();
    var lv = lvInfo(totalXP()), st = streakInfo(), aw = allStats(), nm = userName();
    var earned = AWARDS.filter(function (w) { return w.v(aw) >= w.g; }).length;
    var done = 0; Object.keys(state.sessions).forEach(function (d) { if (setCount(state.sessions[d]) > 0) done++; });
    function mi(sub, icon, title, sum) { return '<button class="mi" data-act="sub" data-s="' + sub + '">' + ic(icon) + '<span>' + title + '</span><span class="s">' + sum + '</span>' + ic('right', 'chev') + '</button>'; }
    var lb = hasData() ? lastBackup() : '';
    var h = '<section class="card prof"><div class="ava" aria-hidden="true">' + esc((nm || 'T').charAt(0).toUpperCase()) + '</div><div class="pi"><h2>' + esc(nm || 'Атлет') + '</h2>' +
      '<p>Уровень ' + lv.l + ' · ' + lv.rank + '</p><div class="bar" role="img" aria-label="До следующего уровня ' + lv.pct + '%"><span style="width:' + lv.pct + '%"></span></div><small>' + lv.into + ' / ' + lv.span + ' XP</small></div></section>' +
      '<div class="ptiles"><div class="ptile">' + ic('trophy') + '<b>' + earned + '</b><span>Наград</span></div><div class="ptile">' + ic('dumbbell') + '<b>' + done + '</b><span>Тренировок</span></div><div class="ptile">' + ic('flame') + '<b>' + st.n + '</b><span>Серия</span></div></div>';
    h += goalsCard();
    var rc = records();
    if (rc.length) h += '<div class="sect"><h2>' + ic('trophy') + 'Личные рекорды</h2></div><section class="card">' + recList(3) + '</section>';
    h += '<section class="card menu">' +
      mi('programs', 'repeat', 'Мои программы', state.programs.length ? 'моих: ' + state.programs.length : '') +
      mi('history', 'clock', 'История тренировок', done ? done + ' шт.' : '') +
      mi('awards', 'trophy', 'Награды', earned + ' из ' + AWARDS.length) +
      mi('cycles', 'repeat', 'Циклы', state.cycle ? (function () { var i = cyInfo(todayStr()); return i && i.wk ? 'неделя ' + i.wk + ' из ' + i.total : i && i.over ? 'закончился' : 'скоро'; })() : state.cycles.length ? 'прошлых: ' + state.cycles.length : '') +
      mi('plan', 'calendar', 'Расписание недели', '') +
      (hasData() ? mi('data', 'download', 'Резервная копия', lb ? 'копия ' + fmtShort(lb) : 'копий нет') : '') +
      mi('settings', 'sliders', 'Настройки', '') +
      mi('about', 'info', 'О приложении', '') + '</section>';
    return h;
  }
  function programsPage() {
    var list = allPrograms();
    return '<section class="card"><div class="fl">' + list.map(function (q) {
      return '<div class="progrow"><button class="progbtn" data-act="startprog" data-id="' + esc(q.id) + '">' + esc(q.n) + (q.own ? ' · моя' : '') +
        '<span>' + q.ex.length + ' упр.: ' + esc(q.ex.slice(0, 3).join(', ')) + (q.ex.length > 3 ? '…' : '') + '</span></button>' +
        (q.own ? '<button class="ib ghost" data-act="progdel" data-id="' + esc(q.id) + '" aria-label="Удалить программу ' + esc(q.n) + '">' + ic('trash') + '</button>' : '') + '</div>';
    }).join('') + '</div><p class="fnote" style="margin-top:12px">Нажми на программу, и упражнения добавятся в выбранный день. Свою программу можно сохранить на вкладке «Сегодня»: собери день и впиши название в блоке «Начать по программе».</p></section>';
  }
  function settingsPage() {
    var g = state.goals, opts = [[45, '45 с'], [60, '60 с'], [90, '90 с'], [120, '2 мин'], [180, '3 мин'], [0, 'выкл']];
    return '<section class="card"><div class="setg"><p class="sub">Имя</p><div class="inline"><div class="f"><input id="name-in" autocomplete="off" maxlength="24" aria-label="Имя" placeholder="Как к тебе обращаться" value="' + esc(userName()) + '"></div>' +
      '<button class="pri" data-act="namesave">Сохранить</button></div></div>' +
      '<div class="setg"><p class="sub">Таймер отдыха между подходами</p><div class="chips">' + opts.map(function (o) {
        return '<button class="chip' + (restSec === o[0] ? ' on' : '') + '" data-act="restset" data-s="' + o[0] + '" aria-pressed="' + (restSec === o[0]) + '">' + o[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="setg"><p class="sub">Сигнал после отдыха</p><div class="chips">' + chipBtn('fxset', 'data-k="v"', 'Вибрация', fxOn('v')) + chipBtn('fxset', 'data-k="s"', 'Звук', fxOn('s')) + '</div><p class="fnote">Браузер может не подавать сигнал, если приложение свёрнуто или экран выключен. Таймер при возвращении сам пересчитает остаток.</p></div>' +
      '<div class="setg"><p class="sub">Ввод подхода</p><div class="chips">' + chipBtn('advset', 'data-v="1"', 'Тип подхода и RIR', advOn()) + chipBtn('advset', 'data-v="0"', 'Только вес и повторы', !advOn()) + '</div><p class="fnote">Расширенный ввод добавляет разминку, дроп-сет, запас повторов (RIR) и отметку дискомфорта. Всё необязательно.</p></div>' +
      '<div class="setg"><p class="sub">Питание</p><p class="fnote">' + ((g.kcal || g.fat || g.carbs || g.protein) ? 'Цели заданы.' : 'Цель по белку считается сама, остальные не заданы.') + '</p>' +
      '<div class="acts"><button class="sec" data-act="goaledit" data-t="food">' + ic('edit') + 'Цели на день</button></div></div></section>';
  }
  function aboutPage() {
    return '<section class="card about"><p><b>T/app 6.0.</b> Личный журнал тренировок: подходы, расчётный максимум, объём, карта мышц, питание и разбор прогресса.</p>' +
      '<p>' + (hasData() ? 'Все записи лежат только на этом телефоне. Время от времени сохраняй копию в разделе «Резервная копия».' : 'Записи хранятся в твоём аккаунте Claude.') + '</p>' +
      '<p>Советы в разборе считаются по твоей истории: пороги стоят в коде и могут подстраиваться.</p></section>';
  }
  function profileSub() {
    var titles = { programs: 'Мои программы', history: 'История тренировок', awards: 'Награды', plan: 'Расписание недели', cycles: 'Циклы', data: 'Резервная копия', settings: 'Настройки', about: 'О приложении' };
    var body = '';
    if (ui.sub === 'programs') body = programsPage();
    else if (ui.sub === 'history') body = historyList();
    else if (ui.sub === 'awards') body = '<section class="card">' + awardsBody() + '</section>';
    else if (ui.sub === 'plan') body = '<section class="card">' + planBody() + '</section>';
    else if (ui.sub === 'cycles') body = cyPage();
    else if (ui.sub === 'data' && hasData()) body = dataCard() + catCard();
    else if (ui.sub === 'settings') body = settingsPage();
    else body = aboutPage();
    return '<div class="subhead"><button class="ib" data-act="sub" data-s="" aria-label="Назад в профиль">' + ic('left') + '</button><h2>' + (titles[ui.sub] || 'О приложении') + '</h2></div>' + body;
  }

  /* ---------- 4.0: циклы ---------- */
  var PH = {
    acc: { t: 'Накопление', rir: 'RIR 2–3', mult: 1, tip: 'Набираем объём: держи технику, вес повышай по двойной прогрессии.' },
    int: { t: 'Интенсификация', rir: 'RIR 0–2', mult: 0.85, tip: 'Подходов чуть меньше, вес выше: рабочие подходы ближе к отказу, разминки не пропускай.' },
    del: { t: 'Разгрузка', rir: 'RIR 3–4', mult: 0.6, tip: 'Лёгкая неделя: веса не выше прошлых, подходов примерно на 40% меньше. Цель этой недели, восстановиться.' },
    test: { t: 'Тест', rir: 'RIR 0–1', mult: 0.5, tip: 'Проверь результаты: один-два тяжёлых подхода на основных упражнениях, остальное по минимуму.' }
  };
  var CY_PRESETS = [
    { id: 'p4', t: '4 недели', d: '3 накопление + разгрузка', ph: [['acc', 3], ['del', 1]] },
    { id: 'p6', t: '6 недель', d: '4 накопление + интенсификация + разгрузка', ph: [['acc', 4], ['int', 1], ['del', 1]] },
    { id: 'p8', t: '8 недель', d: '5 накопление + 2 интенсификация + разгрузка', ph: [['acc', 5], ['int', 2], ['del', 1]] },
    { id: 'p8t', t: '8 недель с тестом', d: '4 + 2 + разгрузка + тест', ph: [['acc', 4], ['int', 2], ['del', 1], ['test', 1]] }
  ];
  function cleanCycle(o) {
    if (!o || typeof o !== 'object' || !DATE_RE.test(o.start || '') || !Array.isArray(o.ph)) return null;
    var ph = [], tot = 0;
    o.ph.forEach(function (x) { if (Array.isArray(x) && PH[x[0]] && isFinite(x[1]) && +x[1] >= 1 && +x[1] <= 8 && tot + +x[1] <= 24) { ph.push([x[0], Math.round(+x[1])]); tot += Math.round(+x[1]); } });
    if (!ph.length) return null;
    return { n: String(o.n || '').slice(0, 40), start: weekStart(o.start), ph: ph };
  }
  function cleanCycles(a) {
    var out = [];
    (Array.isArray(a) ? a : []).slice(-12).forEach(function (o) {
      var c = cleanCycle(o); if (!c || !o.sum || typeof o.sum !== 'object' || !DATE_RE.test(o.end || '')) return;
      function nn(x, hi) { return isFinite(x) && +x >= 0 && +x <= hi ? Math.round(+x * 10) / 10 : 0; }
      c.end = o.end; c.sum = { weeks: nn(o.sum.weeks, 30), sets: nn(o.sum.sets, 99999), vol: nn(o.sum.vol, 99999999), sess: nn(o.sum.sess, 999), rir: o.sum.rir === null || o.sum.rir === undefined ? null : nn(o.sum.rir, 5), cc: nn(o.sum.cc, 999) };
      out.push(c);
    });
    return out;
  }
  function cyWeeks(c) { var out = []; c.ph.forEach(function (x) { for (var i = 0; i < x[1]; i++) out.push(x[0]); }); return out; }
  function cyInfo(date) {
    var c = state.cycle; if (!c) return null;
    var wk = Math.round((pd(weekStart(date)) - pd(c.start)) / 604800000), ws = cyWeeks(c);
    if (wk < 0) return { pre: true, c: c, until: c.start };
    if (wk >= ws.length) return { over: true, c: c, total: ws.length };
    var k = ws[wk];
    var a = wk, b = wk; while (a > 0 && ws[a - 1] === k) a--; while (b < ws.length - 1 && ws[b + 1] === k) b++;
    return { c: c, wk: wk + 1, total: ws.length, k: k, p: PH[k], inPh: wk - a + 1, phW: b - a + 1 };
  }
  function weekSets(date) { var n = 0; weekDates(date).forEach(function (d) { n += setCount(state.sessions[d]); }); return n; }
  function cyBase(c) {
    var vals = [], b = pd(c.start);
    for (var i = 1; i <= 3; i++) {
      var d0 = dstr(new Date(b.getFullYear(), b.getMonth(), b.getDate() - 7 * i)), n = weekSets(d0);
      if (n > 0) vals.push(n);
    }
    return vals.length ? vals.reduce(function (a, v) { return a + v; }, 0) / vals.length : null;
  }
  function phaseAdjust(t, name, date) {
    if (!t) return t;
    var inf = cyInfo(date); if (!inf || !inf.k) return t;
    var r = {}; Object.keys(t).forEach(function (k) { r[k] = t[k]; });
    if (inf.k === 'del') {
      var pv = lastBefore(name, date), top = 0;
      if (pv) wsOr(pv.sets).forEach(function (st) { top = Math.max(top, st.kg); });
      if (top > 0 && r.kg > top) r.kg = top;
      r.sets = Math.max(1, Math.ceil((t.sets || 3) * 0.6));
      r.why = 'Разгрузка: вес не выше прошлого, ' + r.sets + ' подх., запас RIR 3–4';
    } else if (inf.k === 'int') r.why = t.why + '. Интенсификация: ближе к отказу, RIR 0–2';
    return r;
  }
  function cyCard() {
    var inf = cyInfo(ui.date);
    if (!inf) return '';
    if (inf.pre) return '<section class="card cyc"><b>Цикл скоро начнётся</b><p class="fnote">Старт ' + fmtShort(inf.until) + '.</p></section>';
    if (inf.over) return '<section class="card cyc care"><b>Цикл закончился</b><p class="fnote">Все ' + inf.total + ' недель позади. Подведи итог и начни следующий.</p><div class="acts"><button class="pri" data-act="sub" data-s="cycles" data-t="profile">Подвести итог</button></div></section>';
    var base = cyBase(inf.c), tgt = base ? Math.max(1, Math.round(base * inf.p.mult)) : null, did = weekSets(ui.date);
    return '<section class="card cyc"><div class="cihd"><b>' + inf.p.t + ', неделя ' + inf.wk + ' из ' + inf.total + '</b><span class="cipct">' + inf.p.rir + '</span></div>' +
      (tgt ? '<div class="meter"><span style="width:' + Math.min(100, Math.round(did / tgt * 100)) + '%"></span></div><p class="fnote">Подходов на неделе: ' + did + ' из ≈' + tgt + ' (база ' + fmtNum(Math.round(base)) + ' в неделю до цикла).</p>' : '<p class="fnote">Подходов на неделе: ' + did + '. Базы до цикла нет, ориентируйся на самочувствие.</p>') +
      '<p class="fnote">' + inf.p.tip + '</p></section>';
  }
  function cySum(c, end) {
    var sets = 0, vol = 0, sess = 0, all = [], cc = 0, d = pd(c.start), e = pd(end);
    for (; d <= e; d.setDate(d.getDate() + 1)) {
      var key = dstr(d), s_ = state.sessions[key];
      if (s_ && setCount(s_) > 0) { sess++; sets += setCount(s_); vol += sessionVolume(s_); s_.exercises.forEach(function (ex) { ex.sets.forEach(function (st) { all.push(st); }); }); }
      var ci_ = ciStatus(state.checkins[key]); if (ci_ && ci_.k !== 'ok') cc++;
    }
    var ar = avgRir(all);
    return { weeks: Math.max(1, Math.round((pd(end) - pd(c.start)) / 604800000 + 0.01)), sets: sets, vol: Math.round(vol), sess: sess, rir: ar === null ? null : Math.round(ar * 10) / 10, cc: cc };
  }
  function cyPage() {
    var c = state.cycle, h = '';
    if (c) {
      var ws = cyWeeks(c), inf = cyInfo(todayStr()), curW = inf && inf.wk ? inf.wk - 1 : -1;
      h += '<section class="card"><h3 class="sub">' + esc(c.n || 'Текущий цикл') + '</h3><div class="cytl" role="img" aria-label="Недели цикла">' + ws.map(function (k, i) { return '<span class="cw ' + k + (i === curW ? ' now' : '') + '" title="' + PH[k].t + '">' + (i + 1) + '</span>'; }).join('') + '</div>' +
        '<p class="fnote">' + Object.keys(PH).filter(function (k) { return ws.indexOf(k) >= 0; }).map(function (k) { return '<span class="cwl ' + k + '"></span>' + PH[k].t; }).join(' · ') + '. Старт ' + fmtShort(c.start) + '.</p>' +
        (inf && inf.k ? '<p class="fnote"><b>Сейчас:</b> ' + inf.p.t + ', неделя ' + inf.wk + ' из ' + inf.total + '. ' + inf.p.tip + '</p>' : '') +
        '<div class="acts"><button class="pri" data-act="cycleend">Завершить и подвести итог</button>' + (ui.cyAsk === 'cancel' ? '<button class="sec" data-act="cyclecancel">Точно отменить</button>' : '<button class="linkbtn" data-act="cyask" data-v="cancel">Отменить цикл</button>') + '</div></section>';
    } else {
      h += '<section class="card"><h3 class="sub">Новый цикл</h3><p class="fnote">Цикл задаёт фазы по неделям: накопление, интенсификация, разгрузка. Приложение подсказывает цель недели по объёму и в разгрузку само уменьшает цели в упражнениях. План не ломается: всё можно игнорировать.</p><div class="fl">' +
        CY_PRESETS.map(function (q) { return '<button class="progbtn' + (ui.cyPre === q.id ? ' sel' : '') + '" data-act="cypre" data-id="' + q.id + '" aria-pressed="' + (ui.cyPre === q.id) + '">' + q.t + '<span>' + q.d + '</span></button>'; }).join('') + '</div>' +
        '<div class="chips" style="margin-top:10px">' + chipBtn('cynext', 'data-v="0"', 'С этой недели', !ui.cyNext) + chipBtn('cynext', 'data-v="1"', 'Со следующей', ui.cyNext) + '</div>' +
        '<div class="inline" style="margin-top:10px"><div class="f"><input id="cy-name" maxlength="40" autocomplete="off" aria-label="Название цикла" placeholder="Название (необязательно)"></div><button class="pri" data-act="cyclestart">Начать цикл</button></div></section>';
    }
    if (state.cycles.length) {
      h += '<section class="card"><h3 class="sub">Прошлые циклы</h3>' + state.cycles.slice().reverse().map(function (q, i, arr) {
        var pr = arr[i + 1], sm = q.sum, wsw = sm.weeks || 1, d1 = '';
        if (pr) { var pw = pr.sum.weeks || 1, dv = Math.round(sm.vol / wsw - pr.sum.vol / pw), ds = Math.round((sm.sets / wsw - pr.sum.sets / pw) * 10) / 10; d1 = ' · к предыдущему: ' + (ds > 0 ? '+' : '') + fmtNum(ds) + ' подх./нед, ' + (dv > 0 ? '+' : '') + fmtInt(dv) + ' кг/нед'; }
        return '<div class="cyh"><b>' + esc(q.n || 'Цикл') + '</b><span>' + fmtShort(q.start) + ' – ' + fmtShort(q.end) + ', ' + sm.weeks + ' нед.</span><span>тренировок ' + sm.sess + ' · подходов ' + sm.sets + ' (' + fmtNum(Math.round(sm.sets / wsw * 10) / 10) + '/нед) · объём ' + fmtInt(sm.vol) + ' кг' + (sm.rir !== null ? ' · RIR ≈ ' + fmtNum(sm.rir) : '') + (sm.cc ? ' · тревожных отметок: ' + sm.cc : '') + d1 + '</span></div>';
      }).join('') + '<p class="fnote">Сравнение считает средние за неделю, поэтому циклы разной длины можно сопоставлять.</p></section>';
    }
    return h;
  }
  /* ---------- 3.4: суперсеты, заметки, итог, рекомендации, разгрузка ---------- */
  function undoSnap(label) {
    var s0 = state.sessions[ui.date];
    ui.undo = { date: ui.date, label: label, json: s0 ? JSON.stringify(s0) : null, drafts: JSON.stringify(ui.drafts) };
  }
  function undoBar() {
    return ui.undo && ui.undo.date === ui.date ? '<button class="sec wide undob" data-act="undo">Отменить: ' + esc(ui.undo.label) + '</button>' : '';
  }
  function ssPending(ex) {
    var s = cur(); if (!ex.ss || !s) return false;
    return s.exercises.some(function (o) { return o !== ex && o.ss === ex.ss && o.sets.length < ex.sets.length; });
  }
  function lastNote(name, date) {
    var ds = Object.keys(state.sessions).filter(function (d) { return d < date; }).sort().reverse();
    for (var k = 0; k < ds.length; k++) {
      var e = state.sessions[ds[k]].exercises.filter(function (x) { return x.name === name && x.note; })[0];
      if (e) return { date: ds[k], note: e.note };
    }
    return null;
  }
  function exExtras(ex, i) {
    var s = cur(), h = '<div class="exx">';
    if (s && s.exercises.length > 1) {
      var nxt = s.exercises[i + 1];
      h += ex.ss ? '<button class="linkbtn" data-act="sslink" data-i="' + i + '">Суперсет ' + ex.ss + ': убрать</button>' : (nxt ? '<button class="linkbtn" data-act="sslink" data-i="' + i + '">Суперсет со следующим</button>' : '');
    }
    h += '<button class="linkbtn" data-act="note" data-n="' + esc(ex.name) + '">' + (ex.note ? 'Заметка' : 'Добавить заметку') + (ui.noteOpen === ex.name ? ' ▴' : ' ▾') + '</button></div>';
    if (ui.noteOpen === ex.name) h += '<textarea class="note" data-note="' + i + '" maxlength="200" rows="2" placeholder="Например: болело плечо, хват уже, пауза внизу">' + esc(ex.note || '') + '</textarea>';
    else if (ex.note) h += '<p class="fnote">Заметка: ' + esc(ex.note) + '</p>';
    return h;
  }
  function recBar(ex, i, t, hit) {
    if (hit) return '';
    if (ex.rec === 'd') return '<button class="linkbtn" data-act="recback" data-i="' + i + '">Показать цель снова</button>';
    return '<div class="acts recb">' + (ex.rec === 'a' ? '<span class="fnote">Цель принята</span>' : '<button class="sec" data-act="recok" data-i="' + i + '">Взять цель</button>') + '<button class="linkbtn" data-act="recno" data-i="' + i + '">Не сейчас</button></div>';
  }
  function planFact(s) {
    var rows = [];
    s.exercises.forEach(function (ex) {
      if (!ex.sets.length) return;
      var t = phaseAdjust(targetBase(ex.name, ui.date), ex.name, ui.date), w = wsOr(ex.sets), fact = w.map(function (st) { return (st.kg > 0 ? fmtNum(st.kg) + '×' : '') + st.reps; }).join(' / ');
      if (!t) { rows.push('<li><b>' + esc(ex.name) + '</b><span>первый раз: ' + fact + '</span></li>'); return; }
      var need = (state.exset[ex.name] && state.exset[ex.name].bo) ? 1 : Math.max(1, Math.min(t.sets || 1, 2));
      var ok = w.filter(function (st) { return st.kg >= t.kg - 0.01 && st.reps >= t.reps; }).length >= need;
      rows.push('<li class="' + (ok ? 'ok' : 'no') + '"><b>' + (ok ? '✓ ' : '· ') + esc(ex.name) + '</b><span>план ' + (t.kg > 0 ? fmtNum(t.kg) + '×' : '') + t.reps + ', факт ' + fact + '</span></li>');
    });
    return rows.length ? '<ul class="pf">' + rows.join('') + '</ul>' : '';
  }
  function deloadHint() {
    var wk = weeklyVolume(5), prior = [wk[0].sets, wk[1].sets, wk[2].sets], avg = (prior[0] + prior[1] + prior[2]) / 3, last = wk[3].sets;
    var sig = 0, t = todayStr(), i;
    for (i = 0; i < 14; i++) { var c = ciStatus(state.checkins[addDays(t, -i)]); if (c && c.k !== 'ok') sig++; }
    var rising = avg > 0 && last >= 12 && last >= avg * 1.25;
    if (!((rising && sig >= 1) || sig >= 3)) return '';
    var why = [];
    if (rising) why.push('на прошлой неделе ' + last + ' подходов при среднем ' + fmtNum(Math.round(avg)) + ' за три недели до неё');
    if (sig) why.push('за 14 дней осторожных или тревожных отметок самочувствия: ' + sig);
    return '<section class="card ci care"><div class="cihd"><b>Можно сделать лёгкую неделю</b><button class="linkbtn" data-act="dlhide">Скрыть</button></div><p class="fnote">Основание: ' + why.join('; ') + '. Вариант: подходов на 30–40% меньше и запас RIR 3–4. Это предложение, решаешь ты.</p></section>';
  }
  /* ---------- check-in самочувствия ---------- */
  function ciStatus(c) {
    if (!c) return null;
    var why = [];
    if (c.pn) return { k: 'check', t: 'Проверить самочувствие', why: ['Отмечена боль или необычный симптом'], tip: 'Не повышай нагрузку. Остановись на движении, которое болит, а если не проходит, обратись к специалисту. Это не диагноз.' };
    if (c.sl !== null && c.sl <= 5) why.push('сон ' + fmtNum(c.sl) + ' ч');
    if (c.en !== null && c.en <= 2) why.push('низкая энергия ' + c.en + '/5');
    if (c.so !== null && c.so >= 4) why.push('сильная болезненность ' + c.so + '/5');
    if (c.st !== null && c.st >= 5) why.push('сильный стресс');
    if (why.length) return { k: 'care', t: 'Осторожный режим', why: why, tip: 'Оставь запас 2–3 повтора и не гонись за рекордами. План менять необязательно, решаешь ты.' };
    return { k: 'ok', t: 'Обычный режим', why: ['самочувствие в норме'], tip: 'Работай по плану.' };
  }
  function ciCard() {
    if (ui.ci) {
      var q = ui.ci;
      function row(f, label, vals, fmt) {
        return '<div class="cirow"><span class="lbl">' + label + '</span><div class="chiprow">' + vals.map(function (v) { return chipBtn('ciset', 'data-f="' + f + '" data-v="' + v + '"', fmt ? fmt(v) : v, q[f] === v); }).join('') + '</div></div>';
      }
      return '<section class="card ci"><h3 class="sub">Самочувствие перед тренировкой</h3>' +
        row('sl', 'Сон, ч', [4, 5, 6, 7, 8, 9], function (v) { return v === 9 ? '9+' : v === 4 ? '≤4' : v; }) +
        row('en', 'Энергия', [1, 2, 3, 4, 5]) + row('so', 'Болезненность мышц', [0, 1, 2, 3, 4, 5]) + row('st', 'Стресс', [1, 2, 3, 4, 5]) +
        '<div class="cirow"><span class="lbl">Боль или необычный симптом</span><div class="chiprow">' + chipBtn('ciset', 'data-f="pn" data-v="1"', 'Есть', q.pn === 1) + chipBtn('ciset', 'data-f="pn" data-v="0"', 'Нет', q.pn === 0) + '</div></div>' +
        '<p class="fnote">Всё необязательно. Одна отметка не меняет план: это только подсказка.</p>' +
        '<div class="acts"><button class="pri" data-act="cisave">Сохранить</button><button class="sec" data-act="cicancel">Отмена</button></div></section>';
    }
    var c = state.checkins[ui.date], st = ciStatus(c);
    if (!st) return '<button class="sec wide cibtn" data-act="cistart">' + ic('trend') + 'Самочувствие: 10 секунд</button>';
    return '<section class="card ci ' + st.k + '"><div class="cihd"><b>' + st.t + '</b><button class="linkbtn" data-act="cistart">изменить</button></div><p class="fnote">' + st.why.join(', ') + '. ' + st.tip + '</p></section>';
  }
  function viewToday() {
    var s = cur(), exs = s ? s.exercises : [];
    var d = pd(ui.date), isToday = ui.date === todayStr(), rest = dayType(ui.date) === 'rest', rest0 = rest;
    var h = pendCard() + dayStrip() + heroCard() + homeStats() + strengthFold() + '<section class="card day">' +
      weekStrip() + dayLine(s) + '<div class="links">' + typeLink() + (rest0 ? '' : '<button class="linkbtn" data-act="restcycle">Таймер отдыха: ' + restLabel() + '</button>') + '</div></section>';

    h += undoBar() + cyCard();
    if (!rest) h += ciCard() + (ui.dlHide ? '' : deloadHint());
    if (rest) h += restCard();
    else if (!exs.length) {
      h += '<section class="card empty">' + ic('dumbbell', 'lg') + '<div><h2>Здесь пока пусто</h2><p>Выбери упражнение ниже и записывай подходы: вес и повторы. Прошлый результат подставится сам.</p></div></section>';
    }
    (rest ? [] : exs).forEach(function (ex, i) {
      var prev = lastBefore(ex.name, ui.date), dr = draftFor(ex.name, ui.date), wn = weekPer(ui.date).per[ex.name] || 0;
      h += '<article class="card ex"><header><h2>' + esc(ex.name) + (ex.ss ? ' <small class="ssb">' + ex.ss + '</small>' : '') + '</h2><span class="wk">' + wn + ' за нед.</span><button class="ib ghost" data-act="delex" data-i="' + i + '" aria-label="Убрать упражнение ' + esc(ex.name) + '">' + ic('trash') + '</button></header>' +
        '<p class="purp">' + mmText(musclesFor(ex.name)) + ' <button class="linkbtn" data-act="mmedit" data-n="' + esc(ex.name) + '">изменить</button>' + (ex.sets.length || (ex.warm && ex.warm.length) ? '' : ' · <button class="linkbtn" data-act="swapex" data-i="' + i + '">заменить</button>') + '</p>' + (ex.var ? '<p class="fnote">Вместо: ' + esc(ex.var) + '</p>' : '') + swapPanel(ex, i) +
        (prev ? '<p class="prev">Прошлый раз, ' + fmtShort(prev.date) + ': ' + fmtSets(prev.sets) + rirTxt(prev.sets) + '</p>' : '') + (function () { var ln = lastNote(ex.name, ui.date); return ln ? '<p class="fnote">Заметка с ' + fmtShort(ln.date) + ': ' + esc(ln.note) + '</p>' : ''; })() +
        ((ex.sets.length || (ex.warm && ex.warm.length)) ? '<ol class="sets">' + warmRows(ex, i) + ex.sets.map(function (st, j) {
          return '<li><span class="n">' + (j + 1) + '</span><span class="v">' + fmtNum(st.kg) + '<i>кг ×</i>' + st.reps + setTags(st) + '</span>' +
            '<button class="ib ghost" data-act="delset" data-i="' + i + '" data-j="' + j + '" aria-label="Удалить подход ' + (j + 1) + '">' + ic('trash') + '</button></li>';
        }).join('') + '</ol>' : '') + goalLine(ex, i) + exCfg(ex) + tipFor(ex.name) + progBadge(ex) +
        '<div class="entry">' + stepper('kg', i, dr.kg, 'Вес, кг', 2.5) + stepper('rp', i, dr.reps, 'Повторы', 1) + '</div>' + setMeta(ex) +
        exExtras(ex, i) + '<button class="pri wide" data-act="addset" data-i="' + i + '">' + ic('plus') + 'Записать подход</button></article>';
    });
    if (!rest) h += progFold(exs) + addCard(exs);
    if (s && (s.rpe || s.dur)) h += '<p class="fnote">' + [s.rpe ? 'Оценка тренировки: ' + s.rpe + '/10' : '', s.dur ? 'Длительность: ' + s.dur + ' мин' : '', s.note ? esc(s.note) : ''].filter(Boolean).join(' · ') + '</p>';
    if (setCount(s) > 0) h += '<button class="pri wide" data-act="finish">' + ic('trophy') + 'Завершить тренировку</button>';
    return h;
  }

  function volSection() {
    var wk = weeklyVolume(8);
    var items = wk.map(function (w) { var d = pd(w.start); return { v: w.vol, l: pad(d.getDate()) + '.' + pad(d.getMonth() + 1) }; });
    var any = wk.some(function (w) { return w.vol > 0; });
    var pv4 = wk.slice(3, 7), avgS = pv4.reduce(function (a, w) { return a + w.sets; }, 0) / 4, avgV = pv4.reduce(function (a, w) { return a + w.vol; }, 0) / 4;
    function dlt(c, a) { if (!a) return 'сравнивать не с чем'; var d = c - a, pc = Math.round(d / a * 100); return (d >= 0 ? '+' : '') + fmtInt(d) + ' (' + (pc >= 0 ? '+' : '') + pc + '%)'; }
    var trend = '<p class="fnote">Нагрузка этой недели против среднего за 4 предыдущие: подходов ' + wk[7].sets + ' против ' + fmtNum(Math.round(avgS * 10) / 10) + ', разница ' + dlt(wk[7].sets, avgS) + '; объём ' + fmtInt(wk[7].vol) + ' против ' + fmtInt(avgV) + ' кг, разница ' + dlt(wk[7].vol, avgV) + '. Неделя ещё идёт, поэтому цифры могут вырасти.</p>';
    return trend + '<h3 class="sub">Объём, кг: ' + fmtInt(wk[7].vol) + ' на этой неделе, ' + fmtInt(wk[6].vol) + ' на прошлой</h3>' +
      (any ? '<div class="chartbox">' + barChart(items, 'Объём тренировок по неделям, кг') + '</div>' : '<p class="fnote">Запиши подходы с весом, и здесь появятся недели.</p>');
  }
  function setsSection() {
    var wk = weeklyVolume(8), per = weekPer(todayStr()).per;
    var names = Object.keys(per).sort(function (a, b) { return per[b] - per[a] || (a < b ? -1 : 1); });
    var mx = names.length ? per[names[0]] : 1;
    var items = wk.map(function (w) { var d = pd(w.start); return { v: w.sets, l: pad(d.getDate()) + '.' + pad(d.getMonth() + 1) }; });
    var any = wk.some(function (w) { return w.sets > 0; });
    return '<h3 class="sub">Подходы: ' + wk[7].sets + ' на этой неделе, ' + wk[6].sets + ' на прошлой</h3>' +
      (names.length ? '<div>' + names.map(function (n) {
        return '<div class="setrow"><span>' + esc(n) + '</span><b>' + per[n] + '</b><div class="meter"><span style="width:' + Math.round(per[n] / mx * 100) + '%"></span></div></div>';
      }).join('') + '</div>' : '') +
      (any ? '<div class="chartbox">' + barChart(items, 'Подходов по неделям') + '</div>' : '<p class="fnote">Запиши подходы, и здесь появится счёт по неделям.</p>');
  }
  function nutDates(range) {
    var t = todayStr(), out = [];
    for (var i = 0; i < range; i++) { var d = addDays(t, -i); if ((state.cal[d] || []).length) out.push(d); }
    return out;
  }
  function rangeChips() {
    return '<div class="chips">' + [7, 14, 30].map(function (r) {
      return '<button class="chip' + (ui.nutRange === r ? ' on' : '') + '" data-act="nutrange" data-r="' + r + '" aria-pressed="' + (ui.nutRange === r) + '">' + r + ' дн.</button>';
    }).join('') + '</div>';
  }
  function nutAvgK() {
    var ds = nutDates(ui.nutRange);
    return ds.length ? ds.reduce(function (a, d) { return a + dayKcal(d); }, 0) / ds.length : 0;
  }
  function nutHistory() {
    var ds = nutDates(ui.nutRange), n = ds.length, goal = proteinGoal();
    function avg(fn) { return n ? ds.reduce(function (a, d) { return a + fn(d); }, 0) / n : 0; }
    var hit = ds.filter(function (d) { return dayProtein(d) >= goal; }).length;
    var h = rangeChips();
    if (!n) return h + '<p class="fnote">За этот период записей нет. Добавь еду, и здесь появится история по дням.</p>';
    h += '<div class="tiles"><div class="tile">' + ic('repeat') + '<span>Ккал в день</span><b>' + fmtInt(avg(dayKcal)) + '</b></div>' +
      '<div class="tile">' + face(protLevel(avg(dayProtein), goal)) + '<span>Белок в день</span><b>' + fmtInt(avg(dayProtein)) + ' г</b></div>' +
      '<div class="tile">' + ic('calendar') + '<span>Белок в цель</span><b>' + hit + ' из ' + n + '</b></div></div>' +
      '<p class="fnote">Среднее по дням с записями: Ж ' + fmtInt(avg(dayFat)) + ' г · У ' + fmtInt(avg(dayCarbs)) + ' г. Нажми на день, чтобы открыть его.</p>' +
      '<p class="legend"><i class="sp"></i>Белки <i class="sf"></i>Жиры <i class="sc"></i>Углеводы <small>доля калорий</small></p>';
    h += '<div class="nlist">' + ds.map(function (d) {
      var k = dayKcal(d), p = dayProtein(d), fa = dayFat(d), cb = dayCarbs(d), kc = p * 4 + fa * 9 + cb * 4, dt = pd(d);
      function w(x) { return kc ? (x / kc * 100).toFixed(1) : 0; }
      return '<button class="nrow" data-act="nutopen" data-d="' + d + '"><span class="nd">' + WD[dt.getDay()] + ', ' + fmtShort(d) + '</span><span class="nk num">' + fmtInt(k) + '<i> ккал</i></span>' +
        '<span class="nm">Б ' + fmtInt(p) + ' · Ж ' + fmtInt(fa) + ' · У ' + fmtInt(cb) + ' г' + (p >= goal ? ' · белок в цель' : '') + '</span>' +
        (kc ? '<span class="split"><i class="sp" style="width:' + w(p * 4) + '%"></i><i class="sf" style="width:' + w(fa * 9) + '%"></i><i class="sc" style="width:' + w(cb * 4) + '%"></i></span>' : '') + '</button>';
    }).join('') + '</div>';
    return h;
  }
  function kcalSection() {
    var M = ui.nutMetric, fn = { k: dayKcal, p: dayProtein, f: dayFat, c: dayCarbs }[M] || dayKcal;
    var names = { k: 'Калории по дням, ккал', p: 'Белок по дням, г', f: 'Жиры по дням, г', c: 'Углеводы по дням, г' };
    var goals = { k: state.goals.kcal, p: proteinGoal(), f: state.goals.fat, c: state.goals.carbs };
    var t = todayStr(), pts = [];
    for (var i = ui.nutRange - 1; i >= 0; i--) {
      var d = addDays(t, -i), v = fn(d);
      if (v > 0) pts.push({ t: pd(d).getTime(), date: d, v: v });
    }
    var chips = '<div class="chips">' + [['k', 'Ккал'], ['p', 'Белок'], ['f', 'Жиры'], ['c', 'Углеводы']].map(function (m) {
      return '<button class="chip' + (M === m[0] ? ' on' : '') + '" data-act="nutmetric" data-m="' + m[0] + '" aria-pressed="' + (M === m[0]) + '">' + m[1] + '</button>';
    }).join('') + '</div>';
    return rangeChips() + chips + '<div class="chartbox">' +
      (pts.length ? '<p class="note" style="margin-top:0">' + names[M] + (goals[M] ? '. Цель: ' + fmtInt(goals[M]) + (M === 'k' ? ' ккал' : ' г') : '') + '</p>' + lineChart(pts, names[M])
        : '<p class="note" style="margin-top:0">За этот период нет записей.</p>') + '</div>';
  }
  function viewFood() {
    var d = pd(ui.date), isToday = ui.date === todayStr(), ak = nutAvgK();
    return dayStrip() + foodQuick() + kcalCard() + fold('nuth', true, 'clock', 'История питания', ak ? 'ср. ' + fmtInt(ak) : '', nutHistory()) +
      fold('nutp', false, 'trend', 'Графики', '', kcalSection());
  }

  /* ---------- v6.0: new look ---------- */
  function segPM() {
    return '<div class="seg pillseg" role="group" aria-label="Раздел">' + [['progress', 'Динамика'], ['map', 'Мышцы']].map(function (t) {
      return '<button data-act="tab" data-t="' + t[0] + '" aria-pressed="' + (ui.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';
  }
  function qaHtml() {
    var it = [['train', 'dumbbell', 'Тренировка'], ['ex', 'repeat', 'Упражнение'], ['body', 'scale', 'Замер тела'], ['food', 'apple', 'Продукт'], ['more', 'list', 'Ещё']];
    return '<button class="qabg" data-act="qaclose" aria-label="Закрыть"></button><div class="qapanel" role="menu">' + it.map(function (x) {
      return '<button role="menuitem" data-act="qago" data-v="' + x[0] + '">' + ic(x[1]) + '<span>' + x[2] + '</span></button>';
    }).join('') + '</div>';
  }
  function qaGo(v) {
    ui.qa = false;
    if (v === 'train' || v === 'ex') { ui.tab = 'today'; ui.sub = ''; ui.date = todayStr(); if (v === 'ex') ui.fold.add = true; render(); window.scrollTo(0, 0); if (v === 'ex') { var ac = document.querySelector('.addcard'); if (ac) { ac.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } }
    else if (v === 'body') { ui.tab = 'progress'; ui.fold.bw = true; render(); var bk = document.getElementById('bw-kg'); if (bk) { bk.scrollIntoView({ block: 'center' }); try { bk.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
    else if (v === 'food') { ui.tab = 'food'; ui.date = todayStr(); ui.foodOpen = true; render(); window.scrollTo(0, 0); }
    else { ui.tab = 'profile'; ui.sub = ''; render(); window.scrollTo(0, 0); }
  }
  function kfmt(v) { return v >= 1000 ? (Math.round(v / 100) / 10).toString().replace('.', ',') + 'k' : fmtInt(v); }
  function homeStats() {
    var si = strengthInfo(), L = mmLoad(), lv = {}, s = state.sessions[ui.date], k = dayKcal(ui.date), p = dayProtein(ui.date);
    MM_IDS.forEach(function (id) { lv[id] = mmLevel(L.week[id]); });
    var fig = mmFigure('front', lv, null).replace(/ data-act="mmsel" data-m="[a-z_]+"/g, '');
    var pc = si ? Math.round(si.pct * 100) : null;
    var big = pc === null ? '<b class="big">—</b>' : '<b class="big">' + sgn(pc) + Math.abs(pc) + '%</b>';
    var cap = si ? 'к силовым показателям за ' + si.days + ' ' + pl(si.days, 'день', 'дня', 'дней') : 'Нужно два занятия с одним упражнением, чтобы посчитать рост силы';
    var vol = weeklyVolume(1)[0].vol, dur = s && s.dur ? s.dur : 0, sets = setCount(s);
    return '<section class="statcard"><div class="sc-t">' + big + '<span>' + cap + '</span></div><div class="sc-f" aria-hidden="true">' + fig + '</div></section>' +
      '<div class="stiles"><div class="stile">' + ic('fork') + '<b class="num">' + fmtInt(k) + '</b><span>ккал · Б ' + fmtInt(Math.round(p)) + ' г</span></div>' +
      '<div class="stile">' + ic('clock') + '<b class="num">' + (dur ? Math.floor(dur / 60) + ':' + pad(dur % 60) : sets || '—') + '</b><span>' + (dur ? 'длительность' : sets ? plural2(sets, 'подход', 'подхода', 'подходов') : 'тренировка') + '</span></div>' +
      '<div class="stile">' + ic('bars') + '<b class="num">' + (vol ? kfmt(vol) : '—') + '</b><span>объём недели, кг</span></div></div>';
  }
  function plural2(n, a, b, c) { return pl(n, a, b, c); }
  function foodQuick() {
    return '<div class="qrow">' +
      '<button data-act="foodscanq">' + ic('scan') + '<span>Штрих-код</span></button>' +
      '<button data-act="lblopen">' + ic('apple') + '<span>Фото этикетки</span></button>' +
      '<button data-act="foodnewq">' + ic('plus') + '<span>Продукт</span></button></div>';
  }
  function goalsCard() {
    var ds = weekDates(todayStr()), plan = 0, done = 0, gk = state.goals.kcal;
    ds.forEach(function (d) { var dn = setCount(state.sessions[d]) > 0; if (dn) done++; if (dn || dayType(d) === 'train') plan++; });
    var k = dayKcal(todayStr());
    function row(t, sub, pct) { return '<div class="grow"><div><b>' + t + '</b><span>' + sub + '</span></div><div class="bar" role="img" aria-label="' + t + ': ' + Math.round(pct * 100) + '%"><span style="width:' + Math.round(Math.min(1, pct) * 100) + '%"></span></div></div>'; }
    return '<section class="card goalc"><div class="sect"><h2>Мои цели</h2></div>' +
      row('Тренировки на неделе', done + ' из ' + (plan || '—'), plan ? done / plan : 0) +
      (gk ? row('Калории сегодня', fmtInt(k) + ' из ' + fmtInt(gk) + ' ккал', k / gk) : '<p class="fnote">Цель по питанию не задана. Её можно указать на вкладке «Питание».</p>') + '</section>';
  }
  function mmExList(id) {
    var days = mmPeriod(), t = todayStr(), per = {}, i;
    for (i = 0; i < days; i++) {
      var ss = state.sessions[addDays(t, -i)]; if (!ss) continue;
      ss.exercises.forEach(function (ex) {
        if (!ex.sets.length) return; var m = musclesFor(ex.name), w = m.p.indexOf(id) >= 0 ? 1 : m.s.indexOf(id) >= 0 ? 0.5 : 0;
        if (w) per[ex.name] = (per[ex.name] || 0) + ex.sets.length * w;
      });
    }
    var names = Object.keys(per).sort(function (a, b) { return per[b] - per[a]; }).slice(0, 6);
    if (!names.length) return '';
    var mx = per[names[0]];
    return '<h3 class="sub">Упражнения на эту мышцу</h3><div class="mmexl">' + names.map(function (n) {
      var v = Math.round(per[n] * 10) / 10;
      return '<div class="mmx"><span>' + esc(n) + '</span><b>' + fmtNum(v) + '<small> подх.</small></b><div class="meter"><span style="width:' + Math.round(per[n] / mx * 100) + '%"></span></div></div>';
    }).join('') + '</div>';
  }
  function mmHero(L, id) {
    var raw = L.raw[id], prev = L.prev[id], pc = prev > 0 ? Math.round((raw - prev) / prev * 100) : null;
    return '<section class="mmhero"><span>' + mmName(id) + '</span><b class="' + (pc === null ? '' : pc >= 0 ? 'up' : 'dn') + '">' + (pc === null ? '—' : sgn(pc) + Math.abs(pc) + '%') + '</b><small>' + fmtNum(Math.round(raw * 10) / 10) + ' подх. за ' + mmPeriod() + ' ' + pl(mmPeriod(), 'день', 'дня', 'дней') + (prev > 0 ? ', в прошлом периоде ' + fmtNum(Math.round(prev * 10) / 10) : '') + '</small></section>';
  }
  function viewMap() {
    return pendCard() + '<div class="sect"><h2>' + ic('body') + 'Карта мышц</h2><span>нагрузка за период</span></div><section class="card">' + mmBody() + '</section>';
  }

  /* ---------- analysis: advice built from the whole history ---------- */
  function dayDiff(a, b) { return Math.round((pd(b) - pd(a)) / 86400000); }
  function pl(n, a, b, c) { var m = n % 100, k = n % 10; return m > 10 && m < 15 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; }
  function sessInfo(sets) {
    var top = 0, e = 0, reps = 0, maxr = 0, rt = 0;
    sets.forEach(function (st) { top = Math.max(top, st.kg); e = Math.max(e, e1rm(st.kg, st.reps)); reps += st.reps; maxr = Math.max(maxr, st.reps); });
    var tol = Math.max(0.5, top * 0.025);
    sets.forEach(function (st) { if (top - st.kg <= tol) rt = Math.max(rt, st.reps); });
    return { top: top, e: e, reps: reps, maxr: maxr, rt: rt, n: sets.length, plain: top <= 0 };
  }
  function exHist(name) {
    var out = [];
    sortedDates().forEach(function (d) {
      var ex = state.sessions[d].exercises.find(function (e) { return e.name === name && e.sets.length; });
      if (ex) { var i = sessInfo(wsOr(ex.sets)); i.date = d; out.push(i); }
    });
    return out;
  }
  function roundTo(x, step) { return Math.round(x / step) * step; }
  function tgtTxt(t) {
    return (t.kg > 0 ? fmtNum(t.kg) + ' кг, ' : '') + t.sets + ' ' + plural(t.sets) + ' по ' + t.reps + (t.kg > 0 ? '' : ' повт.');
  }
  /* one finding per exercise: regress, plateau, ready to add weight, reps growing, strength growing */
  function exInsight(name, H, today) {
    var n = H.length, last = H[n - 1], plain = H.every(function (h) { return h.plain; }), i;
    if (n < 3 || dayDiff(last.date, today) > 21) return null;
    var runTop = 0, runE = 0, runR = 0, upDate = H[0].date;
    for (i = 0; i < n; i++) {
      var h = H[i], up = false;
      if (plain) { if (h.maxr > runR) up = true; runR = Math.max(runR, h.maxr); }
      else {
        if (h.top > runTop + 0.01) up = true;
        if (h.e > runE * 1.005) up = true;
        runTop = Math.max(runTop, h.top); runE = Math.max(runE, h.e);
      }
      if (up) upDate = h.date;
    }
    var sinceN = H.filter(function (q) { return q.date > upDate; }).length, weeks = dayDiff(upDate, last.date) / 7, W = Math.floor(weeks);
    var step = stepFor(name, last.top), nw = Math.round((last.top + step) * 100) / 100;
    var tomorrow = addDays(today, 1), tg = targetBase(name, tomorrow);
    // 1. regression: the last two sessions are clearly weaker than the best of the three before
    if (n >= 4) {
      var prev = H.slice(n - 4, n - 1), pe = Math.max.apply(null, prev.map(function (q) { return plain ? q.reps : q.e; })), le = plain ? last.reps : last.e, pv = plain ? H[n - 2].reps : H[n - 2].e;
      if (pe > 0 && le < pe * (plain ? 0.8 : 0.94) && pv < pe * (plain ? 0.9 : 0.97)) {
        var pct = Math.round((1 - le / pe) * 100), lw = plain ? 0 : roundTo(last.top * 0.9, step);
        return { kind: 'warn', type: 'regress', ex: name, pri: 90 + Math.min(pct, 9),
          tgt: plain ? null : { kg: lw, reps: last.rt, sets: last.n, why: 'Лёгкая неделя после спада' },
          t: name + ': результат просел на ' + pct + '%',
          x: plain ? 'Сумма повторений за тренировку упала с ' + pe + ' до ' + le + ' за последние два занятия.' : 'Расчётный максимум был ' + fmtNum(Math.round(pe)) + ' кг, в последние два занятия ' + fmtNum(Math.round(le)) + ' кг.',
          a: plain ? 'Не гонись за повторами. На следующей тренировке сделай столько же подходов, но остановись за 2 повтора до отказа, и проверь сон и питание.' : 'Не гонись за весом. На следующей тренировке возьми ' + fmtNum(lw) + ' кг на привычное число повторов, и проверь сон и питание. Если станет заметно легче, возвращай вес за 2–3 недели.' };
      }
    }
    // 2. plateau: neither weight nor estimated max grew for 3+ weeks
    if (weeks >= 3 && sinceN >= 3) {
      var act, ptgt = null;
      if (plain) {
        act = last.maxr >= 12 ? 'Пора усложнить: добавь отягощение (пояс или гантель на 2,5 кг) и начни с 6–8 повторений.' : 'Цель на следующую тренировку: ' + (last.maxr + 1) + ' повт. в лучшем подходе. Отдыхай между подходами 2–3 минуты, первый подход делай свежим.';
      } else if (weeks >= 6) {
        ptgt = { kg: roundTo(last.top * 0.88, step), reps: Math.min(12, last.rt + 2), sets: Math.max(1, last.n - 1), why: 'Разгрузочная неделя' };
        act = 'Нужна разгрузка. Одну неделю работай с ' + fmtNum(roundTo(last.top * 0.88, step)) + ' кг и на 1 подход меньше, потом вернись к ' + fmtNum(last.top) + ' кг и попробуй ' + fmtNum(last.rt + 1) + ' повт.';
      } else if (last.rt >= 8) {
        var estR = Math.max(3, Math.min(10, Math.floor(30 * (last.e / nw - 1))));
        ptgt = { kg: nw, reps: estR, sets: last.n, why: 'Пробуем прибавку после застоя' };
        act = 'На следующей тренировке попробуй ' + fmtNum(nw) + ' кг. Ориентир: ' + estR + ' повт. в первом подходе, остальные сколько получится.';
      } else if (last.rt >= 5) {
        act = 'Остаёшься на ' + fmtNum(last.top) + ' кг и добавляешь повтор: цель ' + (last.rt + 1) + ' в первом подходе. Когда выйдет 8, прибавляй ' + fmtNum(step) + ' кг.';
      } else {
        ptgt = { kg: roundTo(last.top * 0.9, step), reps: 8, sets: 3, why: 'Сбавляем вес и копим повторы' };
        act = 'Вес тяжеловат для стабильного роста. Сними около 10% (' + fmtNum(roundTo(last.top * 0.9, step)) + ' кг), сделай 3 подхода по 8 и вернись к ' + fmtNum(last.top) + ' кг через 2 недели.';
      }
      return { kind: 'warn', type: 'plateau', ex: name, pri: 75 + Math.min(W, 10), tgt: ptgt,
        t: name + ': ' + W + ' ' + pl(W, 'неделя', 'недели', 'недель') + ' без прогресса',
        x: plain ? 'Максимум в подходе держится на ' + last.maxr + ' повт. уже ' + sinceN + ' ' + pl(sinceN, 'тренировку', 'тренировки', 'тренировок') + ' подряд.' : 'Уже ' + sinceN + ' ' + pl(sinceN, 'тренировку', 'тренировки', 'тренировок') + ' подряд ты работаешь с ' + fmtNum(last.top) + ' кг (в последний раз ' + fmtNum(last.top) + ' × ' + last.rt + '), расчётный максимум ' + fmtNum(Math.round(runE)) + ' кг не растёт.',
        a: act };
    }
    // 3. ready to add weight
    if (!plain && tg && tg.kg > last.top + 0.01) {
      return { kind: 'warn', type: 'ready', ex: name, pri: 62,
        t: name + ': пора прибавить вес',
        x: 'В последний раз все рабочие подходы с ' + fmtNum(last.top) + ' кг ты сделал по ' + last.rt + ' и больше повторов.',
        a: 'На следующей тренировке попробуй ' + tgtTxt(tg) + '.' };
    }
    // 4. repetitions grow at the same weight
    var seq = [last], j = n - 2, tol = Math.max(0.5, last.top * 0.025);
    while (j >= 0 && seq.length < 4 && Math.abs(H[j].top - last.top) <= tol) { seq.unshift(H[j]); j--; }
    var inc = seq.length >= 2 && seq.every(function (q, k) { return k === 0 || q.rt >= seq[k - 1].rt; }) && last.rt - seq[0].rt >= (seq.length >= 3 ? 1 : 2);
    if (inc) {
      return { kind: 'good', type: 'reps', ex: name, pri: 45,
        t: name + ': растут повторения',
        x: (plain ? 'Максимум в подходе: ' : 'При ' + fmtNum(last.top) + ' кг: ') + seq.map(function (q) { return q.rt; }).join(' → ') + ' повт. за ' + seq.length + ' ' + pl(seq.length, 'занятие', 'занятия', 'занятий') + '.',
        a: plain ? 'Цель на следующую тренировку: ' + (last.rt + 1) + ' повт. На 12 повторах добавляй отягощение.' : last.rt >= 12 ? 'Пора прибавлять: ' + fmtNum(nw) + ' кг.' : 'Цель: ' + (last.rt + 1) + ' повт. при ' + fmtNum(last.top) + ' кг. Когда дойдёшь до 12, прибавь ' + fmtNum(step) + ' кг.' };
    }
    // 5. estimated max grew over the last weeks
    var base = H.filter(function (q) { return dayDiff(q.date, last.date) >= 21; });
    if (!plain && base.length) {
      var bE = Math.max.apply(null, base.map(function (q) { return q.e; })), bTop = Math.max.apply(null, base.map(function (q) { return q.top; })), lastBase = base[base.length - 1];
      var rE = Math.max.apply(null, H.filter(function (q) { return dayDiff(q.date, last.date) < 14; }).map(function (q) { return q.e; }));
      var gain = rE - bE, wk = Math.max(3, Math.round(dayDiff(lastBase.date, last.date) / 7));
      if (gain >= Math.max(1, bE * 0.02)) {
        return { kind: 'good', type: 'gain', ex: name, pri: 42,
          t: name + ': сила растёт',
          x: 'Расчётный максимум ' + fmtNum(Math.round(bE)) + ' → ' + fmtNum(Math.round(rE)) + ' кг за ' + wk + ' нед.' + (last.top > bTop + 0.01 ? ' Рабочий вес ' + fmtNum(bTop) + ' → ' + fmtNum(last.top) + ' кг.' : ''),
          a: tg ? 'Держи темп: на следующей тренировке ' + tgtTxt(tg) + '.' : '' };
      }
    }
    return null;
  }
  var MM_NEED = { chest_up: 4, chest_mid: 6, chest_low: 3, delt_front: 3, delt_side: 6, delt_rear: 5, lats: 8, midback: 6, biceps: 6, triceps: 6, abs_up: 4, abs_low: 4, quads: 8, hamstrings: 6, glutes: 6, calves: 5 };
  var MM_SUGGEST = { chest_up: 'Жим гантелей на наклонной скамье', chest_mid: 'Жим лёжа', chest_low: 'Отжимания на брусьях', delt_front: 'Жим стоя', delt_side: 'Махи гантелей в стороны', delt_rear: 'Махи в наклоне', lats: 'Тяга верхнего блока', midback: 'Тяга штанги в наклоне', biceps: 'Подъём штанги на бицепс', triceps: 'Разгибание рук на блоке', abs_up: 'Скручивания', abs_low: 'Подъём ног в висе', quads: 'Приседания', hamstrings: 'Румынская тяга', glutes: 'Ягодичный мост', calves: 'Подъём на носки стоя' };
  var MM_JOINT = { triceps: 'локтях', biceps: 'локтях', delt_front: 'плечах', delt_side: 'плечах', delt_rear: 'плечах', chest_up: 'плечах', chest_mid: 'плечах', chest_low: 'плечах', lowback: 'пояснице', quads: 'коленях' };
  function mmGroupOf(id) { return MM.filter(function (m) { return m.id === id; })[0].g; }
  function loadWin(a, b, today) {
    var load = {}, by = {}, prim = {}, cnt = 0, i;
    MM_IDS.forEach(function (id) { load[id] = 0; by[id] = {}; prim[id] = 0; });
    for (i = a; i <= b; i++) {
      var ss = state.sessions[addDays(today, -i)], any = false;
      if (!ss) continue;
      ss.exercises.forEach(function (ex) {
        if (!ex.sets.length) return;
        any = true;
        var m = musclesFor(ex.name);
        m.p.forEach(function (g) { load[g] += ex.sets.length; prim[g] += ex.sets.length; by[g][ex.name] = (by[g][ex.name] || 0) + ex.sets.length; });
        m.s.forEach(function (g) { load[g] += ex.sets.length * 0.5; });
      });
      if (any) cnt++;
    }
    return { load: load, prim: prim, by: by, cnt: cnt };
  }
  function lastPrimary(id, today) {
    for (var i = 0; i < 60; i++) {
      var ss = state.sessions[addDays(today, -i)];
      if (ss && ss.exercises.some(function (ex) { return ex.sets.length && musclesFor(ex.name).p.indexOf(id) >= 0; })) return i;
    }
    return -1;
  }
  function pickEx(id, w28) {
    var by = w28.by[id], best = null;
    Object.keys(by).forEach(function (n) { if (!best || by[n] > by[best]) best = n; });
    return best ? { name: best, mine: true } : { name: MM_SUGGEST[id], mine: false };
  }
  function addTxt(id, w28, add, pre) {
    var e = pickEx(id, w28);
    return (pre || 'Добавь') + ' ' + add + ' ' + plural(add) + ' в неделю: ' + (e.mine ? 'например ещё ' + add + ' ' + plural(add) + ' в «' + e.name + '», это упражнение у тебя уже есть.' : 'например «' + e.name + '» в конце тренировки.');
  }
  function muscleInsights(today, out) {
    var w28 = loadWin(0, 27, today), w0 = loadWin(0, 6, today), w3 = loadWin(7, 27, today);
    if (w28.cnt < 4) return;
    var flagged = {}, good = [], under = [], spikes = {}, gaps = {}, id;
    MM_IDS.forEach(function (id) {
      var need = MM_NEED[id], wk = w28.load[id] / 4;
      if (need) {
        if (wk < need * 0.6) under.push({ id: id, wk: wk, need: need, def: (need - wk) / need });
        else if (wk >= need) good.push({ id: id, wk: wk });
        if (wk >= 22) out.push({ kind: 'info', type: 'excess', mid: id, pri: 40, t: mmName(id) + ': очень большой объём', x: fmtNum(Math.round(wk)) + ' ' + plural(Math.round(wk)) + ' в неделю в среднем за 4 недели.', a: 'Обычно хватает 10–16. Можешь убрать 3–4 подхода без потери прогресса, и восстановление будет легче.' });
      }
      var base = w3.prim[id] / 3, now = w0.prim[id];
      if (base >= 3 && now >= base * 1.4 && now - base >= 4) {
        var g = mmGroupOf(id), r = now / base;
        if (!spikes[g] || r > spikes[g].r) spikes[g] = { id: id, now: now, base: base, r: r };
      }
      if (need && base >= 5) {
        var d = lastPrimary(id, today);
        if (d >= 10) { var g2 = mmGroupOf(id); if (!gaps[g2] || d > gaps[g2].d) gaps[g2] = { id: id, d: d, base: base }; }
      }
    });
    under.sort(function (a, b) { return b.def - a.def; });
    var seenG = {}, underShown = [];
    under.forEach(function (u) {
      var g = mmGroupOf(u.id);
      if (seenG[g]) { seenG[g].mates.push(u.id); flagged[u.id] = 1; return; }
      u.mates = []; seenG[g] = u; underShown.push(u);
    });
    underShown.slice(0, 2).forEach(function (u) {
      flagged[u.id] = 1;
      var add = Math.max(2, Math.min(4, Math.ceil(u.need - u.wk)));
      out.push({ kind: 'warn', type: 'under', mid: u.id, pri: 60 + Math.round(u.def * 10),
        t: mmName(u.id) + ': нагрузки мало',
        x: fmtNum(r1(u.wk)) + ' ' + plural(Math.round(u.wk)) + ' в неделю в среднем за 4 недели, а для роста нужно хотя бы ' + u.need + '.' + (u.mates.length ? ' Так же мало: ' + u.mates.map(function (m) { return mmName(m).toLowerCase(); }).join(', ') + '.' : ''),
        a: addTxt(u.id, w28, add) });
    });
    Object.keys(spikes).forEach(function (g) {
      var sp = spikes[g], j = MM_JOINT[sp.id];
      out.push({ kind: 'warn', type: 'spike', mid: sp.id, pri: 80,
        t: mmName(sp.id) + ': объём резко вырос',
        x: fmtNum(r1(sp.now)) + ' ' + plural(Math.round(sp.now)) + ' за последние 7 дней против ' + fmtNum(r1(sp.base)) + ' в среднем за три недели до этого (в ' + fmtNum(r1(sp.r)) + ' раза больше).',
        a: 'Не добавляй больше на этой неделе. ' + (j ? 'Если появится тянущая боль в ' + j + ', убери 2 подхода.' : 'Если появится слабость или боль, убери 2 подхода.') + ' Если самочувствие ровное, держи этот объём 2–3 недели и только потом повышай.' });
    });
    var gk = Object.keys(gaps).map(function (g) { return gaps[g]; }).sort(function (a, b) { return b.d - a.d; }).slice(0, 2);
    gk.forEach(function (gp) {
      var e = pickEx(gp.id, w28), ld = addDays(today, -gp.d);
      out.push({ kind: 'warn', type: 'gap', mid: gp.id, pri: 60,
        t: mmName(gp.id) + ': ' + gp.d + ' ' + pl(gp.d, 'день', 'дня', 'дней') + ' без нагрузки',
        x: 'Обычно это ' + fmtNum(r1(gp.base)) + ' ' + plural(Math.round(gp.base)) + ' в неделю, последний раз ' + fmtShort(ld) + '.',
        a: 'Поставь «' + e.name + '» на ближайшую тренировку.' });
    });
    // push / pull and quads / hamstrings balance
    var push = 0, pull = 0;
    for (var i = 0; i < 28; i++) {
      var ss = state.sessions[addDays(today, -i)];
      if (!ss) continue;
      ss.exercises.forEach(function (ex) {
        if (!ex.sets.length) return;
        var p = musclesFor(ex.name).p;
        if (p.some(function (g) { return g.indexOf('chest') === 0 || g === 'delt_front'; })) push += ex.sets.length;
        if (p.some(function (g) { return g === 'lats' || g === 'midback' || g === 'delt_rear'; })) pull += ex.sets.length;
      });
    }
    push /= 4; pull /= 4;
    if (push >= 6 && push > pull * 1.5 && !flagged.lats && !flagged.midback) {
      var pe = pickEx(pull > 0 && w28.load.midback > w28.load.lats ? 'midback' : 'lats', w28), addp = Math.max(2, Math.min(6, Math.ceil(push * 0.9 - pull)));
      out.push({ kind: 'warn', type: 'balance', mid: 'push', pri: 66,
        t: 'Жимов больше, чем тяг',
        x: fmtNum(r1(push)) + ' подходов жима против ' + fmtNum(r1(pull)) + ' подходов тяги в неделю. Такой перекос нагружает плечи и тянет их вперёд.',
        a: 'Добавь ' + addp + ' ' + plural(addp) + ' тяги в неделю, например «' + pe.name + '».' });
    }
    if (w28.load.quads >= 8 && w28.load.hamstrings < w28.load.quads * 0.4 && !flagged.hamstrings) {
      out.push({ kind: 'warn', type: 'balance', mid: 'ham', pri: 64,
        t: 'Бицепс бедра отстаёт от квадрицепса',
        x: fmtNum(r1(w28.load.hamstrings / 4)) + ' против ' + fmtNum(r1(w28.load.quads / 4)) + ' подходов в неделю.',
        a: addTxt('hamstrings', w28, 3) });
    }
    good.sort(function (a, b) { return b.wk - a.wk; });
    if (good.length) {
      out.push({ kind: 'good', type: 'load', pri: 30, t: 'Хорошо нагружены',
        x: good.slice(0, 4).map(function (q) { return mmName(q.id).toLowerCase() + ' ' + fmtNum(Math.round(q.wk)); }).join(', ') + ' (подходов в неделю).',
        a: under.length ? 'Здесь добавлять не нужно, лучше направь силы туда, где мало.' : 'Держи этот объём.' });
    }
  }
  function nutritionInsights(today, out) {
    var goal = proteinGoal(), vals = [], i;
    for (i = 1; i <= 7; i++) { var p = dayProtein(addDays(today, -i)); if (p > 0) vals.push(p); }
    if (vals.length >= 3) {
      var avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length, pc = Math.round(avg / goal * 100), gap = goal - avg;
      if (avg < goal * 0.85) {
        var g1 = Math.max(10, roundTo(gap / 0.298, 10)), g2 = Math.max(10, roundTo(gap / 0.17, 10));
        out.push({ kind: 'warn', type: 'protein', pri: 55, t: 'Белка не хватает',
          x: 'В среднем ' + fmtInt(avg) + ' г в день при цели ' + fmtInt(goal) + ' г (' + pc + '%), по ' + vals.length + ' ' + pl(vals.length, 'дню', 'дням', 'дням') + ' с записями.',
          a: 'Добавь около ' + fmtInt(roundTo(gap, 5)) + ' г в день: это примерно ' + g1 + ' г варёной куриной грудки или ' + g2 + ' г творога 5%. Проще всего закрыть вечером.' });
      } else if (avg >= goal * 0.95) {
        out.push({ kind: 'good', type: 'protein', pri: 20, t: 'Белок в норме', x: 'В среднем ' + fmtInt(avg) + ' г в день при цели ' + fmtInt(goal) + ' г.', a: '' });
      }
    }
    var bw = state.body.filter(function (b) { return dayDiff(b.date, today) <= 28 && dayDiff(b.date, today) >= 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (bw.length >= 3 && dayDiff(bw[0].date, bw[bw.length - 1].date) >= 10) {
      var x0 = bw[0].date, mx = 0, my = 0;
      bw.forEach(function (b) { mx += dayDiff(x0, b.date); my += b.kg; });
      mx /= bw.length; my /= bw.length;
      var sxy = 0, sxx = 0;
      bw.forEach(function (b) { var dx = dayDiff(x0, b.date) - mx; sxy += dx * (b.kg - my); sxx += dx * dx; });
      var rate = sxx ? sxy / sxx * 7 : 0;
      if (Math.abs(rate) >= 0.15) {
        out.push({ kind: 'info', type: 'weight', pri: 25,
          t: 'Вес ' + (rate > 0 ? 'растёт' : 'снижается') + ': ' + fmtNum(r1(Math.abs(rate))) + ' кг в неделю',
          x: 'По ' + bw.length + ' ' + pl(bw.length, 'записи', 'записям', 'записям') + ' веса за последние 4 недели.',
          a: rate > 0.7 ? 'Если цель набрать мышцы, комфортно 0,25–0,5 кг в неделю. Сейчас быстрее: убери около 200 ккал в день, и набор будет чище.' : rate < -0.8 ? 'Если цель сохранить силу, это слишком быстро: добавь около 200 ккал в день.' : '' });
      }
    }
  }
  var insCache = null;
  function insHidden(today) {
    var out = {};
    try {
      var raw = JSON.parse(localStorage.getItem('trainlog-ins-hide') || '{}');
      Object.keys(raw).forEach(function (k) { if (typeof raw[k] === 'string' && dayDiff(raw[k], today) >= 0 && dayDiff(raw[k], today) < 28) out[k] = 1; });
    } catch (e) { /* storage unavailable */ }
    return out;
  }
  function insHide(key) {
    try {
      var raw = JSON.parse(localStorage.getItem('trainlog-ins-hide') || '{}');
      if (key) raw[key] = todayStr(); else raw = {};
      localStorage.setItem('trainlog-ins-hide', JSON.stringify(raw));
    } catch (e) { /* storage unavailable */ }
  }
  function insights() {
    if (insCache) return insCache;
    var today = todayStr(), out = [], total = 0;
    sortedDates().forEach(function (d) { if (setCount(state.sessions[d]) > 0) total++; });
    if (total < 3) return (insCache = { need: true, items: [], warn: 0 });
    var flagged = 0;
    var offList = [];
    usedNames().forEach(function (name) {
      var cx = state.exset[name], H = exHist(name);
      if (cx && cx.off) { offList.push(name); return; }
      if (cx && cx.from) {
        var all0 = H.length; H = H.filter(function (h) { return h.date >= cx.from; });
        if (dayDiff(cx.from, today) <= 42) out.push({ kind: 'info', type: 'ctx', ex: name, pri: 20, t: name + ': считаю заново с ' + fmtShort(cx.from),
          x: (cx.pos === 'late' ? 'Ты поставил его позже в тренировке, силы к нему меньше.' : cx.pos === 'early' ? 'Ты поставил его раньше в тренировке.' : 'Ты сменил машину или технику.') + ' Старые занятия (' + (all0 - H.length) + ') в оценке не участвуют.',
          a: H.length < 3 ? 'Нужно ещё ' + (3 - H.length) + ' ' + pl(3 - H.length, 'тренировка', 'тренировки', 'тренировок') + ', чтобы снова оценивать прогресс. Цели строятся от последней тренировки.' : 'Оценка снова работает по новым занятиям.' });
      }
      var it = exInsight(name, H, today);
      if (it) { out.push(it); if (it.type === 'plateau' || it.type === 'regress') flagged++; }
    });
    if (flagged >= 3) out.push({ kind: 'warn', type: 'deload', pri: 95, t: 'Прогресс остановился сразу в ' + flagged + ' упражнениях',
      x: 'Такое редко случайность: чаще копится усталость или не хватает сна и еды.',
      a: 'Сделай неделю разгрузки: те же упражнения, вес 85–90% от рабочего и на 1 подход меньше. Потом вернись к обычным целям.' });
    muscleInsights(today, out);
    nutritionInsights(today, out);
    out.forEach(function (it) { it.key = it.type + ':' + (it.ex || it.mid || ''); });
    var hid = insHidden(today), hidN = 0;
    out = out.filter(function (it) { if (hid[it.key]) { hidN++; return false; } return true; });
    out.sort(function (a, b) { return b.pri - a.pri; });
    var goods = 0;
    out = out.filter(function (it) { if (it.kind === 'good' && it.type !== 'load') { goods++; return goods <= 3; } return true; });
    return (insCache = { need: false, items: out, off: offList, hidden: hidN, warn: out.filter(function (it) { return it.kind === 'warn'; }).length });
  }
  function exEmpty(c) { return !c.lo && !c.step && c.rest === undefined && !c.bo && !c.off && !c.from; }
  var REPLY_OPT = [['off', 'Убрал из программы'], ['late', 'Поставил позже в тренировке'], ['early', 'Поставил раньше'], ['tech', 'Сменил машину или технику'], ['once', 'Разовый провал: сон, болезнь, перерыв']];
  var REPLY_TXT = { off: 'Убрал из программы. Разбор по нему отключён, история осталась.', late: 'Считаю заново с этого занятия: позже в тренировке силы меньше, так что старый максимум больше не сравниваю.', early: 'Считаю заново с этого занятия: условия изменились.', tech: 'Считаю заново с этого занятия: техника или машина другая.', once: 'Понял, разовый провал. Не показываю этот совет 4 недели, цели остаются прежними.' };
  function insReply(name, v, type) {
    var H = exHist(name), n = H.length, c = state.exset[name] || (state.exset[name] = {});
    if (v === 'once') insHide(type + ':' + name);
    else if (v === 'off') c.off = todayStr();
    else { c.pos = v; c.from = n ? (type === 'regress' && n >= 2 ? H[n - 2].date : H[n - 1].date) : todayStr(); }
    if (exEmpty(c)) delete state.exset[name];
    saveLocal(); insCache = null; ui.insReply = null; render(); setMsg(REPLY_TXT[v]);
  }

  function tipFor(name) {
    var it = insights().items.filter(function (q) { return q.ex === name && (q.type === 'plateau' || q.type === 'regress'); })[0];
    return it ? '<p class="tip">' + ic('bulb') + '<span><b>' + esc(it.t.replace(name + ': ', '')) + '.</b> ' + esc(it.a) + '</span></p>' : '';
  }
  function insReplyHtml(it) {
    var open = ui.insReply === it.key, h = '<p class="hide"><button class="linkbtn" data-act="insopen" data-k="' + esc(it.key) + '">' + (open ? 'Свернуть' : 'Ответить на разбор') + '</button></p>';
    if (!open) return h;
    return h + '<div class="chiprow">' + REPLY_OPT.map(function (o) { return '<button class="chip" data-act="insreply" data-n="' + esc(it.ex) + '" data-v="' + o[0] + '" data-t="' + it.type + '">' + o[1] + '</button>'; }).join('') + '</div><p class="fnote">Ответ меняет разбор и рекомендации по этому упражнению. Его можно отменить.</p>';
  }
  function insRow(it) {
    return '<article class="ins k-' + it.kind + '"><div class="insh">' + ic(it.kind === 'warn' ? 'alert' : it.kind === 'good' ? 'trend' : 'bulb') + '<b>' + esc(it.t) + '</b></div>' +
      '<p>' + esc(it.x) + '</p>' + (it.a ? '<p class="act"><b>Что сделать</b>' + esc(it.a) + '</p>' : '') +
      (it.ex && (it.type === 'regress' || it.type === 'plateau' || it.type === 'ready') ? insReplyHtml(it) : '') +
      (it.type === 'ctx' ? '<p class="hide"><button class="linkbtn" data-act="insundo" data-n="' + esc(it.ex) + '">Вернуть прежний учёт</button></p>' : '') +
      (it.kind === 'warn' && it.type !== 'regress' && it.type !== 'plateau' && it.type !== 'ready' && it.type !== 'deload' ? '<p class="hide"><button class="linkbtn" data-act="inshide" data-k="' + esc(it.key) + '">Не показывать 4 недели</button></p>' : '') + '</article>';
  }
  function insightsCard() {
    var L = insights(), head = '<div class="sect"><h2>' + ic('bulb') + 'Разбор</h2><span>по всей истории</span></div>';
    if (L.need) return head + '<section class="card"><p class="fnote">Разбор появится после трёх записанных тренировок. Тогда приложение найдёт, где прогресс встал, чего не хватает и что делать дальше.</p></section>';
    var offH = L.off && L.off.length ? fold('insoff', false, 'minus', 'Убрано из программы', String(L.off.length), '<ul class="qlog">' + L.off.map(function (n) { return '<li>' + esc(n) + ' <button class="linkbtn" data-act="insundo" data-n="' + esc(n) + '">Вернуть</button></li>'; }).join('') + '</ul>') : '';
    var back = offH + (L.hidden ? '<p class="fnote">Скрыто советов: ' + L.hidden + '. <button class="linkbtn" data-act="insshow">Показать</button></p>' : '');
    if (!L.items.length) return head + '<section class="card"><p class="fnote">Пока всё ровно: застоев, перекосов и скачков объёма не видно. Разбор обновляется после каждой тренировки.</p>' + back + '</section>';
    var shown = L.items.slice(0, 5), rest = L.items.slice(5);
    if (!shown.some(function (q) { return q.kind === 'good'; }) && rest.some(function (q) { return q.kind === 'good'; })) {
      var gi = rest.findIndex(function (q) { return q.kind === 'good'; });
      var g = rest.splice(gi, 1)[0];
      rest.unshift(shown.pop()); shown.push(g);
    }
    return head + '<section class="card insights">' + shown.map(insRow).join('') +
      (rest.length ? fold('insmore', false, 'list', 'Ещё ' + rest.length, '', rest.map(insRow).join('')) : '') + back + '</section>';
  }
  function viewProgress() {
    var names = usedNames();
    var h = insightsCard();
    if (!names.length) {
      h += '<section class="card empty">' + ic('trend', 'lg') + '<div><h2>График появится после записи</h2><p>Запиши подходы на вкладке «Сегодня». Для линии роста нужны хотя бы два занятия с одним упражнением.</p></div></section>';
    } else {
      if (!ui.exercise || names.indexOf(ui.exercise) < 0) ui.exercise = names[0];
      var ser = series(ui.exercise);
      var key = ui.metric;
      var titles = { top: 'Рабочий вес', e1rm: 'Расч. максимум', vol: 'Объём' };
      var pts = ser.map(function (p) { return { t: p.t, date: p.date, v: p[key] }; });
      var bestSet = null, bestE = 0, bestKg = 0;
      Object.keys(state.sessions).forEach(function (d) {
        state.sessions[d].exercises.forEach(function (ex) {
          if (ex.name !== ui.exercise) return;
          ex.sets.forEach(function (st) {
            var e = e1rm(st.kg, st.reps);
            if (!bestSet || e > bestE || (e === bestE && st.kg > bestKg)) { bestSet = st; bestE = e; bestKg = st.kg; }
          });
        });
      });
      var delta = null;
      if (pts.length > 2) { var rc = pts.slice(-2), er = pts.slice(0, -2); delta = Math.max.apply(null, rc.map(function (q) { return q.v; })) - Math.max.apply(null, er.map(function (q) { return q.v; })); }
      else if (pts.length === 2) delta = pts[1].v - pts[0].v;
      var dtxt = delta === null ? '—' : (delta > 0 ? '+' : delta < 0 ? '−' : '') + fmtNum(Math.abs(Math.round(delta * 10) / 10)) + ' кг';
      h += '<div class="chiprow" role="group" aria-label="Упражнение">' + names.map(function (n) {
          return '<button class="chip' + (n === ui.exercise ? ' on' : '') + '" data-act="pickex" data-n="' + esc(n) + '" aria-pressed="' + (n === ui.exercise) + '">' + esc(n) + '</button>';
        }).join('') + '</div>' +
        '<div class="seg" role="group" aria-label="Показатель">' +
        ['top', 'e1rm', 'vol'].map(function (m) { return '<button data-act="metric" data-m="' + m + '" aria-pressed="' + (m === key) + '">' + titles[m] + '</button>'; }).join('') + '</div>' +
        '<p class="fnote" style="margin:2px 2px 0">Лучший подход: <b>' + (bestSet ? fmtSet(bestSet) : '—') + '</b> · расч. максимум: <b>' + fmtNum(Math.round(bestE * 10) / 10) + ' кг</b> · динамика: <b>' + dtxt + '</b></p>' +
        '<section class="card chartbox">' + rangeBar() + (rangePts(pts).length ? lineChart(rangePts(pts), titles[key] + ', ' + ui.exercise + ', кг') : '<p class="note">В этом периоде занятий нет.</p>') +
        '<p class="note">' + (pts.length < 2 ? 'Нужно минимум два занятия, чтобы увидеть линию. ' : '') +
        (key === 'e1rm' ? 'Расчёт по формуле Эпли: вес × (1 + повторы ÷ 30), по введённому весу. ' : '') +
        (key === 'vol' ? 'Объём: сумма вес × повторы за занятие. ' : '') + 'Занятий: ' + pts.length + '.</p></section>';
    }
    var rcs = records();
    h += fold('rec', false, 'trophy', 'Личные рекорды', rcs.length ? esc(rcs[0].n) + ' ' + fmtNum(rcs[0].kg) + ' кг' : '', recList(8));
    var wkNow = weeklyVolume(8)[7], kToday = dayKcal(todayStr());
    h += fold('wk', false, 'bars', 'Неделя', wkNow.sets + ' ' + plural(wkNow.sets) + ' · ' + fmtK(wkNow.vol) + ' кг', volSection() + setsSection());
    var bw = state.body.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var bpts = bw.map(function (e) { return { t: pd(e.date).getTime(), date: e.date, v: e.kg }; });
    var lastB = bw.length ? bw[bw.length - 1] : null;
    var chg = bw.length > 1 ? lastB.kg - bw[0].kg : null;
    var bwBody = '<div class="inline"><div class="f"><input id="bw-kg" inputmode="decimal" autocomplete="off" aria-label="Вес сегодня, кг" placeholder="Вес сегодня, кг" value="' + esc(ui.bwKg) + '"></div>' +
      '<button class="pri" data-act="bwadd" aria-label="Записать вес тела">' + ic('plus') + 'Записать</button></div>' +
      (bpts.length ? '<div class="chartbox">' + lineChart(bpts, 'Вес тела, кг') + '</div><ul class="bwlist">' +
        bw.slice(-5).reverse().map(function (e) {
          var k = state.body.findIndex(function (x) { return x.date === e.date; });
          return '<li><span>' + fmtShort(e.date) + '</span><b class="num">' + fmtNum(e.kg) + ' кг</b><button class="ib ghost" data-act="bwdel" data-k="' + k + '" aria-label="Удалить запись от ' + fmtShort(e.date) + '">' + ic('trash') + '</button></li>';
        }).join('') + '</ul>' : '<p class="fnote">Записи веса появятся здесь в виде графика.</p>');
    h += fold('bw', false, 'scale', 'Вес тела', lastB ? fmtNum(lastB.kg) + ' кг' + (chg !== null ? ' · ' + (chg > 0 ? '+' : chg < 0 ? '−' : '') + fmtNum(Math.abs(Math.round(chg * 10) / 10)) : '') : '', bwBody);
    return h;
  }

  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function summary(st) {
    var n = 0;
    Object.keys(st.sessions).forEach(function (d) { if (setCount(st.sessions[d]) > 0) n++; });
    var sc = 0; Object.keys(st.sessions).forEach(function (d) { sc += setCount(st.sessions[d]); });
    return 'тренировок: ' + n + ', подходов: ' + sc + ', записей веса: ' + st.body.length + ', дней с калориями: ' + Object.keys(st.cal).length;
  }
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function lastBackup() { try { return localStorage.getItem(BK_KEY) || ''; } catch (e) { return ''; } }
  function autoBlock() {
    var rows = snapCache.filter(function (x) { return x.has; }).slice(0, 8).map(function (x) {
      var dt = new Date(x.t), lab = x.id === 'pre-import' ? 'Перед последней загрузкой' : x.id === 'latest' ? 'Последнее сохранение' : 'Копия за день';
      return '<div class="mmex"><span>' + lab + ', ' + dt.getDate() + ' ' + MON[dt.getMonth()] + ' ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes()) + '<small class="mn">' + x.sum + '</small></span><button class="sec" data-act="snapask" data-id="' + esc(x.id) + '">Вернуть</button></div>';
    }).join('');
    return '<p class="note0">Автосохранение: ' + (saveInfo.ok === false ? '<b>не получилось записать на телефон</b>' : 'включено' + (saveInfo.t ? ', последний раз в ' + pad(new Date(saveInfo.t).getHours()) + ':' + pad(new Date(saveInfo.t).getMinutes()) : '')) + '. Кроме основной записи приложение хранит запасные копии за последние дни во втором хранилище браузера.</p>' + (rows ? '<p class="sub">Запасные копии</p>' + rows : '');
  }
  function dataCard() {
    var lb = lastBackup();
    var h = ''  +
      '<p class="note0">Все записи хранятся только на этом телефоне. Если очистить данные браузера или удалить приложение, они пропадут. Время от времени сохраняй копию в файл. ' + (lb ? 'Последняя копия: ' + fmtShort(lb) + '.' : 'Копий пока не было.') + '</p>' +
      '<p class="note0">Сейчас в журнале: ' + summary(state) + '.</p>' + autoBlock();
    if (ui.importPending) {
      h += '<div class="warn"><p><b>Заменить данные в журнале?</b> В файле: ' + summary(ui.importPending) + '. То, что записано сейчас, будет заменено, а перед этим приложение само сделает автокопию.</p>' + (ui.importNote ? '<p class="note0">' + esc(ui.importNote) + '</p>' : '') +
        '<div class="acts"><button class="danger" data-act="importyes">' + ic('upload') + 'Заменить</button><button class="sec" data-act="importno">Отмена</button></div></div>';
    } else {
      h += '<div class="acts" style="margin-top:12px"><button class="pri" data-act="export">' + ic('download') + 'Сохранить копию</button>' +
        '<button class="sec" data-act="import">' + ic('upload') + 'Загрузить из копии</button></div>';
    }
    if (!isStandalone()) {
      if (installEvt) h += '<div class="acts" style="margin-top:10px"><button class="sec" data-act="install">' + ic('plus') + 'Установить приложение</button></div>';
      else if (isIOS()) h += '<p class="note0" style="margin-top:12px">Чтобы поставить на экран iPhone, открой страницу в Safari, нажми «Поделиться» и выбери «На экран “Домой”».</p>';
    }
    return fold('data', true, 'download', 'Резервная копия', lb ? 'копия ' + fmtShort(lb) : 'копий нет', h);
  }
  function sanitize(o) {
    if (!o || typeof o !== 'object' || !o.sessions || typeof o.sessions !== 'object') throw new Error('bad file');
    var out = { sessions: {}, body: [], cal: {}, plan: cleanPlan(o.plan), goals: cleanGoals(o.goals), foods: cleanFoods(o.foods), recipes: cleanRecipes(o.recipes), programs: cleanPrograms(o.programs), mmap: cleanMmap(o.mmap), exset: cleanExset(o.exset), checkins: cleanCheckins(o.checkins), cycle: cleanCycle(o.cycle), cycles: cleanCycles(o.cycles) };
    Object.keys(o.sessions).forEach(function (d) {
      var s = o.sessions[d];
      if (!DATE_RE.test(d) || !s || !Array.isArray(s.exercises)) return;
      var exs = [];
      s.exercises.forEach(function (ex) {
        if (!ex || typeof ex.name !== 'string' || !Array.isArray(ex.sets)) return;
        var sets = [];
        ex.sets.forEach(function (st) {
          if (st && isFinite(st.kg) && isFinite(st.reps) && +st.kg >= 0 && +st.reps >= 1) {
            var o2 = { kg: +st.kg, reps: Math.round(+st.reps) };
            if (st.rir !== null && st.rir !== undefined && isFinite(st.rir) && +st.rir >= 0 && +st.rir <= 5) o2.rir = Math.round(+st.rir);
            if (st.d) o2.d = 1;
            if (st.pain) o2.pain = 1;
            if (st.t === 'top' || st.t === 'bo') o2.t = st.t;
            if (isFinite(st.rs) && +st.rs >= 5 && +st.rs <= 600) o2.rs = Math.round(+st.rs);
            sets.push(o2);
          }
        });
        var o1 = { name: ex.name.slice(0, 120), sets: sets };
        if (Array.isArray(ex.warm)) { var wm = []; ex.warm.forEach(function (st) { if (st && isFinite(st.kg) && isFinite(st.reps) && +st.kg >= 0 && +st.reps >= 1) wm.push({ kg: +st.kg, reps: Math.round(+st.reps) }); }); if (wm.length) o1.warm = wm; }
        if (typeof ex.ss === 'string' && /^[A-D]$/.test(ex.ss)) o1.ss = ex.ss;
        if (typeof ex.note === 'string' && ex.note.trim()) o1.note = ex.note.trim().slice(0, 200);
        if (ex.rec === 'a' || ex.rec === 'd') o1.rec = ex.rec;
        if (typeof ex.var === 'string' && ex.var.trim()) o1.var = ex.var.trim().slice(0, 120);
        exs.push(o1);
      });
      var so = { date: d, exercises: exs };
      if (isFinite(s.t0) && +s.t0 > 0) so.t0 = Math.round(+s.t0);
      if (isFinite(s.dur) && +s.dur >= 1 && +s.dur <= 600) so.dur = Math.round(+s.dur);
      if (isFinite(s.rpe) && s.rpe !== null && +s.rpe >= 1 && +s.rpe <= 10) so.rpe = Math.round(+s.rpe);
      if (typeof s.note === 'string' && s.note.trim()) so.note = s.note.trim().slice(0, 300);
      out.sessions[d] = so;
    });
    (Array.isArray(o.body) ? o.body : []).forEach(function (e) { if (e && DATE_RE.test(e.date) && isFinite(e.kg)) out.body.push({ date: e.date, kg: +e.kg }); });
    if (o.cal && typeof o.cal === 'object') Object.keys(o.cal).forEach(function (d) {
      if (!DATE_RE.test(d) || !Array.isArray(o.cal[d])) return;
      var a = [];
      o.cal[d].forEach(function (x) {
        if (typeof x === 'number' || typeof x === 'string') { if (isFinite(x) && +x > 0) a.push(+x); }
        else if (x && typeof x === 'object') {
          var k = isFinite(x.k) ? Math.max(0, +x.k) : 0, p = isFinite(x.p) ? Math.max(0, +x.p) : 0, fa = isFinite(x.f) ? Math.max(0, +x.f) : 0, cb = isFinite(x.c) ? Math.max(0, +x.c) : 0;
          if (k || p || fa || cb) { var en = { k: k }; if (p) en.p = p; if (fa) en.f = fa; if (cb) en.c = cb; if (isFinite(x.m) && +x.m >= 0 && +x.m <= 3) en.m = Math.round(+x.m); if (typeof x.n === 'string' && x.n) { en.n = x.n.slice(0, 60); if (isFinite(x.g) && +x.g > 0) en.g = Math.round(+x.g); } a.push(en); }
        }
      });
      if (a.length) out.cal[d] = a;
    });
    return out;
  }
  function readImport(inp) {
    var f = inp.files && inp.files[0];
    inp.value = '';
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var obj = JSON.parse(String(rd.result));
        var dd = obj && obj.data ? obj.data : obj;
        ui.importNote = obj && obj.checksum ? (hash(JSON.stringify(dd)) === obj.checksum ? 'Контрольная сумма совпала, файл целый.' : 'Контрольная сумма не совпала: файл мог быть изменён или повреждён.') : 'В файле нет контрольной суммы (старая копия).';
        ui.importPending = sanitize(dd);
        ui.tab = 'profile'; ui.sub = 'data';
        render();
        window.scrollTo(0, document.body.scrollHeight);
      } catch (err) { setMsg('Не получилось прочитать файл. Нужна копия, сохранённая этим приложением.'); }
    };
    rd.onerror = function () { setMsg('Не получилось открыть файл.'); };
    rd.readAsText(f);
  }
  function markBackup() { try { localStorage.setItem(BK_KEY, todayStr()); } catch (e) { /* не страшно */ } render(); }
  function exportData() {
    var text = JSON.stringify({ app: 'trainlog', version: 2, schema: 2, exported: new Date().toISOString(), checksum: hash(JSON.stringify(state)), data: state }, null, 1);
    var name = 'trainlog-' + todayStr() + '.json', file = null;
    try { file = new File([text], name, { type: 'application/json' }); } catch (e) { file = null; }
    function download() {
      var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      markBackup();
      setMsg('Копия сохранена: ' + name);
    }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Копия журнала' }).then(markBackup).catch(function (err) { if (!err || err.name !== 'AbortError') download(); });
    } else download();
  }

  function historyList() {
    var ds = sortedDates().filter(function (d) { return setCount(state.sessions[d]) > 0; }).reverse();
    if (!ds.length) return '<section class="card empty">' + ic('clock', 'lg') + '<div><h2>История пуста</h2><p>Законченные тренировки будут собираться здесь, самые свежие сверху.</p></div></section>';
    return ds.map(function (d) {
      var s = state.sessions[d], dt = pd(d);
      return '<article class="card sess"><header><h3>' + ic('calendar') + WD[dt.getDay()] + ', ' + dt.getDate() + ' ' + MON[dt.getMonth()] + '</h3>' +
        '<span class="vol num">' + setCount(s) + ' подх. · ' + fmtInt(sessionVolume(s)) + ' кг' + (dayKcal(d) ? ' · ' + fmtInt(dayKcal(d)) + ' ккал' : '') + (dayProtein(d) ? ' · ' + fmtInt(dayProtein(d)) + ' г белка' : '') + '</span></header><ul>' +
        s.exercises.filter(function (ex) { return ex.sets.length; }).map(function (ex) {
          return '<li><b>' + esc(ex.name) + '</b><span class="num">' + fmtSets(ex.sets) + '</span></li>';
        }).join('') + '</ul><div class="acts"><button class="sec" data-act="opendate" data-d="' + d + '">Открыть' + ic('right') + '</button>' +
        (ui.confirmDel === d
          ? '<button class="danger" data-act="delyes" data-d="' + d + '">' + ic('trash') + 'Удалить насовсем</button><button class="sec" data-act="delno">Отмена</button>'
          : '<button class="ib ghost" data-act="delask" data-d="' + d + '" aria-label="Удалить тренировку">' + ic('trash') + '</button>') + '</div></article>';
    }).join('');
  }

  function render() {
    insCache = null;
    if (ui.tab !== 'profile') ui.sub = '';
    var a = document.activeElement, fid = a && a.id, ss = null, se = null;
    try { ss = a.selectionStart; se = a.selectionEnd; } catch (e) { /* not a text input */ }
    if (!ui.loaded) app.innerHTML = '<section class="card empty">' + ic('clock', 'lg') + '<div><p>Загружаю записи…</p></div></section>';
    else app.innerHTML = saveBanner() + (ui.tab === 'today' ? viewToday() : ui.tab === 'progress' ? segPM() + viewProgress() : ui.tab === 'map' ? segPM() + viewMap() : ui.tab === 'food' ? viewFood() : viewProfile());
    var tabs = [['today', 'dumbbell', 'Главная'], ['progress', 'bars', 'Прогресс'], ['qa', 'plus', ''], ['food', 'fork', 'Питание'], ['profile', 'user', 'Профиль']];
    document.getElementById('hpill').innerHTML = headPill();
    var di = document.getElementById('date-input'); if (di) di.value = ui.date;
    document.getElementById('fab').hidden = true;
    var qe = document.getElementById('qa'); qe.hidden = !(ui.qa && ui.loaded); qe.innerHTML = ui.qa ? qaHtml() : '';
    nav.innerHTML = '<div>' + tabs.map(function (t) {
      if (t[0] === 'qa') return '<button class="qab' + (ui.qa ? ' open' : '') + '" data-act="qa" aria-label="Быстрые действия" aria-expanded="' + !!ui.qa + '">' + ic('plus') + '</button>';
      var on = ui.tab === t[0] || (t[0] === 'progress' && ui.tab === 'map');
      return '<button data-act="tab" data-t="' + t[0] + '"' + (on ? ' aria-current="page"' : '') + '>' + ic(t[1]) + (t[0] === 'progress' && ui.loaded && insights().warn ? '<i class="bdg" aria-label="Есть советы"></i>' : '') + '<span>' + t[2] + '</span></button>';
    }).join('') + '</div>';
    if (fid) {
      var el = document.getElementById(fid);
      if (el) { el.focus(); try { if (ss !== null) el.setSelectionRange(ss, se); } catch (e) { /* ignore */ } }
    }
  }

  /* ---------- actions ---------- */
  function updateDraft(i) {
    var s = cur(), ex = s && s.exercises[i];
    if (!ex) return;
    ui.drafts[ex.name] = { kg: document.getElementById('kg-' + i).value, reps: document.getElementById('rp-' + i).value };
    persistUi();
  }
  function addSet(i) {
    var s = cur(), ex = s && s.exercises[i];
    if (!ex) return;
    var kgRaw = document.getElementById('kg-' + i).value.trim();
    var kg = kgRaw === '' ? 0 : num(kgRaw);
    var reps = parseInt(document.getElementById('rp-' + i).value, 10);
    if (isNaN(kg) || kg < 0 || kg > 1000) { setMsg('Проверь вес: нужно число от 0 до 1000.'); return; }
    if (isNaN(reps) || reps < 1 || reps > 200) { setMsg('Проверь повторы: нужно целое число от 1 до 200.'); return; }
    var sm = smOf(ex.name);
    var ss0 = cur(); if (ss0 && !ss0.t0) ss0.t0 = Date.now();
    undoSnap(sm.t === 'w' ? 'разминку' : 'подход');
    if (sm.t === 'w') {
      if (!ex.warm) ex.warm = [];
      ex.warm.push({ kg: Math.round(kg * 100) / 100, reps: reps });
      ui.drafts[ex.name] = { kg: fmtNum(kg), reps: String(reps) };
      sm.t = ''; persistSession(ui.date); persistUi(); setMsg('Разминка записана. В объём и рекорды она не входит.'); render(); return;
    }
    var p0 = exProgress(ex, ui.date), xp0 = totalXP(), lv0 = lvInfo(xp0).l, aw0 = earnedIds(), st0 = streakInfo(), first = setCount(s) === 0;
    var est = e1rm(kg, reps), allBest = bestEst(ex.name), todayBest = bestOf(ex.sets), prev = lastBefore(ex.name, ui.date);
    var lastBest = prev ? recentBest(ex.name, ui.date, 3) : 0;
    var ns = { kg: Math.round(kg * 100) / 100, reps: reps };
    var nowT = Date.now(), lastT = ex.lastTs && nowT - ex.lastTs < 600000 && nowT - ex.lastTs > 5000 ? Math.round((nowT - ex.lastTs) / 1000) : 0;
    if (lastT) ns.rs = lastT;
    ex.lastTs = nowT;
    if (sm.rir !== null && sm.rir !== undefined) ns.rir = sm.rir;
    if (sm.t === 'd') ns.d = 1;
    if (sm.pain) ns.pain = 1;
    var cfgBo = state.exset[ex.name] && state.exset[ex.name].bo;
    if (cfgBo && sm.t !== 'd') ns.t = ex.sets.some(function (x) { return x.t === 'top'; }) ? 'bo' : 'top';
    ex.sets.push(ns); sm.t = ''; sm.pain = false;
    ui.drafts[ex.name] = { kg: fmtNum(kg), reps: String(reps) };
    if (ns.t === 'top') { var stp = stepFor(ex.name, kg), bkg = Math.max(stp, Math.round(kg * cfgBo / stp) * stp); ui.drafts[ex.name] = { kg: fmtNum(Math.round(bkg * 100) / 100), reps: String(Math.min(60, reps + 2)) }; }
    persistUi();
    persistSession(ui.date);
    if (ssPending(ex)) setMsg('Суперсет: сначала запиши подход в паре, отдых запустится после неё.'); else startRest(ex.name);
    var p1 = exProgress(ex, ui.date), lv1 = lvInfo(totalXP()), aw1 = earnedIds(), st1 = streakInfo();
    var newAw = AWARDS.filter(function (w) { return aw1.indexOf(w.id) >= 0 && aw0.indexOf(w.id) < 0; });
    if (lv1.l > lv0) setMsg('Новый уровень: ' + lv1.l + ', ' + lv1.rank + '! +10 XP', 'beast');
    else if (newAw.length) setMsg('Награда: ' + newAw[0].n + '! +10 XP', 'beast');
    else if (p1 && p1.lvl !== 'ok' && p1.title !== 'Первая запись' && (!p0 || p0.title !== p1.title || p0.lvl !== p1.lvl)) setMsg(p1.title + '! ' + p1.sub.split('.')[0] + '. +10 XP', p1.lvl);
    else if (first && st1.n > st0.n && st1.n > 1) setMsg('Серия: ' + st1.n + '. +30 XP', 'strong');
    else setMsg('+10 XP · ' + PRAISE[Math.floor(Math.random() * PRAISE.length)], 'good');
    render();
  }


  /* ---------- rest timer ---------- */
  var REST_KEY = 'trainlog-rest', restSec = 90, rest = { end: 0, total: 0, done: false, iv: 0, hide: 0 };
  try { var rv = parseInt(localStorage.getItem(REST_KEY), 10); if (rv === 0 || [45, 60, 90, 120, 180].indexOf(rv) >= 0) restSec = rv; } catch (e) { /* default */ }
  function restLabel() { return restSec ? restSec + ' с' : 'выкл'; }
  function mmss(ms) { var t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ':' + pad(t % 60); }
  function restEl() {
    var el = document.getElementById('rest');
    if (!el) {
      el = document.createElement('div'); el.id = 'rest'; el.className = 'rtimer'; el.hidden = true; el.setAttribute('role', 'timer');
      el.innerHTML = '<div class="t" id="rest-t">0:00</div><div class="l" id="rest-l">Отдых</div><div class="sp"></div>' +
        '<button class="sec" data-act="restadd" data-n="-15" aria-label="Минус 15 секунд">−15</button>' +
        '<button class="sec" data-act="restadd" data-n="15" aria-label="Плюс 15 секунд">+15</button>' +
        '<button class="sec" data-act="restskip" aria-label="Пропустить отдых">Пропуск</button>' +
        '<div class="bar"><span id="rest-b" style="width:0"></span></div>';
      document.body.appendChild(el);
    }
    return el;
  }
  function restStop() { try { localStorage.removeItem(RESTEND_KEY); } catch (e) { /* ok */ } clearInterval(rest.iv); rest.iv = 0; clearTimeout(rest.hide); var el = document.getElementById('rest'); if (el) { el.hidden = true; el.classList.remove('go'); } }
  var FX_KEY = 'trainlog-fx';
  function fxOn(k) { try { var v = localStorage.getItem(FX_KEY); return v === null ? true : v.indexOf(k) >= 0; } catch (e) { return true; } }
  function fxToggle(k) { try { var v = localStorage.getItem(FX_KEY), cur_ = v === null ? 'vs' : v; cur_ = cur_.indexOf(k) >= 0 ? cur_.replace(k, '') : cur_ + k; localStorage.setItem(FX_KEY, cur_); } catch (e) { /* не сохранилось */ } }
  function buzz() {
    if (fxOn('v')) try { if (navigator.vibrate) navigator.vibrate([220, 110, 220]); } catch (e) { /* no vibration */ }
    if (!fxOn('s')) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = new AC(), o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.35); setTimeout(function () { try { ac.close(); } catch (e) { /* closed */ } }, 600);
    } catch (e) { /* no audio */ }
  }
  function restTick() {
    var el = restEl(), left = rest.end - Date.now();
    document.getElementById('rest-b').style.width = Math.min(100, Math.max(0, Math.round((1 - left / rest.total) * 100))) + '%';
    if (left <= 0) {
      if (!rest.done) {
        rest.done = true; el.classList.add('go');
        document.getElementById('rest-t').textContent = 'Пора'; document.getElementById('rest-l').textContent = 'Пора на подход';
        buzz(); clearInterval(rest.iv); rest.iv = 0; rest.hide = setTimeout(restStop, 7000);
      }
    } else document.getElementById('rest-t').textContent = mmss(left);
  }
  function restFor(name) { var c = name ? state.exset[name] : null; return c && c.rest !== undefined ? c.rest : restSec; }
  function startRest(name) {
    var rs = restFor(name);
    if (!rs) return;
    restStop();
    rest.total = rs * 1000; rest.end = Date.now() + rest.total; rest.done = false;
    var el = restEl(); el.hidden = false; el.classList.remove('go'); document.getElementById('rest-l').textContent = 'Отдых';
    try { localStorage.setItem(RESTEND_KEY, JSON.stringify({ end: rest.end, total: rest.total })); } catch (e) { /* ok */ }
    restTick(); rest.iv = setInterval(restTick, 250);
  }
  function resumeRest() {
    try {
      var o = JSON.parse(localStorage.getItem(RESTEND_KEY) || 'null');
      if (!o || !isFinite(o.end) || !isFinite(o.total) || o.end <= Date.now() || o.total > 600000) { localStorage.removeItem(RESTEND_KEY); return; }
      rest.total = o.total; rest.end = o.end; rest.done = false;
      var el = restEl(); el.hidden = false; el.classList.remove('go'); document.getElementById('rest-l').textContent = 'Отдых';
      restTick(); rest.iv = setInterval(restTick, 250);
    } catch (e) { /* ok */ }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && rest.iv) restTick(); });
  document.addEventListener('change', function (e) {
    var t = e.target, sx = cur();
    if (t && t.dataset && t.dataset.note !== undefined && sx && sx.exercises[+t.dataset.note]) {
      var v = t.value.trim().slice(0, 200), ex = sx.exercises[+t.dataset.note];
      if (v) ex.note = v; else delete ex.note;
      persistSession(ui.date);
    }
  });
  function restAdd(n) {
    if (rest.done || !rest.iv) { if (rest.done) startRest(); return; }
    rest.end += n * 1000; rest.total = Math.max(1000, rest.total + n * 1000); restTick();
  }
  function cycleRest() {
    var o = [45, 60, 90, 120, 180, 0]; restSec = o[(o.indexOf(restSec) + 1) % o.length];
    try { localStorage.setItem(REST_KEY, String(restSec)); } catch (e) { /* not saved */ }
    if (!restSec) restStop();
    render();
  }

  /* ---------- programs ---------- */
  var PROGRAMS = [
    { id: 'x-push', n: 'Push', ex: ['Жим лёжа', 'Жим гантелей на наклонной скамье', 'Жим в Хаммере', 'Брусья в тренажере', 'Махи в тренажере'] },
    { id: 'x-pull', n: 'Pull', ex: ['Подтягивания с весом', 'Тяга верхнего блока', 'Тяга в горизонте', 'Задняя дельта', 'Арм курл'] },
    { id: 'x-legs', n: 'Legs', ex: ['Приседания в гаке', 'Жим ногами', 'Разведения ноги', 'Сгибание ног', 'Подъём на носки'] },
    { id: 'x-up', n: 'Верх тела', ex: ['Жим лёжа', 'Тяга в горизонте', 'Жим в Хаммере', 'Тяга верхнего блока', 'Арм курл'] },
    { id: 'x-low', n: 'Низ тела', ex: ['Приседания', 'Румынская тяга', 'Жим ногами', 'Сгибание ног', 'Подъём на носки'] },
    { id: 'x-full', n: 'Всё тело', ex: ['Приседания', 'Жим лёжа', 'Тяга в горизонте', 'Жим стоя', 'Подтягивания с весом'] }
  ];
  function allPrograms() { return state.programs.map(function (q) { return { id: q.id, n: q.n, ex: q.ex, own: true }; }).concat(PROGRAMS); }
  function progFold(exs) {
    var list = allPrograms();
    var body = list.map(function (q) {
      return '<div class="progrow"><button class="progbtn" data-act="startprog" data-id="' + esc(q.id) + '">' + esc(q.n) + (q.own ? ' · моя' : '') +
        '<span>' + q.ex.length + ' упр.: ' + esc(q.ex.slice(0, 3).join(', ')) + (q.ex.length > 3 ? '…' : '') + '</span></button>' +
        (q.own ? '<button class="ib ghost" data-act="progdel" data-id="' + esc(q.id) + '" aria-label="Удалить программу ' + esc(q.n) + '">' + ic('trash') + '</button>' : '') + '</div>';
    }).join('');
    if (exs.length) body += '<div class="inline"><div class="f"><input id="prog-name" autocomplete="off" aria-label="Название программы" placeholder="Сохранить этот день как программу" value="' + esc(ui.progName) + '"></div>' +
      '<button class="sec" data-act="progsave" aria-label="Сохранить программу">' + ic('plus') + 'Сохранить</button></div>';
    return fold('prog', false, 'repeat', 'Начать по программе', state.programs.length ? 'моих: ' + state.programs.length : 'Push, Pull, Legs…', body);
  }
  function startProgram(id) {
    var q = allPrograms().filter(function (x) { return x.id === id; })[0]; if (!q) return;
    var sess = ensure(ui.date), n = 0;
    q.ex.forEach(function (name) {
      if (sess.exercises.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) return;
      var known = PRESETS.concat(usedNames()).filter(function (z) { return z.toLowerCase() === name.toLowerCase(); })[0];
      sess.exercises.push({ name: known || name, sets: [] }); n++;
    });
    if (dayType(ui.date) === 'rest') { if ('train' === state.plan.week[wIdx(ui.date)]) delete state.plan.days[ui.date]; else state.plan.days[ui.date] = 'train'; persistPlan(); }
    persistSession(ui.date);
    ui.fold.prog = false; ui.tab = 'today'; ui.sub = ''; render(); window.scrollTo(0, 0);
    setMsg(n ? 'Программа «' + q.n + '»: добавлено упражнений ' + n + '.' : 'Все упражнения программы уже в тренировке.');
  }
  function saveProgram() {
    var s = cur(), name = ui.progName.trim().replace(/\s+/g, ' ');
    if (!s || !s.exercises.length) { setMsg('Сначала добавь упражнения.'); return; }
    if (!name) { setMsg('Впиши название программы.'); return; }
    var ex = s.exercises.map(function (e) { return e.name; });
    var old = state.programs.filter(function (q) { return q.n.toLowerCase() === name.toLowerCase(); })[0];
    if (old) old.ex = ex; else state.programs.push({ id: 'p' + Date.now().toString(36), n: name.slice(0, 40), ex: ex });
    persistPrograms(); ui.progName = ''; render(); setMsg('Программа сохранена: ' + name + '.');
  }


  /* ---------- muscle map ---------- */
  var MM = [
    { id: 'chest_up', g: 'chest', n: 'Грудь (верх)', s: 'Верх' }, { id: 'chest_mid', g: 'chest', n: 'Грудь (середина)', s: 'Середина' }, { id: 'chest_low', g: 'chest', n: 'Грудь (низ)', s: 'Низ' },
    { id: 'delt_front', g: 'shoulders', n: 'Плечи (передние дельты)', s: 'Передние дельты' }, { id: 'delt_side', g: 'shoulders', n: 'Плечи (средние дельты)', s: 'Средние дельты' }, { id: 'delt_rear', g: 'shoulders', n: 'Плечи (задние дельты)', s: 'Задние дельты' },
    { id: 'traps', g: 'back', n: 'Спина (трапеции)', s: 'Трапеции', nw: 1 }, { id: 'lats', g: 'back', n: 'Спина (широчайшие)', s: 'Широчайшие' }, { id: 'midback', g: 'back', n: 'Спина (середина)', s: 'Середина' }, { id: 'lowback', g: 'back', n: 'Поясница', s: 'Поясница', nw: 1 },
    { id: 'biceps', g: 'arms', n: 'Бицепс', s: 'Бицепс' }, { id: 'triceps', g: 'arms', n: 'Трицепс', s: 'Трицепс' }, { id: 'forearms', g: 'arms', n: 'Предплечья', s: 'Предплечья' },
    { id: 'abs_up', g: 'abs', n: 'Пресс (верх)', s: 'Верх' }, { id: 'abs_low', g: 'abs', n: 'Пресс (низ)', s: 'Низ' }, { id: 'obliques', g: 'abs', n: 'Косые мышцы', s: 'Косые', nw: 1 },
    { id: 'quads', g: 'legs', n: 'Квадрицепс', s: 'Квадрицепс' }, { id: 'adductors', g: 'legs', n: 'Приводящие', s: 'Приводящие', nw: 1 }, { id: 'hamstrings', g: 'legs', n: 'Бицепс бедра', s: 'Бицепс бедра' },
    { id: 'glutes', g: 'legs', n: 'Ягодицы', s: 'Ягодицы' }, { id: 'calves', g: 'legs', n: 'Икры', s: 'Икры' }
  ];
  var MM_GROUPS = [['chest', 'Грудь'], ['shoulders', 'Плечи'], ['back', 'Спина'], ['arms', 'Руки'], ['abs', 'Пресс'], ['legs', 'Ноги']];
  var MM_LEGACY = { chest: ['chest_up', 'chest_mid', 'chest_low'], back: ['lats', 'midback'], shoulders: ['delt_front', 'delt_side', 'delt_rear'], abs: ['abs_up', 'abs_low'] };
  var MM_IDS = MM.map(function (m) { return m.id; });
  function mmName(id) { return MM.filter(function (m) { return m.id === id; })[0].n; }
  var MM_RULES = [
    [/сведени[а-я]*\s+ног|приводящ|adductor/, ['adductors'], []],
    [/разведени[а-я]*\s+ног|отведени[а-я]*\s+ног|abduct/, ['glutes'], []],
    [/сгибани[а-я]*\s+ног|^сгибание$|leg curl/, ['hamstrings'], []],
    [/разгибани[а-я]*\s+ног|leg extension/, ['quads'], []],
    [/носк|икр|calf/, ['calves'], []],
    [/прям[а-я]+ ног|румын|stiff|\brdl/, ['hamstrings', 'glutes'], ['lowback']],
    [/сумо/, ['quads', 'glutes', 'adductors'], ['hamstrings', 'lowback']],
    [/присед|жим ногами|гак|выпад|болгар|зашагив|squat|leg press|lunge/, ['quads'], ['glutes', 'adductors']],
    [/становая|deadlift/, ['hamstrings', 'glutes', 'lowback'], ['traps', 'midback', 'quads', 'forearms']],
    [/ягодич|мост|hip thrust/, ['glutes'], ['hamstrings']],
    [/гиперэкстенз/, ['lowback'], ['glutes', 'hamstrings']],
    [/кос[а-я]+ мышц|боков[а-я]+ скручиван|русск[а-я]+ скрутк|наклон[а-я]* в сторон|боков[а-я]+ планк/, ['obliques'], ['abs_up']],
    [/подъем ног|уголок|складк|реверс[а-я]* скручиван/, ['abs_low'], ['abs_up']],
    [/планк|plank|ролик/, ['abs_up', 'abs_low'], ['obliques']],
    [/пресс|скручиван|crunch/, ['abs_up'], ['abs_low']],
    [/задн[а-я]+ дельт|обратн[а-я]+ разведен|реверс|к лицу|face pull|мах[а-я]* [а-я ]*наклон|разведени[а-я]* [а-я ]*наклон|rear delt/, ['delt_rear'], ['midback', 'traps']],
    [/подбородк/, ['delt_side', 'traps'], ['biceps']],
    [/шраг|shrug/, ['traps'], ['delt_side', 'forearms']],
    [/мах[а-я]* [а-я ]*(вперед|перед собой)|подъем[а-я]* [а-я ]*перед собой|front raise/, ['delt_front'], ['delt_side']],
    [/мах|в стороны|боков[а-я]+ подъем|lateral raise/, ['delt_side'], ['traps']],
    [/бицепс|курл|подъем штанги|молот|curl/, ['biceps'], ['forearms']],
    [/брусья|на брусьях/, ['triceps', 'chest_low'], ['chest_mid', 'delt_front']],
    [/трицепс|французск|разгибани[а-я]*\s+рук|жим узк|узким хватом|pushdown/, ['triceps'], ['chest_mid', 'delt_front']],
    [/обратн[а-я]+ наклон|головой вниз|decline/, ['chest_low'], ['chest_mid', 'triceps']],
    [/наклонн|incline/, ['chest_up'], ['chest_mid', 'delt_front', 'triceps']],
    [/жим стоя|жим[а-я ]*сидя|армейск|над головой|overhead|arnold|арнольд|дельт|плеч/, ['delt_front', 'delt_side'], ['triceps', 'traps']],
    [/отжиман|push.?up/, ['chest_mid'], ['chest_low', 'delt_front', 'triceps']],
    [/сведени|бабочк|кроссовер|разведени|\bfly|pec deck/, ['chest_mid'], ['chest_up', 'chest_low']],
    [/жим[а-я ]*леж|жим гантел|хаммер|жим от груди|жим в тренажер|bench/, ['chest_mid'], ['chest_up', 'chest_low', 'delt_front', 'triceps']],
    [/пуловер|pullover/, ['lats'], ['chest_mid', 'triceps']],
    [/(^|\s)вис($|\s)|dead hang|фермер|farmer|удержани[а-я]* хвата/, ['forearms'], ['lats']],
    [/подтягив|pull.?up|chin.?up/, ['lats', 'forearms'], ['biceps', 'midback']],
    [/верхн[а-я]+ блок|lat pull/, ['lats'], ['biceps', 'midback', 'forearms']],
    [/тяга|\brow/, ['midback', 'lats'], ['biceps', 'lowback', 'delt_rear', 'traps', 'forearms']],
    [/предплеч|запяст/, ['forearms'], []]
  ];
  function guessMuscles(name) {
    var n = String(name).toLowerCase().replace(/ё/g, 'е').trim();
    for (var i = 0; i < MM_RULES.length; i++) if (MM_RULES[i][0].test(n)) return { p: MM_RULES[i][1].slice(), s: MM_RULES[i][2].slice(), known: true };
    return { p: [], s: [], known: false };
  }
  function musclesFor(name) {
    var o = state.mmap[name];
    if (o) return { p: o.p, s: o.s, known: true };
    var ce = catalogExercise(name);
    if (ce && (ce.muscles.p.length || ce.muscles.s.length)) return { p: ce.muscles.p, s: ce.muscles.s, known: true };
    return guessMuscles(name);
  }
  function mmText(m) {
    if (!m.p.length) return 'мышцы не определены';
    return m.p.map(mmName).join(', ') + (m.s.length ? ' · ещё: ' + m.s.map(function (g) { return mmName(g).toLowerCase(); }).join(', ') : '');
  }
  function pendCard() {
    var q = ui.pend;
    if (!q) return '';
    return '<section class="card pend"><p class="sub">' + (q.edit ? 'Мышцы упражнения' : 'Новое упражнение') + '</p><h3>' + esc(q.name) + '</h3>' +
      '<p class="fnote">' + (q.auto ? 'По названию приложение определило: <b>' + mmText(q.auto) + '</b>. Проверь и поправь, если нужно.' : 'По названию не получилось понять, на что оно. Выбери мышцы сам.') + '</p>' +
      MM_GROUPS.map(function (gr) {
        return '<p class="grp">' + gr[1] + '</p><div class="chips">' + MM.filter(function (m) { return m.g === gr[0]; }).map(function (m) {
          var st = q.p.indexOf(m.id) >= 0 ? 1 : q.s.indexOf(m.id) >= 0 ? 2 : 0;
          return '<button class="chip' + (st === 1 ? ' on' : st === 2 ? ' half' : '') + '" data-act="mmtoggle" data-g="' + m.id + '" aria-pressed="' + (st > 0) + '">' + m.s + (st === 1 ? ' · осн.' : st === 2 ? ' · вспом.' : '') + '</button>';
        }).join('') + '</div>';
      }).join('') +
      '<p class="fnote">Нажми на мышцу: первый раз основная (целый подход), второй раз вспомогательная (половина подхода), третий раз убрать.</p>' +
      '<div class="acts"><button class="pri" data-act="pendsave">' + (q.edit ? 'Сохранить' : 'Добавить в тренировку') + '</button><button class="sec" data-act="pendno">Отмена</button></div></section>';
  }
  function mmPeriod() { return ui.mmDays === 30 ? 30 : 7; }
  function mmLoad() {
    var days = mmPeriod(), load = {}, prev = {}, freq = {}, nf = {}, lw = {}, rn = {}, since = {}, used = {}, today = todayStr(), i;
    MM_IDS.forEach(function (id) { load[id] = 0; prev[id] = 0; freq[id] = 0; nf[id] = 0; lw[id] = 0; rn[id] = 0; since[id] = null; });
    for (i = 0; i < days * 2; i++) {
      var ss = state.sessions[addDays(today, -i)], cur_ = i < days;
      if (!ss) continue;
      ss.exercises.forEach(function (ex) {
        if (!ex.sets.length) return;
        var m = musclesFor(ex.name), n = ex.sets.length;
        if (cur_) used[ex.name] = 1;
        var near = 0, easy = 0, known = 0;
        ex.sets.forEach(function (st) { if (st.rir !== undefined && st.rir !== null) { known++; if (st.rir <= 3) near++; else easy++; } });
        m.p.forEach(function (g) {
          if (!cur_) { prev[g] += n; return; }
          load[g] += n; nf[g] += near; lw[g] += easy; rn[g] += known;
          if (since[g] === null || i < since[g]) since[g] = i;
          if (!freq[g + '_d']) freq[g + '_d'] = {};
          freq[g + '_d'][ss.date] = 1;
        });
        m.s.forEach(function (g) { if (cur_) load[g] += n * 0.5; else prev[g] += n * 0.5; });
      });
    }
    MM_IDS.forEach(function (id) { freq[id] = freq[id + '_d'] ? Object.keys(freq[id + '_d']).length : 0; });
    var wk = {};
    MM_IDS.forEach(function (id) { wk[id] = load[id] * 7 / days; });
    return { week: wk, raw: load, prev: prev, freq: freq, nf: nf, lw: lw, rn: rn, since: since, used: Object.keys(used) };
  }
  function mmDetail(L, id) {
    var out = [], f = L.freq[id], d = Math.round((L.raw[id] - L.prev[id]) * 10) / 10;
    if (f) out.push(f + ' ' + (f === 1 ? 'тренировка' : f < 5 ? 'тренировки' : 'тренировок'));
    if (L.prev[id] > 0 || L.raw[id] > 0) out.push((d > 0 ? '+' : '') + fmtNum(d) + ' к прошлому периоду');
    if (L.rn[id]) out.push('RIR 0–3: ' + L.nf[id] + ' из ' + L.rn[id]);
    if (L.lw[id]) out.push('лёгких: ' + L.lw[id]);
    if (L.since[id] !== null) out.push(L.since[id] === 0 ? 'нагрузка сегодня' : 'пауза ' + L.since[id] + ' дн.');
    return out.join(' · ');
  }
  function mmLevel(w) { return w <= 0 ? 0 : w < 4 ? 1 : w < 10 ? 2 : 3; }
  var MM_LV = ['нет нагрузки', 'низкая', 'средняя', 'высокая'];
  var ARM = 'M20 61 Q17 71 18.5 81 L26 81 Q28 71 30 59 Z';
  var FARM = 'M18 83 Q15 96 14.5 108 L21 109 Q25 97 26.5 83 Z';
  var DELT = 'M33 36 Q23 36 20 47 Q19 55 23 60 L30 56 Q30 46 36 41 Z';
  var CHEST_P = 'M36 40 Q43 37 49.2 41 L49.2 57 Q41 60 33 55 Q32 46 36 40 Z';
  var ABS_P = 'M40.5 59 L49.2 59 L49.2 93 Q43 93 40 87 Q39 72 40.5 59 Z';
  var QUAD_P = 'M34 97 Q31 122 33.5 143 L47 143 Q49.2 120 49.2 97 Z';
  var BACK_P = 'M36.5 46 Q36 66 38.5 82 Q42 94 49.2 92 L49.2 58 Q42 56 36.5 46 Z';
  var TRAP_P = 'M49.2 28 Q43 33 36 38 Q41 45 45 51 L49.2 55 Z';
  function box(x1, y1, x2, y2) { var e = 0.35; return 'M' + (x1 + e) + ' ' + (y1 + e) + ' H' + (x2 - e) + ' V' + (y2 - e) + ' H' + (x1 + e) + ' Z'; }
  /* [id, shape, optional clip region that cuts the shape into parts] */
  var MM_FRONT = [
    ['delt_side', DELT, box(14, 30, 27, 64)], ['delt_front', DELT, box(27, 30, 40, 64)],
    ['chest_up', CHEST_P, box(28, 34, 50, 46)], ['chest_mid', CHEST_P, box(28, 46, 50, 53)], ['chest_low', CHEST_P, box(28, 53, 50, 62)],
    ['abs_up', ABS_P, box(38, 56, 50, 73)], ['abs_low', ABS_P, box(38, 73, 50, 96)],
    ['obliques', 'M36.5 58 L40 59 Q38.6 72 39.6 87 Q40.6 93 38 94 Q36 76 36.5 58 Z'],
    ['biceps', ARM], ['forearms', FARM],
    ['quads', QUAD_P], ['adductors', QUAD_P, 'M43.5 96 H50 V138 H46 Q43.5 120 43.5 96 Z']];
  var MM_BACK = [
    ['delt_side', DELT, box(14, 30, 27, 64)], ['delt_rear', DELT, box(27, 30, 40, 64)],
    ['lats', BACK_P, 'M30 40 L43.4 50 L42.6 73.6 L39.6 73.6 L39.6 96 L30 96 Z'], ['midback', BACK_P, box(43, 50, 50, 74)], ['lowback', BACK_P, box(40, 74, 50, 96)],
    ['traps', TRAP_P], ['triceps', ARM], ['forearms', FARM],
    ['glutes', 'M34 95 Q31 108 38 117 Q44 119 49.2 116 L49.2 95 Z'], ['hamstrings', 'M34 120 Q32 134 34 148 L47 148 Q49.2 134 49.2 119 Z'],
    ['calves', 'M34 151 Q31 172 36 194 L45 194 Q48 172 46.5 151 Z']];
  function mmFigure(view, lv, sel) {
    var base = '<path class="bd" d="M45 25 L50 25 L50 33 L44 33 Z M33 37 L50 35 L50 94 L38 94 Q36 70 34 56 Z M13.5 111 Q14 119 18 119 Q22 118 22 110 Z M34 146 Q32 170 36 197 L44 197 Q46 170 46 146 Z M35 199 L45 199 L46 206 L32 206 Z"/>';
    var list = view === 'front' ? MM_FRONT : MM_BACK, defs = '', n = 0;
    var half = base + list.map(function (m) {
      var cls = 'mu mu' + lv[m[0]];
      if (!m[2]) return '<path class="' + cls + (sel === m[0] ? ' on' : '') + '" data-act="mmsel" data-m="' + m[0] + '" d="' + m[1] + '"/>';
      var id = 'cp' + view.charAt(0) + (n++);
      defs += '<clipPath id="' + id + '"><path d="' + m[2] + '"/></clipPath>';
      return '<path class="' + cls + (sel === m[0] ? ' on' : '') + '" data-act="mmsel" data-m="' + m[0] + '" clip-path="url(#' + id + ')" d="' + m[1] + '"/>';
    }).join('');
    return '<svg' + (sel ? ' class="dim"' : '') + ' viewBox="0 0 100 208" role="img" aria-label="' + (view === 'front' ? 'Вид спереди' : 'Вид сзади') + '"><defs>' + defs + '</defs>' +
      '<ellipse class="bd" cx="50" cy="14" rx="9" ry="11"/><g>' + half + '</g><g transform="translate(100 0) scale(-1 1)">' + half + '</g></svg>';
  }
  function mmWarn(id) { return !MM.filter(function (m) { return m.id === id; })[0].nw; }
  function lowList(L) { return MM_IDS.filter(function (id) { return mmWarn(id) && mmLevel(L.week[id]) <= 1; }); }
  function mmBody() {
    var L = mmLoad(), lv = {}, rows = [];
    MM_IDS.forEach(function (id) { lv[id] = mmLevel(L.week[id]); });
    var order = MM_IDS.filter(function (id) { return L.raw[id] > 0; }).sort(function (a, b) { return L.week[b] - L.week[a]; });
    var mx = order.length ? Math.max(10, L.week[order[0]]) : 10;
    order.forEach(function (id) {
      rows.push('<div class="mmrow l' + lv[id] + (ui.mmSel === id ? ' on' : '') + '" data-act="mmsel" data-m="' + id + '"><span>' + mmName(id) + '</span><b>' + fmtNum(Math.round(L.raw[id] * 10) / 10) + '<small>' + MM_LV[lv[id]] + '</small></b><p class="mmsub">' + mmDetail(L, id) + '</p><div class="meter"><span style="width:' + Math.round(L.week[id] / mx * 100) + '%"></span></div></div>');
    });
    var lowIds = lowList(L), low = lowIds.map(mmName), lowTxt = low.length > 6 ? low.slice(0, 6).join(', ') + ' и ещё ' + (low.length - 6) : low.join(', ');
    var any = order.length > 0;
    var seg = '<div class="seg" role="group" aria-label="Период">' + [7, 30].map(function (d) {
      return '<button data-act="mmdays" data-d="' + d + '" aria-pressed="' + (mmPeriod() === d) + '">' + (d === 7 ? '7 дней' : '30 дней') + '</button>';
    }).join('') + '</div>';
    var sel = L.used.length ? fold('mmx', false, 'list', 'Какое упражнение на какую мышцу', '', '<p class="fnote">Если приложение определило неверно, нажми «Изменить».</p>' + L.used.sort().map(function (n) {
      return '<div class="mmex"><span>' + esc(n) + '<small class="mn">' + mmText(musclesFor(n)) + '</small></span><button class="sec" data-act="mmedit" data-n="' + esc(n) + '">Изменить</button></div>';
    }).join('')) : '';
    var sel = ui.mmSel && lv[ui.mmSel] !== undefined ? ui.mmSel : null;
    var tot = 0, act = 0; MM_IDS.forEach(function (id) { if (L.raw[id] > 0) act++; });
    var sets = 0, days = mmPeriod(), t0 = todayStr(), q;
    for (q = 0; q < days; q++) { var s0 = state.sessions[addDays(t0, -q)]; if (s0) s0.exercises.forEach(function (ex) { sets += ex.sets.length; }); }
    var top = order.length ? mmName(order[0]) : '—';
    var stat = '<div class="mmstat"><div><b>' + sets + '</b><span>подходов</span></div><div><b>' + act + '/' + MM_IDS.length + '</b><span>мышц в работе</span></div><div><b>' + (any ? '' : '') + (order.length ? Math.round(L.week[order[0]] * 10) / 10 : 0) + '</b><span>макс. в неделю</span></div></div>';
    var pick = '<div class="mmpick">' + (sel ? '<b>' + mmName(sel) + '</b><span>' + fmtNum(Math.round(L.raw[sel] * 10) / 10) + ' подх.</span><em class="l' + lv[sel] + '">' + MM_LV[lv[sel]] + '</em><small class="mmsub">' + mmDetail(L, sel) + '</small>' : 'Нажми на мышцу, чтобы увидеть нагрузку') + '</div>';
    return seg + stat + (sel ? mmHero(L, sel) : '') + '<div class="mmfig"><figure>' + mmFigure('front', lv, sel) + '<figcaption>СПЕРЕДИ</figcaption></figure><figure>' + mmFigure('back', lv, sel) + '<figcaption>СЗАДИ</figcaption></figure></div>' + pick +
      (sel ? mmExList(sel) : '') + '<div class="mmleg"><span><i class="mu0" style="background:#35353c"></i>нет</span><span><i class="mu1"></i>низкая</span><span><i class="mu2"></i>средняя</span><span><i class="mu3"></i>высокая</span></div>' +
      (any ? '<div class="mmwarn' + (low.length ? '' : ' ok') + '">' + (low.length ? 'Мало внимания: <b>' + lowTxt + '</b>.' : 'Нагрузка по всем частям ровная.') + '</div>' : '<div class="mmwarn">Запиши тренировку, и мышцы закрасятся.</div>') +
      '<div>' + rows.join('') + '</div>' +
      (any ? fold('mmh', false, 'info', 'Как считается', '', '<p class="fnote">Подходы за ' + (days === 7 ? '7 дней' : '30 дней') + ' без разминок, сравнение идёт с предыдущим таким же периодом. Это модельная оценка по выбранным упражнениям и введённым подходам, а не измерение роста мышц. Вспомогательные мышцы считаются за половину подхода. Уровень по подходам в неделю: до 4 низкая, до 10 средняя, от 10 высокая. Трапеции, поясница, косые и приводящие в «мало внимания» не попадают: они работают во многих упражнениях.</p>') : '');
  }
  function mmSummary() {
    var L = mmLoad(), low = lowList(L).map(mmName);
    if (!MM_IDS.some(function (id) { return L.raw[id] > 0; })) return '';
    return low.length > 3 ? 'мало: ' + low.slice(0, 2).join(', ') + '…' : low.length ? 'мало: ' + low.join(', ') : 'нагрузка ровная';
  }

  /* ---------- barcode scanner ---------- */
  var LB = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  var PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  function runsOf(bits) { var o = [], c = bits.charAt(0), n = 0; for (var i = 0; i < bits.length; i++) { if (bits.charAt(i) === c) n++; else { o.push(n); c = bits.charAt(i); n = 1; } } o.push(n); return o; }
  function inv(bits) { return bits.split('').map(function (x) { return x === '0' ? '1' : '0'; }).join(''); }
  var PL = LB.map(runsOf);
  var PR = LB.map(function (b) { return runsOf(inv(b)); });
  var PG = LB.map(function (b) { return runsOf(inv(b).split('').reverse().join('')); });
  function matchDigit(r, p, u, right) {
    var t = r[p] + r[p + 1] + r[p + 2] + r[p + 3];
    if (t < u * 5.2 || t > u * 8.8) return null;
    var best = null, k, j;
    function tryP(pat, g, d) {
      var e = 0;
      for (j = 0; j < 4; j++) { var x = r[p + j] * 7 / t - pat[j]; e += x * x; }
      if (!best || e < best.e) best = { d: d, g: g, e: e };
    }
    for (k = 0; k < 10; k++) { if (right) tryP(PR[k], false, k); else { tryP(PL[k], false, k); tryP(PG[k], true, k); } }
    return best && best.e < 1.6 ? best : null;
  }
  function checkOK(d) {
    var sum = 0, n = d.length - 1;
    for (var i = 0; i < n; i++) sum += d[n - 1 - i] * (i % 2 === 0 ? 3 : 1);
    return (10 - sum % 10) % 10 === d[n];
  }
  function eanAt(r, j, half) {
    var need = 3 + half * 4 + 5 + half * 4 + 3, k;
    if (j + need > r.length) return null;
    var u = (r[j] + r[j + 1] + r[j + 2]) / 3;
    if (u < 1) return null;
    for (k = 0; k < 3; k++) if (Math.abs(r[j + k] - u) > u * 0.55) return null;
    var p = j + 3, digits = [], par = '', d;
    for (k = 0; k < half; k++) { d = matchDigit(r, p, u, false); if (!d) return null; digits.push(d.d); par += d.g ? 'G' : 'L'; p += 4; }
    for (k = 0; k < 5; k++) if (Math.abs(r[p + k] - u) > u * 0.7) return null;
    p += 5;
    for (k = 0; k < half; k++) { d = matchDigit(r, p, u, true); if (!d) return null; digits.push(d.d); p += 4; }
    for (k = 0; k < 3; k++) if (Math.abs(r[p + k] - u) > u * 0.7) return null;
    var all;
    if (half === 6) { var f = PAR.indexOf(par); if (f < 0) return null; all = [f].concat(digits); }
    else { if (par !== 'LLLL') return null; all = digits; }
    return checkOK(all) ? all.join('') : null;
  }
  function scanRuns(r, firstBlack) {
    for (var j = 0; j < r.length - 40; j++) {
      if (((j % 2) === 0) !== firstBlack) continue;
      var c = eanAt(r, j, 6) || eanAt(r, j, 4);
      if (c) return c;
    }
    return null;
  }
  function decodeRow(g) {
    var n = g.length, i, mn = 255, mx = 0, sm = new Array(n);
    for (i = 0; i < n; i++) { sm[i] = (g[Math.max(0, i - 1)] + 2 * g[i] + g[Math.min(n - 1, i + 1)]) / 4; if (sm[i] < mn) mn = sm[i]; if (sm[i] > mx) mx = sm[i]; }
    if (mx - mn < 40) return null;
    var ths = [(mn + mx) / 2, mn + (mx - mn) * 0.4, mn + (mx - mn) * 0.6];
    for (var q = 0; q < ths.length; q++) {
      var t = ths[q], runs = [], cur = sm[0] < t, len = 0, first = cur;
      for (i = 0; i < n; i++) { var b = sm[i] < t; if (b === cur) len++; else { runs.push(len); len = 1; cur = b; } }
      runs.push(len);
      var res = scanRuns(runs, first);
      if (res) return res;
      var lastBlack = (runs.length - 1) % 2 === 0 ? first : !first;
      res = scanRuns(runs.slice().reverse(), lastBlack);
      if (res) return res;
    }
    return null;
  }
  function decodeEAN(img) {
    var w = img.width, h = img.height, d = img.data;
    for (var k = 0; k < 17; k++) {
      var y = Math.round(h * (0.3 + 0.4 * (k % 2 ? 16 - (k >> 1) : k >> 1) / 16)), g = new Array(w);
      for (var x = 0; x < w; x++) { var o = (y * w + x) * 4; g[x] = (d[o] * 3 + d[o + 1] * 6 + d[o + 2]) / 10; }
      var c = decodeRow(g);
      if (c) return c;
    }
    return null;
  }
  var scan = { stream: null, timer: 0, busy: false };
  function stopScan() {
    clearTimeout(scan.timer); scan.timer = 0; scan.busy = false;
    if (scan.stream) { scan.stream.getTracks().forEach(function (t) { t.stop(); }); scan.stream = null; }
    var o = document.getElementById('scan');
    if (o) o.remove();
  }
  function startScan(done) {
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { setMsg('Камера здесь недоступна. Впиши цифры кода вручную.'); return; }
    stopScan();
    var o = document.createElement('div');
    o.id = 'scan'; o.className = 'scan'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Сканер кода');
    o.innerHTML = '<video playsinline muted autoplay></video><div class="frame"></div><p class="cap">Наведи камеру на штрихкод и держи ровно</p><button class="sec x" id="scan-x">Закрыть</button>';
    document.body.appendChild(o);
    document.getElementById('scan-x').onclick = stopScan;
    var video = o.querySelector('video'), cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), det = null;
    try { if ('BarcodeDetector' in window) det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code'] }); } catch (e) { det = null; }
    function finish(code) { stopScan(); done(code); }
    function tick() {
      if (!scan.stream) return;
      scan.timer = setTimeout(tick, 120);
      if (scan.busy || video.readyState < 2 || !video.videoWidth) return;
      scan.busy = true;
      var w = Math.min(960, video.videoWidth), h = Math.round(video.videoHeight * w / video.videoWidth), code = null;
      cv.width = w; cv.height = h; cx.drawImage(video, 0, 0, w, h);
      try { code = decodeEAN(cx.getImageData(0, 0, w, h)); } catch (e) { code = null; }
      if (code) { finish(code); return; }
      if (det) det.detect(cv).then(function (r) { scan.busy = false; if (r && r.length && scan.stream) finish(r[0].rawValue); }).catch(function () { scan.busy = false; });
      else scan.busy = false;
    }
    md.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (st) {
      if (!document.getElementById('scan')) { st.getTracks().forEach(function (t) { t.stop(); }); return null; }
      scan.stream = st; video.srcObject = st;
      return video.play().then(tick);
    }).catch(function (err) {
      stopScan();
      setMsg(err && err.name === 'NotAllowedError' ? 'Нет доступа к камере. Разреши его в настройках браузера или впиши цифры кода вручную.' : 'Не получилось включить камеру. Впиши цифры кода вручную.');
    });
  }
  function setNote(t) { ui.nfNote = t; var el = document.getElementById('nf-note'); if (el) el.textContent = t; }
  function lookupOFF(code) {
    setNote('Ищу в открытой базе Open Food Facts…');
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
    fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=product_name,product_name_ru,nutriments,brands', ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.json(); })
      .then(function (j) {
        clearTimeout(to);
        if (ui.nf.bc !== code) return;
        var pr = j && j.status === 1 && j.product, nu = pr && pr.nutriments;
        if (!pr) { setNote('В открытой базе такого кода нет. Впиши название и цифры с упаковки, код сохранится.'); return; }
        var name = pr.product_name_ru || pr.product_name || '';
        var kc = nu ? (isFinite(nu['energy-kcal_100g']) ? +nu['energy-kcal_100g'] : isFinite(nu['energy_100g']) ? +nu['energy_100g'] / 4.184 : NaN) : NaN;
        var pt = nu && isFinite(nu['proteins_100g']) ? +nu['proteins_100g'] : NaN;
        var ft = nu && isFinite(nu['fat_100g']) ? +nu['fat_100g'] : NaN, cr = nu && isFinite(nu['carbohydrates_100g']) ? +nu['carbohydrates_100g'] : NaN;
        if (!ui.nf.n && name) ui.nf.n = String(name).slice(0, 60);
        if (ui.nf.k === '' && !isNaN(kc)) ui.nf.k = String(Math.round(kc));
        if (ui.nf.p === '' && !isNaN(pt)) ui.nf.p = fmtNum(Math.round(pt * 10) / 10);
        if (ui.nf.f === '' && !isNaN(ft)) ui.nf.f = fmtNum(Math.round(ft * 10) / 10);
        if (ui.nf.c === '' && !isNaN(cr)) ui.nf.c = fmtNum(Math.round(cr * 10) / 10);
        function ofv(key) { return nu && isFinite(nu[key + '_100g']) ? Math.round(+nu[key + '_100g'] * 100) / 100 : NaN; }
        [['fi', 'fiber'], ['su', 'sugars'], ['sa', 'salt'], ['sf', 'saturated-fat']].forEach(function (x) { var v = ofv(x[1]); if (ui.nf[x[0]] === '' && !isNaN(v)) ui.nf[x[0]] = String(v).replace('.', ','); });
        if (!ui.nf.br && pr.brands) ui.nf.br = String(pr.brands).split(',')[0].trim().slice(0, 40);
        ui.nf.src = 'off'; if (nfHasExtra(ui.nf)) ui.nfMore = true;
        setNote('Нашёл в Open Food Facts. Сверь цифры с упаковкой и сохрани.');
        if (ui.foodNew) render();
      })
      .catch(function () { clearTimeout(to); if (ui.nf.bc === code) setNote('Не получилось связаться с открытой базой. Впиши название и цифры с упаковки, код сохранится.'); });
  }
  function handleCode(raw) {
    var code = String(raw || '').trim().slice(0, 64);
    if (!code) { setMsg('Впиши цифры кода.'); return; }
    var own = state.foods.filter(function (f) { return f.bc === code; })[0];
    ui.foodOpen = true; ui.codeIn = '';
    if (own) { ui.foodNew = false; ui.foodSel = own.id; ui.foodG = '100'; render(); setMsg('Нашёл в твоих продуктах: ' + own.n + '.'); return; }
    if (!ui.foodNew) { ui.foodNew = true; ui.foodSel = null; ui.nf = newNf(code); } else ui.nf.bc = code;
    ui.nfNote = '';
    render();
    if (/^\d{8,14}$/.test(code)) lookupOFF(code);
    else setNote('Код сохранится вместе с продуктом. Впиши название и цифры с упаковки.');
  }
  function nfU() { return ui.nf.bs === 'ml' ? '100 мл' : '100 г'; }
  function nfMoreHtml() {
    var open = ui.nfMore || nfHasExtra(ui.nf);
    var h = '<div><button class="linkbtn" data-act="nfmore">' + (open ? 'Скрыть подробности' : 'Ещё: клетчатка, сахар, соль, бренд…') + '</button></div>';
    if (!open) return h;
    return h + '<div class="chiprow"><span class="lbl">Значения</span>' + chipBtn('nfbs', 'data-v="g"', 'на 100 г', ui.nf.bs !== 'ml') + chipBtn('nfbs', 'data-v="ml"', 'на 100 мл', ui.nf.bs === 'ml') + '</div>' +
      '<div class="entry" style="margin:0"><div class="f"><span>Клетчатка, г</span><input id="nf-fi" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.fi) + '"></div>' +
      '<div class="f"><span>Сахар, г</span><input id="nf-su" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.su) + '"></div>' +
      '<div class="f"><span>Соль, г</span><input id="nf-sa" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.sa) + '"></div>' +
      '<div class="f"><span>Насыщенные жиры, г</span><input id="nf-sf" inputmode="decimal" autocomplete="off" value="' + esc(ui.nf.sf) + '"></div></div>' +
      '<div class="entry" style="margin:0"><div class="f"><span>Бренд</span><input id="nf-br" autocomplete="off" value="' + esc(ui.nf.br) + '"></div>' +
      '<div class="f"><span>Категория</span><input id="nf-cat" autocomplete="off" placeholder="Молочное, крупы…" value="' + esc(ui.nf.cat) + '"></div></div>' +
      '<p class="fnote">Пустое поле значит «нет данных», а не ноль. Соль, не натрий: если на упаковке натрий, умножь его на 2,5.</p>';
  }
  function nfDupHtml() {
    var d = ui.nfDup; if (!d) return '';
    var f = state.foods.filter(function (x) { return x.id === d.id; })[0]; if (!f) return '';
    return '<div class="warn"><p><b>' + (d.s >= 95 ? 'Это почти точно уже сохранённый продукт: ' : 'Похоже на уже сохранённый продукт: ') + esc(f.n) + '</b> (сходство ' + d.s + ' из 100). Открыть его или сохранить как отдельный?</p><div class="acts"><button class="sec" data-act="dupopen" data-id="' + esc(f.id) + '">Открыть найденный</button><button class="pri" data-act="dupforce">Сохранить отдельно</button></div></div>';
  }
  function saveFood() {
    var nf = ui.nf, n = nf.n.trim().replace(/\s+/g, ' '), bc = nf.bc.trim().slice(0, 64), U = nfU();
    function opt(t, mx) { t = String(t).trim(); if (t === '') return undefined; var v = num(t); return isNaN(v) || v < 0 || v > mx ? NaN : v; }
    var k = opt(nf.k, 900), p = opt(nf.p, 100), fa = opt(nf.f, 100), cb = opt(nf.c, 100);
    var ext = {}; var extBad = false;
    NF_EXTRA.forEach(function (x) { var v = opt(nf[x[0]], 100); if (Number.isNaN(v)) extBad = true; else if (v !== undefined) ext[x[0]] = Math.round(v * 100) / 100; });
    if (!n) { setMsg('Впиши название продукта.'); return; }
    if (Number.isNaN(k)) { setMsg('Калории на ' + U + ': число от 0 до 900.'); return; }
    if (Number.isNaN(p) || Number.isNaN(fa) || Number.isNaN(cb)) { setMsg('Белки, жиры и углеводы на ' + U + ': числа от 0 до 100.'); return; }
    if (extBad) { setMsg('Клетчатка, сахар, соль и насыщенные жиры: числа от 0 до 100.'); return; }
    if (k === undefined) {
      if (p === undefined && fa === undefined && cb === undefined) { setMsg('Впиши калории или БЖУ на ' + U + '.'); return; }
      k = 4 * (p || 0) + 9 * (fa || 0) + 4 * (cb || 0);
      if (k > 900) { setMsg('По БЖУ получается больше 900 ккал на ' + U + '. Проверь цифры.'); return; }
    }
    var cand = { n: n, k: r1(k), p: r1(p || 0) };
    if (fa !== undefined) cand.f = r1(fa);
    if (cb !== undefined) cand.c = r1(cb);
    Object.keys(ext).forEach(function (x) { cand[x] = ext[x]; });
    if (bc) cand.bc = bc;
    if (nf.br.trim()) cand.br = nf.br.trim().slice(0, 40);
    if (nf.cat.trim()) cand.cat = nf.cat.trim().slice(0, 30);
    if (nf.bs === 'ml') cand.bs = 'ml';
    var val = validateFood(cand);
    if (val.err.length) { setMsg(val.err[0]); return; }
    var ex = ui.nfEditId ? state.foods.filter(function (f) { return f.id === ui.nfEditId; })[0] : state.foods.filter(function (f) { return (bc && f.bc === bc) || f.n.toLowerCase() === n.toLowerCase(); })[0];
    if (!ex && !ui.nfForce) {
      var d = findDup(cand, null);
      if (d) { ui.nfDup = { id: d.f.id, s: d.s }; render(); return; }
    }
    var f = ex || { id: 'c' + Date.now().toString(36) };
    var keepSrc = nf.src || (ex && ex.src) || 'user';
    Object.keys(f).forEach(function (kk) { if (kk !== 'id') delete f[kk]; });
    Object.keys(cand).forEach(function (kk) { f[kk] = cand[kk]; });
    f.src = keepSrc; f.dt = todayStr();
    if (!ex) state.foods.push(f);
    persistFoods();
    ui.foodNew = false; ui.foodSel = f.id; ui.foodG = '100'; ui.nf = newNf(''); ui.nfNote = ''; ui.nfDup = null; ui.nfForce = false; ui.nfEditId = null; ui.nfMore = false;
    render();
    setMsg('Продукт сохранён: ' + n + '.' + (val.warn.length ? ' Проверь: ' + val.warn[0] : ''));
  }
  /* ---------- Nutrition 2.0: model, search, duplicates, validation, catalog ---------- */
  var NF_EXTRA = [['fi', 'Клетчатка'], ['su', 'Сахар'], ['sa', 'Соль'], ['sf', 'Насыщенные жиры']];
  var SRC_NAME = { user: 'введено вручную', label: 'этикетка (фото)', off: 'Open Food Facts', imp: 'импорт файла' };
  function newNf(bc) { return { n: '', k: '', p: '', f: '', c: '', bc: bc || '', fi: '', su: '', sa: '', sf: '', br: '', cat: '', bs: 'g', src: '' }; }
  function nfFrom(f) {
    var o = newNf(f.bc || ''); o.n = f.n; o.k = fmtNum(f.k); o.p = fmtNum(f.p || 0);
    if (f.f !== undefined) o.f = fmtNum(f.f); if (f.c !== undefined) o.c = fmtNum(f.c);
    NF_EXTRA.forEach(function (x) { if (f[x[0]] !== undefined) o[x[0]] = String(f[x[0]]).replace('.', ','); });
    o.br = f.br || ''; o.cat = f.cat || ''; o.bs = f.bs === 'ml' ? 'ml' : 'g'; o.src = f.src || '';
    return o;
  }
  function nfHasExtra(o) { return !!(o.fi || o.su || o.sa || o.sf || o.br || o.cat || o.bs === 'ml'); }
  function per(f) { return f && f.bs === 'ml' ? '100 мл' : '100 г'; }
  function normName(s) { return nrm(s).replace(/[^a-zа-я0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  var TR_DI = [['shch', 'щ'], ['sch', 'щ'], ['zh', 'ж'], ['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['yu', 'ю'], ['ya', 'я'], ['yo', 'е'], ['ye', 'е']];
  var TR_ONE = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', j: 'й', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', c: 'к', y: 'ы', q: 'к', w: 'в', x: 'кс' };
  function toCyr(s) {
    if (!/[a-z]/.test(s)) return s;
    TR_DI.forEach(function (d) { s = s.split(d[0]).join(d[1]); });
    return s.replace(/[a-z]/g, function (ch) { return TR_ONE[ch] || ch; });
  }
  var CY_LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e', ю: 'yu', я: 'ya' };
  function toLat(s) { return s.replace(/[а-я]/g, function (ch) { return CY_LAT[ch] !== undefined ? CY_LAT[ch] : ch; }); }
  var SYN = { картошка: ['картофель'], картошки: ['картофель'], овсянка: ['овсяные', 'хлопья'], овсянки: ['овсяные', 'хлопья'], курица: ['куриная', 'курица'], курочка: ['курица'], гречка: ['гречневая', 'гречка'], макарошки: ['макароны'], спагетти: ['макароны'], паста: ['макароны'], яйца: ['яйцо'], молочко: ['молоко'], протеин: ['сывороточный', 'протеин'], whey: ['сывороточный', 'протеин'], вей: ['сывороточный', 'протеин'], йогурт: ['йогурт'], сливки: ['сметана'], помидоры: ['помидор'], томат: ['помидор', 'томатная'], томаты: ['помидор'], свинина: ['свинина'], говядина: ['говядина'], лосось: ['лосось', 'семга'], семга: ['лосось'], орехи: ['миндаль', 'грецкий'], шоколад: ['шоколад'], oats: ['овсяные'], rice: ['рис'], chicken: ['курица'] };
  function stem(t) { return t.length > 4 ? t.replace(/(ами|ями|ов|ев|ей|ой|ый|ий|ая|яя|ое|ее|ые|ие|ых|их|ом|ем|ам|ям|ах|ях|а|я|ы|и|о|е|у|ю|ь|й)$/, '') : t; }
  function lev(a, b, mx) {
    if (Math.abs(a.length - b.length) > mx) return mx + 1;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur2 = [i], best = i;
      for (j = 1; j <= b.length; j++) { var v = Math.min(prev[j] + 1, cur2[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); cur2[j] = v; if (v < best) best = v; }
      if (best > mx) return mx + 1;
      prev = cur2;
    }
    return prev[b.length];
  }
  function tokMatch(q, t) {
    if (t === q) return 30;
    var sq = stem(q), st = stem(t);
    if (st === sq) return 26;
    if (t.indexOf(q) === 0) return 20;
    if (sq.length >= 3 && st.indexOf(sq) === 0) return 18;
    if (q.length >= 3 && t.indexOf(q) > 0) return 8;
    var mx = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
    if (mx && lev(sq, st, mx) <= mx) return 10;
    return 0;
  }
  function popMap() {
    var m = {};
    Object.keys(state.cal).forEach(function (d) { (state.cal[d] || []).forEach(function (e) { if (e && e.n) { var k = nrm(e.n); m[k] = (m[k] || 0) + 1; } }); });
    return m;
  }
  function completeness(f) { var c = 0; ['k', 'p', 'f', 'c', 'fi', 'su', 'sa', 'sf'].forEach(function (k) { if (f[k] !== undefined && f[k] !== null) c++; }); return c / 8; }
  function searchFoods(q0, lim) {
    var all = allFoods(), q = normName(q0);
    if (!q) return all.slice(0, 5);
    if (/^\d{4,}$/.test(q)) {
      var bm = all.filter(function (f) { return f.bc && f.bc.indexOf(q) === 0; });
      bm.sort(function (a, b) { return (b.bc === q) - (a.bc === q); });
      return bm.slice(0, lim || 15);
    }
    var qts = q.split(' ').filter(Boolean), pop = popMap(), res = [];
    all.forEach(function (f) {
      var tgt = [];
      normName(f.n).split(' ').forEach(function (t) { if (t) tgt.push([t, 1]); });
      if (f.br) normName(f.br).split(' ').forEach(function (t) { if (t) tgt.push([t, 0.6]); });
      if (f.cat) normName(f.cat).split(' ').forEach(function (t) { if (t) tgt.push([t, 0.4]); });
      var total = 0, ok = true;
      qts.forEach(function (qt) {
        var forms = [qt]; var cy = toCyr(qt); if (cy !== qt) forms.push(cy);
        (SYN[qt] || []).forEach(function (s) { forms.push('~' + s); });
        var best = 0;
        tgt.forEach(function (tt) {
          var tl = [tt[0]]; if (/[а-я]/.test(tt[0])) tl.push(toLat(tt[0]));
          forms.forEach(function (fm) {
            var syn = fm.charAt(0) === '~', fq = syn ? fm.slice(1) : fm;
            tl.forEach(function (t) { var s = tokMatch(fq, t) * tt[1] * (syn ? 0.8 : 1); if (s > best) best = s; });
          });
        });
        if (best <= 0) ok = false; total += best;
      });
      if (!ok) return;
      var nn = normName(f.n), sc = total / qts.length;
      var qj = qts.join(' '), qc = toCyr(qj);
      if (nn === qj || nn === qc) sc += 50; else if (nn.indexOf(qj) === 0 || nn.indexOf(qc) === 0) sc += 22;
      if (f.own) sc += 8;
      sc += Math.min(10, (pop[nrm(f.n)] || 0) * 2) + completeness(f) * 5;
      res.push([sc, f]);
    });
    res.sort(function (a, b) { return b[0] - a[0] || a[1].n.length - b[1].n.length; });
    return res.slice(0, lim || 15).map(function (x) { return x[1]; });
  }
  function dupScore(a, b) {
    var sc = 0;
    if (a.bc && b.bc && a.bc === b.bc) sc += 100;
    var na = normName(a.n), nb = normName(b.n);
    if (na && na === nb) sc += 35;
    else {
      var ta = na.split(' ').map(stem).filter(Boolean), tb = nb.split(' ').map(stem).filter(Boolean), inter = 0;
      ta.forEach(function (t) { if (tb.indexOf(t) >= 0) inter++; });
      var un = ta.length + tb.length - inter, jac = un ? inter / un : 0;
      sc += jac >= 0.6 ? 20 : jac >= 0.34 ? 8 : 0;
    }
    if (a.br && b.br && normName(a.br) === normName(b.br)) sc += 25;
    if (a.cat && b.cat && normName(a.cat) === normName(b.cat)) sc += 15;
    function cl(x, y, t) { return Math.abs((x || 0) - (y || 0)) <= t; }
    if (a.k > 0 && b.k > 0 && cl(a.k, b.k, Math.max(5, 0.05 * Math.max(a.k, b.k))) && cl(a.p, b.p, 1) && cl(a.f, b.f, 1) && cl(a.c, b.c, 1.5)) sc += 15;
    var cmp = 0, same = 0;
    ['fi', 'su', 'sa', 'sf'].forEach(function (k) { if (a[k] !== undefined && b[k] !== undefined) { cmp++; if (cl(a[k], b[k], 0.5)) same++; } });
    if (cmp >= 2 && same === cmp) sc += 10;
    return Math.min(100, sc);
  }
  function findDup(cand, skipId) {
    var best = null;
    state.foods.forEach(function (f) { if (f.id === skipId) return; var s = dupScore(cand, f); if (!best || s > best.s) best = { s: s, f: f }; });
    return best && best.s >= 75 ? best : null;
  }
  function validateFood(f) {
    var err = [], warn = [];
    var P = f.p || 0, F = f.f || 0, C = f.c || 0;
    if (P + F + C > 100.5) err.push('Белки, жиры и углеводы вместе больше 100 г на ' + per(f) + '. Проверь цифры.');
    if (f.su !== undefined && f.c !== undefined && f.su > f.c + 0.5) err.push('Сахара больше, чем углеводов. Проверь цифры.');
    if (f.sf !== undefined && f.f !== undefined && f.sf > f.f + 0.5) err.push('Насыщенных жиров больше, чем всех жиров. Проверь цифры.');
    if (f.su !== undefined && f.c === undefined) warn.push('Сахар указан, а углеводов нет.');
    if (f.fi !== undefined && f.c !== undefined && f.fi > f.c + 0.5 && f.fi > 0) warn.push('Клетчатки больше, чем углеводов: на некоторых упаковках так бывает, сверь с этикеткой.');
    if (f.sa !== undefined && f.sa > 25) warn.push('Соли больше 25 г на ' + per(f) + ': проверь, не перепутаны ли соль и натрий.');
    if (f.p !== undefined && f.f !== undefined && f.c !== undefined && f.k > 0) {
      var calc = 4 * P + 9 * F + 4 * C;
      if (Math.abs(calc - f.k) > Math.max(25, 0.2 * f.k)) warn.push('Калории не сходятся с БЖУ: по БЖУ выходит около ' + Math.round(calc) + ' ккал, указано ' + Math.round(f.k) + '.');
    }
    return { err: err, warn: warn };
  }
  function nutLine(f, m) {
    m = m || 1;
    var parts = NF_EXTRA.map(function (x) {
      var v = f[x[0]];
      return x[1] + ': ' + (v === undefined || v === null ? '<i class="nd">нет данных</i>' : String(Math.round(v * m * 100) / 100).replace('.', ',') + ' г');
    });
    return parts.join(' · ');
  }
  function provLine(f) {
    var bits = [];
    if (f.br) bits.push(esc(f.br));
    if (f.cat) bits.push(esc(f.cat));
    if (f.src && SRC_NAME[f.src]) bits.push('источник: ' + SRC_NAME[f.src] + (f.dt ? ', ' + fmtShort(f.dt) : ''));
    return bits.join(' · ');
  }
  /* catalog export / import */
  var CAT_COLS = [['id', 'id'], ['n', 'name'], ['br', 'brand'], ['cat', 'category'], ['bc', 'barcode'], ['bs', 'basis'], ['k', 'kcal'], ['p', 'protein'], ['f', 'fat'], ['c', 'carbs'], ['fi', 'fiber'], ['su', 'sugar'], ['sa', 'salt'], ['sf', 'sat_fat'], ['src', 'source'], ['dt', 'updated']];
  function catRow(f) { var o = {}; CAT_COLS.forEach(function (c) { var v = f[c[0]]; o[c[1]] = v === undefined || v === null || v === '' ? null : (c[0] === 'bs' ? (v === 'ml' ? 'ml' : 'g') : v); if (c[0] === 'bs' && o[c[1]] === null) o[c[1]] = 'g'; }); return o; }
  function csvCell(v) { if (v === null || v === undefined) return ''; v = String(v); return /[",;\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function catText(kind) {
    var rows = state.foods.map(catRow);
    if (kind === 'json') return JSON.stringify({ app: 'trainlog-foods', version: 1, exported: new Date().toISOString(), basis: 'per 100 g or 100 ml, null = no data', foods: rows }, null, 1);
    if (kind === 'csv') return '﻿' + CAT_COLS.map(function (c) { return c[1]; }).join(',') + '\r\n' + rows.map(function (r) { return CAT_COLS.map(function (c) { return csvCell(r[c[1]]); }).join(','); }).join('\r\n') + '\r\n';
    var q = function (v) { return v === null ? 'NULL' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'"; };
    return '-- T/app: каталог продуктов, значения на 100 г или 100 мл, NULL = нет данных\nCREATE TABLE IF NOT EXISTS foods (id TEXT PRIMARY KEY, name TEXT NOT NULL, brand TEXT, category TEXT, barcode TEXT, basis TEXT, kcal REAL, protein REAL, fat REAL, carbs REAL, fiber REAL, sugar REAL, salt REAL, sat_fat REAL, source TEXT, updated TEXT);\n' +
      rows.map(function (r) { return 'INSERT INTO foods VALUES (' + CAT_COLS.map(function (c) { return q(r[c[1]]); }).join(', ') + ');'; }).join('\n') + '\n';
  }
  function dlText(name, text, mime) {
    var url = URL.createObjectURL(new Blob([text], { type: mime }));
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '', sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    var rows = [], row = [], cell = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      if (q) { if (ch === '"') { if (text.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text.charAt(i + 1) === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    if (rows.length < 2) return [];
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    return rows.slice(1).map(function (r) { var o = {}; head.forEach(function (h, j) { o[h] = r[j] === undefined || r[j] === '' ? null : r[j]; }); return o; });
  }
  function rowToFood(r) {
    function g(k) { return r[k] === undefined ? null : r[k]; }
    function nv(x, mx) { if (x === null || x === undefined || x === '') return undefined; var v = typeof x === 'number' ? x : num(x); if (!isFinite(v) || v < 0 || v > mx) return NaN; return v; }
    var n = g('name') === null ? '' : String(g('name')).trim().replace(/\s+/g, ' ');
    if (!n) return { e: 'нет названия' };
    var f = { n: n.slice(0, 60) }, bad = null;
    [['k', 'kcal', 900], ['p', 'protein', 100], ['f', 'fat', 100], ['c', 'carbs', 100], ['fi', 'fiber', 100], ['su', 'sugar', 100], ['sa', 'salt', 100], ['sf', 'sat_fat', 100]].forEach(function (c) {
      var v = nv(g(c[1]), c[2]); if (v !== undefined && isNaN(v)) bad = bad || ('«' + c[1] + '» вне допустимого диапазона'); else if (v !== undefined) f[c[0]] = Math.round(v * 100) / 100;
    });
    if (bad) return { e: bad, n: n };
    if (f.k === undefined) { if (f.p === undefined && f.f === undefined && f.c === undefined) return { e: 'нет калорий и БЖУ', n: n }; f.k = Math.round(4 * (f.p || 0) + 9 * (f.f || 0) + 4 * (f.c || 0)); }
    if (f.p === undefined) f.p = 0;
    if (g('brand')) f.br = String(g('brand')).slice(0, 40);
    if (g('category')) f.cat = String(g('category')).slice(0, 30);
    if (g('barcode')) f.bc = String(g('barcode')).trim().slice(0, 64);
    if (g('basis') === 'ml') f.bs = 'ml';
    if (g('source') && SRC_NAME[g('source')]) f.src = g('source'); else f.src = 'imp';
    if (g('updated') && DATE_RE.test(String(g('updated')))) f.dt = String(g('updated'));
    if (g('id')) f.id = String(g('id')).slice(0, 30);
    var v = validateFood(f);
    if (v.err.length) return { e: v.err[0], n: n };
    return { f: f };
  }
  function importFoods(rows, fname) {
    var log = { file: fname, ts: Date.now(), add: 0, upd: 0, skip: 0, err: 0, lines: [] };
    function ln(t, s) { if (log.lines.length < 40) log.lines.push({ t: t, s: s }); }
    rows.forEach(function (r, i) {
      var x = rowToFood(r);
      if (x.e) { log.err++; ln('err', 'строка ' + (i + 2) + (x.n ? ' (' + x.n + ')' : '') + ': ' + x.e); return; }
      var f = x.f, ex = state.foods.filter(function (o) { return (f.bc && o.bc === f.bc) || (normName(o.n) === normName(f.n) && normName(o.br || '') === normName(f.br || '')); })[0];
      if (ex) {
        if (ex.dt && f.dt && f.dt < ex.dt) { log.skip++; ln('skip', f.n + ': в файле более старая запись, оставил текущую'); return; }
        var id = ex.id; Object.keys(ex).forEach(function (k) { delete ex[k]; }); Object.keys(f).forEach(function (k) { ex[k] = f[k]; }); ex.id = id;
        if (!ex.dt) ex.dt = todayStr();
        log.upd++; ln('upd', f.n + ': обновил'); return;
      }
      var d = findDup(f, null);
      if (!f.id || state.foods.some(function (o) { return o.id === f.id; })) f.id = 'c' + Date.now().toString(36) + i;
      if (!f.dt) f.dt = todayStr();
      state.foods.push(f); log.add++;
      ln(d ? 'dup' : 'add', f.n + (d ? ': добавил, но похож на «' + d.f.n + '» (' + d.s + '/100)' : ': добавил'));
    });
    if (log.add || log.upd) { state.foods = cleanFoods(state.foods); persistFoods(); }
    try { var all = JSON.parse(localStorage.getItem('trainlog-implog') || '[]'); all.unshift(log); localStorage.setItem('trainlog-implog', JSON.stringify(all.slice(0, 5))); } catch (e) { /* журнал не сохранился */ }
    ui.impLog = log; render();
    setMsg('Импорт: добавлено ' + log.add + ', обновлено ' + log.upd + ', пропущено ' + log.skip + ', ошибок ' + log.err + '.');
  }
  function readCatalog(inp) {
    var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var t = String(rd.result), rows;
        if (/\.json$/i.test(f.name) || /^\s*[{\[]/.test(t)) { var o = JSON.parse(t); rows = Array.isArray(o) ? o : (o.foods || []); }
        else rows = parseCsv(t);
        if (!rows.length) { setMsg('В файле нет строк с продуктами.'); return; }
        importFoods(rows.slice(0, 5000), f.name);
      } catch (e) { setMsg('Не получилось прочитать файл каталога. Нужен JSON или CSV, сохранённый из приложения.'); }
    };
    rd.onerror = function () { setMsg('Файл не открылся.'); };
    rd.readAsText(f);
  }
  function catCard() {
    var fs = state.foods, bad = 0, noExtra = 0, dups = [];
    fs.forEach(function (f) { if (validateFood(f).warn.length) bad++; if (f.fi === undefined && f.su === undefined && f.sa === undefined) noExtra++; });
    for (var i = 0; i < fs.length && dups.length < 5; i++) for (var j = i + 1; j < fs.length && dups.length < 5; j++) { var s = dupScore(fs[i], fs[j]); if (s >= 75) dups.push([fs[i].n, fs[j].n, s]); }
    var h = '<p class="note0">Свои продукты: <b>' + fs.length + '</b>. Все значения на 100 г или 100 мл; пустое поле значит «нет данных», а не ноль. Записи дневника хранят свою копию цифр, поэтому правка продукта прошлое не меняет.</p>';
    if (fs.length) {
      h += '<ul class="qlog"><li>Без клетчатки, сахара и соли: ' + noExtra + '</li><li>С предупреждениями проверки: ' + bad + '</li><li>Возможных дублей: ' + dups.length + (dups.length ? ' — ' + dups.map(function (d) { return esc(d[0]) + ' и ' + esc(d[1]); }).join('; ') : '') + '</li></ul>';
      h += '<div class="acts"><button class="sec" data-act="catexp" data-v="json">' + ic('download') + 'JSON</button><button class="sec" data-act="catexp" data-v="csv">' + ic('download') + 'CSV</button><button class="sec" data-act="catexp" data-v="sql">' + ic('download') + 'SQL</button></div>';
    }
    h += '<div class="acts" style="margin-top:8px"><button class="sec" data-act="catimp">' + ic('upload') + 'Загрузить каталог (JSON или CSV)</button></div><p class="fnote">SQL нужен для переноса в другие программы; обратно приложение читает JSON и CSV.</p>';
    var lg = ui.impLog; if (!lg) { try { lg = (JSON.parse(localStorage.getItem('trainlog-implog') || '[]'))[0]; } catch (e) { lg = null; } }
    if (lg) h += '<h3 class="sub">Журнал импорта: ' + esc(lg.file) + ', ' + fmtShort(dstr(new Date(lg.ts))) + '</h3><p class="fnote">Добавлено ' + lg.add + ', обновлено ' + lg.upd + ', пропущено ' + lg.skip + ', ошибок ' + lg.err + '.</p>' +
      (lg.lines && lg.lines.length ? '<ul class="qlog">' + lg.lines.slice(0, 12).map(function (l) { return '<li>' + esc(l.s) + '</li>'; }).join('') + '</ul>' : '');
    return fold('cat', false, 'list', 'Каталог продуктов', fs.length ? fs.length + ' своих' : 'пусто', h);
  }
  var foodT = 0;
  /* ---------- Nutrition 2.0: label scanner ---------- */
  var LBL_KEYS = [['sf', /насыщенн|saturat/], ['su', /сахар|sugar/], ['fi', /волокн|клетчатк|fib(?:er|re)/], ['p', /белк|белок|protein/], ['f', /жир|\bfat\b/], ['c', /углевод|carbohydr/], ['sa', /(?:^|[^а-я])(?:соль|соли)(?![а-я])|\bsalt\b/], ['na', /натри|sodium/], ['k', /энерге|энерги|калорийн|energy|ккал|kcal/]];
  var LBL_NAMES = { k: 'Калории', p: 'Белки', f: 'Жиры', c: 'Углеводы', fi: 'Клетчатка', su: 'Сахар', sa: 'Соль', sf: 'Насыщенные жиры' };
  function lblNums(line) {
    var out = [], re = /(<|≤)?\s*(\d+(?:[.,]\d+)?)\s*(кдж|kj|ккал|kcal|мкг|мг|mg|г|g)?(?![а-яa-z])/g, m;
    while ((m = re.exec(line))) {
      var v = parseFloat(m[2].replace(',', '.')), u = m[3] || '';
      if (v === 100 && /на\s*100|per\s*100/.test(line.slice(Math.max(0, m.index - 6), m.index + 12))) continue;
      out.push({ v: v, u: u, lt: !!m[1] });
    }
    return out;
  }
  function parseLabel(text0) {
    var text = String(text0 || '').toLowerCase().replace(/ё/g, 'е').replace(/(\d)\s*[oо](?=\s|$|\d)/g, '$10').replace(/(\d),(\d)/g, '$1.$2');
    var i100 = text.search(/на\s*100\s*(г|мл|g|ml)|per\s*100/), iSrv = text.search(/на\s*порци|в\s*порци|порци[яи]\s*\(|per\s*serving|serving/);
    var col = i100 >= 0 && iSrv >= 0 && iSrv < i100 ? 1 : 0, both = i100 >= 0 && iSrv >= 0;
    var res = { f: {}, basis: i100 >= 0 ? '100' : iSrv >= 0 ? 'serv' : '100', basisKnown: i100 >= 0 || iSrv >= 0, ml: /на\s*100\s*мл|per\s*100\s*ml/.test(text), servG: 0, notes: [] };
    var sm = text.match(/порци[яи][^\d\n]{0,20}(\d+(?:\.\d+)?)\s*(г|мл|g|ml)/); if (sm) res.servG = parseFloat(sm[1]);
    text.split(/\n+/).forEach(function (ln) {
      var best = null;
      LBL_KEYS.forEach(function (kk) { var mm = kk[1].exec(ln); if (mm && (!best || mm.index < best.i)) best = { k: kk[0], i: mm.index }; });
      if (!best) return;
      var nums = lblNums(ln.slice(best.i)); if (!nums.length) return;
      var k = best.k, pick = both && nums.length > 1 ? nums[col] || nums[0] : nums[0], conf = 0.9, v = pick.v, raw = ln.trim().slice(0, 80);
      if (k === 'k') {
        var kc = nums.filter(function (x) { return x.u === 'ккал' || x.u === 'kcal'; }), kj = nums.filter(function (x) { return x.u === 'кдж' || x.u === 'kj'; });
        if (kc.length) { pick = both && kc.length > 1 ? kc[col] || kc[0] : kc[0]; v = pick.v; }
        else if (kj.length) { pick = kj[0]; v = pick.v / 4.184; conf = 0.8; }
        else conf = 0.5;
        if (v > 900 || v < 0) conf = 0.3;
      } else {
        if (pick.u === 'мг' || pick.u === 'mg') v = v / 1000; else if (pick.u === 'мкг') v = v / 1e6; else if (!pick.u) conf = 0.6;
        if (v > 100) conf = 0.3;
        if (k === 'na') { k = 'sa'; v = v * 2.5; conf = Math.min(conf, 0.75); if (res.f.sa) return; res.notes.push('Соль посчитана из натрия (натрий × 2,5).'); }
      }
      if (pick.lt) conf = Math.min(conf, 0.7);
      if (both && nums.length < 2) conf = Math.min(conf, 0.5);
      if (res.f[k] && res.f[k].conf >= conf) return;
      res.f[k] = { v: Math.round(v * 100) / 100, conf: conf, raw: raw };
    });
    if (!res.basisKnown) res.notes.push('Не нашёл, на сколько указаны значения (на 100 г или на порцию). Считаю, что на 100 г: проверь.');
    return res;
  }
  var lblCanvas = null, lblTessP = null;
  function lblQuality(cv) {
    var issues = [], w = cv.width, h = cv.height;
    if (Math.min(w, h) < 600) issues.push('Фото слишком маленькое: подойди ближе или сними крупнее.');
    var sw = 160, sh = Math.max(1, Math.round(160 * h / w)), t = document.createElement('canvas'); t.width = sw; t.height = sh;
    var cx = t.getContext('2d'); cx.drawImage(cv, 0, 0, sw, sh);
    var d = cx.getImageData(0, 0, sw, sh).data, g = [], sum = 0, i;
    for (i = 0; i < d.length; i += 4) { var y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; g.push(y); sum += y; }
    var mean = sum / g.length;
    if (mean < 55) issues.push('Слишком темно: включи свет или вспышку.');
    if (mean > 225) issues.push('Слишком светло или блик: наклони упаковку.');
    var lap = 0, n = 0, x, yy;
    for (yy = 1; yy < sh - 1; yy++) for (x = 1; x < sw - 1; x++) { var c0 = g[yy * sw + x], l = g[yy * sw + x - 1] + g[yy * sw + x + 1] + g[(yy - 1) * sw + x] + g[(yy + 1) * sw + x] - 4 * c0; lap += l * l; n++; }
    var lv = n ? lap / n : 0;
    if (lv < 25) issues.push('Фото размытое: держи телефон ровно и дождись фокуса.');
    return { ok: !issues.length, issues: issues, mean: Math.round(mean), sharp: Math.round(lv) };
  }
  function lblPrep(cv) {
    var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    var cx = c.getContext('2d'); cx.drawImage(cv, 0, 0);
    var im = cx.getImageData(0, 0, c.width, c.height), d = im.data, lo = 255, hi = 0, i;
    for (i = 0; i < d.length; i += 4) { var y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = y; if (y < lo) lo = y; if (y > hi) hi = y; }
    var sc = hi > lo ? 255 / (hi - lo) : 1;
    for (i = 0; i < d.length; i += 4) { var v = (d[i] - lo) * sc; d[i] = d[i + 1] = d[i + 2] = v; }
    cx.putImageData(im, 0, 0); return c;
  }
  function loadTess() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (lblTessP) return lblTessP;
    lblTessP = new Promise(function (ok, bad) {
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload = function () { window.Tesseract ? ok(window.Tesseract) : bad(new Error('no')); };
      s.onerror = function () { lblTessP = null; bad(new Error('net')); };
      document.head.appendChild(s);
    });
    return lblTessP;
  }
  function lblProg(t) { if (ui.lbl) ui.lbl.msg = t; var el = document.getElementById('lbl-prog'); if (el) el.textContent = t; }
  function lblFile(inp) {
    var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
    var url = URL.createObjectURL(f), im = new Image();
    ui.lbl = { stage: 'busy', text: '', msg: 'Открываю фото…', res: null, issues: [] }; render();
    im.onload = function () {
      var sc = Math.min(1, 1800 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
      cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      lblCanvas = cv; var q = lblQuality(cv);
      if (!q.ok) { ui.lbl = { stage: 'pick', text: '', msg: '', res: null, issues: q.issues, canForce: true }; render(); return; }
      lblRun();
    };
    im.onerror = function () { URL.revokeObjectURL(url); ui.lbl = { stage: 'pick', text: '', msg: '', res: null, issues: ['Фото не открылось. Попробуй другое.'] }; render(); };
    im.src = url;
  }
  function lblRun() {
    ui.lbl = { stage: 'busy', text: '', msg: 'Готовлю фото…', res: null, issues: [] }; render();
    var cv = lblPrep(lblCanvas);
    lblProg('Загружаю распознавание (нужен интернет, один раз)…');
    loadTess().then(function (T) {
      return T.createWorker('rus+eng', 1, { logger: function (m) { if (m && m.status) lblProg((m.status === 'recognizing text' ? 'Читаю текст: ' : 'Подготовка: ') + Math.round((m.progress || 0) * 100) + '%'); } })
        .then(function (w) { return w.recognize(cv).then(function (r) { return w.terminate().then(function () { return r; }, function () { return r; }); }); });
    }).then(function (r) {
      var txt = r && r.data ? r.data.text : '', oc = r && r.data && isFinite(r.data.confidence) ? r.data.confidence / 100 : 0.7;
      lblReview(txt, oc, 'ocr');
    }).catch(function () {
      ui.lbl = { stage: 'pick', text: '', msg: '', res: null, issues: ['Распознавание не запустилось: нужен интернет при первом использовании. Впиши или вставь текст с этикетки ниже, цифры разберутся так же.'] }; render();
    });
  }
  function lblReview(text, oc, method) {
    var res = parseLabel(text);
    Object.keys(res.f).forEach(function (k) { res.f[k].conf = Math.round(res.f[k].conf * (oc || 1) * 100) / 100; });
    ui.lbl = { stage: 'review', text: text, msg: '', res: res, oc: oc || 1, method: method, issues: [] }; render();
  }
  function lblHtml() {
    var L = ui.lbl, h = '<div><button class="chip" data-act="lblclose">' + ic('left') + 'Назад</button></div><h3>Этикетка по фото</h3>';
    if (L.stage === 'busy') return h + '<p class="fnote" id="lbl-prog">' + esc(L.msg) + '</p>';
    if (L.stage === 'pick') {
      h += '<p class="fnote">Сними таблицу пищевой ценности ровно, при хорошем свете. Фото не сохраняется: остаётся только распознанный текст.</p>';
      if (L.issues && L.issues.length) h += '<div class="warn"><p>' + L.issues.map(esc).join('<br>') + '</p>' + (L.canForce ? '<div class="acts"><button class="sec" data-act="lblforce">Распознать как есть</button></div>' : '') + '</div>';
      return h + '<button class="pri wide" data-act="lblpick">' + ic('scan') + 'Сфотографировать или выбрать фото</button>' +
        '<div class="f"><span>Или вставь текст с этикетки</span><textarea id="lbl-text" rows="5" autocomplete="off" placeholder="Белки 12 г&#10;Жиры 5 г&#10;Углеводы 20 г…">' + esc(L.text) + '</textarea></div>' +
        '<button class="sec wide" data-act="lblparse">Разобрать текст</button>';
    }
    var R = L.res, keys = ['k', 'p', 'f', 'c', 'fi', 'su', 'sa', 'sf'], found = keys.filter(function (k) { return R.f[k]; });
    h += '<p class="fnote">' + (found.length ? 'Нашёл ' + found.length + ' из 8 значений.' : 'Ничего не нашёл. Поправь текст ниже или сними фото ещё раз.') + ' Значения на ' + (R.basis === 'serv' ? 'порцию' : (R.ml ? '100 мл' : '100 г')) + '.</p>';
    if (found.length) h += '<ul class="qlog lbl">' + keys.map(function (k) {
      var x = R.f[k]; return '<li class="' + (x && x.conf < 0.75 ? 'low' : '') + '"><b>' + LBL_NAMES[k] + ':</b> ' + (x ? String(x.v).replace('.', ',') + (k === 'k' ? ' ккал' : ' г') + ' <small>(' + Math.round(x.conf * 100) + '%' + (x.conf < 0.75 ? ', проверь' : '') + ')</small>' : '<i class="nd">не найдено</i>') + '</li>';
    }).join('') + '</ul>';
    R.notes.forEach(function (n) { h += '<p class="fnote">' + esc(n) + '</p>'; });
    if (R.basis === 'serv') h += '<div class="f"><span>Вес порции, г (чтобы пересчитать на 100 г)</span><input id="lbl-g" inputmode="decimal" autocomplete="off" value="' + (R.servG ? R.servG : '') + '"></div>';
    h += '<div class="f"><span>Распознанный текст (можно поправить)</span><textarea id="lbl-text" rows="6" autocomplete="off">' + esc(L.text) + '</textarea></div>' +
      '<div class="acts"><button class="sec" data-act="lblparse">Разобрать заново</button><button class="pri" data-act="lblapply"' + (found.length ? '' : ' disabled') + '>Перенести в продукт</button></div>';
    return h;
  }
  function lblApply() {
    var L = ui.lbl, R = L && L.res; if (!R) return;
    var fac = 1;
    if (R.basis === 'serv') { var g = num((document.getElementById('lbl-g') || {}).value); if (!(g > 0)) { setMsg('Впиши вес порции в граммах, чтобы пересчитать на 100 г.'); return; } fac = 100 / g; }
    var old = ui.nf, nf = newNf(old.bc); nf.n = old.n; nf.br = old.br; nf.cat = old.cat;
    var low = [];
    ['k', 'p', 'f', 'c', 'fi', 'su', 'sa', 'sf'].forEach(function (k) {
      var x = R.f[k]; if (!x) return;
      var v = Math.round(x.v * fac * (k === 'sa' ? 100 : 10)) / (k === 'sa' ? 100 : 10);
      nf[k] = String(v).replace('.', ','); if (x.conf < 0.75) low.push(LBL_NAMES[k].toLowerCase());
    });
    if (R.ml) nf.bs = 'ml';
    nf.src = 'label';
    try { var all = JSON.parse(localStorage.getItem('trainlog-labels') || '[]'); var rec = { ts: Date.now(), method: L.method, basis: R.basis, text: String(L.text).slice(0, 2000), fields: {} }; Object.keys(R.f).forEach(function (k) { rec.fields[k] = { v: R.f[k].v, c: R.f[k].conf, raw: R.f[k].raw }; }); all.unshift(rec); localStorage.setItem('trainlog-labels', JSON.stringify(all.slice(0, 20))); } catch (e) { /* история сканов не сохранилась */ }
    ui.nf = nf; ui.nfEditId = null; ui.nfDup = null; ui.nfForce = false; ui.nfMore = nfHasExtra(nf); ui.foodNew = true; ui.foodSel = null; ui.lbl = null;
    ui.nfNote = 'Заполнено по этикетке' + (R.basis === 'serv' ? ' (пересчитано на 100 г)' : '') + '. Сверь с упаковкой' + (low.length ? ', особенно: ' + low.join(', ') : '') + '. Впиши название и сохрани.';
    render();
  }
  function swapCands(ex) {
    var m = musclesFor(ex.name), pr = m.p[0], sess = cur(), have = {};
    (sess ? sess.exercises : []).forEach(function (x) { have[x.name.toLowerCase()] = 1; });
    var seen = {}, out = [];
    PRESETS.concat(usedNames()).forEach(function (n) {
      var k = n.toLowerCase(); if (seen[k] || have[k]) return; seen[k] = 1;
      var mm = musclesFor(n); if (pr && mm.p.indexOf(pr) >= 0) out.push(n);
    });
    return out.slice(0, 8);
  }
  function swapPanel(ex, i) {
    if (ui.swap !== i) return '';
    var c = swapCands(ex);
    if (!c.length) return '<p class="fnote">Похожих упражнений на ту же мышцу пока нет. Добавь своё внизу, оно появится здесь.</p>';
    return '<div class="chiprow">' + c.map(function (n) { return '<button class="chip" data-act="swapto" data-i="' + i + '" data-n="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div><p class="fnote">Замена до первого подхода. История и цели считаются по новому упражнению.</p>';
  }
  function swapExercise(i, name) {
    var s = cur(), ex = s && s.exercises[i]; if (!ex || ex.sets.length) return;
    if (s.exercises.some(function (x) { return x.name === name; })) return;
    undoSnap('замену упражнения');
    if (!ex.var) ex.var = ex.name;
    ex.name = name; ui.swap = null; persistSession(ui.date); render();
  }
  function addExerciseDirect(name) {
    ensure(ui.date).exercises.push({ name: name, sets: [] });
    persistSession(ui.date);
  }
  function addExercise(raw) {
    var name = String(raw).trim().replace(/\s+/g, ' ');
    if (!name) { setMsg('Впиши название упражнения.'); return false; }
    var sess = ensure(ui.date);
    if (sess.exercises.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) { setMsg('Это упражнение уже есть в тренировке.'); return false; }
    var known = PRESETS.concat(usedNames()).filter(function (n) { return n.toLowerCase() === name.toLowerCase(); })[0];
    if (known || state.mmap[name] || catalogExercise(name)) { addExerciseDirect(known || name); return true; }
    var g = guessMuscles(name);
    ui.pend = { name: name, p: g.p.slice(), s: g.s.slice(), auto: g.known ? g : null, edit: false };
    render(); window.scrollTo(0, 0);
    return false;
  }
  function addMeal(o) {
    var k = o.k || 0, p = o.p || 0, fa = o.f || 0, cb = o.c || 0;
    if (!k && (p || fa || cb)) k = 4 * p + 9 * fa + 4 * cb;
    if (k < 0 || p < 0 || fa < 0 || cb < 0 || k > 20000 || p > 600 || fa > 1000 || cb > 2000) { setMsg('Проверь числа: калории до 20000, белок до 600 г, жиры до 1000 г, углеводы до 2000 г.'); return false; }
    if (!k && !p && !fa && !cb) { setMsg('Впиши калории или БЖУ.'); return false; }
    var entry = { k: Math.round(k) };
    if (p) entry.p = r1(p);
    if (fa) entry.f = r1(fa);
    if (cb) entry.c = r1(cb);
    if (o.n) { entry.n = String(o.n).slice(0, 60); if (o.g) entry.g = Math.round(o.g); }
    var slot = ui.meal !== null ? ui.meal : autoMeal(); if (slot !== null) entry.m = slot;
    (state.cal[ui.date] = state.cal[ui.date] || []).push(entry);
    persistCal();
    var goal = proteinGoal(), after = dayProtein(ui.date), before = after - p;
    if (p && before < goal && after >= goal) setMsg('Цель по белку выполнена!', 'beast');
    return true;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var a = b.dataset.act, i = +b.dataset.i, s = cur();
    if (a === 'tab') { ui.tab = b.dataset.t; ui.sub = ''; ui.confirmDel = null; render(); window.scrollTo(0, 0); }
    else if (a === 'sub') { if (b.dataset.t) ui.tab = b.dataset.t; ui.sub = b.dataset.s || ''; ui.confirmDel = null; render(); window.scrollTo(0, 0); }
    else if (a === 'range') { ui.range = b.dataset.r; render(); }
    else if (a === 'namesave') {
      var ni = document.getElementById('name-in'), nv = ni ? ni.value.trim().replace(/\s+/g, ' ').slice(0, 24) : '';
      setUserName(nv); render(); setMsg(nv ? 'Имя сохранено: ' + nv + '.' : 'Имя убрано.');
    }
    else if (a === 'restset') {
      restSec = +b.dataset.s;
      try { localStorage.setItem(REST_KEY, String(restSec)); } catch (e) { /* not saved */ }
      if (!restSec) restStop();
      render();
    }
    else if (a === 'today') { ui.date = todayStr(); render(); }
    else if (a === 'mealsel') {
      var mi = +b.dataset.m;
      if (mi < 0 || ui.meal === mi) ui.meal = null;
      else { ui.meal = mi; ui.foodOpen = true; }
      render();
      if (ui.meal !== null) { var na = document.getElementById('nutadd'); if (na) na.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
    else if (a === 'qa') { ui.qa = !ui.qa; render(); }
    else if (a === 'qaclose') { ui.qa = false; render(); }
    else if (a === 'qago') { qaGo(b.dataset.v); }
    else if (a === 'foodnewq') { ui.foodOpen = true; ui.foodSel = null; ui.lbl = null; ui.recMode = ''; ui.nf = newNf(''); ui.nfEditId = null; ui.nfDup = null; ui.nfForce = false; ui.nfMore = false; ui.nfNote = ''; ui.foodNew = true; render(); var nfe = document.getElementById('nf-n'); if (nfe) { nfe.scrollIntoView({ block: 'center' }); } }
    else if (a === 'foodscanq') { ui.foodOpen = true; render(); startScan(handleCode); }
    else if (a === 'fab') {
      var ac = document.querySelector('.addcard');
      if (ac) ac.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    else if (a === 'gotodate') { ui.date = b.dataset.d; render(); }
    else if (a === 'settype') {
      var ty = b.dataset.t;
      if (ty === 'rest' && setCount(s) > 0) { setMsg('В этот день уже есть подходы. Удали их, чтобы сделать день отдыхом.'); return; }
      if (ty === state.plan.week[wIdx(ui.date)]) delete state.plan.days[ui.date]; else state.plan.days[ui.date] = ty;
      persistPlan();
      render();
    }
    else if (a === 'planday') {
      var wi = +b.dataset.w;
      state.plan.week[wi] = state.plan.week[wi] === 'train' ? 'rest' : 'train';
      persistPlan();
      render();
    }
    else if (a === 'dayshift') { var dd = pd(ui.date); dd.setDate(dd.getDate() + (+b.dataset.n)); ui.date = dstr(dd); render(); }
    else if (a === 'pickdate') {
      var inp = document.getElementById('date-input');
      try { inp.showPicker(); } catch (err) { try { inp.focus(); inp.click(); } catch (err2) { /* use the arrows */ } }
    }
    else if (a === 'addset') addSet(i);
    else if (a === 'fill') {
      document.getElementById('kg-' + i).value = fmtNum(+b.dataset.kg);
      document.getElementById('rp-' + i).value = b.dataset.reps;
      updateDraft(i);
    }
    else if (a === 'step') {
      var f = b.dataset.f, field = document.getElementById((f === 'kg' ? 'kg-' : 'rp-') + i);
      var v = num(field.value);
      if (isNaN(v)) v = 0;
      v += parseFloat(b.dataset.d);
      v = f === 'kg' ? Math.max(0, Math.round(v * 100) / 100) : Math.max(1, Math.round(v));
      field.value = fmtNum(v);
      updateDraft(i);
    }
    else if (a === 'delset') { undoSnap('удаление подхода'); (b.dataset.w ? s.exercises[i].warm : s.exercises[i].sets).splice(+b.dataset.j, 1); persistSession(ui.date); render(); }
    else if (a === 'delex') { undoSnap('удаление упражнения'); s.exercises.splice(i, 1); persistSession(ui.date); render(); }
    else if (a === 'insopen') { ui.insReply = ui.insReply === b.dataset.k ? null : b.dataset.k; render(); }
    else if (a === 'insreply') insReply(b.dataset.n, b.dataset.v, b.dataset.t);
    else if (a === 'insundo') { var cu = state.exset[b.dataset.n]; if (cu) { delete cu.off; delete cu.from; delete cu.pos; if (exEmpty(cu)) delete state.exset[b.dataset.n]; saveLocal(); insCache = null; render(); setMsg('Вернул прежний учёт.'); } }
    else if (a === 'inshide') { insHide(b.dataset.k); render(); }
    else if (a === 'insshow') { insHide(''); render(); }
    else if (a === 'mmedit') {
      var en = b.dataset.n, em = musclesFor(en), eg = guessMuscles(en);
      ui.pend = { name: en, p: em.p.slice(), s: em.s.slice(), auto: eg.known ? eg : null, edit: true };
      render(); window.scrollTo(0, 0);
    }
    else if (a === 'mmtoggle' && ui.pend) {
      var tg = b.dataset.g, tq = ui.pend, ip = tq.p.indexOf(tg), is = tq.s.indexOf(tg);
      if (ip >= 0) { tq.p.splice(ip, 1); tq.s.push(tg); }
      else if (is >= 0) tq.s.splice(is, 1);
      else tq.p.push(tg);
      render();
    }
    else if (a === 'pendno') { ui.pend = null; render(); }
    else if (a === 'pendsave' && ui.pend) {
      var pq = ui.pend;
      if (!pq.p.length) { setMsg('Выбери хотя бы одну основную мышцу.'); return; }
      state.mmap[pq.name] = { p: pq.p.slice(), s: pq.s.slice() };
      persistMmap();
      if (!pq.edit) {
        if (!ensure(ui.date).exercises.some(function (x) { return x.name.toLowerCase() === pq.name.toLowerCase(); })) addExerciseDirect(pq.name);
        ui.newEx = '';
      }
      ui.pend = null; render();
      setMsg(pq.edit ? 'Мышцы сохранены: ' + pq.name + '.' : 'Добавлено: ' + pq.name + '.');
    }
    else if (a === 'addg') { ui.addG = b.dataset.g; ui.newEx = ''; ui.addAll = false; render(); }
    else if (a === 'addmore') { ui.addAll = true; var al = document.getElementById('add-list'); if (al) al.innerHTML = addRows(); }
    else if (a === 'addquick') { if (addExercise(b.dataset.n)) render(); }
    else if (a === 'addex') { if (addExercise(ui.newEx)) { ui.newEx = ''; render(); } }
    else if (a === 'metric') { ui.metric = b.dataset.m; render(); }
    else if (a === 'pickex') { ui.exercise = b.dataset.n; render(); }
    else if (a === 'bwadd') {
      var kg = num(ui.bwKg);
      if (isNaN(kg) || kg < 20 || kg > 400) { setMsg('Проверь вес тела: нужно число от 20 до 400.'); return; }
      var t = todayStr();
      state.body = state.body.filter(function (x) { return x.date !== t; });
      state.body.push({ date: t, kg: Math.round(kg * 10) / 10 });
      ui.bwKg = '';
      persistBody();
      render();
    }
    else if (a === 'bwdel') { state.body.splice(+b.dataset.k, 1); persistBody(); render(); }
    else if (a === 'kadd') {
      function nv(t) { return t.trim() === '' ? 0 : num(t); }
      var kk = nv(ui.kcalIn), pp = nv(ui.protIn), ff = nv(ui.fatIn), cc = nv(ui.carbIn);
      if ([kk, pp, ff, cc].some(isNaN)) { setMsg('Впиши числа. Дробные можно через запятую.'); return; }
      if (addMeal({ k: kk, p: pp, f: ff, c: cc })) { ui.kcalIn = ''; ui.protIn = ''; ui.fatIn = ''; ui.carbIn = ''; render(); }
    }
    else if (a === 'goaledit') {
      if (b.dataset.t) { ui.tab = b.dataset.t; ui.sub = ''; window.scrollTo(0, 0); }
      var gg = state.goals;
      ui.gd = { k: gg.kcal ? String(gg.kcal) : '', p: gg.protein ? String(gg.protein) : '', f: gg.fat ? String(gg.fat) : '', c: gg.carbs ? String(gg.carbs) : '' };
      ui.goalEdit = true; render();
    }
    else if (a === 'goalno') { ui.goalEdit = false; render(); }
    else if (a === 'goalreset') { state.goals = cleanGoals(null); ui.goalEdit = false; persistGoals(); render(); }
    else if (a === 'goalcalc') {
      var lw = state.body.slice().sort(function (x, y) { return x.date < y.date ? -1 : 1; }).pop();
      if (!lw) { setMsg('Сначала запиши свой вес на вкладке «Прогресс».'); return; }
      var gm = +b.dataset.m, bw = lw.kg, k0 = bw * 33 * (gm < 0 ? 0.85 : gm > 0 ? 1.1 : 1);
      var gk = Math.round(k0 / 50) * 50, gp = Math.round(bw * 2 / 5) * 5, gf = Math.round(bw / 5) * 5, gc = Math.max(0, Math.round((gk - 4 * gp - 9 * gf) / 20) * 5);
      ui.gd = { k: String(gk), p: String(gp), f: String(gf), c: String(gc) };
      render();
    }
    else if (a === 'goalsave') {
      var out = {}, bad = '';
      [['k', 'kcal', 800, 10000, 'Ккал'], ['p', 'protein', 20, 600, 'Белок'], ['f', 'fat', 10, 400, 'Жиры'], ['c', 'carbs', 20, 1000, 'Углеводы']].forEach(function (q) {
        var t = String(ui.gd[q[0]]).trim();
        if (t === '') { out[q[1]] = 0; return; }
        var v = Math.round(num(t));
        if (isNaN(v) || v < q[2] || v > q[3]) bad = bad || (q[4] + ': число от ' + q[2] + ' до ' + q[3] + '.');
        else out[q[1]] = v;
      });
      if (bad) { setMsg(bad); return; }
      state.goals = cleanGoals(out); ui.goalEdit = false; persistGoals(); render();
    }
    else if (a === 'nutrange') { ui.nutRange = [7, 14, 30].indexOf(+b.dataset.r) >= 0 ? +b.dataset.r : 14; render(); }
    else if (a === 'nutmetric') { ui.nutMetric = b.dataset.m; render(); }
    else if (a === 'nutopen') { ui.date = b.dataset.d; render(); window.scrollTo(0, 0); }
    else if (a === 'reclist') { ui.recMode = 'list'; ui.rec = null; render(); }
    else if (a === 'recback') { ui.recMode = ''; ui.rec = null; render(); }
    else if (a === 'recnew') { ui.recMode = 'edit'; ui.rec = { id: '', n: '', por: '1', w: '', ing: [], q: '', sel: null, g: '' }; render(); }
    else if (a === 'recedit') {
      var er = state.recipes.filter(function (x) { return x.id === b.dataset.id; })[0];
      if (er) { ui.recMode = 'edit'; ui.rec = { id: er.id, n: er.n, por: String(er.portions).replace('.', ','), w: er.w ? String(er.w) : '', ing: JSON.parse(JSON.stringify(er.ing)), q: '', sel: null, g: '' }; render(); }
    }
    else if (a === 'recdel') { state.recipes = state.recipes.filter(function (x) { return x.id !== b.dataset.id; }); persistRecipes(); render(); }
    else if (a === 'recuse') { var ur = findFood(b.dataset.id); if (ur) { ui.recMode = ''; ui.rec = null; ui.foodSel = ur.id; ui.foodG = String(ur.ug); render(); } }
    else if (a === 'ringpick') { ui.rec.sel = b.dataset.id; ui.rec.g = ''; render(); }
    else if (a === 'ringno') { ui.rec.sel = null; render(); }
    else if (a === 'ringg') { ui.rec.g = b.dataset.g; var rgi = document.getElementById('rc-g'); if (rgi) rgi.value = ui.rec.g; }
    else if (a === 'ringadd') {
      var rf = findFood(ui.rec.sel), rg = num(ui.rec.g);
      if (!rf) return;
      if (isNaN(rg) || rg < 1 || rg > 5000) { setMsg('Впиши вес ингредиента: число граммов от 1 до 5000.'); return; }
      var rm = rg / 100;
      ui.rec.ing.push({ n: rf.n, g: Math.round(rg), k: r1(rf.k * rm), p: r1((rf.p || 0) * rm), f: r1((rf.f || 0) * rm), c: r1((rf.c || 0) * rm) });
      ui.rec.sel = null; ui.rec.q = ''; ui.rec.g = ''; render();
    }
    else if (a === 'ringdel') { ui.rec.ing.splice(+b.dataset.i, 1); render(); }
    else if (a === 'recsave') {
      var rc = ui.rec, rn = rc.n.trim().replace(/\s+/g, ' '), rp = num(rc.por), rw = rc.w.trim() === '' ? 0 : num(rc.w);
      if (!rn) { setMsg('Впиши название рецепта.'); return; }
      if (!rc.ing.length) { setMsg('Добавь хотя бы один ингредиент.'); return; }
      if (isNaN(rp) || rp < 0.5 || rp > 100) { setMsg('Число порций: от 0,5 до 100.'); return; }
      if (isNaN(rw) || (rw !== 0 && (rw < 10 || rw > 20000))) { setMsg('Вес готового блюда: от 10 до 20000 г, или оставь пустым.'); return; }
      var ro = { id: rc.id || 'r' + Date.now().toString(36), n: rn, portions: rp, w: Math.round(rw), ing: JSON.parse(JSON.stringify(rc.ing)) };
      var ri = -1; state.recipes.forEach(function (x, i) { if (x.id === ro.id) ri = i; });
      if (ri >= 0) state.recipes[ri] = ro; else state.recipes.push(ro);
      persistRecipes(); ui.rec = null; ui.recMode = 'list'; render();
      setMsg('Рецепт сохранён: ' + rn + '.');
    }
    else if (a === 'finish') finishView();
    else if (a === 'undo') {
      var u = ui.undo;
      if (u && u.date === ui.date) {
        if (u.json) state.sessions[u.date] = JSON.parse(u.json); else delete state.sessions[u.date];
        try { ui.drafts = JSON.parse(u.drafts); } catch (e) { /* ok */ }
        ui.undo = null; restStop(); saveLocal(); persistUi(); setMsg('Действие отменено.');
      }
      render();
    }
    else if (a === 'cypre') { ui.cyPre = b.dataset.id; render(); }
    else if (a === 'cynext') { ui.cyNext = b.dataset.v === '1'; render(); }
    else if (a === 'cyask') { ui.cyAsk = b.dataset.v; render(); }
    else if (a === 'cyclestart') {
      var pr_ = CY_PRESETS.filter(function (q) { return q.id === ui.cyPre; })[0] || CY_PRESETS[1], st0 = weekStart(todayStr());
      if (ui.cyNext) st0 = weekStart(addDays(st0, 7));
      var nmEl = document.getElementById('cy-name');
      state.cycle = cleanCycle({ n: nmEl ? nmEl.value.trim() : '', start: st0, ph: pr_.ph }); ui.cyAsk = null; saveLocal(); setMsg('Цикл начат.'); render();
    }
    else if (a === 'cycleend') {
      var c_ = state.cycle; if (c_) {
        var endD = todayStr(), lastD = dstr(new Date(pd(c_.start).getFullYear(), pd(c_.start).getMonth(), pd(c_.start).getDate() + cyWeeks(c_).length * 7 - 1));
        if (endD > lastD) endD = lastD;
        var hist = { n: c_.n, start: c_.start, ph: c_.ph, end: endD, sum: cySum(c_, endD) };
        state.cycles.push(hist); state.cycles = state.cycles.slice(-12); state.cycle = null; ui.cyAsk = null; saveLocal(); setMsg('Цикл завершён, итог в списке ниже.'); render();
      }
    }
    else if (a === 'cyclecancel') { state.cycle = null; ui.cyAsk = null; saveLocal(); render(); }
    else if (a === 'sslink') {
      var ex_ = s.exercises[i], nx = s.exercises[i + 1];
      if (ex_.ss) { var g = ex_.ss; delete ex_.ss; var left = s.exercises.filter(function (o) { return o.ss === g; }); if (left.length === 1) delete left[0].ss; }
      else if (nx) { var gid = ex_.ss || nx.ss; if (!gid) { var used = s.exercises.map(function (o) { return o.ss; }); gid = ['A', 'B', 'C', 'D'].filter(function (l) { return used.indexOf(l) < 0; })[0] || 'A'; } ex_.ss = gid; nx.ss = gid; }
      persistSession(ui.date); render();
    }
    else if (a === 'note') { ui.noteOpen = ui.noteOpen === b.dataset.n ? null : b.dataset.n; render(); }
    else if (a === 'recok') { var tt = targetFor(s.exercises[i].name, ui.date); if (tt) { s.exercises[i].rec = 'a'; ui.drafts[s.exercises[i].name] = { kg: fmtNum(tt.kg), reps: String(tt.reps) }; persistUi(); persistSession(ui.date); } render(); }
    else if (a === 'recno') { s.exercises[i].rec = 'd'; persistSession(ui.date); render(); }
    else if (a === 'recback') { delete s.exercises[i].rec; persistSession(ui.date); render(); }
    else if (a === 'dlhide') { ui.dlHide = true; render(); }
    else if (a === 'cistart') { var c0 = state.checkins[ui.date]; ui.ci = c0 ? { sl: c0.sl, en: c0.en, so: c0.so, st: c0.st, pn: c0.pn } : { sl: null, en: null, so: null, st: null, pn: null }; render(); }
    else if (a === 'ciset') { var fv = +b.dataset.v; ui.ci[b.dataset.f] = ui.ci[b.dataset.f] === fv ? null : fv; render(); }
    else if (a === 'cicancel') { ui.ci = null; render(); }
    else if (a === 'cisave') { var cc = cleanCheckins({ x: 0 }); var tmp = {}; tmp[ui.date] = ui.ci; var cl = cleanCheckins(tmp); if (cl[ui.date]) state.checkins[ui.date] = cl[ui.date]; else delete state.checkins[ui.date]; ui.ci = null; saveLocal(); render(); }
    else if (a === 'stype') { var m1 = smOf(b.dataset.n); m1.t = b.dataset.t === m1.t ? '' : b.dataset.t; persistUi(); render(); }
    else if (a === 'srir') { var m2 = smOf(b.dataset.n), rv = b.dataset.v === '' ? null : +b.dataset.v; m2.rir = m2.rir === rv ? null : rv; persistUi(); render(); }
    else if (a === 'spain') { var m3 = smOf(b.dataset.n); m3.pain = !m3.pain; persistUi(); render(); }
    else if (a === 'excfg') { ui.exCfg = ui.exCfg === b.dataset.n ? null : b.dataset.n; render(); }
    else if (a === 'exrange') { var c1 = state.exset[b.dataset.n] || (state.exset[b.dataset.n] = {}); c1.lo = +b.dataset.lo; c1.hi = +b.dataset.hi; saveLocal(); render(); }
    else if (a === 'exbo') { var c4 = state.exset[b.dataset.n] || (state.exset[b.dataset.n] = {}); var bv = +b.dataset.v; if (bv) c4.bo = bv; else delete c4.bo; if (exEmpty(c4)) delete state.exset[b.dataset.n]; saveLocal(); render(); }
    else if (a === 'swapex') { ui.swap = ui.swap === i ? null : i; render(); }
    else if (a === 'swapto') { swapExercise(i, b.dataset.n); }
    else if (a === 'exstep') { var c2 = state.exset[b.dataset.n] || (state.exset[b.dataset.n] = {}); c2.step = +b.dataset.v; saveLocal(); render(); }
    else if (a === 'exrest') { var c3 = state.exset[b.dataset.n] || (state.exset[b.dataset.n] = {}); if (b.dataset.v === '') delete c3.rest; else c3.rest = +b.dataset.v; if (exEmpty(c3)) delete state.exset[b.dataset.n]; saveLocal(); render(); }
    else if (a === 'fxset') { fxToggle(b.dataset.k); render(); }
    else if (a === 'advset') { try { localStorage.setItem(ADV_KEY, b.dataset.v); } catch (e) { /* не сохранилось */ } render(); }
    else if (a === 'snapdismiss') { ui.restore = null; render(); }
    else if (a === 'startclean') { noSave = false; loadProblem = null; render(); }
    else if (a === 'snaprestore') {
      var sn = snapCache.filter(function (x) { return x.id === b.dataset.id; })[0];
      if (sn) { try { state = sanitize(JSON.parse(sn.json)); noSave = false; loadProblem = null; ui.restore = null; ui.drafts = {}; saveLocal(); setMsg('Журнал восстановлен из автокопии.'); } catch (e) { setMsg('Автокопия повреждена.'); } }
      render();
    }
    else if (a === 'snapask') {
      var sn2 = snapCache.filter(function (x) { return x.id === b.dataset.id; })[0];
      if (sn2) { try { ui.importPending = sanitize(JSON.parse(sn2.json)); ui.importNote = 'Это автокопия приложения.'; ui.tab = 'profile'; ui.sub = 'data'; render(); window.scrollTo(0, document.body.scrollHeight); } catch (e) { setMsg('Автокопия повреждена.'); } }
    }
    else if (a === 'mmsel') { ui.mmSel = ui.mmSel === b.dataset.m ? null : b.dataset.m; render(); }
    else if (a === 'mmdays') { ui.mmDays = +b.dataset.d === 30 ? 30 : 7; render(); }
    else if (a === 'restcycle') cycleRest();
    else if (a === 'restskip') restStop();
    else if (a === 'restadd') restAdd(+b.dataset.n);
    else if (a === 'startprog') startProgram(b.dataset.id);
    else if (a === 'progsave') saveProgram();
    else if (a === 'progdel') { state.programs = state.programs.filter(function (q) { return q.id !== b.dataset.id; }); persistPrograms(); render(); }
    else if (a === 'fold') { var fk = b.dataset.k; ui.fold[fk] = !isOpen(fk, b.dataset.def === '1'); render(); }
    else if (a === 'kquick') { if (addMeal({ k: +b.dataset.k, p: +b.dataset.p, f: +b.dataset.f, c: +b.dataset.c })) render(); }
    else if (a === 'foodtoggle') { ui.foodOpen = !ui.foodOpen; if (!ui.foodOpen) { ui.foodSel = null; ui.foodNew = false; ui.foodQ = ''; ui.recMode = ''; ui.rec = null; } render(); }
    else if (a === 'foodpick') { var pf = findFood(b.dataset.id); if (pf) { ui.foodSel = pf.id; ui.foodG = String(pf.ug || 100); render(); } }
    else if (a === 'foodback') { ui.foodSel = null; ui.foodNew = false; ui.nfNote = ''; ui.nfEditId = null; ui.nfDup = null; ui.nfForce = false; render(); }
    else if (a === 'foodunit') { ui.foodG = b.dataset.g; var uf = findFood(ui.foodSel); var gi = document.getElementById('food-g'); if (gi) gi.value = ui.foodG; var fr = document.getElementById('food-res'); if (fr && uf) fr.innerHTML = foodRes(uf); }
    else if (a === 'foodadd') {
      var af = findFood(ui.foodSel), ag = foodGrams();
      if (!af) return;
      if (!ag || ag > 5000) { setMsg('Впиши вес порции: число граммов от 1 до 5000.'); return; }
      if (addMeal({ k: af.k * ag / 100, p: af.p * ag / 100, f: (af.f || 0) * ag / 100, c: (af.c || 0) * ag / 100, n: af.n, g: ag })) { ui.foodSel = null; ui.foodQ = ''; ui.foodG = ''; render(); }
    }
    else if (a === 'foodnew') { ui.foodNew = true; ui.foodSel = null; ui.nf = newNf(''); ui.nf.n = ui.foodQ.trim(); ui.nfEditId = null; ui.nfDup = null; ui.nfForce = false; ui.nfMore = false; ui.nfNote = ''; render(); }
    else if (a === 'nfmore') { ui.nfMore = !(ui.nfMore || nfHasExtra(ui.nf)); render(); }
    else if (a === 'nfbs') { ui.nf.bs = b.dataset.v === 'ml' ? 'ml' : 'g'; ui.nfDup = null; render(); }
    else if (a === 'dupopen') { ui.foodNew = false; ui.nfDup = null; ui.nfForce = false; ui.foodSel = b.dataset.id; ui.foodG = '100'; render(); }
    else if (a === 'dupforce') { ui.nfForce = true; saveFood(); }
    else if (a === 'foodedit') { var ef = state.foods.filter(function (x) { return x.id === b.dataset.id; })[0]; if (ef) { ui.nf = nfFrom(ef); ui.nfEditId = ef.id; ui.nfMore = nfHasExtra(ui.nf); ui.nfDup = null; ui.nfForce = false; ui.foodNew = true; ui.foodSel = null; ui.nfNote = ''; render(); } }
    else if (a === 'catexp') { var kv = b.dataset.v; dlText('trainlog-foods-' + todayStr() + '.' + kv, catText(kv), kv === 'json' ? 'application/json' : kv === 'csv' ? 'text/csv' : 'text/plain'); setMsg('Каталог сохранён: ' + state.foods.length + ' продуктов, формат ' + kv.toUpperCase() + '.'); }
    else if (a === 'catimp') document.getElementById('cat-file').click();
    else if (a === 'lblopen') { ui.foodOpen = true; ui.lbl = { stage: 'pick', text: '', msg: '', res: null, issues: [] }; render(); }
    else if (a === 'lblclose') { ui.lbl = null; render(); }
    else if (a === 'lblpick') document.getElementById('lbl-file').click();
    else if (a === 'lblforce') { if (lblCanvas) lblRun(); }
    else if (a === 'lblparse') { var lt = document.getElementById('lbl-text'); lblReview(lt ? lt.value : '', 1, 'text'); }
    else if (a === 'lblapply') lblApply();
    else if (a === 'foodsave') saveFood();
    else if (a === 'fooddel') {
      state.foods = state.foods.filter(function (f) { return f.id !== b.dataset.id; });
      persistFoods(); render();
    }
    else if (a === 'scan') startScan(handleCode);
    else if (a === 'codefind') handleCode(ui.codeIn);
    else if (a === 'kdel') {
      var ka = state.cal[ui.date];
      if (ka) { ka.splice(+b.dataset.k, 1); if (!ka.length) delete state.cal[ui.date]; }
      persistCal();
      render();
    }
    else if (a === 'export') exportData();
    else if (a === 'import') document.getElementById('import-file').click();
    else if (a === 'importyes') {
      if (stateHasData()) snapPut('pre-import', JSON.stringify(state));
      state = ui.importPending; ui.importPending = null; ui.drafts = {}; noSave = false; loadProblem = null; ui.restore = null;
      saveLocal(); setMsg('Данные загружены.'); render();
    }
    else if (a === 'importno') { ui.importPending = null; render(); }
    else if (a === 'install') {
      if (installEvt) { var ev = installEvt; ev.prompt(); ev.userChoice.then(function () { installEvt = null; render(); }); }
    }
    else if (a === 'opendate') { ui.date = b.dataset.d; ui.tab = 'today'; render(); window.scrollTo(0, 0); }
    else if (a === 'delask') { ui.confirmDel = b.dataset.d; render(); }
    else if (a === 'delno') { ui.confirmDel = null; render(); }
    else if (a === 'delyes') {
      var d = b.dataset.d;
      if (state.sessions[d]) state.sessions[d].exercises = [];
      ui.confirmDel = null;
      persistSession(d);
      render();
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.dataset && t.dataset.mm !== undefined && MM_IDS.indexOf(t.value) >= 0) { state.mmap[t.dataset.mm] = t.value; persistMmap(); render(); }
  });
  document.addEventListener('input', function (e) {
    var id = e.target.id || '';
    if (id.indexOf('kg-') === 0 || id.indexOf('rp-') === 0) updateDraft(+id.slice(3));
    else if (id === 'new-ex') { ui.newEx = e.target.value; ui.addAll = false; var al2 = document.getElementById('add-list'); if (al2) al2.innerHTML = addRows(); var gc = document.querySelectorAll('.gchips .chip'); for (var gi = 0; gi < gc.length; gi++) gc[gi].classList.toggle('on', !ui.newEx && (ui.addG || '') === gc[gi].dataset.g); }
    else if (id === 'bw-kg') ui.bwKg = e.target.value;
    else if (id === 'kcal-in') ui.kcalIn = e.target.value;
    else if (id === 'prot-in') ui.protIn = e.target.value;
    else if (id === 'fat-in') ui.fatIn = e.target.value;
    else if (id === 'carb-in') ui.carbIn = e.target.value;
    else if (id.indexOf('goal-') === 0 && ui.gd[id.slice(5)] !== undefined) ui.gd[id.slice(5)] = e.target.value;
    else if (id === 'rc-n' && ui.rec) ui.rec.n = e.target.value;
    else if (id === 'rc-por' && ui.rec) { ui.rec.por = e.target.value; var rt = document.getElementById('rc-tot'); if (rt) rt.innerHTML = recSummary(); }
    else if (id === 'rc-w' && ui.rec) { ui.rec.w = e.target.value; var rt2 = document.getElementById('rc-tot'); if (rt2) rt2.innerHTML = recSummary(); }
    else if (id === 'rc-g' && ui.rec) ui.rec.g = e.target.value;
    else if (id === 'rc-q' && ui.rec) { ui.rec.q = e.target.value; var rl = document.getElementById('rc-list'); if (rl) rl.innerHTML = recRows(); }
    else if (id === 'food-q') { ui.foodQ = e.target.value; clearTimeout(foodT); foodT = setTimeout(function () { var fl = document.getElementById('food-list'); if (fl) fl.innerHTML = foodRows(); }, 140); }
    else if (id === 'food-g') { ui.foodG = e.target.value; var cf = findFood(ui.foodSel), rs = document.getElementById('food-res'); if (cf && rs) rs.innerHTML = foodRes(cf); }
    else if (id === 'nf-n') { ui.nf.n = e.target.value; ui.nfDup = null; ui.nfForce = false; }
    else if (id === 'nf-fi' || id === 'nf-su' || id === 'nf-sa' || id === 'nf-sf' || id === 'nf-br' || id === 'nf-cat') { ui.nf[id.slice(3)] = e.target.value; ui.nfDup = null; }
    else if (id === 'nf-k') ui.nf.k = e.target.value;
    else if (id === 'nf-p') ui.nf.p = e.target.value;
    else if (id === 'nf-f') ui.nf.f = e.target.value;
    else if (id === 'nf-c') ui.nf.c = e.target.value;
    else if (id === 'nf-b') ui.nf.bc = e.target.value;
    else if (id === 'code-in') ui.codeIn = e.target.value;
    else if (id === 'prog-name') ui.progName = e.target.value;
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'date-input' && e.target.value) { ui.date = e.target.value; render(); }
    else if (e.target.id === 'import-file') readImport(e.target);
    else if (e.target.id === 'cat-file') readCatalog(e.target);
    else if (e.target.id === 'lbl-file') lblFile(e.target);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var id = e.target.id || '';
    if (id.indexOf('kg-') === 0 || id.indexOf('rp-') === 0) { e.preventDefault(); addSet(+id.slice(3)); }
    else if (id === 'new-ex' || id === 'bw-kg' || id === 'kcal-in' || id === 'prot-in' || id === 'fat-in' || id === 'carb-in' || id.indexOf('goal-') === 0 || id === 'rc-g' || id === 'rc-w' || id === 'food-g' || id === 'prog-name' || id === 'code-in' || id === 'nf-b') {
      e.preventDefault();
      var btn = document.querySelector('[data-act="' + ({ 'new-ex': 'addex', 'bw-kg': 'bwadd', 'kcal-in': 'kadd', 'prot-in': 'kadd', 'fat-in': 'kadd', 'carb-in': 'kadd', 'goal-k': 'goalsave', 'goal-p': 'goalsave', 'goal-f': 'goalsave', 'goal-c': 'goalsave', 'rc-g': 'ringadd', 'rc-w': 'recsave', 'food-g': 'foodadd', 'code-in': 'codefind', 'prog-name': 'progsave', 'nf-b': 'foodsave' })[id] + '"]');
      if (btn) btn.click();
    }
  });

  /* ---------- start ---------- */
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; if (ui.loaded && ui.tab === 'profile') render(); });
  window.addEventListener('appinstalled', function () { installEvt = null; if (ui.loaded) render(); });

  function init() {
    catLoad();
    loadLocal();
    var resumed = restoreUi();
    ui.loaded = true;
    render();
    resumeRest();
    if (resumed) { var cs = state.sessions[ui.date], cn = cs ? setCount(cs) : 0; if (cn > 0 && ui.date === todayStr()) setMsg('Тренировка продолжается: подходов ' + cn + '.'); }
    if (stateHasData() && !noSave) scheduleSnap();
    loadSnaps(function () {
      if ((loadProblem === 'empty' || loadProblem === 'corrupt') && !stateHasData()) {
        var best = snapCache.filter(function (x) { return x.id === 'latest' && x.has; })[0] || snapCache.filter(function (x) { return x.has; })[0];
        if (best) ui.restore = best.id;
      }
      render();
    });
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* не страшно */ }
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* без офлайн-режима */ }); });
    }
  }
  init();
})();
