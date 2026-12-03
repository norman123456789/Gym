/* Food tab: day view with calories, macros, water and meals; add/edit food; goals; Home card. */
(function (G) {
  'use strict';
  const U = G.util, h = U.h, icon = U.icon, D = G.data, ui = G.ui, F = G.food;
  const FV = { day: F.today() };
  const COLOR = { protein: '#a78bfa', carbs: '#fbbf24', fat: '#2dd4bf', water: '#38bdf8' };

  const n0 = (n) => Math.round(n).toLocaleString();
  const qtyText = (q) => String(parseFloat(Number(q).toFixed(2)));
  const waterText = (ml) => (ml >= 1000 ? String(Math.round(ml / 10) / 100) + ' L' : Math.round(ml) + ' ml');
  const mealLabel = (id) => (F.MEALS.find((m) => m.id === id) || F.MEALS[3]).label;
  const servingText = (e) => (e.qty === 1 ? (e.serving || '1 serving') : qtyText(e.qty) + ' × ' + (e.serving || 'serving'));
  const macroLine = (t) => 'P ' + n0(t.protein) + ' · C ' + n0(t.carbs) + ' · F ' + n0(t.fat);
  const numVal = (el) => { const n = Number(el.value); return isFinite(n) && n > 0 ? n : 0; };

  // Segmented control that updates itself (ui.seg expects the screen to re-render).
  function liveSeg(options, active, onChange) {
    let cur = active;
    const wrap = h('div', { class: 'seg', role: 'tablist' });
    const btns = options.map((o) => {
      const b = h('button', { type: 'button', class: o.id === cur ? 'on' : '', role: 'tab', onClick: () => {
        cur = o.id; btns.forEach((x) => { x[0].classList.toggle('on', x[1] === cur); x[0].setAttribute('aria-selected', x[1] === cur ? 'true' : 'false'); }); onChange(cur);
      } }, o.label);
      wrap.appendChild(b); return [b, o.id];
    });
    return wrap;
  }

  function macroRow(label, val, goal, color) {
    const bar = h('i'); bar.style.width = (goal > 0 ? Math.min(100, (val / goal) * 100) : 0) + '%'; bar.style.background = color;
    return h('div', { class: 'macro' }, h('div', { class: 'k' }, label), h('div', { class: 'pbar' }, bar), h('div', { class: 'v' }, h('b', null, n0(val)), ' / ' + n0(goal) + ' g'));
  }

  // ---------- the add / edit form ----------
  // o: { init, notice?, submitLabel(meal), onSubmit(values), onDelete?, onBack? }
  function foodForm(o) {
    const v = Object.assign({ name: '', serving: '', kcal: '', protein: '', carbs: '', fat: '', qty: 1, meal: 'snacks', barcode: null }, o.init);
    let qty = Number(v.qty) > 0 ? Number(v.qty) : 1, meal = v.meal;
    const field = (label, el) => h('div', { class: 'field' }, h('label', null, label), el);
    const numField = (label, val) => h('input', { class: 'input', type: 'number', inputmode: 'decimal', min: '0', step: 'any', placeholder: '0', value: val ? String(val) : '', 'aria-label': label });
    const name = h('input', { class: 'input', type: 'text', placeholder: 'e.g. Chicken wrap', maxlength: '120', autocapitalize: 'sentences', autocomplete: 'off', value: v.name, 'aria-label': 'Food name' });
    const serving = h('input', { class: 'input', type: 'text', placeholder: 'e.g. 100 g, 1 slice', maxlength: '60', autocomplete: 'off', value: v.serving, 'aria-label': 'Serving size' });
    const kcal = numField('Calories per serving', v.kcal), prot = numField('Protein grams per serving', v.protein), carb = numField('Carbs grams per serving', v.carbs), fat = numField('Fat grams per serving', v.fat);
    const total = h('div', { class: 'foodtotal' });
    const submit = h('button', { class: 'btn primary', type: 'button' });

    const macroKcal = () => numVal(prot) * 4 + numVal(carb) * 4 + numVal(fat) * 9;
    const perServing = () => numVal(kcal) || macroKcal();
    const upd = () => {
      kcal.placeholder = macroKcal() && !numVal(kcal) ? String(Math.round(macroKcal())) : '0';
      total.textContent = n0(perServing() * qty) + ' kcal · P ' + n0(numVal(prot) * qty) + ' · C ' + n0(numVal(carb) * qty) + ' · F ' + n0(numVal(fat) * qty);
      submit.textContent = o.submitLabel(meal);
    };
    [kcal, prot, carb, fat].forEach((i) => i.addEventListener('input', upd));

    submit.addEventListener('click', () => {
      const nm = name.value.trim();
      if (!nm) { ui.toast('Give it a name', 'err'); name.focus(); return; }
      if (!perServing() && !numVal(prot) && !numVal(carb) && !numVal(fat)) { ui.toast('Add calories or macros', 'err'); kcal.focus(); return; }
      o.onSubmit({ name: nm, serving: serving.value.trim(), qty, meal, kcal: perServing(), protein: numVal(prot), carbs: numVal(carb), fat: numVal(fat), barcode: v.barcode });
    });

    const qtyBox = ui.stepper(qty, { min: 0.25, max: 50, step: 0.25, format: qtyText, onChange: (x) => { qty = x; upd(); } });
    const root = h('div');
    if (o.onBack) root.appendChild(ui.backButton('Back', o.onBack));
    root.appendChild(h('div', { class: 'stack' },
      o.notice ? h('div', { class: 'foodnote' }, icon('scan', 18), h('div', null, o.notice)) : null,
      field('Name', name),
      h('div', { class: 'grid2' }, field('Serving size', serving), field('Servings', qtyBox)),
      h('div', { class: 'label', style: { margin: '6px 2px -2px' } }, 'Per serving'),
      h('div', { class: 'grid2' }, field('Calories', kcal), field('Protein (g)', prot)),
      h('div', { class: 'grid2' }, field('Carbs (g)', carb), field('Fat (g)', fat)),
      field('Meal', liveSeg(F.MEALS.map((m) => ({ id: m.id, label: m.label })), meal, (id) => { meal = id; upd(); })),
      total, submit,
      o.onDelete ? h('button', { class: 'btn ghost danger', type: 'button', onClick: o.onDelete }, icon('trash', 18), 'Delete') : null));
    upd();
    return root;
  }

  // ---------- sheets ----------
  function openAdd(meal, day) {
    let dead = false;
    ui.sheet('Add to ' + mealLabel(meal), (body, close) => {
      let q = '';
      const input = h('input', { class: 'input', type: 'search', placeholder: 'Search your foods or add a new one', autocomplete: 'off', autocapitalize: 'sentences', 'aria-label': 'Search foods' });
      const list = h('div', { class: 'list picker-list' });
      const finish = (vals) => { F.add(Object.assign({ day }, vals)); close(); ui.toast('Added ' + vals.name); };
      const form = (init, notice) => {
        body.textContent = '';
        body.appendChild(foodForm({ init: Object.assign({ meal }, init), notice, submitLabel: (m) => 'Add to ' + mealLabel(m), onSubmit: finish, onBack: showList }));
        const first = body.querySelector('input'); if (first && !init.name) setTimeout(() => first.focus(), 60);
      };
      const createRow = (label, sub, name) => h('button', { class: 'item', onClick: () => form({ name }) },
        h('div', { class: 'avatar' }, icon('plus', 18)), h('div', { class: 'grow' }, h('div', { class: 't' }, label), h('div', { class: 's' }, sub)));

      // ----- barcode -----
      const scan = () => G.scanner.open({ onCode: lookupCode });
      async function lookupCode(code) {
        if (dead) return;
        body.textContent = '';
        body.appendChild(h('div', { class: 'scan-wait', role: 'status' }, h('div', { class: 'spin' }), h('div', null, 'Looking up ' + code + '...')));
        let r;
        try { r = await G.barcode.lookup(code); }
        catch (err) { if (!dead) lookupFailed(code, err); return; }
        if (dead) return;
        if (!r) { form({ barcode: code }, 'Barcode ' + code + ' is not in Open Food Facts. Fill it in once and scanning it again finds it here.'); return; }
        const f = r.food;
        const note = r.source === 'mine' ? 'Found in your log. Check it still matches the label.'
          : r.partial ? 'Open Food Facts knows this product but has no nutrition numbers for it. Fill them in from the label.'
          : 'From Open Food Facts. Check it against the label.';
        form({ name: f.name, serving: f.serving, kcal: f.kcal || '', protein: f.protein || '', carbs: f.carbs || '', fat: f.fat || '', qty: 1, barcode: code }, note);
      }
      function lookupFailed(code, err) {
        body.textContent = '';
        const busy = err && err.message === 'busy';
        body.appendChild(h('div', { class: 'stack' },
          h('div', { class: 'foodnote' }, icon('scan', 18), h('div', null, busy ? 'Open Food Facts is busy. Try again in a minute.' : 'Could not reach Open Food Facts. Check your connection.')),
          h('button', { class: 'btn primary', type: 'button', onClick: () => lookupCode(code) }, 'Try again'),
          h('button', { class: 'btn secondary', type: 'button', onClick: () => form({ barcode: code }, 'Barcode ' + code + ' will be saved with this food, so scanning it again finds it here.') }, 'Enter it myself'),
          h('button', { class: 'btn ghost', type: 'button', onClick: showList }, 'Back')));
      }

      const render = () => {
        list.textContent = '';
        const rs = F.recents(q), hasQ = !!q.trim();
        if (!hasQ) {
          list.appendChild(h('button', { class: 'item', onClick: scan },
            h('div', { class: 'avatar' }, icon('scan', 18)), h('div', { class: 'grow' }, h('div', { class: 't' }, 'Scan barcode'), h('div', { class: 's' }, 'Look up a packaged food')), h('span', { class: 'chev' }, icon('chevR', 18))));
          list.appendChild(createRow('New food', 'Enter name, calories and macros', ''));
        }
        rs.forEach((r) => list.appendChild(h('button', { class: 'item', onClick: () => form({ name: r.name, serving: r.serving, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, qty: 1, barcode: r.barcode }) },
          h('div', { class: 'grow' }, h('div', { class: 't' }, r.name), h('div', { class: 's' }, (r.serving ? r.serving + ' · ' : '') + n0(r.kcal) + ' kcal')), h('span', { class: 'chev' }, icon('chevR', 18)))));
        if (hasQ && !rs.some((r) => U.norm(r.name) === U.norm(q))) list.appendChild(createRow('Add "' + q.trim() + '"', 'New food', q.trim()));
        if (!hasQ && !rs.length) list.appendChild(h('div', { class: 'small', style: { padding: '10px 4px' } }, 'Foods you log show up here so you can add them again in one tap.'));
      };
      input.addEventListener('input', () => { q = input.value; render(); });
      input.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || !q.trim()) return;
        const rs = F.recents(q), exact = rs.find((r) => U.norm(r.name) === U.norm(q));
        const pick = exact || (rs.length === 1 ? rs[0] : null);
        if (pick) form({ name: pick.name, serving: pick.serving, kcal: pick.kcal, protein: pick.protein, carbs: pick.carbs, fat: pick.fat, qty: 1, barcode: pick.barcode }); else form({ name: q.trim() });
      });
      function showList() { body.textContent = ''; body.appendChild(input); body.appendChild(list); render(); setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 60); }
      showList();
    }, { onClose: () => { dead = true; } });
  }

  function openEdit(e) {
    ui.sheet('Edit food', (body, close) => {
      body.appendChild(foodForm({
        init: { name: e.name, serving: e.serving, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, qty: e.qty, meal: e.meal, barcode: e.barcode },
        submitLabel: () => 'Save changes',
        onSubmit: (vals) => { F.update(e.id, vals); close(); ui.toast('Saved'); },
        onDelete: () => { F.remove(e.id); close(); ui.toast('Deleted'); }
      }));
    });
  }

  function openWater(day) {
    ui.sheet('Add water', (body, close) => {
      const input = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '1', max: '5000', step: '1', placeholder: 'Amount in ml, e.g. 330', 'aria-label': 'Water in millilitres' });
      const go = () => {
        const ml = Math.round(Number(input.value));
        if (!(ml >= 1 && ml <= 5000)) { ui.toast('Enter 1 to 5000 ml', 'err'); input.focus(); return; }
        F.addWater(day, ml); close(); ui.toast('Added ' + waterText(ml));
      };
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
      body.appendChild(h('div', { class: 'stack' }, h('div', { class: 'field' }, h('label', null, 'Millilitres'), input),
        h('div', { class: 'chips' }, [330, 500, 750, 1000].map((ml) => h('button', { class: 'chip', type: 'button', onClick: () => { input.value = String(ml); input.focus(); } }, ml + ' ml'))),
        h('button', { class: 'btn primary', type: 'button', onClick: go }, 'Add')));
      setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 260);
    });
  }

  function openGoals() {
    const g = F.goals();
    ui.sheet('Daily goals', (body, close) => {
      const mk = (label, val, max) => h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '1', max: String(max), step: '1', value: String(val), 'aria-label': label });
      const kcal = mk('Calorie limit', g.kcal, 20000), prot = mk('Protein goal in grams', g.protein, 2000), carb = mk('Carbs goal in grams', g.carbs, 3000), fat = mk('Fat goal in grams', g.fat, 1000), water = mk('Water goal in millilitres', g.water, 20000);
      const hint = h('div', { class: 'small' });
      const upd = () => {
        const k = numVal(kcal), m = numVal(prot) * 4 + numVal(carb) * 4 + numVal(fat) * 9;
        hint.textContent = k ? 'Your macros add up to ' + n0(m) + ' kcal, ' + Math.round((m / k) * 100) + '% of your limit.' : '';
      };
      [kcal, prot, carb, fat].forEach((i) => i.addEventListener('input', upd)); upd();
      const field = (label, el) => h('div', { class: 'field' }, h('label', null, label), el);
      body.appendChild(h('div', { class: 'stack' },
        field('Calorie limit (kcal per day)', kcal),
        h('div', { class: 'grid2' }, field('Protein (g)', prot), field('Carbs (g)', carb)),
        h('div', { class: 'grid2' }, field('Fat (g)', fat), field('Water (ml)', water)),
        hint,
        h('button', { class: 'btn primary', type: 'button', onClick: () => {
          const vals = { kcal: numVal(kcal), protein: numVal(prot), carbs: numVal(carb), fat: numVal(fat), water: numVal(water) };
          if (Object.keys(vals).some((k) => !vals[k])) { ui.toast('Enter a number for every goal', 'err'); return; }
          F.setGoals(vals); close(); ui.toast('Goals saved');
        } }, 'Save goals')));
    });
  }

  // ---------- Food screen ----------
  G.screens.food = function () {
    const day = FV.day, today = F.today(), isToday = day === today;
    const root = h('div', { class: 'screen' });
    root.appendChild(ui.pageHead('Food', null, h('button', { class: 'btn secondary sm', onClick: openGoals, 'aria-label': 'Edit daily goals' }, icon('target', 16), 'Goals')));

    const ts = F.dayStart(day);
    root.appendChild(h('div', { class: 'datebar' },
      h('button', { class: 'iconbtn', 'aria-label': 'Previous day', onClick: () => { FV.day = F.shiftDay(day, -1); G.nav.refresh(); } }, icon('chevL', 22)),
      h('div', { class: 'd' }, h('b', null, U.dayLabel(ts)), h('span', null, U.longDate(ts))),
      h('button', { class: 'iconbtn', 'aria-label': 'Next day', disabled: isToday, onClick: () => { FV.day = F.shiftDay(day, 1); G.nav.refresh(); } }, icon('chevR', 22))));
    if (!isToday) root.appendChild(h('button', { class: 'btn ghost', style: { height: '36px', margin: '-6px 0 8px' }, onClick: () => { FV.day = today; G.nav.refresh(); } }, 'Back to today'));

    // Summary
    const t = F.totals(day), g = F.goals(), left = g.kcal - t.kcal, over = left < 0;
    const center = h('div', { style: { textAlign: 'center' } }, h('div', { class: 'num', style: { fontSize: '26px' } }, n0(Math.abs(left))), h('div', { class: 'small' }, over ? 'kcal over' : 'kcal left'));
    const ring = ui.ring(116, 11, g.kcal ? t.kcal / g.kcal : 0, center, true);
    if (over) ring.querySelector('.fg').setAttribute('stroke', 'var(--bad)');
    const stat = (k, v) => h('div', null, h('div', { class: 'k' }, k), h('div', { class: 'n' }, v));
    const sum = h('div', { class: 'card' },
      h('div', { class: 'sumrow' }, ring, h('div', { class: 'sumstats' }, stat('Eaten', n0(t.kcal)), stat('Limit', n0(g.kcal)))),
      macroRow('Protein', t.protein, g.protein, COLOR.protein), macroRow('Carbs', t.carbs, g.carbs, COLOR.carbs), macroRow('Fat', t.fat, g.fat, COLOR.fat));
    if (!F.goalsSet()) sum.appendChild(h('button', { class: 'link', style: { marginTop: '14px', color: 'var(--acc-h)', fontSize: '14px', fontWeight: 500 }, onClick: openGoals }, 'Using default goals. Set your own'));
    root.appendChild(sum);

    // Water
    const ml = F.waterOf(day), wpct = g.water ? Math.min(100, (ml / g.water) * 100) : 0;
    const wbar = h('i'); wbar.style.width = wpct + '%'; wbar.style.background = COLOR.water;
    const wbtn = (label, delta) => h('button', { class: 'btn secondary sm', style: { width: '100%' }, onClick: () => F.addWater(day, delta) }, label);
    root.appendChild(h('div', { class: 'card mt' },
      h('div', { class: 'row between' },
        h('div', { class: 'row', style: { gap: '8px' } }, h('span', { style: { color: COLOR.water, display: 'flex' } }, icon('drop', 20)), h('div', { class: 'h2' }, 'Water')),
        h('div', { class: 'small' }, h('b', { style: { color: 'var(--t1)', fontSize: '15px' } }, waterText(ml)), ' of ' + waterText(g.water))),
      h('div', { class: 'pbar', style: { marginTop: '12px' } }, wbar),
      ml >= g.water ? h('div', { class: 'badge', style: { marginTop: '10px' } }, icon('check', 14), 'Goal reached') : null,
      h('div', { class: 'wateract' }, wbtn('+250 ml', 250), wbtn('+500 ml', 500), h('button', { class: 'btn secondary sm', style: { width: '100%' }, onClick: () => openWater(day) }, 'Custom'),
        h('button', { class: 'btn secondary sm', style: { width: '100%', padding: '0' }, 'aria-label': 'Remove 250 ml', disabled: ml <= 0, onClick: () => F.addWater(day, -250) }, icon('minus', 18)))));

    // Meals
    root.appendChild(ui.sectionHead('Meals'));
    F.MEALS.forEach((m) => {
      const list = F.dayEntries(day).filter((e) => e.meal === m.id).sort((a, b) => a.ts - b.ts), sub = F.sum(list);
      root.appendChild(h('div', { class: 'card flush', style: { marginBottom: '12px' } },
        h('div', { class: 'mealhead' }, h('div', { class: 'h2' }, m.label), list.length ? h('div', { class: 'small' }, h('b', { style: { color: 'var(--t1)' } }, n0(sub.kcal)), ' kcal') : null),
        h('div', { class: 'list' },
          list.map((e) => { const l = F.lineTotals(e); return h('button', { class: 'item', onClick: () => openEdit(e) },
            h('div', { class: 'grow' }, h('div', { class: 't' }, e.name), h('div', { class: 's' }, servingText(e) + ' · ' + macroLine(l))),
            h('div', { style: { fontWeight: 600 } }, n0(l.kcal))); }),
          h('button', { class: 'item', style: { color: 'var(--acc-h)' }, onClick: () => openAdd(m.id, day) }, icon('plus', 20), h('div', { class: 't', style: { color: 'var(--acc-h)' } }, 'Add food')))));
    });
    return root;
  };

  // ---------- Home card ----------
  F.homeCard = function () {
    const day = F.today(), t = F.totals(day), g = F.goals(), w = F.waterOf(day), n = F.dayEntries(day).length;
    const open = () => { FV.day = day; G.nav.tab('food'); };
    const wrap = h('div');
    wrap.appendChild(ui.sectionHead('Nutrition today', 'Open', open));
    if (!n && !w && !F.state.entries.length && !F.goalsSet()) {
      wrap.appendChild(h('div', { class: 'card' }, h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('div', { class: 'h2' }, 'Track what you eat'), h('div', { class: 'small', style: { marginTop: '2px' } }, 'Calories, protein, carbs, fat and water against your daily limit.')),
        h('button', { class: 'btn primary sm', onClick: open }, 'Start'))));
      return wrap;
    }
    const left = g.kcal - t.kcal, over = left < 0;
    const ring = ui.ring(76, 8, g.kcal ? t.kcal / g.kcal : 0, h('div', { style: { fontSize: '15px', fontWeight: 700 } }, n0(Math.abs(left))), true);
    if (over) ring.querySelector('.fg').setAttribute('stroke', 'var(--bad)');
    const wbar = h('i'); wbar.style.width = (g.water ? Math.min(100, (w / g.water) * 100) : 0) + '%'; wbar.style.background = COLOR.water;
    wrap.appendChild(h('button', { class: 'card', style: { width: '100%', textAlign: 'left', display: 'block' }, onClick: open, 'aria-label': 'Open food log' },
      h('div', { class: 'row' }, ring,
        h('div', { class: 'grow' }, h('div', { class: 'h2' }, n0(t.kcal) + ' / ' + n0(g.kcal) + ' kcal'), h('div', { class: 'small', style: { marginTop: '2px', color: over ? 'var(--bad)' : null } }, over ? n0(-left) + ' over your limit' : n0(left) + ' left'),
          h('div', { class: 'small', style: { marginTop: '6px' } }, macroLine(t)))),
      h('div', { class: 'row between', style: { margin: '14px 0 6px' } }, h('div', { class: 'small' }, 'Water'), h('div', { class: 'small' }, waterText(w) + ' of ' + waterText(g.water))),
      h('div', { class: 'pbar' }, wbar)));
    return wrap;
  };
})(window.G = window.G || {});
