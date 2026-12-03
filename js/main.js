/* Router, tab bar and boot. */
(function (G) {
  'use strict';
  const U = G.util, h = U.h, icon = U.icon, D = G.data, S = D.state, ui = G.ui;
  const view = document.getElementById('view');
  const bar = document.getElementById('tabbar');

  const TABS = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'log', label: 'Log', icon: 'log' },
    { id: 'food', label: 'Food', icon: 'food' },
    { id: 'progress', label: 'Progress', icon: 'chart' },
    { id: 'friends', label: 'Friends', icon: 'users', cloud: true },
    { id: 'me', label: 'Me', icon: 'user' }
  ];
  const tabsNow = () => TABS.filter((t) => !t.cloud || S.cloudOn);

  let tab = 'home';
  let stack = [];            // pushed detail screens: { name, props, scroll }
  let wasBare = false;

  const isBare = () => S.cloudOn && S.ready && !S.me && !S.localOnly;
  const isLoading = () => S.cloudOn && !S.ready;
  const modeNow = () => (isLoading() ? 'load' : isBare() ? 'bare' : 'app');
  let lastMode = null;

  function drawBar() {
    bar.textContent = '';
    bar.appendChild(h('div', { class: 'brand' }, h('span', { class: 'mark' }, icon('formly', 18)), h('span', null, 'Formly')));
    const active = stack.length ? tab : tab;
    tabsNow().forEach((t) => {
      const on = t.id === active;
      const b = h('button', { class: 'tab' + (on ? ' on' : ''), 'aria-label': t.label, onClick: () => { if (t.id === tab && !stack.length) window.scrollTo({ top: 0, behavior: 'smooth' }); else nav.tab(t.id); } },
        icon(t.icon, 24), h('span', null, t.label));
      if (on) b.setAttribute('aria-current', 'page');
      bar.appendChild(b);
    });
  }

  function build() {
    if (isLoading()) return h('div', { class: 'screen' }, h('div', { style: { margin: '40px 0 20px' } }, h('div', { class: 'page-title' }, 'Formly')), ui.skeleton(3));
    if (isBare()) return G.screens.auth();
    if (stack.length) { const top = stack[stack.length - 1]; return G.screens[top.name](top.props || {}); }
    if (!G.screens[tab]) tab = 'home';
    return G.screens[tab]();
  }

  // render(animate): swap the current screen. Refreshes keep scroll and skip the entrance animation.
  function render(animate) {
    const bare = isBare();
    if (wasBare && !bare) { tab = 'home'; stack = []; animate = true; }
    wasBare = bare; lastMode = modeNow();
    if (!tabsNow().some((t) => t.id === tab)) tab = 'home';
    document.body.classList.toggle('bare', bare || isLoading());
    const y = window.scrollY;
    let node;
    try { node = build(); } catch (e) { console.error(e); node = h('div', { class: 'screen' }, ui.empty('alert', 'Something broke', 'Reload the app. Your workouts are safe.')); }
    if (!animate) node.classList.add('still');
    view.textContent = '';
    view.appendChild(node);
    drawBar();
    if (animate) window.scrollTo(0, 0); else window.scrollTo(0, y);
  }

  const nav = {
    tab(id) {
      tab = id; stack = [];
      try { history.replaceState(null, '', '#' + id); } catch (e) { /* ignore */ }
      render(true);
    },
    push(name, props) {
      stack[stack.length - 1] ? (stack[stack.length - 1].scroll = window.scrollY) : (tabScroll = window.scrollY);
      stack.push({ name, props });
      try { history.pushState({ d: stack.length }, '', location.hash || '#' + tab); } catch (e) { /* ignore */ }
      render(true);
    },
    back() {
      if (!stack.length) return;
      if (history.state && history.state.d) history.back(); else popOne();
    },
    refresh() { render(false); },
    signIn() { D.wantAuth(); }
  };
  let tabScroll = 0;
  function popOne() {
    if (!stack.length) return;
    stack.pop();
    const y = stack.length ? stack[stack.length - 1].scroll || 0 : tabScroll;
    render(false); view.firstChild.classList.remove('still'); window.scrollTo(0, y);
  }
  window.addEventListener('popstate', () => { if (stack.length) popOne(); });
  G.nav = nav;

  // ---------- data-driven refresh, without yanking an input out from under the user ----------
  let queued = false, deferred = false, down = false;
  const editing = () => { const a = document.activeElement; return !!(a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  const flush = () => { if (deferred && !editing() && !down) { deferred = false; render(false); } };
  D.subscribe(() => {
    if (queued) return; queued = true;
    setTimeout(() => {
      queued = false;
      // Signing in or out swaps the whole app, so never hold that back for a focused field.
      if (modeNow() !== lastMode) { render(true); return; }
      if (editing() || down) { deferred = true; return; }
      render(false);
    }, 0);
  });
  view.addEventListener('focusout', () => setTimeout(flush, 150));
  document.addEventListener('pointerdown', () => { down = true; }, true);
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => { down = false; setTimeout(flush, 120); }, true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me) D.loadMine(); });

  // ---------- boot ----------
  const hash = (location.hash || '').replace('#', '');
  if (TABS.some((t) => t.id === hash)) tab = hash;
  D.init();
  render(true);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})(window.G = window.G || {});
