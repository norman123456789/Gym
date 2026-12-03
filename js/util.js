/* Helpers: DOM builder, icons, formatting, dates and training statistics.
   Everything here is pure (no app state), so screens can reuse it for your data and a friend's. */
(function (G) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';

  // ---------- DOM ----------
  function append(parent, kids) {
    for (const k of kids) {
      if (k == null || k === false) continue;
      if (Array.isArray(k)) append(parent, k);
      else if (k instanceof Node) parent.appendChild(k);
      else parent.appendChild(document.createTextNode(String(k)));
    }
  }
  // h('div', {class:'x', onClick:fn}, child, 'text') - text is always inserted as text, never HTML.
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'value') e.value = v;
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, v);
      }
    }
    append(e, kids);
    return e;
  }

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    formly: '<path d="M8.5 20.5V4.5h9M8.5 12.5h6.5"/>',
    log: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    chart: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 4.9a3.2 3.2 0 0 1 0 6.2M18 14.8c1.8.9 3 2.6 3 5.2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    chevR: '<path d="M9 6l6 6-6 6"/>',
    chevL: '<path d="M15 6l-6 6 6 6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    flame: '<path d="M12 3c.6 3.4 5 5.2 5 10a5 5 0 0 1-10 0c0-1.9.9-3.1 2-4 .3 1.4 1 2.1 2 2.4C10.5 8.2 10.6 5.4 12 3z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>',
    timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    play: '<path d="M8 5v14l11-7z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
    download: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>',
    upload: '<path d="M12 15V4M8 8l4-4 4 4M5 20h14"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    logout: '<path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9"/>',
    bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
    alert: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17v.5"/>',
    food: '<path d="M7 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M9 3v18M17 21V3c-2 1.5-3 4-3 7v3h3"/>',
    drop: '<path d="M12 3.5c3.2 3.8 6 6.7 6 10.2a6 6 0 0 1-12 0c0-3.5 2.8-6.4 6-10.2z"/>'
  };
  function icon(name, size, cls) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size || 22);
    s.setAttribute('height', size || 22);
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  // ---------- storage ----------
  function lsGet(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } }

  // ---------- formatting ----------
  const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  const fmt = (n) => nf.format(Math.round(n * 10) / 10);
  const kg = (n) => fmt(n) + ' kg';
  // Volume split into number + unit so the unit can be styled smaller.
  function volParts(n) {
    if (n >= 10000) return { v: fmt(n / 1000), u: 't' };
    return { v: nf0.format(Math.round(n)), u: 'kg' };
  }
  const volText = (n) => { const p = volParts(n); return p.v + ' ' + p.u; };
  const uuid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const norm = (s) => (s || '').trim().toLowerCase();
  const initial = (s) => ((s || '?').trim()[0] || '?');

  // ---------- dates (Monday-first weeks, DST-safe) ----------
  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
  const weekStart = (ts) => { const d = new Date(startOfDay(ts)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const sameDay = (a, b) => dayKey(a) === dayKey(b);
  const longDate = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const shortDate = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const timeOf = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  function dayLabel(ts) {
    const now = Date.now();
    if (sameDay(ts, now)) return 'Today';
    if (sameDay(ts, addDays(now, -1))) return 'Yesterday';
    return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: startOfDay(ts) < addDays(now, -300) ? 'numeric' : undefined });
  }
  function timeAgo(ts) {
    const days = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 864e5);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return days + ' days ago';
    if (days < 30) { const w = Math.round(days / 7); return w + (w === 1 ? ' week ago' : ' weeks ago'); }
    return shortDate(ts);
  }
  const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  // ---------- workout data ----------
  // An entry is {id, ts, exercise, sets:[{w,r}], notes}. Older entries stored weight/reps/sets as numbers.
  function setsOf(e) {
    if (Array.isArray(e.sets)) return e.sets;
    const out = []; const n = parseInt(e.sets, 10) || 1;
    for (let i = 0; i < n; i++) out.push({ w: e.weight || 0, r: e.reps || 0 });
    return out;
  }
  const clean = (e) => ({ id: e.id, ts: e.ts, exercise: e.exercise, sets: setsOf(e), notes: e.notes || '' });
  const volumeOf = (e) => setsOf(e).reduce((a, s) => a + s.w * s.r, 0);
  // Estimated one-rep max (Epley). Ignored above 12 reps where the estimate is unreliable.
  const e1rm = (w, r) => (!w || r < 1 || r > 12) ? 0 : (r === 1 ? w : w * (1 + r / 30));
  function topSet(sets) {
    let w = 0, r = 0;
    sets.forEach((s) => { if (s.w > w || (s.w === w && s.r > r)) { w = s.w; r = s.r; } });
    return { w, r };
  }
  function fmtSet(s) { return (s.w ? fmt(s.w) + ' kg' : 'BW') + ' × ' + s.r; }
  // Compact one-line summary: "60 kg × 5, 5, 3" or "60×5 · 65×3"
  function fmtSets(sets) {
    if (!sets.length) return '';
    const ws = new Set(sets.map((s) => s.w));
    if (ws.size <= 1) return (sets[0].w ? fmt(sets[0].w) + ' kg' : 'BW') + ' × ' + sets.map((s) => s.r).join(', ');
    return sets.map((s) => fmt(s.w) + '×' + s.r).join(' · ');
  }

  const sortDesc = (list) => list.sort((a, b) => b.ts - a.ts);

  function groupByDay(entries) {
    const map = new Map();
    entries.forEach((e) => {
      const k = dayKey(e.ts);
      let g = map.get(k);
      if (!g) { g = { key: k, ts: e.ts, entries: [], volume: 0 }; map.set(k, g); }
      g.entries.push(e); g.volume += volumeOf(e);
      if (e.ts > g.ts) g.ts = e.ts;
    });
    return Array.from(map.values()).sort((a, b) => b.ts - a.ts);
  }

  // Seven days Monday..Sunday of the week containing `ref`.
  function weekDays(entries, ref) {
    const ws = weekStart(ref), today = startOfDay(Date.now());
    const out = [];
    for (let i = 0; i < 7; i++) {
      const ts = addDays(ws, i);
      out.push({ ts, label: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i], volume: 0, count: 0, today: ts === today, future: ts > today });
    }
    entries.forEach((e) => {
      const i = Math.round((startOfDay(e.ts) - ws) / 864e5);
      // DST can shift this by an hour so round; guard bounds
      if (i >= 0 && i < 7) { out[i].volume += volumeOf(e); out[i].count++; }
    });
    return out;
  }

  // Last n weeks (oldest first): volume and number of training days.
  function weeklyBuckets(entries, n) {
    const cur = weekStart(Date.now());
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push({ start: addDays(cur, -7 * i), volume: 0, days: new Set() });
    entries.forEach((e) => {
      const ws = weekStart(e.ts);
      const b = out.find((x) => x.start === ws);
      if (b) { b.volume += volumeOf(e); b.days.add(dayKey(e.ts)); }
    });
    return out.map((b) => ({ start: b.start, volume: b.volume, sessions: b.days.size }));
  }

  function daysInWeek(entries, ws) {
    const s = new Set();
    entries.forEach((e) => { if (weekStart(e.ts) === ws) s.add(dayKey(e.ts)); });
    return s.size;
  }
  // Consecutive weeks that hit the weekly goal. The current week doesn't break the streak while it's still in progress.
  function streakWeeks(entries, goal) {
    let ws = weekStart(Date.now()), k = 0;
    if (daysInWeek(entries, ws) >= goal) k++;
    ws = addDays(ws, -7);
    while (daysInWeek(entries, ws) >= goal) { k++; ws = addDays(ws, -7); if (k > 520) break; }
    return k;
  }

  // Per-exercise stats, most recently used first.
  function exerciseStats(entries) {
    const map = new Map();
    const asc = entries.slice().sort((a, b) => a.ts - b.ts);
    for (const e of asc) {
      const k = norm(e.exercise);
      let x = map.get(k);
      if (!x) { x = { key: k, name: e.exercise, sessions: 0, volume: 0, bestW: 0, bestR: 0, bestTs: 0, bestE1: 0, lastTs: 0, history: [] }; map.set(k, x); }
      x.name = e.exercise;
      const sets = setsOf(e), top = topSet(sets);
      let e1 = 0; sets.forEach((s) => { e1 = Math.max(e1, e1rm(s.w, s.r)); });
      const v = volumeOf(e);
      x.sessions++; x.volume += v; x.lastTs = e.ts;
      if (top.w > x.bestW || (top.w === x.bestW && top.r > x.bestR)) { x.bestW = top.w; x.bestR = top.r; x.bestTs = e.ts; }
      x.bestE1 = Math.max(x.bestE1, e1);
      x.history.push({ ts: e.ts, top: top.w, topR: top.r, e1, vol: v, entry: e });
    }
    return Array.from(map.values()).sort((a, b) => b.lastTs - a.lastTs);
  }

  // Every time a lift beat its previous best (first-ever session doesn't count).
  function prEvents(entries) {
    const asc = entries.slice().sort((a, b) => a.ts - b.ts);
    const seen = new Map(), out = [];
    for (const e of asc) {
      const k = norm(e.exercise), sets = setsOf(e), top = topSet(sets);
      let e1 = 0; sets.forEach((s) => { e1 = Math.max(e1, e1rm(s.w, s.r)); });
      const p = seen.get(k);
      if (p) {
        if (top.w > 0 && top.w > p.w + 1e-6) out.push({ ts: e.ts, name: e.exercise, kind: 'weight', value: top.w, reps: top.r });
        else if (e1 > 0 && e1 > p.e1 + 1e-6 && p.e1 > 0) out.push({ ts: e.ts, name: e.exercise, kind: 'e1rm', value: e1 });
        seen.set(k, { w: Math.max(p.w, top.w), e1: Math.max(p.e1, e1) });
      } else seen.set(k, { w: top.w, e1 });
    }
    return out.sort((a, b) => b.ts - a.ts);
  }

  // Would `sets` beat the earlier entries for this exercise?
  function checkPR(prior, sets) {
    if (!prior.length) return [];
    let pw = 0, pe = 0;
    prior.forEach((e) => setsOf(e).forEach((s) => { pw = Math.max(pw, s.w); pe = Math.max(pe, e1rm(s.w, s.r)); }));
    const top = topSet(sets);
    let ne = 0; sets.forEach((s) => { ne = Math.max(ne, e1rm(s.w, s.r)); });
    if (pw > 0 && top.w > pw + 1e-6) return [{ kind: 'weight', value: top.w, reps: top.r, prev: pw }];
    if (pe > 0 && ne > pe + 1e-6) return [{ kind: 'e1rm', value: ne, prev: pe }];
    return [];
  }

  G.util = {
    h, icon, lsGet, lsSet, fmt, kg, volParts, volText, uuid, norm, initial,
    startOfDay, addDays, weekStart, dayKey, sameDay, longDate, shortDate, timeOf, dayLabel, timeAgo, greeting,
    setsOf, clean, volumeOf, e1rm, topSet, fmtSet, fmtSets, sortDesc,
    groupByDay, weekDays, weeklyBuckets, streakWeeks, exerciseStats, prEvents, checkPR
  };
})(window.G = window.G || {});
