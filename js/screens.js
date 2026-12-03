/* Screens. Each is a function returning a DOM node; main.js decides which to show. */
(function (G) {
  'use strict';
  const U = G.util, h = U.h, icon = U.icon, D = G.data, S = D.state, ui = G.ui;
  const screens = {};

  // State that survives re-renders (an in-progress exercise, selected tabs, search text).
  G.draft = { exercise: '', rows: [{ w: '', r: '', done: false }], notes: '' };
  const V = { progress: 'overview', weekMetric: 'volume', exMetric: 'top', hist: '', exq: '', friendTab: 'records' };

  const lastSession = (name, list) => (list || S.entries).find((e) => U.norm(e.exercise) === U.norm(name)) || null;
  const todayPlan = () => D.planDay(new Date().getDay());
  const doneToday = (name) => S.entries.some((e) => U.norm(e.exercise) === U.norm(name) && U.sameDay(e.ts, Date.now()));
  const compact = (n) => !n ? '' : n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 't' : String(Math.round(n));

  function selectExercise(name) {
    const last = lastSession(name);
    G.draft = { exercise: name.trim(), notes: '', rows: last ? U.setsOf(last).map((s) => ({ w: String(s.w || ''), r: String(s.r || ''), done: false })) : [{ w: '', r: '', done: false }] };
    if (!G.draft.rows.length) G.draft.rows = [{ w: '', r: '', done: false }];
  }
  // Pick the next unfinished exercise from today's plan and open the Log tab.
  function startWorkout() {
    const next = todayPlan().items.find((n) => !doneToday(n));
    if (next && !G.draft.exercise) selectExercise(next);
    G.nav.tab('log');
  }
  async function deleteEntry(e) {
    const ok = await ui.confirm({ title: 'Delete this exercise?', message: e.exercise + ' (' + U.fmtSets(U.setsOf(e)) + ') will be removed from your history.', confirmLabel: 'Delete', danger: true });
    if (ok) { D.removeEntry(e.id); ui.toast('Deleted'); }
  }

  // ---------- exercise picker ----------
  function openPicker() {
    const stats = U.exerciseStats(S.entries);
    const known = new Set(stats.map((x) => x.key));
    const cands = stats.map((x) => ({ name: x.name, sub: 'Last: ' + U.fmtSets(U.setsOf(lastSession(x.name))) + ' · ' + U.timeAgo(x.lastTs) }));
    Object.keys(S.plan).forEach((d) => (S.plan[d].items || []).forEach((n) => { if (!known.has(U.norm(n))) { known.add(U.norm(n)); cands.push({ name: n, sub: 'In your plan, no history yet' }); } }));
    ui.sheet('Choose exercise', (body, close) => {
      let q = '';
      const list = h('div', { class: 'list picker-list' });
      const pick = (name) => { selectExercise(name); close(); G.nav.refresh(); };
      const render = () => {
        list.textContent = '';
        const qq = U.norm(q), items = cands.filter((c) => !qq || U.norm(c.name).indexOf(qq) > -1);
        items.forEach((c) => list.appendChild(h('button', { class: 'item', onClick: () => pick(c.name) }, h('div', { class: 'grow' }, h('div', { class: 't' }, c.name), h('div', { class: 's' }, c.sub)), h('span', { class: 'chev' }, icon('chevR', 18)))));
        if (qq && !cands.some((c) => U.norm(c.name) === qq)) {
          list.appendChild(h('button', { class: 'item', onClick: () => pick(q.trim()) }, h('div', { class: 'avatar' }, icon('plus', 18)), h('div', { class: 'grow' }, h('div', { class: 't' }, 'Add "' + q.trim() + '"'), h('div', { class: 's' }, 'New exercise'))));
        }
        if (!list.children.length) list.appendChild(ui.empty('log', 'No exercises yet', 'Type a name above to add your first one.'));
      };
      const input = h('input', { class: 'input', placeholder: 'Search or add an exercise', autocomplete: 'off', autocapitalize: 'words', 'aria-label': 'Search exercises' });
      input.addEventListener('input', () => { q = input.value; render(); });
      input.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || !q.trim()) return;
        const qq = U.norm(q), exact = cands.find((c) => U.norm(c.name) === qq), part = cands.filter((c) => U.norm(c.name).indexOf(qq) > -1);
        pick(exact ? exact.name : part.length === 1 ? part[0].name : q.trim());
      });
      body.appendChild(input); body.appendChild(list); render();
      setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 260);
    });
  }

  // ---------- HOME ----------
  screens.home = function () {
    const root = h('div', { class: 'screen' });
    const name = S.profile && !/^lifter\d+$/.test(S.profile.username) ? S.profile.username : '';
    root.appendChild(ui.pageHead(U.greeting() + (name ? ', ' + name : ''), U.longDate(Date.now()),
      h('button', { class: 'avatar', 'aria-label': 'Open profile', onClick: () => G.nav.tab('me') }, U.initial(name || (S.me && S.me.email) || 'Me'))));

    // Today's workout
    const day = todayPlan(), planned = day.items;
    const done = planned.filter(doneToday).length;
    const anyToday = S.entries.some((e) => U.sameDay(e.ts, Date.now()));
    const hero = h('div', { class: 'card hero' });
    if (planned.length) {
      hero.appendChild(h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('div', { class: 'cap' }, "Today's workout"), h('div', { class: 'page-title', style: { fontSize: '24px', margin: '4px 0 2px' } }, day.name || 'Workout'), h('div', { class: 'small' }, done + ' of ' + planned.length + ' exercises done')),
        ui.ring(64, 7, done / planned.length, h('span', { style: { fontSize: '16px' } }, Math.round(100 * done / planned.length) + '%'))));
      hero.appendChild(h('div', { class: 'list', style: { margin: '14px -16px 4px' } }, planned.slice(0, 5).map((n) => {
        const dn = doneToday(n), l = lastSession(n);
        return h('button', { class: 'item', onClick: () => { selectExercise(n); G.nav.tab('log'); } },
          h('span', { style: { width: '22px', height: '22px', borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: dn ? 'var(--ok)' : 'var(--s3)', color: dn ? '#06281c' : 'transparent' } }, icon('check', 14)),
          h('div', { class: 'grow' }, h('div', { class: 't', style: dn ? { color: 'var(--t3)', textDecoration: 'line-through' } : null }, n), h('div', { class: 's' }, l ? 'Last: ' + U.fmtSets(U.setsOf(l)) : 'New exercise')),
          h('span', { class: 'chev' }, icon('chevR', 18)));
      })));
      if (planned.length > 5) hero.appendChild(h('div', { class: 'small', style: { textAlign: 'center', marginBottom: '8px' } }, '+' + (planned.length - 5) + ' more in the Log tab'));
      hero.appendChild(h('button', { class: 'btn primary', onClick: startWorkout }, icon('play', 18), anyToday ? 'Continue workout' : 'Start workout'));
    } else if (D.planEmpty()) {
      hero.appendChild(h('div', { class: 'cap' }, "Today's workout"));
      hero.appendChild(h('div', { class: 'page-title', style: { fontSize: '22px', margin: '6px 0 4px' } }, 'Plan your week'));
      hero.appendChild(h('div', { class: 'small', style: { marginBottom: '14px' } }, 'Pick what to train each day and it shows up here with your last numbers ready.'));
      hero.appendChild(h('div', { class: 'stack' },
        h('button', { class: 'btn primary', onClick: startWorkout }, icon('play', 18), 'Start a workout'),
        h('button', { class: 'btn secondary', onClick: () => G.nav.push('plan') }, icon('calendar', 18), 'Build my plan')));
    } else {
      hero.appendChild(h('div', { class: 'cap' }, "Today's workout"));
      hero.appendChild(h('div', { class: 'page-title', style: { fontSize: '22px', margin: '6px 0 4px' } }, day.name || 'Rest day'));
      hero.appendChild(h('div', { class: 'small', style: { marginBottom: '14px' } }, 'Nothing planned. Training anyway is fine.'));
      hero.appendChild(h('button', { class: 'btn secondary', onClick: startWorkout }, icon('play', 18), 'Start a workout'));
    }
    root.appendChild(hero);

    // This week
    const wd = U.weekDays(S.entries, Date.now());
    const sessions = wd.filter((d) => d.count > 0).length, goal = S.settings.goal;
    const streak = U.streakWeeks(S.entries, goal);
    const weekVol = wd.reduce((a, d) => a + d.volume, 0);
    root.appendChild(ui.sectionHead('This week', 'Progress', () => { V.progress = 'overview'; G.nav.tab('progress'); }));
    const wk = h('div', { class: 'card' });
    wk.appendChild(h('div', { class: 'row between', style: { marginBottom: S.entries.length ? '14px' : '10px' } },
      h('div', null, h('span', { class: 'num', style: { fontSize: '22px' } }, sessions), h('span', { class: 'muted' }, ' of ' + goal + ' sessions')),
      h('span', { class: 'badge ' + (streak ? 'gold' : '') }, icon('flame', 14), streak ? streak + (streak === 1 ? ' week streak' : ' week streak') : 'No streak yet')));
    if (S.entries.length) wk.appendChild(ui.bars(wd.map((d) => ({ label: d.label, value: d.volume, today: d.today, text: compact(d.volume) }))));
    else wk.appendChild(h('div', { class: 'small' }, 'Log a workout and your week fills in here.'));
    root.appendChild(wk);

    // Totals
    const total = S.entries.reduce((a, e) => a + U.volumeOf(e), 0);
    const days = new Set(S.entries.map((e) => U.dayKey(e.ts))).size;
    const wv = U.volParts(weekVol), tv = U.volParts(total);
    root.appendChild(h('div', { class: 'grid3 mt' },
      ui.tile('Week', wv.v, wv.u, 'volume'),
      ui.tile('All time', tv.v, tv.u, 'volume'),
      ui.tile('Workouts', String(days), '', 'days trained')));

    // Records
    const prs = U.prEvents(S.entries).slice(0, 3);
    if (prs.length) {
      root.appendChild(ui.sectionHead('Recent records'));
      root.appendChild(h('div', { class: 'card flush' }, h('div', { class: 'list' }, prs.map((p) =>
        h('button', { class: 'item', onClick: () => G.nav.push('exercise', { name: p.name, entries: S.entries, mine: true }) },
          h('div', { class: 'avatar', style: { background: 'var(--gold-soft)', color: 'var(--gold)' } }, icon('trophy', 18)),
          h('div', { class: 'grow' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, p.kind === 'weight' ? U.kg(p.value) + ' × ' + p.reps : 'Est. 1RM ' + U.kg(p.value))),
          h('span', { class: 'small' }, U.timeAgo(p.ts)))))));
    }

    // Recent workouts
    root.appendChild(ui.sectionHead('Recent workouts', S.entries.length ? 'See all' : null, () => { V.progress = 'history'; G.nav.tab('progress'); }));
    const recent = U.groupByDay(S.entries).slice(0, 3);
    if (!recent.length) root.appendChild(h('div', { class: 'card' }, ui.empty('log', 'No workouts yet', 'Log your first exercise and it will show up here.', h('button', { class: 'btn primary sm', onClick: startWorkout }, 'Start a workout'))));
    else root.appendChild(h('div', { class: 'card flush' }, h('div', { class: 'list' }, recent.map((g) => {
      const names = g.entries.map((e) => e.exercise).filter((v, i, a) => a.indexOf(v) === i);
      return h('button', { class: 'item', onClick: () => openDay(g) },
        h('div', { class: 'grow' }, h('div', { class: 't' }, U.dayLabel(g.ts)), h('div', { class: 's' }, names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : ''))),
        h('div', { style: { textAlign: 'right' } }, h('div', { style: { fontWeight: 600 } }, g.volume ? U.volText(g.volume) : g.entries.length + ' ex'), h('div', { class: 's' }, g.entries.length + (g.entries.length === 1 ? ' exercise' : ' exercises'))),
        h('span', { class: 'chev' }, icon('chevR', 18)));
    }))));
    return root;
  };

  function openDay(g, readonly) {
    ui.sheet(U.dayLabel(g.ts), (body, close) => {
      body.appendChild(h('div', { class: 'small', style: { margin: '0 4px 8px' } }, g.entries.length + (g.entries.length === 1 ? ' exercise' : ' exercises') + (g.volume ? ' · ' + U.volText(g.volume) + ' lifted' : '')));
      body.appendChild(h('div', { class: 'card flush' }, g.entries.map((e) => ui.entryCard(e, { onDelete: readonly ? null : (x) => { close(); deleteEntry(x); } }))));
    });
  }

  // ---------- LOG ----------
  screens.log = function () {
    const d = G.draft, root = h('div', { class: 'screen' });
    root.appendChild(ui.pageHead('Workout', U.longDate(Date.now())));

    const plan = todayPlan().items;
    if (plan.length) {
      root.appendChild(h('div', { class: 'chips', style: { marginBottom: '12px' } }, plan.map((n) => {
        const dn = doneToday(n);
        return h('button', { class: 'chip' + (dn ? ' done' : '') + (U.norm(d.exercise) === U.norm(n) ? ' on' : ''), onClick: () => { selectExercise(n); G.nav.refresh(); } }, dn ? icon('check', 15) : null, n);
      })));
    }

    const card = h('div', { class: 'card' });
    card.appendChild(h('button', { class: 'exsel', onClick: openPicker, 'aria-label': 'Choose exercise' },
      h('div', { class: 'grow' }, h('div', { class: 'cap' }, 'Exercise'), d.exercise ? h('div', { class: 'n' }, d.exercise) : h('div', { class: 'ph' }, 'Choose an exercise')),
      icon('chevD', 20)));

    if (!d.exercise) {
      card.appendChild(h('div', { class: 'small', style: { margin: '14px 4px 2px' } }, 'Pick an exercise and your last sets are filled in. Tick each set as you finish it to start the rest timer.'));
      root.appendChild(card);
    } else {
      const last = lastSession(d.exercise), prev = last ? U.setsOf(last) : [];
      if (last) {
        const best = U.exerciseStats(S.entries.filter((e) => U.norm(e.exercise) === U.norm(d.exercise)))[0];
        card.appendChild(h('div', { class: 'prevbox' },
          h('div', null, 'Last time · ' + U.timeAgo(last.ts)), h('div', null, h('b', null, U.fmtSets(prev))),
          last.notes ? h('div', { style: { fontStyle: 'italic', marginTop: '2px' } }, '"' + last.notes + '"') : null,
          best && best.bestW ? h('div', { style: { marginTop: '2px' } }, 'Best: ' + U.kg(best.bestW) + ' × ' + best.bestR) : null));
      } else card.appendChild(h('div', { class: 'prevbox' }, 'First time logging this one. Nice.'));

      card.appendChild(h('div', { class: 'sethead' }, h('span', null, 'Set'), h('span', null, 'Previous'), h('span', null, 'kg'), h('span', null, 'Reps'), h('span')));
      const rowsBox = h('div');
      card.appendChild(rowsBox);

      const renderRows = () => {
        rowsBox.textContent = '';
        d.rows.forEach((s, i) => {
          const p = prev[i];
          const w = h('input', { class: 'set-in', type: 'number', inputmode: 'decimal', step: '0.5', placeholder: p ? String(p.w || 0) : '0', value: s.w, 'aria-label': 'Weight for set ' + (i + 1) });
          const r = h('input', { class: 'set-in', type: 'number', inputmode: 'numeric', placeholder: p ? String(p.r) : '0', value: s.r, 'aria-label': 'Reps for set ' + (i + 1) });
          w.addEventListener('input', () => { s.w = w.value; });
          r.addEventListener('input', () => { s.r = r.value; });
          const chk = h('button', { class: 'set-check' + (s.done ? ' on' : ''), 'aria-label': (s.done ? 'Unmark' : 'Mark') + ' set ' + (i + 1) + ' done', 'aria-pressed': s.done ? 'true' : 'false' }, icon('check', 20));
          chk.addEventListener('click', () => {
            if (!s.done) {
              const pv = prev[i] || prev[prev.length - 1];
              if (s.w === '' && pv && pv.w) s.w = String(pv.w);
              if (s.r === '' && pv) s.r = String(pv.r);
              if (!(parseInt(s.r, 10) >= 1)) { ui.toast('Enter the reps first', 'err'); r.focus(); return; }
              s.done = true; ui.restStart(S.settings.rest);
              try { navigator.vibrate && navigator.vibrate(15); } catch (e) { /* unsupported */ }
            } else s.done = false;
            renderRows();
          });
          rowsBox.appendChild(h('div', { class: 'set-row' + (s.done ? ' done' : '') }, h('span', { class: 'set-n' }, String(i + 1)), h('span', { class: 'set-prev' }, p ? (p.w ? U.fmt(p.w) : 'BW') + ' × ' + p.r : '–'), w, r, chk));
        });
      };
      renderRows();

      card.appendChild(h('div', { class: 'setactions' },
        h('button', { class: 'btn secondary sm', style: { width: 'auto', flex: '1' }, onClick: () => {
          const l = d.rows[d.rows.length - 1], p = prev[d.rows.length];
          d.rows.push({ w: p ? String(p.w || '') : (l ? l.w : ''), r: p ? String(p.r) : (l ? l.r : ''), done: false }); renderRows();
        } }, icon('plus', 16), 'Add set'),
        h('button', { class: 'btn secondary sm', style: { width: 'auto', flex: '1' }, onClick: () => { if (d.rows.length > 1) { d.rows.pop(); renderRows(); } } }, icon('minus', 16), 'Remove set')));

      const notes = h('textarea', { class: 'input', rows: '2', placeholder: 'Notes: how it felt, form cues, what to change next time', 'aria-label': 'Notes' });
      notes.value = d.notes || '';
      notes.addEventListener('input', () => { d.notes = notes.value; });
      card.appendChild(h('div', { style: { marginTop: '14px' } }, notes));

      card.appendChild(h('button', { class: 'btn primary mt', onClick: () => {
        const done = d.rows.filter((r) => r.done);
        const src = done.length ? done : d.rows.filter((r) => parseInt(r.r, 10) >= 1);
        if (!src.length) { ui.toast('Complete at least one set', 'err'); return; }
        const sets = src.map((r) => ({ w: parseFloat(r.w) || 0, r: parseInt(r.r, 10) }));
        const ex = d.exercise;
        const res = D.addEntry({ exercise: ex, sets, notes: d.notes });
        G.draft = { exercise: '', rows: [{ w: '', r: '', done: false }], notes: '' };
        ui.toast('Logged ' + ex);
        if (res.prs.length) setTimeout(() => ui.prDialog(res.prs, ex), 400);
        G.nav.refresh();
      } }, icon('check', 20), 'Finish exercise'));
      root.appendChild(card);
    }

    // Today's session
    const today = S.entries.filter((e) => U.sameDay(e.ts, Date.now()));
    if (today.length) {
      const vol = today.reduce((a, e) => a + U.volumeOf(e), 0);
      root.appendChild(h('div', { class: 'sec' }, h('div', { class: 'h2' }, "Today's session"), h('div', { class: 'small' }, today.length + (today.length === 1 ? ' exercise' : ' exercises') + (vol ? ' · ' + U.volText(vol) : ''))));
      root.appendChild(h('div', { class: 'card flush' }, today.map((e) => ui.entryCard(e, { onDelete: deleteEntry }))));
    }
    return root;
  };

  // ---------- PROGRESS ----------
  function exerciseRows(list, query, onOpen) {
    const q = U.norm(query);
    const stats = U.exerciseStats(list).filter((x) => !q || x.key.indexOf(q) > -1);
    if (!stats.length) return ui.empty('log', q ? 'No matches' : 'No exercises yet', q ? 'Try a different word.' : 'Log a workout to see records and charts here.');
    return h('div', { class: 'card flush' }, h('div', { class: 'list' }, stats.map((x) =>
      h('button', { class: 'item', onClick: () => onOpen(x) },
        h('div', { class: 'grow' }, h('div', { class: 't' }, x.name), h('div', { class: 's' }, x.sessions + (x.sessions === 1 ? ' session' : ' sessions') + ' · ' + U.timeAgo(x.lastTs))),
        h('div', { style: { textAlign: 'right' } }, h('div', { style: { fontWeight: 700 } }, x.bestW ? U.kg(x.bestW) : 'Bodyweight'), h('div', { class: 's' }, 'best × ' + x.bestR)),
        h('span', { class: 'chev' }, icon('chevR', 18))))));
  }

  screens.progress = function () {
    const root = h('div', { class: 'screen' });
    root.appendChild(ui.pageHead('Progress'));
    root.appendChild(ui.seg([{ id: 'overview', label: 'Overview' }, { id: 'exercises', label: 'Exercises' }, { id: 'history', label: 'History' }], V.progress, (id) => { V.progress = id; G.nav.refresh(); }));
    const body = h('div', { class: 'mt' });
    root.appendChild(body);

    if (V.progress === 'overview') {
      if (!S.entries.length) { body.appendChild(h('div', { class: 'card' }, ui.empty('chart', 'Nothing to chart yet', 'Log a few workouts and your volume and records appear here.'))); return root; }
      const wd = U.weekDays(S.entries, Date.now()), wv = wd.reduce((a, x) => a + x.volume, 0), ws = wd.filter((x) => x.count).length;
      const total = S.entries.reduce((a, e) => a + U.volumeOf(e), 0), days = new Set(S.entries.map((e) => U.dayKey(e.ts))).size;
      const a = U.volParts(wv), b = U.volParts(total);
      body.appendChild(h('div', { class: 'grid2' }, ui.tile('This week', a.v, a.u, ws + ' of ' + S.settings.goal + ' sessions'), ui.tile('All time', b.v, b.u, days + ' workouts'),
        ui.tile('Streak', String(U.streakWeeks(S.entries, S.settings.goal)), 'weeks', 'hitting ' + S.settings.goal + ' sessions'), ui.tile('Records', String(U.prEvents(S.entries).length), '', 'personal bests set')));
      const weeks = U.weeklyBuckets(S.entries, 8);
      const metric = V.weekMetric, curStart = U.weekStart(Date.now());
      const chart = h('div', { class: 'card mt' },
        h('div', { class: 'h2', style: { marginBottom: '12px' } }, 'Last 8 weeks'),
        ui.seg([{ id: 'volume', label: 'Volume' }, { id: 'sessions', label: 'Sessions' }], metric, (id) => { V.weekMetric = id; G.nav.refresh(); }),
        h('div', { style: { height: '16px' } }),
        ui.bars(weeks.map((w, i) => ({ label: i % 2 === 1 || i === 7 ? U.shortDate(w.start).replace(' ', ' ') : '', value: metric === 'volume' ? w.volume : w.sessions, today: w.start === curStart, text: metric === 'volume' ? compact(w.volume) : (w.sessions ? String(w.sessions) : '') }))));
      body.appendChild(chart);
      const prs = U.prEvents(S.entries).slice(0, 5);
      if (prs.length) {
        body.appendChild(ui.sectionHead('Recent records'));
        body.appendChild(h('div', { class: 'card flush' }, h('div', { class: 'list' }, prs.map((p) => h('button', { class: 'item', onClick: () => G.nav.push('exercise', { name: p.name, entries: S.entries, mine: true }) },
          h('div', { class: 'avatar', style: { background: 'var(--gold-soft)', color: 'var(--gold)' } }, icon('trophy', 18)),
          h('div', { class: 'grow' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, p.kind === 'weight' ? U.kg(p.value) + ' × ' + p.reps : 'Est. 1RM ' + U.kg(p.value))),
          h('span', { class: 'small' }, U.timeAgo(p.ts)))))));
      }
    } else if (V.progress === 'exercises') {
      const holder = h('div', { class: 'mt' });
      const draw = () => { holder.textContent = ''; holder.appendChild(exerciseRows(S.entries, V.exq, (x) => G.nav.push('exercise', { name: x.name, entries: S.entries, mine: true }))); };
      body.appendChild(ui.searchBox('Search exercises', V.exq, (v) => { V.exq = v; draw(); }));
      body.appendChild(holder); draw();
    } else {
      const holder = h('div');
      const draw = () => { holder.textContent = ''; holder.appendChild(ui.historyList(S.entries, V.hist, { onDelete: deleteEntry })); };
      body.appendChild(ui.searchBox('Search exercises or notes', V.hist, (v) => { V.hist = v; draw(); }));
      body.appendChild(holder); draw();
    }
    return root;
  };

  // One exercise: stats, chart, history. Used for you and for friends (read-only).
  screens.exercise = function (p) {
    const root = h('div', { class: 'screen push' });
    root.appendChild(ui.backButton('Back', () => G.nav.back()));
    const all = p.mine ? S.entries : p.entries;
    const list = all.filter((e) => U.norm(e.exercise) === U.norm(p.name));
    const x = U.exerciseStats(list)[0];
    root.appendChild(ui.pageHead(p.name, x ? x.sessions + (x.sessions === 1 ? ' session' : ' sessions') + ' · last ' + U.timeAgo(x.lastTs).toLowerCase() : null));
    if (!x) { root.appendChild(h('div', { class: 'card' }, ui.empty('log', 'No history', 'Nothing logged for this exercise.'))); return root; }

    const vp = U.volParts(x.volume);
    root.appendChild(h('div', { class: 'grid2' },
      ui.tile('Best set', x.bestW ? U.fmt(x.bestW) : 'BW', x.bestW ? 'kg × ' + x.bestR : '× ' + x.bestR, U.shortDate(x.bestTs)),
      ui.tile('Est. 1RM', x.bestE1 ? U.fmt(x.bestE1) : '–', x.bestE1 ? 'kg' : '', 'from best set'),
      ui.tile('Sessions', String(x.sessions), '', 'logged'),
      ui.tile('Volume', vp.v, vp.u, 'lifetime')));

    const metric = V.exMetric;
    const pts = x.history.map((s) => ({ x: s.ts, y: metric === 'top' ? s.top : s.e1 })).filter((q) => q.y > 0).slice(-24);
    const chart = h('div', { class: 'card mt' },
      h('div', { class: 'h2', style: { marginBottom: '12px' } }, 'Progress'),
      ui.seg([{ id: 'top', label: 'Top weight' }, { id: 'e1', label: 'Est. 1RM' }], metric, (id) => { V.exMetric = id; G.nav.refresh(); }));
    if (pts.length >= 2) chart.appendChild(ui.line(pts, 'kg'));
    else chart.appendChild(h('div', { class: 'small', style: { padding: '18px 0 6px', textAlign: 'center' } }, pts.length ? 'Log this exercise again to see a trend.' : 'No weighted sets to chart yet.'));
    root.appendChild(chart);

    if (p.mine) root.appendChild(h('button', { class: 'btn secondary mt', onClick: () => { selectExercise(x.name); G.nav.tab('log'); } }, icon('log', 18), 'Log this exercise'));
    root.appendChild(ui.sectionHead('History'));
    root.appendChild(h('div', { class: 'card flush' }, list.map((e) => ui.entryCard(e, { showDate: true, onDelete: p.mine ? deleteEntry : null }))));
    return root;
  };

  // ---------- PLAN ----------
  let planDay = new Date().getDay();
  screens.plan = function () {
    const root = h('div', { class: 'screen push' });
    root.appendChild(ui.backButton('Back', () => G.nav.back()));
    root.appendChild(ui.pageHead('Weekly plan', 'Choose what to train each day'));
    const today = new Date().getDay();
    const days = h('div', { class: 'chips', style: { justifyContent: 'space-between', overflow: 'visible', marginBottom: '14px' } });
    [1, 2, 3, 4, 5, 6, 0].forEach((dd) => {
      const has = D.planDay(dd).items.length > 0;
      days.appendChild(h('button', { class: 'chip' + (dd === planDay ? ' on' : ''), style: { flex: '1', justifyContent: 'center', padding: '0', position: 'relative', borderColor: dd === today && dd !== planDay ? 'var(--acc-line)' : null }, onClick: () => { planDay = dd; G.nav.refresh(); }, 'aria-label': ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dd] },
        ['S', 'M', 'T', 'W', 'T', 'F', 'S'][dd], has ? h('span', { style: { position: 'absolute', bottom: '4px', width: '4px', height: '4px', borderRadius: '50%', background: 'var(--acc-h)' } }) : null));
    });
    root.appendChild(days);

    const day = D.planDay(planDay);
    const cur = () => D.planDay(planDay);
    const commit = (items, name, refocus) => {
      D.savePlan(Object.assign({}, S.plan, { [planDay]: { name: name != null ? name : cur().name, items } }));
      G.nav.refresh();
      if (refocus) { const a = document.querySelector('input[aria-label="Exercise name"]'); if (a) a.focus(); }
    };
    const card = h('div', { class: 'card' });
    const name = h('input', { class: 'input', placeholder: 'Name this day (Push, Legs, Rest...)', maxlength: '30', value: day.name || '', 'aria-label': 'Day name' });
    name.addEventListener('change', () => commit(cur().items, name.value.trim()));
    card.appendChild(h('div', { class: 'field' }, h('label', null, 'Name'), name));
    card.appendChild(h('div', { class: 'label', style: { margin: '18px 2px 4px' } }, 'Exercises, in order'));
    if (!day.items.length) card.appendChild(h('div', { class: 'small', style: { padding: '8px 2px 4px' } }, 'Rest day. Add exercises below to plan a session.'));
    else card.appendChild(h('div', { class: 'list', style: { margin: '0 -16px' } }, day.items.map((n, i) => h('div', { class: 'item' },
      h('div', { class: 'grow t' }, n),
      i > 0 ? h('button', { class: 'iconbtn', 'aria-label': 'Move up', onClick: () => { const it = cur().items.slice(); it.splice(i - 1, 0, it.splice(i, 1)[0]); commit(it); } }, icon('chevD', 18, 'flip')) : null,
      h('button', { class: 'iconbtn', 'aria-label': 'Remove ' + n, onClick: () => { const it = cur().items.slice(); it.splice(i, 1); commit(it); } }, icon('x', 18))))));
    const add = h('input', { class: 'input', placeholder: 'Add an exercise', autocapitalize: 'words', 'aria-label': 'Exercise name' });
    const doAdd = () => { const v = add.value.trim(); if (!v) return; const items = cur().items; if (!items.some((n) => U.norm(n) === U.norm(v))) commit(items.concat(v), null, true); else ui.toast('Already in this day', 'err'); };
    add.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });
    card.appendChild(h('div', { class: 'row', style: { marginTop: '14px' } }, h('div', { class: 'grow' }, add), h('button', { class: 'btn primary sm', style: { height: '50px' }, onClick: doAdd }, 'Add')));
    const have = new Set(day.items.map(U.norm));
    const sugg = U.exerciseStats(S.entries).filter((x) => !have.has(x.key)).slice(0, 10);
    if (sugg.length) card.appendChild(h('div', { class: 'chips', style: { marginTop: '12px' } }, sugg.map((x) => h('button', { class: 'chip', onClick: () => commit(cur().items.concat(x.name)) }, icon('plus', 14), x.name))));
    root.appendChild(card);
    return root;
  };

  // ---------- FRIENDS ----------
  screens.friends = function () {
    const root = h('div', { class: 'screen' });
    root.appendChild(ui.pageHead('Friends', 'Compare notes, see each other\'s lifts'));
    if (!S.me) {
      root.appendChild(h('div', { class: 'card' }, ui.empty('users', 'Sign in to add friends', 'Your workouts sync to your account and friends can see them with your invite code.', h('button', { class: 'btn primary sm', onClick: () => G.nav.signIn() }, 'Sign in'))));
      return root;
    }
    const code = S.profile && S.profile.invite_code;
    root.appendChild(h('div', { class: 'card' },
      h('div', { class: 'cap' }, 'Your invite code'),
      h('div', { class: 'code-box', style: { margin: '10px 0 12px' } }, code || '········'),
      h('div', { class: 'grid2' },
        h('button', { class: 'btn secondary sm', style: { width: '100%' }, onClick: () => {
          if (!code) return;
          const text = 'Add me on Gym Log. My code: ' + code;
          if (navigator.share) navigator.share({ title: 'Gym Log', text, url: location.href.split('#')[0] }).catch(() => {});
          else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + location.href.split('#')[0]).then(() => ui.toast('Copied'), () => ui.toast('Could not copy', 'err'));
        } }, icon('share', 16), 'Share'),
        h('button', { class: 'btn secondary sm', style: { width: '100%' }, onClick: async () => {
          const ok = await ui.confirm({ title: 'Make a new code?', message: 'Your old code stops working. Existing friends stay connected.', confirmLabel: 'New code' });
          if (!ok) return; const r = await D.newCode(); ui.toast(r.error || 'New code set', r.error ? 'err' : 'ok');
        } }, icon('edit', 16), 'New code')),
      h('div', { class: 'small', style: { marginTop: '12px' } }, 'Anyone with this code can add you and see your full history, notes included.')));

    const input = h('input', { class: 'input', placeholder: 'Enter a friend\'s code', maxlength: '12', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Friend code' });
    const msg = h('div', { class: 'msg hide' });
    const go = h('button', { class: 'btn primary sm', style: { height: '50px' } }, 'Add');
    const submit = async () => {
      const c = input.value.trim(); if (!c) return;
      go.disabled = true; go.textContent = '...';
      const r = await D.addFriend(c);
      go.disabled = false; go.textContent = 'Add';
      msg.classList.remove('hide'); msg.classList.toggle('err', !!r.error); msg.textContent = r.error || 'Added ' + r.name + '.';
      if (!r.error) { input.value = ''; ui.toast('Added ' + r.name); }
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    root.appendChild(h('div', { class: 'card mt' }, h('div', { class: 'cap', style: { marginBottom: '10px' } }, 'Add a friend'), h('div', { class: 'row' }, h('div', { class: 'grow' }, input), go), msg));

    root.appendChild(ui.sectionHead('Your friends'));
    if (!S.friendsLoaded) root.appendChild(ui.skeleton(2));
    else if (!S.friends.length) root.appendChild(h('div', { class: 'card' }, ui.empty('users', 'No friends yet', 'Swap codes with someone to see their training.')));
    else root.appendChild(h('div', { class: 'card flush' }, h('div', { class: 'list' }, S.friends.map((f) => h('button', { class: 'item', onClick: () => G.nav.push('friend', { friend: f }) },
      h('div', { class: 'avatar' }, U.initial(f.username)), h('div', { class: 'grow t' }, f.username), h('span', { class: 'chev' }, icon('chevR', 18)))))));
    return root;
  };

  screens.friend = function (p) {
    const f = p.friend, root = h('div', { class: 'screen push' });
    root.appendChild(ui.backButton('Friends', () => G.nav.back()));
    root.appendChild(ui.pageHead(f.username, 'Their training'));
    const body = h('div');
    body.appendChild(ui.skeleton(3));
    root.appendChild(body);
    let loaded = null, tab = V.friendTab, q = '';
    const draw = () => {
      body.textContent = '';
      const list = loaded;
      if (!list.length) { body.appendChild(h('div', { class: 'card' }, ui.empty('log', 'No workouts yet', f.username + ' has not logged anything.'))); }
      else {
        const total = list.reduce((a, e) => a + U.volumeOf(e), 0), tv = U.volParts(total), days = new Set(list.map((e) => U.dayKey(e.ts))).size;
        body.appendChild(h('div', { class: 'grid3' }, ui.tile('Workouts', String(days), '', 'days'), ui.tile('Volume', tv.v, tv.u, 'lifetime'), ui.tile('Last', U.timeAgo(list[0].ts).replace(' ago', ''), '', 'trained')));
        body.appendChild(h('div', { class: 'mt' }, ui.seg([{ id: 'records', label: 'Records' }, { id: 'history', label: 'History' }], tab, (id) => { tab = V.friendTab = id; q = ''; draw(); })));
        const holder = h('div', { class: 'mt' });
        const render = () => {
          holder.textContent = '';
          holder.appendChild(tab === 'records' ? exerciseRows(list, q, (x) => G.nav.push('exercise', { name: x.name, entries: list, mine: false })) : ui.historyList(list, q, {}));
        };
        body.appendChild(h('div', { class: 'mt' }, ui.searchBox(tab === 'records' ? 'Search exercises' : 'Search exercises or notes', q, (v) => { q = v; render(); })));
        body.appendChild(holder); render();
      }
      body.appendChild(h('button', { class: 'btn ghost mt-l', onClick: async () => {
        const ok = await ui.confirm({ title: 'Remove ' + f.username + '?', message: 'You will no longer see each other\'s workouts.', confirmLabel: 'Remove', danger: true });
        if (!ok) return; const r = await D.removeFriend(f.id); if (r.error) ui.toast(r.error, 'err'); else { ui.toast('Removed'); G.nav.back(); }
      } }, 'Remove friend'));
    };
    if (p.cache) { loaded = p.cache; draw(); } else {
      D.fetchFriendEntries(f.id).then((l) => { p.cache = loaded = l; if (body.isConnected) draw(); }).catch(() => {
        if (!body.isConnected) return;
        body.textContent = ''; body.appendChild(h('div', { class: 'card' }, ui.empty('alert', 'Could not load', 'Check your connection and try again.')));
      });
    }
    return root;
  };

  // ---------- ME ----------
  screens.me = function () {
    const root = h('div', { class: 'screen' });
    root.appendChild(ui.pageHead('Me'));
    const uname = S.profile ? S.profile.username : '';
    const title = uname || (S.me ? S.me.email : 'Guest');
    root.appendChild(h('div', { class: 'card' }, h('div', { class: 'row' },
      h('div', { class: 'avatar lg' }, U.initial(title)),
      h('div', { class: 'grow' }, h('div', { class: 'h2' }, title), h('div', { class: 'small' }, S.me ? S.me.email : 'Saved on this phone only')))));

    if (S.me && S.profile) {
      const input = h('input', { class: 'input', value: S.profile.username, maxlength: '24', autocapitalize: 'off', 'aria-label': 'Display name' });
      const save = h('button', { class: 'btn secondary sm', style: { height: '50px' } }, 'Save');
      save.addEventListener('click', async () => {
        const n = input.value.trim(); if (!n || n === S.profile.username) return;
        const r = await D.rename(n); ui.toast(r.error || 'Name saved', r.error ? 'err' : 'ok');
      });
      root.appendChild(h('div', { class: 'card mt' }, h('div', { class: 'field' }, h('label', null, 'Display name (friends see this)'), h('div', { class: 'row' }, h('div', { class: 'grow' }, input), save))));
    }

    const legacy = D.legacyCount();
    if (legacy) {
      const up = h('button', { class: 'btn primary sm', style: { marginTop: '12px', width: '100%' } }, 'Upload to my account');
      up.addEventListener('click', async () => { up.disabled = true; up.textContent = 'Uploading...'; try { const n = await D.uploadLegacy(); ui.toast('Uploaded ' + n + ' workouts'); } catch (e) { up.disabled = false; up.textContent = 'Upload to my account'; ui.toast('Upload failed. Try again.', 'err'); } });
      root.appendChild(h('div', { class: 'card mt' }, h('div', { class: 'h2' }, legacy + ' workouts found on this phone'), h('div', { class: 'small', style: { marginTop: '2px' } }, 'Logged before you signed in. Upload them so they sync and friends can see them.'), up));
    }

    root.appendChild(ui.sectionHead('Training'));
    root.appendChild(h('div', { class: 'card flush' }, h('div', { class: 'list' },
      h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Weekly goal'), h('div', { class: 's' }, 'Sessions per week for your streak')),
        ui.stepper(S.settings.goal, { min: 1, max: 7, step: 1, format: (v) => v + (v === 1 ? ' day' : ' days'), onChange: (v) => D.setSetting('goal', v) })),
      h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Rest timer'), h('div', { class: 's' }, 'Starts when you tick a set')),
        ui.stepper(S.settings.rest, { min: 15, max: 300, step: 15, format: (v) => Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'), onChange: (v) => D.setSetting('rest', v) })),
      h('button', { class: 'item', onClick: () => G.nav.push('plan') }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Weekly plan'), h('div', { class: 's' }, D.planEmpty() ? 'Not set up yet' : Object.keys(S.plan).filter((d) => S.plan[d].items.length).length + ' training days')), h('span', { class: 'chev' }, icon('chevR', 18))))));

    root.appendChild(ui.sectionHead('Data'));
    const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'hide' });
    file.addEventListener('change', () => {
      const f = file.files && file.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { try { const n = D.importBackup(String(rd.result)); ui.toast('Imported ' + n + (n === 1 ? ' workout' : ' workouts')); } catch (e) { ui.toast('That file did not work', 'err'); } file.value = ''; };
      rd.readAsText(f);
    });
    root.appendChild(h('div', { class: 'card flush' }, h('div', { class: 'list' },
      h('button', { class: 'item', onClick: () => D.exportBackup() }, icon('download', 20), h('div', { class: 'grow' }, h('div', { class: 't' }, 'Export backup'), h('div', { class: 's' }, 'Download all your workouts as a file'))),
      h('button', { class: 'item', onClick: () => file.click() }, icon('upload', 20), h('div', { class: 'grow' }, h('div', { class: 't' }, 'Import backup'), h('div', { class: 's' }, 'Restore from a backup file'))))), file);

    if (S.cloudOn) {
      root.appendChild(ui.sectionHead('Account'));
      root.appendChild(h('div', { class: 'card' },
        h('div', { class: 'small', style: { display: 'flex', alignItems: 'center' } }, h('span', { class: 'syncdot' + (S.me && !/^Offline|only/i.test(S.status) ? '' : ' off') }), S.me ? (S.syncing ? 'Syncing...' : (S.status || 'Signed in')) : 'Not signed in. Workouts stay on this phone.'),
        S.me ? h('button', { class: 'btn secondary mt', onClick: async () => { const ok = await ui.confirm({ title: 'Sign out?', message: 'Your workouts stay saved in your account.', confirmLabel: 'Sign out' }); if (ok) D.signOut(); } }, icon('logout', 18), 'Sign out')
          : h('button', { class: 'btn primary mt', onClick: () => G.nav.signIn() }, 'Sign in')));
    }
    root.appendChild(h('div', { class: 'small', style: { textAlign: 'center', margin: '24px 0 0', color: 'var(--t3)' } }, 'Gym Log'));
    return root;
  };

  // ---------- AUTH ----------
  screens.auth = function () {
    const root = h('div', { class: 'screen' });
    root.appendChild(h('div', { style: { margin: '36px 0 24px' } },
      h('div', { class: 'avatar lg', style: { borderRadius: '18px', background: 'var(--acc)', color: '#fff', marginBottom: '18px' } }, icon('log', 28)),
      h('div', { class: 'page-title', style: { fontSize: '32px' } }, 'Gym Log'),
      h('div', { class: 'muted', style: { marginTop: '6px' } }, 'Log your lifts. See your progress. Train with friends.')));
    const msg = h('div', { class: 'msg' });
    const email = h('input', { class: 'input', type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', placeholder: 'you@example.com', 'aria-label': 'Email' });
    const code = h('input', { class: 'input', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: 'Code from the email', 'aria-label': 'Code', style: { letterSpacing: '.2em', textAlign: 'center', fontWeight: '700' } });
    const send = h('button', { class: 'btn primary' }, 'Email me a code');
    const verify = h('button', { class: 'btn primary' }, 'Sign in');
    const step2 = h('div', { class: 'stack hide', style: { marginTop: '16px' } }, code, verify);
    let sentTo = '';
    const setMsg = (t, err) => { msg.textContent = t || ''; msg.classList.toggle('err', !!err); };
    send.addEventListener('click', async () => {
      const em = email.value.trim(); if (!em) { email.focus(); return; }
      send.disabled = true; send.textContent = 'Sending...'; setMsg('');
      const r = await D.sendCode(em);
      send.disabled = false; send.textContent = 'Email me a code';
      if (r.error) { setMsg(r.error, true); return; }
      sentTo = em; step2.classList.remove('hide'); setMsg('We sent a code to ' + em + '. Check your inbox and spam.'); code.focus();
    });
    verify.addEventListener('click', async () => {
      const t = code.value.replace(/\s/g, ''); if (!t || !sentTo) return;
      verify.disabled = true; verify.textContent = 'Checking...'; setMsg('');
      const r = await D.verifyCode(sentTo, t);
      verify.disabled = false; verify.textContent = 'Sign in';
      if (r.error) setMsg(r.error, true);
    });
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') verify.click(); });
    email.addEventListener('keydown', (e) => { if (e.key === 'Enter') send.click(); });
    root.appendChild(h('div', { class: 'card' }, h('div', { class: 'field' }, h('label', null, 'Email'), email), h('div', { style: { marginTop: '14px' } }, send), step2, msg));
    root.appendChild(h('div', { style: { textAlign: 'center', marginTop: '18px' } }, h('button', { class: 'btn ghost', style: { height: '44px' }, onClick: () => { D.skipAuth(); G.nav.tab('home'); } }, 'Use on this phone only')));
    return root;
  };

  G.screens = screens;
  G.actions = { startWorkout, selectExercise };
})(window.G = window.G || {});
