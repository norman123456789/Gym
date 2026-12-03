/* Data layer: local cache, Supabase sync, auth, plan, friends.
   Screens read G.data.state and call these functions; they never talk to Supabase directly.
   The database tables and the entry shape are unchanged from before the redesign. */
(function (G) {
  'use strict';
  const U = G.util;
  const LEGACY = 'gymlog.v1', SETKEY = 'gymlog.settings', LOCALONLY = 'gymlog.localonly';
  const cfg = window.GYM_CONFIG || {};
  const cloudOn = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_URL.indexOf('YOUR_') < 0 && window.supabase && window.supabase.createClient);

  const S = {
    entries: [], plan: {}, me: null, profile: null, friends: [], friendsLoaded: false,
    settings: Object.assign({ goal: 3, rest: 90 }, U.lsGet(SETKEY, {})),
    cloudOn, ready: !cloudOn, localOnly: false, status: '', syncing: false
  };
  try { S.localOnly = localStorage.getItem(LOCALONLY) === '1'; } catch (e) { /* ignore */ }
  let sb = null;

  // ---------- change notifications ----------
  const subs = new Set();
  const notify = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
  const setStatus = (s) => { S.status = s; notify(); };

  // ---------- keys ----------
  const cacheKey = () => (S.me ? 'gymlog.u.' + S.me.id : LEGACY);
  const pendKey = () => 'gymlog.p.' + (S.me ? S.me.id : '');
  const planKey = () => 'gymlog.plan.' + (S.me ? S.me.id : 'local');
  const saveLocal = () => U.lsSet(cacheKey(), S.entries);
  const loadLocal = () => { S.entries = U.sortDesc(U.lsGet(cacheKey(), [])); S.plan = U.lsGet(planKey(), {}) || {}; };
  const pending = () => U.lsGet(pendKey(), {});
  const setPending = (id, on) => { const p = pending(); if (on) p[id] = 1; else delete p[id]; U.lsSet(pendKey(), p); };

  // ---------- settings ----------
  function setSetting(k, v) { S.settings[k] = v; U.lsSet(SETKEY, S.settings); notify(); }

  // ---------- workouts ----------
  async function upsertRemote(e) {
    try {
      const r = await sb.from('workouts').upsert(U.clean(e));
      if (r.error) { setPending(e.id, true); return false; }
      setPending(e.id, false); return true;
    } catch (err) { setPending(e.id, true); return false; }
  }
  function syncPending() {
    if (!sb || !S.me) return;
    Object.keys(pending()).forEach((id) => {
      const e = S.entries.find((x) => x.id === id);
      if (e) upsertRemote(e); else setPending(id, false);
    });
  }
  // Returns the saved entry and any personal records it set.
  function addEntry({ exercise, sets, notes }) {
    const k = U.norm(exercise);
    const prs = U.checkPR(S.entries.filter((e) => U.norm(e.exercise) === k), sets);
    const entry = { id: U.uuid(), ts: Date.now(), exercise: exercise.trim(), sets, notes: notes || '' };
    S.entries.unshift(entry); saveLocal(); notify();
    if (sb && S.me) upsertRemote(entry).then((ok) => { if (!ok) setStatus('Saved on this phone. Will sync when you are online.'); });
    return { entry, prs };
  }
  async function removeEntry(id) {
    S.entries = S.entries.filter((e) => e.id !== id); saveLocal(); setPending(id, false); notify();
    if (sb && S.me) {
      try { const r = await sb.from('workouts').delete().eq('id', id); if (r.error) throw r.error; }
      catch (e) { G.ui.toast('Deleted here, but not online yet. Try again when connected.', 'err'); }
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
  async function loadMine() {
    if (!sb || !S.me) return;
    const uid = S.me.id; S.syncing = true; notify();
    try {
      const remote = await fetchAll(() => sb.from('workouts').select('id,ts,exercise,sets,notes').eq('user_id', uid).order('ts', { ascending: false }));
      if (!S.me || S.me.id !== uid) return;
      const map = new Map(), pend = pending();
      remote.forEach((e) => map.set(e.id, e));
      S.entries.forEach((e) => { if (pend[e.id] && !map.has(e.id)) map.set(e.id, e); });
      S.entries = U.sortDesc(Array.from(map.values())); saveLocal();
      S.status = 'Synced'; syncPending();
    } catch (e) { S.status = 'Offline. Showing the copy saved on this phone.'; }
    S.syncing = false; notify();
  }

  // ---------- plan ----------
  async function savePlan(plan) {
    S.plan = plan; U.lsSet(planKey(), plan); notify();
    if (sb && S.me) {
      try { const r = await sb.from('plans').upsert({ user_id: S.me.id, data: plan, updated_at: new Date().toISOString() }); if (r.error) throw r.error; }
      catch (e) { setStatus('Plan saved on this phone only'); }
    }
  }
  async function loadPlanCloud() {
    if (!sb || !S.me) return;
    const uid = S.me.id;
    try {
      const r = await sb.from('plans').select('data').eq('user_id', uid).maybeSingle();
      if (r.error || !S.me || S.me.id !== uid) return;
      if (r.data && r.data.data && Object.keys(r.data.data).length) { S.plan = r.data.data; U.lsSet(planKey(), S.plan); notify(); }
      else if (Object.keys(S.plan).length) savePlan(S.plan);
    } catch (e) { /* offline */ }
  }
  const planDay = (d) => S.plan[d] || { name: '', items: [] };
  const planEmpty = () => !Object.keys(S.plan).some((d) => S.plan[d] && S.plan[d].items && S.plan[d].items.length);

  // ---------- auth ----------
  function onSignedIn(user) {
    S.ready = true;
    if (S.me && S.me.id === user.id) { notify(); return; }
    S.me = user; S.friends = []; S.friendsLoaded = false;
    try { localStorage.removeItem(LOCALONLY); } catch (e) { /* ignore */ }
    S.localOnly = false; loadLocal(); notify();
    loadMine(); loadProfile(); loadFriends(); loadPlanCloud();
  }
  function onSignedOut() {
    S.ready = true; S.me = null; S.profile = null; S.friends = []; S.friendsLoaded = false;
    loadLocal(); notify();
  }
  function init() {
    loadLocal();
    if (!cloudOn) { S.ready = true; return; }
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    // Supabase calls must not run inside this callback, so defer.
    sb.auth.onAuthStateChange((ev, session) => {
      setTimeout(() => {
        if (session && session.user) onSignedIn(session.user);
        else if (ev === 'SIGNED_OUT' || ev === 'INITIAL_SESSION') onSignedOut();
      }, 0);
    });
    window.addEventListener('online', () => { syncPending(); loadMine(); });
    setTimeout(() => { if (!S.ready) { S.ready = true; notify(); } }, 5000);
  }
  // Email + password. Sign-up needs "Confirm email" switched off in Supabase so a session comes straight back.
  async function signIn(email, password) {
    try {
      const r = await sb.auth.signInWithPassword({ email, password });
      return r.error ? { error: r.error.message } : {};
    } catch (e) { return { error: 'Could not reach the server. Check your connection.' }; }
  }
  async function signUp(email, password) {
    try {
      const r = await sb.auth.signUp({ email, password });
      if (r.error) return { error: r.error.message };
      if (!r.data || !r.data.session) return { error: 'Account not ready: email confirmation is still on in Supabase.' };
      return {};
    } catch (e) { return { error: 'Could not reach the server. Check your connection.' }; }
  }
  async function signOut() { try { await sb.auth.signOut(); } catch (e) { /* ignore */ } }
  function skipAuth() { S.localOnly = true; try { localStorage.setItem(LOCALONLY, '1'); } catch (e) { /* ignore */ } notify(); }
  function wantAuth() { S.localOnly = false; try { localStorage.removeItem(LOCALONLY); } catch (e) { /* ignore */ } notify(); }

  // ---------- profile + friends ----------
  async function loadProfile() {
    if (!sb || !S.me) return;
    try {
      const r = await sb.from('profiles').select('id,username,invite_code').eq('id', S.me.id).single();
      if (!r.error && r.data) { S.profile = r.data; notify(); }
    } catch (e) { /* offline */ }
  }
  async function loadFriends() {
    if (!sb || !S.me) return;
    try {
      const r = await sb.from('friendships').select('user_b').eq('user_a', S.me.id);
      if (r.error) throw r.error;
      const ids = (r.data || []).map((x) => x.user_b);
      if (!ids.length) S.friends = [];
      else {
        const p = await sb.from('profiles').select('id,username').in('id', ids);
        S.friends = (p.data || []).sort((a, b) => (a.username < b.username ? -1 : 1));
      }
    } catch (e) { /* keep what we have */ }
    S.friendsLoaded = true; notify();
  }
  async function addFriend(code) {
    try {
      const r = await sb.rpc('add_friend_by_code', { code });
      if (r.error) return { error: r.error.message };
      loadFriends(); return { name: r.data };
    } catch (e) { return { error: 'Could not reach the server.' }; }
  }
  async function removeFriend(id) {
    try { const r = await sb.rpc('remove_friend', { friend: id }); if (r.error) return { error: r.error.message }; await loadFriends(); return {}; }
    catch (e) { return { error: 'Could not reach the server.' }; }
  }
  async function rename(name) {
    try {
      const r = await sb.from('profiles').update({ username: name }).eq('id', S.me.id);
      if (r.error) return { error: r.error.code === '23505' ? 'That name is taken' : r.error.message };
      if (S.profile) S.profile.username = name; notify(); return {};
    } catch (e) { return { error: 'Could not reach the server.' }; }
  }
  async function newCode() {
    try {
      const r = await sb.rpc('regenerate_invite_code');
      if (r.error) return { error: r.error.message };
      if (S.profile) S.profile.invite_code = r.data; notify(); return { code: r.data };
    } catch (e) { return { error: 'Could not reach the server.' }; }
  }
  const fetchFriendEntries = (uid) => fetchAll(() => sb.from('workouts').select('id,ts,exercise,sets,notes').eq('user_id', uid).order('ts', { ascending: false })).then((l) => U.sortDesc(l));

  // ---------- old phone-only workouts -> account ----------
  const legacyList = () => U.lsGet(LEGACY, []).filter((e) => e && e.id && e.exercise && e.ts);
  const legacyCount = () => (S.me && !U.lsGet('gymlog.migrated.' + S.me.id, false)) ? legacyList().length : 0;
  async function uploadLegacy() {
    const list = legacyList().map(U.clean);
    for (let i = 0; i < list.length; i += 200) {
      const r = await sb.from('workouts').upsert(list.slice(i, i + 200));
      if (r.error) throw r.error;
    }
    U.lsSet('gymlog.migrated.' + S.me.id, true);
    await loadMine(); return list.length;
  }

  // ---------- backup ----------
  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'gymlog', v: 2, entries: S.entries.map(U.clean) }, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'gym-log-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function importBackup(text) {
    const d = JSON.parse(text), list = Array.isArray(d) ? d : d.entries;
    if (!Array.isArray(list)) throw new Error('bad file');
    const have = new Set(S.entries.map((e) => e.id)), added = [];
    list.forEach((e) => { if (e && e.id && e.exercise && e.ts && !have.has(e.id)) { const c = U.clean(e); S.entries.push(c); have.add(c.id); added.push(c); } });
    U.sortDesc(S.entries); saveLocal(); notify();
    if (sb && S.me) added.forEach(upsertRemote);
    return added.length;
  }

  G.data = {
    state: S, client: () => sb, subscribe, notify, init, setSetting,
    addEntry, removeEntry, loadMine, savePlan, planDay, planEmpty,
    signIn, signUp, signOut, skipAuth, wantAuth,
    loadFriends, addFriend, removeFriend, rename, newCode, fetchFriendEntries,
    legacyCount, uploadLegacy, exportBackup, importBackup
  };
})(window.G = window.G || {});
