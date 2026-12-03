/* Barcodes: EAN/UPC decoding from camera frames, check digits, and product lookup.
   Lookup order: foods you have already logged with that barcode, then Open Food Facts.
   The decoder part is pure (no DOM), so it can be tested in Node. */
(function (root) {
  'use strict';

  // ---------- numbers ----------
  const isDigits = (s) => /^\d+$/.test(s);

  // GS1 check digit, for EAN-8, UPC-A, EAN-13 and GTIN-14.
  function checkOk(code) {
    if (typeof code !== 'string' || !isDigits(code) || [8, 12, 13, 14].indexOf(code.length) < 0) return false;
    let sum = 0;
    for (let i = code.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += (code.charCodeAt(i) - 48) * w;
    return (10 - (sum % 10)) % 10 === code.charCodeAt(code.length - 1) - 48;
  }
  // The form we store: UPC-A becomes EAN-13 (leading zero), everything else is kept as read.
  const normalize = (code) => { const d = String(code || '').replace(/\D/g, ''); return d.length === 12 ? '0' + d : d; };
  // Same product, any spelling: ignore leading zeros when comparing.
  const sameKey = (code) => String(code || '').replace(/\D/g, '').replace(/^0+/, '');

  // UPC-E (8 digits, starts with 0 or 1) -> UPC-A, so a native scanner's short code can be looked up.
  function upcEtoA(e) {
    if (!/^[01]\d{7}$/.test(e)) return null;
    const ns = e[0], d = e.slice(1, 7), cd = e[7], last = d[5];
    let body;
    if (last === '0' || last === '1' || last === '2') body = d.slice(0, 2) + last + '0000' + d.slice(2, 5);
    else if (last === '3') body = d.slice(0, 3) + '00000' + d.slice(3, 5);
    else if (last === '4') body = d.slice(0, 4) + '00000' + d[4];
    else body = d.slice(0, 5) + '0000' + last;
    return ns + body + cd;
  }

  // ---------- EAN / UPC decoder ----------
  // Digit patterns as bar/space widths in modules. L and G start with a space, R starts with a bar and has the same widths as L.
  const bitsToRuns = (bits) => { const out = []; let c = bits[0], n = 0; for (let i = 0; i < bits.length; i++) { if (bits[i] === c) n++; else { out.push(n); c = bits[i]; n = 1; } } out.push(n); return out; };
  const PL = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'].map(bitsToRuns);
  const PG = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'].map(bitsToRuns);
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const MAX_AVG = 0.48, MAX_IND = 0.7;

  // How far four measured widths are from a pattern, scaled to the unit width (Infinity = no match).
  function variance(r, i, p) {
    const c0 = r[i], c1 = r[i + 1], c2 = r[i + 2], c3 = r[i + 3];
    const total = c0 + c1 + c2 + c3, plen = p[0] + p[1] + p[2] + p[3];
    if (total < plen) return Infinity;
    const unit = total / plen, maxInd = MAX_IND * unit;
    const v0 = Math.abs(c0 - p[0] * unit), v1 = Math.abs(c1 - p[1] * unit), v2 = Math.abs(c2 - p[2] * unit), v3 = Math.abs(c3 - p[3] * unit);
    if (v0 > maxInd || v1 > maxInd || v2 > maxInd || v3 > maxInd) return Infinity;
    return (v0 + v1 + v2 + v3) / total;
  }
  function digitAt(r, i, useG) {
    let best = null;
    for (let d = 0; d < 10; d++) {
      const v = variance(r, i, PL[d]);
      if (v < MAX_AVG && (!best || v < best.v)) best = { d, g: 0, v };
    }
    if (useG) for (let d = 0; d < 10; d++) {
      const v = variance(r, i, PG[d]);
      if (v < MAX_AVG && (!best || v < best.v)) best = { d, g: 1, v };
    }
    return best;
  }
  const near = (w, m) => w >= 0.5 * m && w <= 1.9 * m;

  // Try to read a barcode whose start guard (bar, space, bar) is at runs[s]. side = digits per half (6 = EAN-13/UPC-A, 4 = EAN-8).
  function readAt(r, s, side) {
    const need = s + 3 + side * 4 + 5 + side * 4 + 3;
    if (need > r.length) return null;
    const m0 = (r[s] + r[s + 1] + r[s + 2]) / 3;
    if (m0 < 0.9 || !near(r[s], m0) || !near(r[s + 1], m0) || !near(r[s + 2], m0)) return null;
    if (s === 0 || r[s - 1] < 2.2 * m0) return null;   // needs a quiet zone in front
    let pos = s + 3, worst = 0, wsum = 0;
    const left = [];
    for (let k = 0; k < side; k++, pos += 4) {
      const d = digitAt(r, pos, true); if (!d) return null;
      left.push(d); if (d.v > worst) worst = d.v; wsum += r[pos] + r[pos + 1] + r[pos + 2] + r[pos + 3];
    }
    const m = wsum / (7 * side);
    for (let j = 0; j < 5; j++) if (!near(r[pos + j], m)) return null;   // middle guard
    pos += 5;
    const right = [];
    for (let k = 0; k < side; k++, pos += 4) {
      const d = digitAt(r, pos, false); if (!d) return null;
      right.push(d); if (d.v > worst) worst = d.v;
    }
    if (!near(r[pos], m) || !near(r[pos + 1], m) || !near(r[pos + 2], m)) return null;   // end guard
    let digits = '';
    if (side === 6) {
      const first = PARITY.indexOf(left.map((d) => (d.g ? 'G' : 'L')).join(''));
      if (first < 0) return null;
      digits = String(first);
    } else if (left.some((d) => d.g)) return null;
    digits += left.map((d) => d.d).join('') + right.map((d) => d.d).join('');
    return checkOk(digits) ? { code: digits, q: worst } : null;
  }
  function readRuns(r, firstDark) {
    for (let s = firstDark ? 2 : 1; s + 43 <= r.length; s += 2) {   // s = a dark run that has something in front of it
      const a = readAt(r, s, 6) || readAt(r, s, 4);
      if (a) return a;
    }
    return null;
  }

  // Luminance along one line -> bar/space widths (sub-pixel), using a local threshold so uneven lighting is fine.
  function profileToRuns(lum) {
    const n = lum.length; if (n < 60) return null;
    const sm = new Float32Array(n);
    sm[0] = lum[0]; sm[n - 1] = lum[n - 1];
    for (let i = 1; i < n - 1; i++) sm[i] = (lum[i - 1] + 2 * lum[i] + lum[i + 1]) * 0.25;
    const B = 8, nb = Math.ceil(n / B), bmin = new Float32Array(nb).fill(255), bmax = new Float32Array(nb);
    for (let i = 0; i < n; i++) { const b = (i / B) | 0, v = sm[i]; if (v < bmin[b]) bmin[b] = v; if (v > bmax[b]) bmax[b] = v; }
    const hw = Math.max(3, Math.round(Math.max(24, n / 10) / B));
    const thr = new Float32Array(nb), ok = new Uint8Array(nb);
    for (let b = 0; b < nb; b++) {
      let lo = 255, hi = 0;
      for (let k = Math.max(0, b - hw); k <= Math.min(nb - 1, b + hw); k++) { if (bmin[k] < lo) lo = bmin[k]; if (bmax[k] > hi) hi = bmax[k]; }
      thr[b] = (lo + hi) / 2; ok[b] = hi - lo >= 28 ? 1 : 0;   // flat areas count as light, so quiet zones stay quiet
    }
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) { const b = (i / B) | 0; d[i] = ok[b] ? sm[i] - thr[b] : 1; }
    // zero crossings; a run shorter than ~1px is noise, so both its edges are dropped
    const xs = [];
    for (let i = 1; i < n; i++) {
      if ((d[i - 1] >= 0) !== (d[i] >= 0)) {
        const x = (i - 1) + d[i - 1] / (d[i - 1] - d[i]);
        if (xs.length && x - xs[xs.length - 1] < 0.9) xs.pop(); else xs.push(x);
      }
    }
    if (xs.length < 40) return null;
    const runs = [xs[0]];
    for (let i = 1; i < xs.length; i++) runs.push(xs[i] - xs[i - 1]);
    runs.push(n - 1 - xs[xs.length - 1]);
    return { runs, firstDark: d[0] < 0 };
  }
  function decodeProfile(lum) {
    const p = profileToRuns(lum); if (!p) return null;
    let r = readRuns(p.runs, p.firstDark); if (r) return r;
    const rev = p.runs.slice().reverse(), n = rev.length;
    const lastDark = ((n - 1) % 2 === 0) === p.firstDark;   // colour of the old last run
    return readRuns(rev, lastDark);
  }

  const LIVE = { rows: 21, span: 0.8, angles: [0, 6, -6, 12, -12, 18, -18] };
  const PHOTO = { rows: 29, span: 0.9, angles: [], thorough: true };
  for (let a = -30; a <= 30; a += 3) PHOTO.angles.push(a);
  for (let a = 60; a <= 120; a += 3) PHOTO.angles.push(a);

  // Look for a barcode in a grayscale image (Uint8 array, w*h). Returns {code, q} or null.
  function decodeGray(gray, w, h, opts) {
    opts = opts || LIVE;
    const cx = (w - 1) / 2, cy = (h - 1) / 2, votes = {};
    let best = null;
    const lum = new Float32Array(Math.ceil(Math.hypot(w, h)) + 2);
    for (const ang of opts.angles) {
      const rad = (ang * Math.PI) / 180, dx = Math.cos(rad), dy = Math.sin(rad), nx = -dy, ny = dx;
      const reach = (Math.abs(nx) * (w - 1) + Math.abs(ny) * (h - 1)) / 2 * opts.span;
      for (let k = 0; k < opts.rows; k++) {
        const off = opts.rows === 1 ? 0 : (k / (opts.rows - 1) - 0.5) * 2 * reach;
        const px = cx + nx * off, py = cy + ny * off;
        // clip the line to the image
        let t0 = -1e9, t1 = 1e9;
        if (Math.abs(dx) > 1e-9) { const a = (0 - px) / dx, b = (w - 1 - px) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
        else if (px < 0 || px > w - 1) continue;
        if (Math.abs(dy) > 1e-9) { const a = (0 - py) / dy, b = (h - 1 - py) / dy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
        else if (py < 0 || py > h - 1) continue;
        const len = Math.floor(t1 - t0); if (len < 80) continue;
        for (let i = 0; i < len; i++) {
          const x = px + dx * (t0 + i), y = py + dy * (t0 + i);
          const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, o = yi * w + xi;
          const x1 = xi + 1 < w ? 1 : 0, y1 = yi + 1 < h ? w : 0;
          lum[i] = (gray[o] * (1 - fx) + gray[o + x1] * fx) * (1 - fy) + (gray[o + y1] * (1 - fx) + gray[o + y1 + x1] * fx) * fy;
        }
        const r = decodeProfile(lum.subarray(0, len));
        if (!r) continue;
        if (!opts.thorough) return r;
        const v = votes[r.code] = (votes[r.code] || 0) + 1;
        if (v >= 2) return r;
        if (!best || r.q < best.q) best = r;
      }
    }
    return best;
  }
  // RGBA pixels -> gray bytes
  function toGray(rgba, w, h) {
    const g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
    return g;
  }

  // ---------- Open Food Facts ----------
  const OFF_URL = 'https://world.openfoodfacts.org/api/v2/product/';
  const OFF_FIELDS = 'code,product_name,product_name_en,generic_name,brands,quantity,serving_size,serving_quantity,nutriments';

  const r1 = (n) => Math.round(n * 10) / 10;
  // Turn an Open Food Facts product into one of our foods (values per serving). null = no such product.
  function fromOFF(j) {
    const p = j && j.product; if (!p || typeof p !== 'object') return null;
    const n = p.nutriments || {};
    const get = (k) => { const v = Number(n[k]); return n[k] != null && n[k] !== '' && isFinite(v) && v >= 0 ? v : null; };
    const kcalOf = (suffix) => { const v = get('energy-kcal_' + suffix); if (v != null) return v; const kj = get('energy_' + suffix); return kj != null ? kj / 4.184 : null; };
    const per100 = { kcal: kcalOf('100g'), protein: get('proteins_100g'), carbs: get('carbohydrates_100g'), fat: get('fat_100g') };
    const perSrv = { kcal: kcalOf('serving'), protein: get('proteins_serving'), carbs: get('carbohydrates_serving'), fat: get('fat_serving') };
    const has = (o) => o.kcal != null || o.protein != null || o.carbs != null || o.fat != null;
    const liquid = /\b(ml|cl|l|litre|liter)\b/i.test(String(p.quantity || '') + ' ' + String(p.serving_size || ''));
    const sq = Number(p.serving_quantity);
    const servingLabel = String(p.serving_size || '').trim().slice(0, 60);
    let vals, serving;
    if (sq > 0 && isFinite(sq) && has(per100)) {
      const f = sq / 100, pick = (k) => (perSrv[k] != null ? perSrv[k] : per100[k] != null ? per100[k] * f : 0);
      vals = { kcal: pick('kcal'), protein: pick('protein'), carbs: pick('carbs'), fat: pick('fat') };
      serving = servingLabel || (r1(sq) + (liquid ? ' ml' : ' g'));
    } else if (has(per100)) {
      vals = { kcal: per100.kcal || 0, protein: per100.protein || 0, carbs: per100.carbs || 0, fat: per100.fat || 0 };
      serving = liquid ? '100 ml' : '100 g';
    } else if (has(perSrv) && servingLabel) {
      vals = { kcal: perSrv.kcal || 0, protein: perSrv.protein || 0, carbs: perSrv.carbs || 0, fat: perSrv.fat || 0 };
      serving = servingLabel;
    } else { vals = { kcal: 0, protein: 0, carbs: 0, fat: 0 }; serving = ''; }
    const partial = !(vals.kcal || vals.protein || vals.carbs || vals.fat);
    let name = String(p.product_name || p.product_name_en || p.generic_name || '').trim();
    const brand = String(p.brands || '').split(',')[0].trim();
    if (name && brand && name.toLowerCase().indexOf(brand.toLowerCase()) < 0) name += ' (' + brand + ')';
    if (!name) name = brand || '';
    return { partial, food: { name: name.slice(0, 120), serving, kcal: Math.round(vals.kcal), protein: r1(vals.protein), carbs: r1(vals.carbs), fat: r1(vals.fat) } };
  }

  // Small local cache so a repeat scan works offline and does not hit Open Food Facts again.
  const CKEY = 'gymlog.bc', NEG_MS = 10 * 60 * 1000, MAXC = 150;
  const cacheAll = () => { try { return JSON.parse(localStorage.getItem(CKEY)) || {}; } catch (e) { return {}; } };
  const cachePut = (code, v) => {
    try {
      const all = cacheAll(); all[code] = Object.assign({ t: Date.now() }, v);
      const keys = Object.keys(all); if (keys.length > MAXC) keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - MAXC).forEach((k) => delete all[k]);
      localStorage.setItem(CKEY, JSON.stringify(all));
    } catch (e) { /* storage full or blocked: skip caching */ }
  };

  async function fetchOFF(code) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 9000);
    let res;
    try { res = await fetch(OFF_URL + encodeURIComponent(code) + '?fields=' + OFF_FIELDS, ctl ? { signal: ctl.signal } : undefined); }
    catch (e) { throw new Error('network'); }
    finally { clearTimeout(timer); }
    if (res.status === 404) return null;
    if (res.status === 429 || res.status === 503) throw new Error('busy');
    if (!res.ok) throw new Error('network');
    let j; try { j = await res.json(); } catch (e) { throw new Error('network'); }
    if (!j || j.status === 0) return null;
    return fromOFF(j);
  }

  // -> { source: 'mine' | 'off', partial?, food } or null when nobody has it. Throws Error('network' | 'busy').
  async function lookup(raw) {
    const code = normalize(raw);
    const F = root.G && root.G.food;
    const mine = F && F.byBarcode ? F.byBarcode(code) : null;
    if (mine) return { source: 'mine', partial: false, food: mine };
    const hit = cacheAll()[code];
    if (hit && hit.f) return { source: 'off', partial: !!hit.partial, food: hit.f };
    if (hit && hit.n && Date.now() - hit.t < NEG_MS) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('network');
    const tries = code.length < 13 ? [code.padStart(13, '0'), code] : [code];   // Open Food Facts files short codes under 13 digits
    for (const c of tries) {
      const r = await fetchOFF(c);
      if (r) { cachePut(code, { f: r.food, partial: r.partial }); return { source: 'off', partial: r.partial, food: r.food }; }
    }
    cachePut(code, { n: 1 });
    return null;
  }

  const api = { checkOk, normalize, sameKey, upcEtoA, decodeProfile, decodeGray, toGray, fromOFF, lookup, LIVE, PHOTO };
  root.G = root.G || {}; root.G.barcode = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
