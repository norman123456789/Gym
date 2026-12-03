/* Food, water and nutrition goals. Local-first like the workout log: everything is saved on the
   phone straight away and synced to Supabase (food_entries, nutrition_days, nutrition_prefs) when signed in.
   Food is private: only you can read it, friends cannot. */
(function (G) {
  'use strict';
  const U = G.util, D = G.data, S = D.state;

  const MEALS = [
    { id: 'breakfast', label: 'Breakfast' },
    { id: 'lunch', label: 'Lunch' },
    { id: 'dinner', label: 'Dinner' },
    { id: 'snacks', label: 'Snacks' }
  ];
  const DEFAULT_GOALS = { kcal: 2000, protein: 150, carbs: 200, fat: 65, water: 2500 };
  const WINDOW_DAYS = 180;   // how much history is pulled from the account and kept in the cache

  const pad = (n) => (n < 10 ? '0' : '') + n;
  const ymd = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const dayStart = (day) => { const p = day.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0).getTime(); };   // noon: safe across DST
  const shiftDay = (day, n) => ymd(U.addDays(dayStart(day), n));
  const num = (v) => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
  const r1 = (n) => Math.round(n * 10) / 10;

  const key = (k, uid) => 'gymlog.' + k + '.' + uid;
  let uid = null;
  const st = {
    entries: [], water: {}, prefs: { goals: Object.assign({}, DEFAULT_GOALS), set: false },
    pend: { e: {}, w: {}, p: false }
  };

  const saveE = () => U.lsSet(key('fe', uid), st.entries);
  const saveW = () => U.lsSet(key('fw', uid), st.water);
  const saveP = () => U.lsSet(key('fp', uid), st.prefs);
  const saveQ = () => U.lsSet(key('fpend', uid), st.pend);
  const saveAll = () => { saveE(); saveW(); saveP(); saveQ(); };
  const notify = () => D.notify();

  function cleanEntry(e) {
    return {
      id: String(e.id), ts: Number(e.ts) || Date.now(), day: e.day, meal: MEALS.some((m) => m.id === e.meal) ? e.meal : 'snacks',
      name: String(e.name || '').slice(0, 120), qty: Number(e.qty) > 0 ? Number(e.qty) : 1, serving: String(e.serving || '').slice(0, 60),
      kcal: num(e.kcal), protein: num(e.protein), carbs: num(e.carbs), fat: num(e.fat), barcode: e.barcode || null
    };
  }
  const goalsFrom = (g) => {
    const out = Object.assign({}, DEFAULT_GOALS);
    if (g) Object.keys(DEFAULT_GOALS).forEach((k) => { if (num(g[k]) > 0) out[k] = num(g[k]); });
    return out;
  };

  function load(u) {
    uid = u;
    st.entries = U.lsGet(key('fe', u), []).filter((e) => e && e.id && e.day).map(cleanEntry);
    st.water = U.lsGet(key('fw', u), {});
    const p = U.lsGet(key('fp', u), null);
    st.prefs = { goals: goalsFrom(p && p.goals), set: !!(p && p.set) };
    st.pend = U.lsGet(key('fpend', u), { e: {}, w: {}, p: false });
    if (!st.pend.e) st.pend = { e: {}, w: {}, p: false };
  }

  // ---------- sync ----------
  let flushing = false, again = false;
  const toRow = (e, u) => ({ id: e.id, user_id: u, day: e.day, ts: e.ts, meal: e.meal, name: e.name, qty: e.qty, serving: e.serving, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, barcode: e.barcode });

  async function flush() {
    const sb = D.client();
    if (!sb || !S.me) return;
    if (flushing) { again = true; return; }
    flushing = true;
    const u = S.me.id;
    let failed = false;
    try {
      for (const id of Object.keys(st.pend.e)) {
        if (uid !== u) return;
        if (st.pend.e[id] === 'up') {
          const e = st.entries.find((x) => x.id === id);
          if (e) { const r = await sb.from('food_entries').upsert(toRow(e, u)); if (r.error) throw r.error; }
        } else { const r = await sb.from('food_entries').delete().eq('id', id); if (r.error) throw r.error; }
        delete st.pend.e[id]; saveQ();
      }
      for (const d of Object.keys(st.pend.w)) {
        if (uid !== u) return;
        const r = await sb.from('nutrition_days').upsert({ user_id: u, day: d, water_ml: Math.round(st.water[d] || 0), updated_at: new Date().toISOString() });
        if (r.error) throw r.error;
        delete st.pend.w[d]; saveQ();
      }
      if (st.pend.p && uid === u) {
        const r = await sb.from('nutrition_prefs').upsert({ user_id: u, data: { goals: st.prefs.goals, set: st.prefs.set }, updated_at: new Date().toISOString() });
        if (r.error) throw r.error;
        st.pend.p = false; saveQ();
      }
    } catch (e) { failed = true; /* stays pending; retried on the next change or when back online */ }
    finally {
      flushing = false;
      if (again && !failed) { again = false; flush(); } else again = false;
    }
  }

  async function fetchAll(build) {
    let all = [];
    for (let from = 0; ; from += 1000) {
      const r = await build().range(from, from + 999);
      if (r.error) throw r.error;
      all = all.concat(r.data || []);
      if ((r.data || []).length < 1000) return all;
    }
  }

  async function pull() {
    const sb = D.client();
    if (!sb || !S.me) return;
    const u = S.me.id, cutoff = ymd(Date.now() - WINDOW_DAYS * 864e5);
    try {
      const rows = await fetchAll(() => sb.from('food_entries').select('id,day,ts,meal,name,qty,serving,kcal,protein,carbs,fat,barcode').eq('user_id', u).gte('day', cutoff).order('day', { ascending: false }).order('id'));
      const days = await fetchAll(() => sb.from('nutrition_days').select('day,water_ml').eq('user_id', u).gte('day', cutoff).order('day'));
      const pr = await sb.from('nutrition_prefs').select('data').eq('user_id', u).maybeSingle();
      if (uid !== u) return;
      // entries: keep older-than-window and not-yet-synced local ones, take everything else from the account
      const next = new Map();
      st.entries.forEach((e) => { if (e.day < cutoff || st.pend.e[e.id] === 'up') next.set(e.id, e); });
      rows.forEach((r) => { if (st.pend.e[r.id]) return; next.set(r.id, cleanEntry(r)); });
      st.entries = Array.from(next.values()).sort((a, b) => (a.day === b.day ? b.ts - a.ts : a.day < b.day ? 1 : -1));
      days.forEach((r) => { if (!st.pend.w[r.day]) st.water[r.day] = Number(r.water_ml) || 0; });
      if (!st.pend.p && pr && pr.data && pr.data.data && pr.data.data.goals) st.prefs = { goals: goalsFrom(pr.data.data.goals), set: !!pr.data.data.set };
      saveAll(); notify();
    } catch (e) { /* offline: keep the cache */ }
  }

  function switchUser(u) {
    if (u === uid) return;
    load(u);
    if (u !== 'local' && !U.lsGet(key('fmig', u), false)) {
      // First sign-in on this phone: bring food logged before signing in into the account.
      U.lsSet(key('fmig', u), true);
      const le = U.lsGet(key('fe', 'local'), []).filter((e) => e && e.id && e.day).map(cleanEntry);
      const lw = U.lsGet(key('fw', 'local'), {}), lp = U.lsGet(key('fp', 'local'), null);
      const have = new Set(st.entries.map((e) => e.id));
      le.forEach((e) => { if (!have.has(e.id)) { st.entries.push(e); st.pend.e[e.id] = 'up'; } });
      Object.keys(lw).forEach((d) => { if (st.water[d] == null) { st.water[d] = lw[d]; st.pend.w[d] = true; } });
      if (lp && lp.set && !st.prefs.set) { st.prefs = { goals: goalsFrom(lp.goals), set: true }; st.pend.p = true; }
      saveAll();
    }
    setTimeout(notify, 0);
    if (u !== 'local') flush().then(pull);
  }

  // ---------- reading ----------
  const dayEntries = (day) => st.entries.filter((e) => e.day === day);
  const lineTotals = (e) => ({ kcal: e.kcal * e.qty, protein: e.protein * e.qty, carbs: e.carbs * e.qty, fat: e.fat * e.qty });
  function sum(list) {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    list.forEach((e) => { const l = lineTotals(e); t.kcal += l.kcal; t.protein += l.protein; t.carbs += l.carbs; t.fat += l.fat; });
    return t;
  }
  const totals = (day) => sum(dayEntries(day));
  const waterOf = (day) => st.water[day] || 0;
  const goals = () => st.prefs.goals;

  // Foods you have logged before, newest first, one row per distinct food (used for quick re-adding).
  function recents(query) {
    const q = U.norm(query), seen = new Map();
    st.entries.slice().sort((a, b) => b.ts - a.ts).forEach((e) => {
      const k = [U.norm(e.name), U.norm(e.serving), e.kcal, e.protein, e.carbs, e.fat].join('|');
      const hit = seen.get(k);
      if (hit) hit.count++;
      else seen.set(k, { name: e.name, serving: e.serving, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, barcode: e.barcode, qty: e.qty, ts: e.ts, count: 1 });
    });
    return Array.from(seen.values()).filter((f) => !q || U.norm(f.name).indexOf(q) > -1).slice(0, 60);
  }

  // The newest food you logged with this barcode (any spelling of it), as a food ready to add again.
  function byBarcode(code) {
    const k = G.barcode ? G.barcode.sameKey(code) : String(code || ''); if (!k) return null;
    let best = null;
    st.entries.forEach((e) => { if (e.barcode && G.barcode.sameKey(e.barcode) === k && (!best || e.ts > best.ts)) best = e; });
    return best ? { name: best.name, serving: best.serving, kcal: best.kcal, protein: best.protein, carbs: best.carbs, fat: best.fat, barcode: best.barcode } : null;
  }

  // ---------- writing ----------
  function add(o) {
    const e = cleanEntry({ id: U.uuid(), ts: Date.now(), day: o.day, meal: o.meal, name: o.name, qty: o.qty, serving: o.serving, kcal: o.kcal, protein: o.protein, carbs: o.carbs, fat: o.fat, barcode: o.barcode });
    st.entries.unshift(e); st.pend.e[e.id] = 'up'; saveE(); saveQ(); notify(); flush();
    return e;
  }
  function update(id, patch) {
    const i = st.entries.findIndex((e) => e.id === id); if (i < 0) return;
    st.entries[i] = cleanEntry(Object.assign({}, st.entries[i], patch, { id }));
    st.pend.e[id] = 'up'; saveE(); saveQ(); notify(); flush();
  }
  function remove(id) {
    st.entries = st.entries.filter((e) => e.id !== id);
    st.pend.e[id] = 'del'; saveE(); saveQ(); notify(); flush();
  }
  function addWater(day, delta) {
    st.water[day] = Math.max(0, Math.min(20000, Math.round((st.water[day] || 0) + delta)));
    st.pend.w[day] = true; saveW(); saveQ(); notify(); flush();
  }
  function setGoals(g) {
    st.prefs = { goals: goalsFrom(g), set: true };
    st.pend.p = true; saveP(); saveQ(); notify(); flush();
  }

  window.addEventListener('online', () => { flush().then(pull); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me) flush().then(pull); });
  D.subscribe(() => switchUser(S.me ? S.me.id : 'local'));
  load('local');
  if (S.me) switchUser(S.me.id);

  G.food = {
    MEALS, DEFAULT_GOALS, state: st, ymd, dayStart, shiftDay, today: () => ymd(Date.now()),
    dayEntries, lineTotals, sum, totals, waterOf, goals, goalsSet: () => st.prefs.set, recents, byBarcode,
    add, update, remove, addWater, setGoals
  };
})(window.G = window.G || {});
