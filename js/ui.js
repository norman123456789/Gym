/* Reusable UI components: toast, sheets, confirm, rest timer, charts, list pieces. */
(function (G) {
  'use strict';
  const U = G.util, h = U.h, icon = U.icon;
  const $ = (id) => document.getElementById(id);

  // ---------- toast ----------
  function toast(msg, type) {
    const root = $('toasts'); if (!root) return;
    const ic = type === 'err' ? 'alert' : type === 'pr' ? 'trophy' : 'check';
    const t = h('div', { class: 'toast ' + (type || 'ok'), role: 'status' }, icon(ic, 18), h('span', null, msg));
    root.appendChild(t);
    const ms = type === 'err' ? 3600 : 1900;
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 240); }, ms);
  }

  // ---------- sheets ----------
  // sheet('Title', (body, close) => {...}, {center:true}) -> close()
  function sheet(title, build, opts) {
    opts = opts || {};
    const back = h('div', { class: 'sheet-backdrop' });
    const panel = h('div', { class: 'sheet' + (opts.center ? ' center' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog' });
    const body = h('div', { class: 'sheet-body' });
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      panel.classList.remove('in'); back.classList.remove('in');
      setTimeout(() => { back.remove(); if (!document.querySelector('.sheet-backdrop')) document.body.classList.remove('noscroll'); if (opts.onClose) opts.onClose(); }, 240);
    };
    if (!opts.center) panel.appendChild(h('div', { class: 'grab' }));
    if (title) panel.appendChild(h('div', { class: 'sheet-head' }, h('div', { class: 'h2' }, title), h('button', { class: 'iconbtn', 'aria-label': 'Close', onClick: close }, icon('x', 20))));
    panel.appendChild(body);
    back.appendChild(panel);
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    document.body.appendChild(back); document.body.classList.add('noscroll');
    build(body, close);
    requestAnimationFrame(() => requestAnimationFrame(() => { back.classList.add('in'); panel.classList.add('in'); }));
    return close;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const all = document.querySelectorAll('.sheet-backdrop');
    const last = all[all.length - 1]; if (last) last.click();
  });

  function confirm(o) {
    return new Promise((resolve) => {
      let answered = false;
      sheet(o.title, (body, close) => {
        const done = (v) => { answered = true; resolve(v); close(); };
        body.appendChild(h('p', { class: 'muted', style: { margin: '4px 0 18px', lineHeight: '1.5' } }, o.message || ''));
        body.appendChild(h('div', { class: 'stack' },
          h('button', { class: 'btn ' + (o.danger ? 'danger' : 'primary'), onClick: () => done(true) }, o.confirmLabel || 'Confirm'),
          h('button', { class: 'btn secondary', onClick: () => done(false) }, 'Cancel')));
      }, { center: true, onClose: () => { if (!answered) resolve(false); } });
    });
  }

  // ---------- rest timer ----------
  const T = { end: 0, total: 0, iv: null, el: null, over: false, ctx: null };
  function beep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      T.ctx = T.ctx || new AC(); if (T.ctx.state === 'suspended') T.ctx.resume();
      [0, 0.22].forEach((d) => {
        const o = T.ctx.createOscillator(), g = T.ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(T.ctx.destination);
        const t0 = T.ctx.currentTime + d;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        o.start(t0); o.stop(t0 + 0.2);
      });
    } catch (e) { /* audio blocked */ }
  }
  const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.max(0, s % 60)).padStart(2, '0');
  function timerDraw() {
    if (!T.el) return;
    const rem = Math.max(0, Math.ceil((T.end - Date.now()) / 1000));
    T.el.querySelector('.tm').textContent = T.over ? 'Go' : mmss(rem);
    const c = T.el.querySelector('circle.fg');
    if (c) { const len = 2 * Math.PI * 15; c.setAttribute('stroke-dashoffset', String(len * (1 - (T.over ? 1 : rem / T.total)))); }
  }
  function timerStop() {
    clearInterval(T.iv); T.iv = null; T.over = false;
    if (T.el) { T.el.remove(); T.el = null; }
    document.body.classList.remove('resting');
  }
  function timerTick() {
    if (!T.over && Date.now() >= T.end) {
      T.over = true; timerDraw();
      T.el.classList.add('over'); T.el.querySelector('.lb').textContent = 'Rest over';
      try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch (e) { /* unsupported */ }
      beep();
      setTimeout(() => { if (T.over) timerStop(); }, 5000);
    } else timerDraw();
  }
  function restStart(sec) {
    timerStop();
    T.total = sec; T.end = Date.now() + sec * 1000; T.over = false;
    const len = 2 * Math.PI * 15;
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('width', 40); ring.setAttribute('height', 40); ring.setAttribute('viewBox', '0 0 40 40'); ring.style.transform = 'rotate(-90deg)';
    ring.innerHTML = '<circle cx="20" cy="20" r="15" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="3.5"/><circle class="fg" cx="20" cy="20" r="15" fill="none" stroke="#a78bfa" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="' + len + '" stroke-dashoffset="0" style="transition:stroke-dashoffset .3s linear"/>';
    T.el = h('div', { class: 'rest', role: 'timer' },
      ring,
      h('div', null, h('div', { class: 'lb' }, 'Rest'), h('div', { class: 'tm' }, mmss(sec))),
      h('button', { class: 'pill', onClick: () => { T.end += 15000; T.total += 15; T.over = false; T.el.classList.remove('over'); T.el.querySelector('.lb').textContent = 'Rest'; timerDraw(); } }, '+15s'),
      h('button', { class: 'pill acc', onClick: timerStop }, 'Skip'));
    $('dock').appendChild(T.el); document.body.classList.add('resting');
    T.iv = setInterval(timerTick, 250); timerDraw();
    // Unlock audio inside this tap so the end-of-rest beep is allowed.
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { T.ctx = T.ctx || new AC(); if (T.ctx.state === 'suspended') T.ctx.resume(); } } catch (e) { /* ignore */ }
  }

  // ---------- charts ----------
  function ring(size, stroke, pct, center, still) {
    const r = (size - stroke) / 2, len = 2 * Math.PI * r;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.innerHTML = '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--s3)" stroke-width="' + stroke + '"/>' +
      '<circle class="fg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--acc)" stroke-width="' + stroke + '" stroke-linecap="round" stroke-dasharray="' + len + '" stroke-dashoffset="' + len + '"/>';
    const wrap = h('div', { class: 'ring', style: { width: size + 'px', height: size + 'px' } }, svg, center ? h('div', { class: 'rc' }, center) : null);
    const fg = svg.querySelector('.fg');
    const off = String(len * (1 - Math.min(1, Math.max(0, pct))));
    if (still) fg.setAttribute('stroke-dashoffset', off);
    else requestAnimationFrame(() => requestAnimationFrame(() => fg.setAttribute('stroke-dashoffset', off)));
    return wrap;
  }

  // data: [{label, value, on, today, text}]
  function bars(data) {
    const max = Math.max.apply(null, data.map((d) => d.value).concat([1]));
    const wrap = h('div', { class: 'bars' });
    const els = [];
    data.forEach((d) => {
      const frac = d.value > 0 ? Math.max(0.08, d.value / max) : 0.04;
      const bar = h('div', { class: 'bar' + (d.value > 0 ? ' on' : '') + (d.today ? ' today' : ''), style: { height: '100%' } });
      els.push([bar, frac]);
      wrap.appendChild(h('div', { class: 'bar-col' },
        h('div', { class: 'bar-v' }, d.text || ''),
        h('div', { class: 'bar-track' }, h('div', { style: { height: Math.round(frac * 100) + '%', display: 'flex', alignItems: 'flex-end', width: '100%', justifyContent: 'center' } }, bar)),
        h('div', { class: 'bar-l' + (d.today ? ' on' : '') }, d.label)));
    });
    requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((p, i) => { p[0].style.transitionDelay = i * 45 + 'ms'; p[0].style.transform = 'scaleY(1)'; })));
    return wrap;
  }

  // points: [{x: timestamp, y: number}] oldest first
  function line(points, unit) {
    const W = 320, H = 150, pl = 6, pr = 10, pt = 14, pb = 24;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'linechart'); svg.setAttribute('role', 'img');
    if (!points.length) return svg;
    const ys = points.map((p) => p.y);
    let lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
    const x0 = points[0].x, x1 = points[points.length - 1].x;
    const sx = (x) => points.length === 1 ? (pl + (W - pl - pr) / 2) : pl + ((x - x0) / (x1 - x0 || 1)) * (W - pl - pr);
    const sy = (y) => pt + (1 - (y - lo) / (hi - lo)) * (H - pt - pb);
    let g = '';
    for (let i = 0; i < 3; i++) { const yy = pt + i * (H - pt - pb) / 2; g += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '"/>'; }
    const d = points.map((p, i) => (i ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p.y).toFixed(1)).join(' ');
    const area = points.length > 1 ? d + ' L' + sx(x1).toFixed(1) + ' ' + (H - pb) + ' L' + sx(x0).toFixed(1) + ' ' + (H - pb) + ' Z' : '';
    const topY = Math.max.apply(null, ys), botY = Math.min.apply(null, ys);
    let dots = '';
    points.forEach((p, i) => { dots += '<circle class="dot' + (i === points.length - 1 ? ' last' : '') + '" cx="' + sx(p.x).toFixed(1) + '" cy="' + sy(p.y).toFixed(1) + '" r="' + (i === points.length - 1 ? 4.5 : 3) + '"/>'; });
    svg.innerHTML = g + (area ? '<path class="area" d="' + area + '"/>' : '') + '<path class="ln" d="' + d + '"/>' + dots +
      '<text class="ax" x="' + pl + '" y="' + (H - 6) + '">' + U.shortDate(x0) + '</text>' +
      '<text class="ax" x="' + (W - pr) + '" y="' + (H - 6) + '" text-anchor="end">' + (points.length > 1 ? U.shortDate(x1) : '') + '</text>' +
      '<text class="ax" x="' + (W - pr) + '" y="' + (pt - 4) + '" text-anchor="end">' + U.fmt(topY) + ' ' + (unit || '') + '</text>' +
      (topY !== botY ? '<text class="ax" x="' + (W - pr) + '" y="' + (H - pb - 4) + '" text-anchor="end" opacity=".0"></text>' : '');
    const path = svg.querySelector('.ln'), areaEl = svg.querySelector('.area');
    try {
      const len = path.getTotalLength();
      if (len) { path.style.strokeDasharray = len; path.style.strokeDashoffset = len; path.style.transition = 'stroke-dashoffset .9s cubic-bezier(.22,.8,.3,1)'; requestAnimationFrame(() => requestAnimationFrame(() => { path.style.strokeDashoffset = 0; if (areaEl) areaEl.classList.add('in'); })); }
      else if (areaEl) areaEl.classList.add('in');
    } catch (e) { if (areaEl) areaEl.classList.add('in'); }
    return svg;
  }

  // ---------- small components ----------
  function seg(options, active, onChange) {
    const wrap = h('div', { class: 'seg', role: 'tablist' });
    options.forEach((o) => wrap.appendChild(h('button', { class: o.id === active ? 'on' : '', role: 'tab', 'aria-selected': o.id === active ? 'true' : 'false', onClick: () => { if (o.id !== active) onChange(o.id); } }, o.label)));
    return wrap;
  }
  function stepper(value, o) {
    const val = h('span', null, o.format ? o.format(value) : String(value));
    const set = (v) => { v = Math.min(o.max, Math.max(o.min, v)); if (v === value) return; value = v; val.textContent = o.format ? o.format(v) : String(v); o.onChange(v); };
    return h('div', { class: 'stepper' },
      h('button', { 'aria-label': 'Decrease', onClick: () => set(value - o.step) }, icon('minus', 18)), val,
      h('button', { 'aria-label': 'Increase', onClick: () => set(value + o.step) }, icon('plus', 18)));
  }
  function empty(ic, title, text, action) {
    return h('div', { class: 'empty' }, h('div', { class: 'ic' }, icon(ic, 24)), h('b', null, title), text ? h('div', { class: 'small' }, text) : null, action ? h('div', { style: { marginTop: '16px', display: 'flex', justifyContent: 'center' } }, action) : null);
  }
  function skeleton(n) {
    const w = h('div', { class: 'stack' });
    for (let i = 0; i < (n || 3); i++) w.appendChild(h('div', { class: 'skel', style: { height: '64px', borderRadius: '14px' } }));
    return w;
  }
  function tile(label, value, unit, sub) {
    return h('div', { class: 'tile' }, h('div', { class: 'cap' }, label), h('div', { class: 'v' }, value, unit ? h('small', null, unit) : null), sub ? h('div', { class: 'd' }, sub) : null);
  }
  function sectionHead(title, linkText, onLink) {
    return h('div', { class: 'sec' }, h('div', { class: 'h2' }, title), linkText ? h('button', { class: 'link', onClick: onLink }, linkText) : null);
  }
  function pageHead(title, sub, right) {
    return h('div', { class: 'page-head' }, h('div', { style: { minWidth: 0 } }, h('div', { class: 'page-title' }, title), sub ? h('div', { class: 'page-sub' }, sub) : null), right || null);
  }
  function backButton(label, onClick) {
    return h('button', { class: 'back', onClick }, icon('chevL', 22), label || 'Back');
  }
  function searchBox(placeholder, value, onInput) {
    const input = h('input', { class: 'input', type: 'search', placeholder, value: value || '', autocomplete: 'off', autocapitalize: 'off', 'aria-label': placeholder });
    input.addEventListener('input', () => onInput(input.value));
    return h('div', { class: 'searchbox' }, icon('search', 18), input);
  }

  // One logged exercise: name, set pills, notes.
  function entryCard(e, opts) {
    opts = opts || {};
    const sets = U.setsOf(e);
    return h('div', { class: 'entry' },
      h('div', { class: 'top' },
        h('div', { class: 'grow' }, h('div', { class: 'name' }, e.exercise), h('div', { class: 'meta' }, (opts.showDate ? U.dayLabel(e.ts) + ' · ' : '') + U.timeOf(e.ts) + (U.volumeOf(e) ? ' · ' + U.volText(U.volumeOf(e)) : ''))),
        opts.onDelete ? h('button', { class: 'iconbtn', 'aria-label': 'Delete ' + e.exercise, onClick: () => opts.onDelete(e) }, icon('trash', 18)) : null),
      h('div', { class: 'sets' }, sets.map((s) => h('span', { class: 'setpill' }, s.w ? U.fmt(s.w) : 'BW', h('i', null, '×'), String(s.r)))),
      e.notes ? h('div', { class: 'note' }, e.notes) : null);
  }

  // History grouped by day. Used for your history and friends'.
  function historyList(list, query, opts) {
    opts = opts || {};
    const q = U.norm(query);
    const res = list.filter((e) => !q || U.norm(e.exercise).indexOf(q) > -1 || U.norm(e.notes).indexOf(q) > -1);
    const box = h('div');
    if (!res.length) { box.appendChild(empty(q ? 'search' : 'list', q ? 'No matches' : 'Nothing here yet', q ? 'Try a different word.' : null)); return box; }
    const groups = q ? [{ ts: 0, entries: res, volume: 0, flat: true }] : U.groupByDay(res);
    groups.forEach((g) => {
      if (!g.flat) box.appendChild(h('div', { class: 'sec', style: { margin: '20px 2px 8px' } }, h('div', { class: 'h2' }, U.dayLabel(g.ts)), h('div', { class: 'small' }, g.entries.length + (g.entries.length === 1 ? ' exercise' : ' exercises') + (g.volume ? ' · ' + U.volText(g.volume) : ''))));
      else box.appendChild(h('div', { class: 'cap', style: { margin: '16px 2px 8px' } }, res.length + (res.length === 1 ? ' result' : ' results')));
      box.appendChild(h('div', { class: 'card flush' }, g.entries.map((e) => entryCard(e, { showDate: g.flat, onDelete: opts.onDelete }))));
    });
    return box;
  }

  function prDialog(prs, name) {
    const p = prs[0];
    sheet(null, (body, close) => {
      body.style.textAlign = 'center';
      body.appendChild(h('div', { class: 'pr-ic' }, icon('trophy', 38)));
      body.appendChild(h('div', { class: 'cap', style: { color: 'var(--gold)' } }, 'New personal record'));
      body.appendChild(h('div', { class: 'page-title', style: { fontSize: '26px', margin: '6px 0 4px' } }, name));
      body.appendChild(h('div', { class: 'muted', style: { marginBottom: '20px' } }, p.kind === 'weight'
        ? U.kg(p.value) + ' × ' + p.reps + ', up from ' + U.kg(p.prev)
        : 'Estimated 1RM ' + U.kg(p.value) + ', up from ' + U.kg(p.prev)));
      body.appendChild(h('button', { class: 'btn primary', onClick: close }, 'Nice'));
    }, { center: true });
    try { navigator.vibrate && navigator.vibrate([60, 40, 60]); } catch (e) { /* unsupported */ }
  }

  G.ui = { toast, sheet, confirm, restStart, restStop: timerStop, ring, bars, line, seg, stepper, empty, skeleton, tile, sectionHead, pageHead, backButton, searchBox, entryCard, historyList, prDialog };
})(window.G = window.G || {});
