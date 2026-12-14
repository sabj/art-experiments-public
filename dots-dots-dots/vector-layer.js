// Render source images and traced Qwen-Image-Edit-2511 drawings (Vector Ink and Source modes).
// Vector Ink draws filled ink polygons (./plates/<id>.vec.js, loaded on demand) that were traced
// from line drawings generated offline with Qwen-Image-Edit-2511; the model never runs here.
(() => {
  "use strict";
  const rawEl = document.getElementById("plates");
  const panel = document.getElementById("panel");
  const stage = document.getElementById("stage");
  if (!rawEl || !panel || !stage) return;
  const PLATES = JSON.parse(rawEl.textContent || "[]");
  if (!PLATES.length) return;

  stage.style.transition = "opacity .45s ease";
  const vc = document.createElement("canvas");
  vc.id = "vecStage";
  vc.style.cssText = "position:fixed;inset:0;width:100%;height:100vh;z-index:2;pointer-events:none;opacity:0;transition:opacity .45s ease;";
  stage.insertAdjacentElement("afterend", vc);
  const ctx = vc.getContext("2d");

  // Cache completed shapes on an offscreen canvas.
  const settledCv = document.createElement("canvas");
  const sctx = settledCv.getContext("2d");

  const surfaceGrp = document.getElementById("surfaceGrp");
  const modeRow = document.createElement("div");
  modeRow.className = "ctrl-row";
  modeRow.innerHTML = `<span class="ctrl-lbl">Mode</span><div class="seg" id="modeGrp">` +
    `<button type="button" class="seg-btn active" data-mode="halftone">Halftone</button>` +
    `<button type="button" class="seg-btn" data-mode="vec">Vector Ink</button>` +
    `<button type="button" class="seg-btn" data-mode="src">Source</button></div>`;
  if (surfaceGrp && surfaceGrp.parentElement) surfaceGrp.parentElement.before(modeRow);
  const modeGrp = document.getElementById("modeGrp");

  const vecCache = new Map(), srcCache = new Map(), waiters = new Map();
  let mode = "halftone", activeIdx = 0, animRaf = 0, activeVec = null, activeSrc = null;

  function hydrate(payload) {
    const src = payload.shapes || [], count = src.length, shapes = new Array(count);
    for (let i = 0; i < count; i++) {
      const [role, d8, wHint, pRaw, rawRings] = src[i];
      const dr = d8 / 255;
      const dark = role === 0 ? Math.min(0.96, Math.pow(dr, 0.84) * 1.04)
        : role === 1 ? Math.min(0.88, Math.pow(dr, 1.04) * 0.92)
        : Math.pow(dr, 1.32) * 0.64;
      const pn = pRaw.length >> 1, path = new Float32Array(pn * 2), cum = new Float32Array(pn);
      let px = pRaw[0], py = pRaw[1], acc = 0;
      path[0] = px; path[1] = py;
      for (let k = 1; k < pn; k++) {
        px += pRaw[k * 2]; py += pRaw[k * 2 + 1];
        path[k * 2] = px; path[k * 2 + 1] = py;
        acc += Math.hypot(px - path[(k - 1) * 2], py - path[(k - 1) * 2 + 1]);
        cum[k] = acc;
      }
      const rings = rawRings.map(rr => {
        const n = rr.length >> 1, pts = new Float32Array(n * 2);
        let x = rr[0], y = rr[1]; pts[0] = x; pts[1] = y;
        for (let k = 1; k < n; k++) { x += rr[k * 2]; y += rr[k * 2 + 1]; pts[k * 2] = x; pts[k * 2 + 1] = y; }
        return pts;
      });
      const pathLen = Math.max(acc, 2);
      const stg = role === 2 ? 2 : role === 0 && pathLen >= 26 ? 0 : 1;
      shapes[i] = { role, stg, dark, wHint, path, cum, pn, pathLen, rings };
    }
    // Order: outlines (0) first, detail/hatching (1) second, shading (2) last
    shapes.sort((a, b) => a.stg - b.stg);
    return { w: payload.w, h: payload.h, shapes };
  }

  window.__HV_VEC = (id, payload) => {
    const hv = hydrate(payload);
    vecCache.set(id, hv);
    const list = waiters.get(id);
    if (list) { waiters.delete(id); list.forEach(fn => fn(hv)); }
  };

  function loadVec(id) {
    if (vecCache.has(id)) return Promise.resolve(vecCache.get(id));
    return new Promise((res) => {
      if (!waiters.has(id)) {
        waiters.set(id, []);
        const s = document.createElement("script");
        s.src = `./plates/${id}.vec.js`; s.async = true;
        s.onerror = () => { const l = waiters.get(id) || []; waiters.delete(id); l.forEach(f => f(null)); };
        document.head.appendChild(s);
      }
      waiters.get(id).push(res);
    });
  }

  function loadSrc(id) {
    if (srcCache.has(id)) return Promise.resolve(srcCache.get(id));
    return new Promise((res) => {
      const im = new Image(); im.decoding = "async";
      im.onload = () => { srcCache.set(id, im); res(im); };
      im.onerror = () => res(null);
      im.src = `./plates/${id}.src.webp`;
    });
  }

  const getSel = () => document.querySelector("#plateGrp .plate-item[aria-selected='true']");
  const getIdx = () => {
    const sel = getSel();
    return sel ? Number(sel.dataset.idx) || 0 : activeIdx;
  };
  // A visitor's own photo has no ink drawing: Vector Ink greys out while it is showing.
  const vecBtn = modeGrp.querySelector("[data-mode='vec']");
  const VEC_TITLE = "Vector Ink (2): line drawings generated with Qwen-Image-Edit-2511, traced into polygons";
  vecBtn.title = VEC_TITLE;
  const userSel = () => { const sel = getSel(); return sel && sel.dataset.user === "1" ? sel : null; };
  function syncVecAvail() {
    const off = Boolean(userSel());
    vecBtn.disabled = off;
    vecBtn.setAttribute("aria-disabled", String(off));
    vecBtn.title = off ? "No vector ink for your own photo" : VEC_TITLE;
    return !off;
  }
  function loadUrl(url) {
    if (srcCache.has(url)) return Promise.resolve(srcCache.get(url));
    return new Promise((res) => {
      const im = new Image(); im.decoding = "async";
      im.onload = () => { srcCache.set(url, im); res(im); };
      im.onerror = () => res(null);
      im.src = url;
    });
  }
  const isDark = () => document.documentElement.dataset.surface === "dark";
  const inkRgb = () => (isDark() ? [216, 203, 176] : [30, 22, 16]);
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    vc.width = settledCv.width = w;
    vc.height = settledCv.height = h;
    return dpr;
  }

  function plateRect(w, h) {
    const W = vc.width, H = vc.height, pad = Math.min(W, H) * 0.04;
    const sc = Math.min((W - pad * 2) / w, (H - pad * 2) / h);
    return { ox: (W - w * sc) * 0.5, oy: (H - h * sc) * 0.5, sc };
  }

  // Quadratic-smoothed filled variable-width ink polygon rings
  function traceRings(tctx, sh, ox, oy, sc) {
    for (let k = 0; k < sh.rings.length; k++) {
      const pts = sh.rings[k], n = pts.length >> 1;
      if (n < 3) continue;
      if (n <= 4) {
        tctx.moveTo(ox + pts[0] * sc, oy + pts[1] * sc);
        for (let p = 1; p < n; p++) tctx.lineTo(ox + pts[p * 2] * sc, oy + pts[p * 2 + 1] * sc);
        tctx.closePath(); continue;
      }
      const xL = ox + pts[(n - 1) * 2] * sc, yL = oy + pts[(n - 1) * 2 + 1] * sc;
      const x0 = ox + pts[0] * sc, y0 = oy + pts[1] * sc;
      tctx.moveTo((xL + x0) * 0.5, (yL + y0) * 0.5);
      for (let i = 0; i < n; i++) {
        const iP = (i - 1 + n) % n, iN = (i + 1) % n;
        const px = ox + pts[iP * 2] * sc, py = oy + pts[iP * 2 + 1] * sc;
        const cx = ox + pts[i * 2] * sc, cy = oy + pts[i * 2 + 1] * sc;
        const nx = ox + pts[iN * 2] * sc, ny = oy + pts[iN * 2 + 1] * sc;
        const mx = (cx + nx) * 0.5, my = (cy + ny) * 0.5;
        const v1x = cx - px, v1y = cy - py, v2x = nx - cx, v2y = ny - cy;
        const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
        const cosA = l1 > 0.1 && l2 > 0.1 ? (v1x * v2x + v1y * v2y) / (l1 * l2) : 0;
        if (cosA < 0.65) { tctx.lineTo(cx, cy); tctx.lineTo(mx, my); }
        else tctx.quadraticCurveTo(cx, cy, mx, my);
      }
      tctx.closePath();
    }
  }

  function drawFullShape(tctx, sh, ox, oy, sc, ink, dpr) {
    tctx.save();
    if (sh.role === 2 && "filter" in tctx) tctx.filter = `blur(${(1.0 * dpr).toFixed(1)}px)`;
    tctx.fillStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${sh.dark.toFixed(3)})`;
    tctx.beginPath();
    traceRings(tctx, sh, ox, oy, sc);
    tctx.fill();
    tctx.restore();
  }

  function drawActiveShape(tctx, sh, u, ox, oy, sc, ink, dpr) {
    if (u <= 0.01) return;
    tctx.save();
    tctx.beginPath(); traceRings(tctx, sh, ox, oy, sc); tctx.clip();
    tctx.strokeStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${sh.dark.toFixed(3)})`;
    tctx.lineWidth = Math.max(4 * dpr, sh.wHint * sc * 1.15);
    tctx.lineCap = "round"; tctx.lineJoin = "round";
    const target = sh.pathLen * Math.min(1, u);
    tctx.beginPath();
    tctx.moveTo(ox + sh.path[0] * sc, oy + sh.path[1] * sc);
    let tipX = sh.path[0], tipY = sh.path[1];
    for (let k = 1; k < sh.pn; k++) {
      if (sh.cum[k] <= target) {
        tipX = sh.path[k * 2]; tipY = sh.path[k * 2 + 1];
        tctx.lineTo(ox + tipX * sc, oy + tipY * sc);
      } else {
        const seg = Math.max(1e-4, sh.cum[k] - sh.cum[k - 1]);
        const f = Math.max(0, (target - sh.cum[k - 1]) / seg);
        tipX = sh.path[(k - 1) * 2] + (sh.path[k * 2] - sh.path[(k - 1) * 2]) * f;
        tipY = sh.path[(k - 1) * 2 + 1] + (sh.path[k * 2 + 1] - sh.path[(k - 1) * 2 + 1]) * f;
        tctx.lineTo(ox + tipX * sc, oy + tipY * sc);
        break;
      }
    }
    tctx.stroke();
    tctx.restore();
    // Subtle moving nib tip
    tctx.fillStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},0.75)`;
    tctx.beginPath();
    tctx.arc(ox + tipX * sc, oy + tipY * sc, Math.max(0.8 * dpr, Math.min(1.8 * dpr, sh.wHint * sc * 0.28)), 0, Math.PI * 2);
    tctx.fill();
  }

  function stopAnim() { if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; } }

  function renderSource(im) {
    resize(); ctx.clearRect(0, 0, vc.width, vc.height);
    if (!im) return;
    const { ox, oy, sc } = plateRect(im.naturalWidth, im.naturalHeight);
    ctx.save();
    if (isDark()) ctx.filter = "brightness(0.76) contrast(1.06) sepia(0.16)";
    ctx.drawImage(im, ox, oy, im.naturalWidth * sc, im.naturalHeight * sc);
    ctx.restore();
    vc.style.mixBlendMode = isDark() ? "normal" : "multiply";
  }

  function animateVec(vec, instant = false) {
    stopAnim();
    const dpr = resize();
    ctx.clearRect(0, 0, vc.width, vc.height);
    sctx.clearRect(0, 0, settledCv.width, settledCv.height);
    if (!vec || !vec.shapes.length) return;
    vc.style.mixBlendMode = "normal";
    const { ox, oy, sc } = plateRect(vec.w, vec.h);
    const ink = inkRgb(), shapes = vec.shapes, N = shapes.length;
    if (instant || REDUCED) {
      for (let i = 0; i < N; i++) drawFullShape(sctx, shapes[i], ox, oy, sc, ink, dpr);
      ctx.drawImage(settledCv, 0, 0);
      return;
    }
    // Reveal up to 18 traced shapes concurrently, in the order stored in the plate file.
    const win = 18, durMs = 3400, t0 = performance.now();
    let committed = 0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / durMs);
      const head = (1 - Math.pow(1 - k, 1.85)) * (N + win);
      const done = Math.min(N, Math.floor(head - win));
      // Add newly completed shapes to the cache.
      while (committed < done) {
        drawFullShape(sctx, shapes[committed++], ox, oy, sc, ink, dpr);
      }
      ctx.clearRect(0, 0, vc.width, vc.height);
      ctx.drawImage(settledCv, 0, 0);
      const end = Math.min(N, Math.ceil(head));
      for (let i = committed; i < end; i++) {
        drawActiveShape(ctx, shapes[i], Math.min(1, (head - i) / win), ox, oy, sc, ink, dpr);
      }
      if (committed < N && mode === "vec") animRaf = requestAnimationFrame(step);
      else animRaf = 0;
    };
    animRaf = requestAnimationFrame(step);
  }

  // Controls that only drive the halftone dots do nothing while Vector Ink or Source is showing.
  const HALFTONE_ONLY = ["pitchGrp", "edgeGrp", "ptrGrp", "entryGrp"];
  const replayBtn = document.getElementById("replayBtn");
  function syncModeControls() {
    const off = mode !== "halftone";
    for (const id of HALFTONE_ONLY) {
      const g = document.getElementById(id);
      if (!g) continue;
      g.querySelectorAll("button").forEach((b) => { b.disabled = off; });
      g.title = off ? "Halftone only" : "";
    }
    if (replayBtn) replayBtn.disabled = mode === "src";
  }

  const note = document.createElement("div");
  note.id = "modeNote";
  note.setAttribute("role", "status");
  document.body.appendChild(note);
  let noteTimer = 0;
  function showNote(text) {
    note.textContent = text;
    note.classList.add("on");
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.remove("on"), 2600);
  }
  const showHalftone = () => { vc.style.opacity = "0"; stage.style.opacity = "1"; };

  // Each request gets a number; a slower load for an earlier plate or mode is dropped.
  let applySeq = 0;
  async function applyMode(nextMode, opts = {}) {
    if (nextMode === "vec" && !syncVecAvail()) nextMode = "halftone";
    const seq = ++applySeq;
    mode = nextMode;
    modeGrp.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    syncModeControls();
    activeIdx = getIdx();
    const user = userSel();
    const pid = user ? null : PLATES[activeIdx]?.id;
    stopAnim();
    if (mode === "halftone" || (!pid && !(mode === "src" && user))) { showHalftone(); return; }
    // the previous picture stays up until the new one has loaded
    const res = mode === "vec" ? await loadVec(pid) : await (user ? loadUrl(user.dataset.src) : loadSrc(pid));
    if (seq !== applySeq) return;
    if (!res) {
      showNote(mode === "vec" ? "Couldn't load the ink drawing" : "Couldn't load the source image");
      applyMode("halftone");
      return;
    }
    stage.style.opacity = "0"; vc.style.opacity = "1";
    if (mode === "vec") { activeVec = res; animateVec(res, Boolean(opts.instant)); }
    else { activeSrc = res; renderSource(res); }
  }

  // Replay redraws the ink when Vector Ink is showing (the halftone entrance would be invisible).
  panel.addEventListener("click", (e) => {
    if (mode !== "vec" || !e.target.closest || !e.target.closest("#replayBtn")) return;
    e.stopPropagation();
    if (activeVec) animateVec(activeVec);
  }, true);

  modeGrp.addEventListener("click", (e) => {
    const b = e.target.closest(".seg-btn");
    if (b && b.dataset.mode) applyMode(b.dataset.mode);
  });

  const plateGrp = document.getElementById("plateGrp");
  if (plateGrp) new MutationObserver(() => {
    syncVecAvail();
    if (mode !== "halftone" && getIdx() !== activeIdx) applyMode(mode);
  })
    .observe(plateGrp, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
  new MutationObserver(() => {
    if (mode === "vec" && activeVec) animateVec(activeVec, true);
    else if (mode === "src" && activeSrc) renderSource(activeSrc);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-surface"] });
  window.addEventListener("resize", () => {
    if (mode === "vec" && activeVec) animateVec(activeVec, true);
    else if (mode === "src" && activeSrc) renderSource(activeSrc);
  });
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input,select,textarea")) return;
    if (e.key === "1") applyMode("halftone");
    else if (e.key === "2") applyMode("vec");
    else if (e.key === "3") applyMode("src");
  });

  const q = new URLSearchParams(location.search);
  if (q.get("mode") === "vec" || q.get("mode") === "src") {
    setTimeout(() => applyMode(q.get("mode"), { instant: q.get("entry") === "0" }), 200);
  }
})();
