/* Full-screen barcode scanner: live camera, a photo fallback, and typing the number.
   Uses the phone's own detector when it has one (Android Chrome); otherwise the decoder in barcode.js
   (iPhone Safari has no built-in barcode detector). */
(function (G) {
  'use strict';
  const U = G.util, h = U.h, icon = U.icon, B = G.barcode;
  const NATIVE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

  async function nativeDetector() {
    try {
      if (typeof window.BarcodeDetector !== 'function') return null;
      const have = await window.BarcodeDetector.getSupportedFormats();
      const formats = NATIVE_FORMATS.filter((f) => have.indexOf(f) > -1);
      return formats.length ? new window.BarcodeDetector({ formats }) : null;
    } catch (e) { return null; }
  }

  // o: { onCode(code) }  -> returns close()
  function open(o) {
    let stream = null, timer = 0, stopped = false, detector = null, lastSeen = null, busy = false, torchOn = false, paused = false, state = 'starting';
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });

    const video = h('video', { class: 'scan-video', playsinline: '', autoplay: '', 'aria-hidden': 'true' });
    video.muted = true; video.setAttribute('muted', '');
    const status = h('div', { class: 'scan-status', role: 'status' }, 'Starting camera...');
    const torchBtn = h('button', { class: 'scan-btn', type: 'button', 'aria-label': 'Torch', style: { display: 'none' }, onClick: () => setTorch(!torchOn) }, icon('bolt', 22));
    const frame = h('div', { class: 'scan-frame' }, h('i', { class: 'scan-line' }));
    const msg = h('div', { class: 'scan-msg', style: { display: 'none' } });
    const bottom = h('div', { class: 'scan-bottom' });
    const fileIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' }, 'aria-label': 'Take a photo of the barcode' });
    const root = h('div', { class: 'scan', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Scan barcode' },
      video, frame, msg,
      h('div', { class: 'scan-top' }, h('button', { class: 'scan-btn', type: 'button', 'aria-label': 'Close scanner', onClick: () => close() }, icon('x', 22)), h('div', { class: 'scan-title' }, 'Scan barcode'), torchBtn),
      bottom, fileIn);

    const say = (t) => { status.textContent = t; };
    const btn = (label, ic, fn) => h('button', { class: 'btn secondary', type: 'button', onClick: fn }, icon(ic, 18), label);

    function showActions() {
      paused = false; root.classList.remove('typing'); schedule(0);
      bottom.textContent = '';
      bottom.appendChild(status);
      bottom.appendChild(h('div', { class: 'scan-actions' }, btn('Type number', 'edit', showManual), btn('Photo', 'camera', () => fileIn.click())));
    }
    function showManual() {
      paused = true; lastSeen = null; root.classList.add('typing');   // no scanning while typing, and the panel sits at the top so the keyboard cannot cover it
      bottom.textContent = '';
      const err = h('div', { class: 'scan-err', role: 'alert' });
      const input = h('input', { class: 'input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '18', autocomplete: 'off', placeholder: 'Digits under the barcode', 'aria-label': 'Barcode number' });
      const go = () => {
        const d = input.value.replace(/\D/g, '');
        if (!B.checkOk(d)) { err.textContent = d.length ? 'Those digits do not add up. Check them against the pack (8, 12 or 13 digits).' : 'Type the digits printed under the barcode.'; input.focus(); return; }
        finish(d);
      };
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
      input.addEventListener('input', () => { err.textContent = ''; });
      bottom.appendChild(h('div', { class: 'scan-manual' }, input, h('button', { class: 'btn primary', type: 'button', onClick: go }, 'Look up')));
      bottom.appendChild(err);
      bottom.appendChild(h('button', { class: 'btn ghost', type: 'button', onClick: showActions }, 'Back to camera'));
      setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 50);
    }
    function showProblem(title, text) {
      state = 'problem'; stopCamera();
      video.style.display = 'none'; frame.style.display = 'none'; torchBtn.style.display = 'none';
      msg.style.display = 'flex'; msg.textContent = '';
      msg.appendChild(h('div', { class: 'h2' }, title)); msg.appendChild(h('div', { class: 'muted' }, text));
      say(''); showActions();
    }

    // ----- camera -----
    function stopCamera() {
      clearTimeout(timer); timer = 0;
      if (stream) { stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* ignore */ } }); stream = null; }
      try { video.srcObject = null; } catch (e) { /* ignore */ }
    }
    async function setTorch(on) {
      try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); torchOn = on; torchBtn.classList.toggle('on', on); } catch (e) { /* not supported */ }
    }
    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showProblem('No camera here', 'This browser cannot use the camera. Take a photo of the barcode or type the number instead.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      } catch (e) {
        if (stopped) return;
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        showProblem(denied ? 'Camera is blocked' : 'Camera did not start', denied ? 'Allow the camera for this app in your phone settings, or take a photo of the barcode instead.' : 'Take a photo of the barcode or type the number instead.');
        return;
      }
      if (stopped) { stopCamera(); return; }
      video.srcObject = stream;
      try { await video.play(); } catch (e) { /* autoplay can resolve later */ }
      try {
        const track = stream.getVideoTracks()[0], caps = track.getCapabilities ? track.getCapabilities() : {};
        if (caps.focusMode && caps.focusMode.indexOf('continuous') > -1) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        if (caps.torch) torchBtn.style.display = '';
      } catch (e) { /* optional features */ }
      detector = await nativeDetector();
      state = 'live'; say('Fit the barcode inside the box');
      schedule(0);
    }
    function schedule(ms) { clearTimeout(timer); if (!stopped && !paused && state === 'live') timer = setTimeout(tick, ms); }
    async function tick() {
      if (stopped || paused || state !== 'live') return;
      if (document.hidden || video.readyState < 2 || !video.videoWidth) { schedule(250); return; }
      if (busy) { schedule(120); return; }
      busy = true;
      try {
        const code = detector ? await readNative() : readJs();
        if (code && !stopped && !paused) {
          const now = Date.now();
          // the built-in detector is trusted at once; our own decoder must see the same code twice
          if (detector || (lastSeen && lastSeen.code === code && now - lastSeen.t < 2000)) { finish(code); return; }
          lastSeen = { code, t: now };
        } else if (lastSeen && Date.now() - lastSeen.t > 2000) lastSeen = null;
      } catch (e) { /* skip this frame */ }
      busy = false; schedule(detector ? 90 : 110);
    }
    // The part of the camera frame under the on-screen box (plus a little slack), in video pixels.
    function aimArea(vw, vh) {
      const full = { x: 0, y: 0, w: vw, h: vh };
      const rr = root.getBoundingClientRect(), fr = frame.getBoundingClientRect();
      if (!rr.width || !fr.width) return full;
      const sc = Math.max(rr.width / vw, rr.height / vh), ox = (rr.width - vw * sc) / 2, oy = (rr.height - vh * sc) / 2;
      let x0 = (fr.left - rr.left - ox) / sc, x1 = (fr.right - rr.left - ox) / sc, y0 = (fr.top - rr.top - oy) / sc, y1 = (fr.bottom - rr.top - oy) / sc;
      const px = (x1 - x0) * 0.06, py = (y1 - y0) * 0.35;
      x0 = Math.max(0, x0 - px); x1 = Math.min(vw, x1 + px); y0 = Math.max(0, y0 - py); y1 = Math.min(vh, y1 + py);
      return x1 - x0 < 100 || y1 - y0 < 40 ? full : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    async function readNative() {
      const hits = await detector.detect(video), a = aimArea(video.videoWidth, video.videoHeight);
      for (const hit of hits) {
        const bb = hit.boundingBox;   // only a barcode that is inside the box counts
        if (bb) { const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2; if (cx < a.x || cx > a.x + a.w || cy < a.y || cy > a.y + a.h) continue; }
        let c = String(hit.rawValue || '').replace(/\D/g, '');
        if (c.length === 8 && hit.format === 'upc_e') c = B.upcEtoA(c) || c;
        c = B.normalize(c);
        if (B.checkOk(c)) return c;
      }
      return null;
    }
    function readJs() {
      const a = aimArea(video.videoWidth, video.videoHeight), sc = Math.min(1, 960 / a.w);
      const w = Math.round(a.w * sc), hh = Math.round(a.h * sc);
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      ctx.drawImage(video, a.x, a.y, a.w, a.h, 0, 0, w, hh);
      const r = B.decodeGray(B.toGray(ctx.getImageData(0, 0, w, hh).data, w, hh), w, hh, B.LIVE);
      return r ? B.normalize(r.code) : null;
    }

    // ----- a photo instead of live video -----
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      say('Reading photo...');
      try {
        const bmp = typeof createImageBitmap === 'function' ? await createImageBitmap(f) : await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(f); });
        const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight, sc = Math.min(1, 1800 / Math.max(bw, bh));
        const w = Math.round(bw * sc), hh = Math.round(bh * sc);
        canvas.width = w; canvas.height = hh; ctx.drawImage(bmp, 0, 0, w, hh);
        if (bmp.close) bmp.close();
        const r = B.decodeGray(B.toGray(ctx.getImageData(0, 0, w, hh).data, w, hh), w, hh, B.PHOTO);
        if (r) finish(B.normalize(r.code));
        else { say('Could not read that photo. Get closer and keep the lines flat, or type the number.'); }
      } catch (e) { say('That photo did not open. Try again or type the number.'); }
    });

    function finish(code) {
      if (stopped) return;
      try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { /* ignore */ }
      close(); o.onCode(code);
    }
    function close() {
      if (stopped) return; stopped = true;
      stopCamera(); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis);
      root.classList.remove('in'); setTimeout(() => { root.remove(); if (!document.querySelector('.sheet-backdrop') && !document.querySelector('.scan')) document.body.classList.remove('noscroll'); }, 200);
    }
    function onKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } }
    function onVis() {   // iOS can drop the camera while the app is in the background
      if (document.hidden || stopped || state !== 'live') return;
      const t = stream && stream.getVideoTracks()[0];
      if (!t || t.readyState === 'ended') { stopCamera(); state = 'starting'; say('Starting camera...'); startCamera(); }
    }
    document.addEventListener('keydown', onKey, true); document.addEventListener('visibilitychange', onVis);

    document.body.appendChild(root); document.body.classList.add('noscroll');
    showActions();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('in')));
    startCamera();
    return close;
  }

  G.scanner = { open };
})(window.G);
