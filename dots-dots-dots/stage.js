(() => {
  "use strict";

  const rawEl = document.getElementById("plates");
  const RAW_PLATES = rawEl ? JSON.parse(rawEl.textContent || "[]") : [];
  if (!RAW_PLATES.length) return;

  const PI2 = Math.PI * 2;
  const ENTRY_MODES = ["drop", "storm", "vortex", "scatter", "fountain", "weave"];
  const SHIFT_MODES = ["silk", "cascade", "gust", "vortex", "ripple", "burst"];

  function shortTitle(p) {
    if (p.short) return p.short;
    const t = String(p.title || p.id)
      .replace(/,\s*(plate\s+\d+\s+)?from\s.*$/i, "")
      .replace(/\[.*?\]/g, "")
      .trim();
    return t.length > 26 ? t.slice(0, 25).trim() + "…" : t;
  }

  function idHash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  const MANIFEST = RAW_PLATES.map((p) => {
    const w = Number(p.w) || 2400;
    const h = Number(p.h) || 1800;
    return {
      id: p.id,
      seed: 41 + (idHash(String(p.id)) % 997),
      short: shortTitle(p),
      title: String(p.title || p.id).replace(/,\s*(plate\s+\d+\s+)?from\s.*$/i, ""),
      artist: p.artist || "",
      date: p.date || "",
      w,
      h,
      aspect: Number(p.aspect) || (w / Math.max(1, h)),
      subject: Array.isArray(p.subject) && p.subject.length === 4 ? p.subject : [0.06, 0.06, 0.94, 0.94],
      tone: p.tone || null,
      // the full-size source image doubles as the fallback when the tone grid fails to load
      src: p.src || (p.tone ? `./plates/${p.id}.src.webp` : ""),
      museum: p.credit || "",
      rights: p.rights || (p.public_domain ? "Public domain" : ""),
      record: p.record || "",
    };
  });

  // Create an inline SVG from a trusted icon definition.
  function mkSvg(body, size = 14) {
    const t = document.createElement("template");
    t.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    return t.content.firstChild;
  }

  const ICONS = {
    gear: '<path d="M19.0 12.4L21.4 13.9L20.0 17.3L17.2 16.7L16.7 17.2L17.3 20.0L13.9 21.4L12.4 19.0L11.6 19.0L10.1 21.4L6.7 20.0L7.3 17.2L6.8 16.7L4.0 17.3L2.6 13.9L5.0 12.4L5.0 11.6L2.6 10.1L4.0 6.7L6.8 7.3L7.3 6.8L6.7 4.0L10.1 2.6L11.6 5.0L12.4 5.0L13.9 2.6L17.3 4.0L16.7 6.8L17.2 7.3L20.0 6.7L21.4 10.1L19.0 11.6Z"></path><circle cx="12" cy="12" r="3"></circle>',
    prev: '<path d="M15 6l-6 6 6 6"></path>',
    next: '<path d="M9 6l6 6-6 6"></path>',
    play: '<polygon points="7 5 19 12 7 19 7 5"></polygon>',
    pause: '<line x1="8" y1="5" x2="8" y2="19"></line><line x1="16" y1="5" x2="16" y2="19"></line>',
    replay: '<path d="M4 12a8 8 0 1 1 2.3 5.6"></path><path d="M4 7v5h5"></path>',
    moon: '<path d="M14.5 3.6a8.6 8.6 0 1 0 5.9 12.1A7 7 0 0 1 14.5 3.6z"></path>',
    sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"></path>',
    random: '<path d="M16 4h4v4M4 20 20 4M20 16v4h-4M15 15l5 5M4 4l5 5"></path>',
    silk: '<path d="M3 16c4-7 6-7 9 0s5 7 9 0"></path><path d="M3 9c4-6 6-6 9 0s5 6 9 0" opacity="0.45"></path>',
    cascade: '<path d="M7 4v9m5-7v11m5-9v8"></path><circle cx="7" cy="17.5" r="1.3" fill="currentColor" stroke="none"></circle><circle cx="12" cy="20.5" r="1.3" fill="currentColor" stroke="none"></circle><circle cx="17" cy="19.5" r="1.3" fill="currentColor" stroke="none"></circle>',
    gust: '<path d="M3 9h12a2.5 2.5 0 1 0-2.5-2.5M3 14h15a2.5 2.5 0 1 1-2.5 2.5M3 19h8"></path>',
    vortex: '<path d="M12 12a1.5 1.5 0 1 1 1.5 1.5 3.3 3.3 0 1 1-3.3-3.3 5.4 5.4 0 1 1 5.4 5.4 7.6 7.6 0 1 1-7.6-7.6"></path>',
    ripple: '<circle cx="12" cy="12" r="2.2"></circle><circle cx="12" cy="12" r="5.6" opacity="0.72"></circle><circle cx="12" cy="12" r="9.2" opacity="0.38"></circle>',
    burst: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8m-7.2 7.2-2.8 2.8"></path>',
    drop: '<path d="M12 3v11m-3.5-3.5L12 14l3.5-3.5M5 19c2.5-2 11.5-2 14 0"></path>',
    storm: '<path d="M4 7l5 2m4-2 6 2M3 13l7 2m4-1 6 2M6 19l6 2"></path>',
    scatter: '<circle cx="6" cy="7" r="1.5" fill="currentColor" stroke="none"></circle><circle cx="16.5" cy="6" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="11.5" cy="12" r="1.7" fill="currentColor" stroke="none"></circle><circle cx="18.5" cy="14" r="1.4" fill="currentColor" stroke="none"></circle><circle cx="6.5" cy="17.5" r="1.4" fill="currentColor" stroke="none"></circle><circle cx="14" cy="19" r="1.2" fill="currentColor" stroke="none"></circle>',
    fountain: '<path d="M12 20V7m0 0C10 4 6 5 5 9m7-2c2-3 6-2 7 2"></path>',
    weave: '<path d="M3 7h12m-2.5-2.5L15 7l-2.5 2.5M21 12H9m2.5-2.5L9 12l2.5 2.5M3 17h12m-2.5-2.5L15 17l-2.5 2.5"></path>',
    magnet: '<path d="M6 4h4v7a2 2 0 0 0 4 0V4h4v7a6 6 0 0 1-12 0z"></path><path d="M6 8h4m4 0h4"></path>',
    repel: '<circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"></circle><path d="M12 7.5V3m-2 2 2-2 2 2M12 16.5V21m-2-2 2 2 2-2M7.5 12H3m2-2-2 2 2 2M16.5 12H21m-2-2 2 2-2 2"></path>',
    halo: '<circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"></circle><circle cx="12" cy="5" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="17" cy="7" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="17" cy="17" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="7" cy="17" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none"></circle>',
    swirl: '<circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"></circle><path d="M12 4a8 8 0 0 1 8 8m-2.6-2.2L20 12.4l2-2.8M12 20a8 8 0 0 1-8-8m2.6 2.2L4 11.6l-2 2.8"></path>',
    upload: '<path d="M12 15V4m-4 4 4-4 4 4"></path><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"></path>',
  };
  const POINTER_MODES = ["magnet", "repel", "halo", "swirl"];

  // Create the canvases and controls.
  if (!document.getElementById("stage")) {
    const paperSt = document.createElement("canvas");
    paperSt.id = "paperStage";
    paperSt.setAttribute("aria-hidden", "true");

    const st = document.createElement("canvas");
    st.id = "stage";

    const trWrap = document.createElement("div");
    trWrap.id = "topRight";
    const cr = document.createElement("div");
    cr.id = "credit";
    const ib = document.createElement("button");
    ib.id = "infoBtn";
    ib.type = "button";
    ib.setAttribute("aria-label", "Plate credit");
    ib.setAttribute("aria-expanded", "false");
    ib.title = "Plate credit";
    ib.textContent = "i";
    const kb = document.createElement("button");
    kb.id = "kToggleBtn";
    kb.type = "button";
    kb.setAttribute("aria-label", "Toggle controls (K)");
    kb.setAttribute("aria-expanded", "false");
    kb.title = "Controls (K)";
    kb.appendChild(mkSvg(ICONS.gear, 13.5));
    trWrap.append(cr, ib, kb);

    const panel = document.createElement("aside");
    panel.id = "panel";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Stage controls");
    panel.inert = true; // closed: out of the tab order until opened

    const mk = (tag, cls, txt) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = txt;
      return el;
    };
    const mkIconBtn = (id, title, iconKey) => {
      const b = mk("button", "icon-btn");
      b.id = id;
      b.type = "button";
      b.title = title;
      b.setAttribute("aria-label", title);
      b.appendChild(mkSvg(ICONS[iconKey], 13.5));
      return b;
    };
    const mkModeGrid = (id, items) => {
      const g = mk("div", "mode-grid");
      g.id = id;
      for (const [val, label, iconKey] of items) {
        const b = mk("button", "mode-chip");
        b.type = "button";
        b.dataset.val = val;
        b.title = label;
        b.append(mkSvg(ICONS[iconKey], 14), mk("span", "", label));
        g.appendChild(b);
      }
      return g;
    };
    const mkSeg = (id, extraCls, opts) => {
      const s = mk("div", extraCls ? `seg ${extraCls}` : "seg");
      s.id = id;
      for (const [val, label] of opts) {
        const b = mk("button", "seg-btn", label);
        b.type = "button";
        b.dataset.val = val;
        s.appendChild(b);
      }
      return s;
    };

    const head = mk("div", "panel-head");
    const hTitle = mk("div", "head-title");
    const pCnt = mk("span", "");
    pCnt.id = "plateCount";
    hTitle.append(mk("span", "sec-lbl", "Plates"), pCnt);
    const hAct = mk("div", "head-actions");
    const prevBtn = mkIconBtn("prevBtn", "Previous plate (←)", "prev");
    const nextBtn = mkIconBtn("nextBtn", "Next plate (→ / Space)", "next");
    const autoBtn = mkIconBtn("autoBtn", "Auto-advance", "play");
    const replayBtn = mkIconBtn("replayBtn", "Replay entrance", "replay");
    hAct.append(prevBtn, nextBtn, autoBtn, replayBtn);
    head.append(hTitle, hAct);

    const pg = mk("div", "");
    pg.id = "plateGrp";
    pg.setAttribute("role", "listbox");
    pg.setAttribute("aria-label", "Plates");

    const mkCtrlRow = (label, ctrlEl) => {
      const row = mk("div", "ctrl-row");
      row.append(mk("span", "ctrl-lbl", label), ctrlEl);
      return row;
    };

    const sfSeg = mk("div", "seg");
    sfSeg.id = "surfaceGrp";
    for (const [val, label, iconKey] of [["paper", "Paper", "sun"], ["dark", "Dark", "moon"]]) {
      const b = mk("button", "seg-btn");
      b.type = "button";
      b.dataset.val = val;
      b.append(mkSvg(ICONS[iconKey], 12), mk("span", "", label));
      sfSeg.appendChild(b);
    }

    const refine = mk("div", "refine-block");
    refine.append(
      mkCtrlRow("Surface", sfSeg),
      mkCtrlRow("Edges", mkSeg("edgeGrp", "", [["rough", "Scroll"], ["full", "Full"]])),
      mkCtrlRow("Dot size", mkSeg("pitchGrp", "seg-mono", [["2", "2"], ["2.5", "2.5"], ["3", "3"], ["4", "4"]]))
    );

    // Upload: a local photo becomes a plate in this browser only.
    const upRow = mk("div", "upload-row");
    upRow.id = "uploadRow";
    const upBtn = mk("button", "upload-btn");
    upBtn.id = "uploadBtn";
    upBtn.type = "button";
    upBtn.title = "Add your own photo (or drop one on the page)";
    upBtn.append(mkSvg(ICONS.upload, 13), mk("span", "", "Your photo…"));
    const upInput = document.createElement("input");
    upInput.id = "uploadInput";
    upInput.type = "file";
    upInput.accept = "image/*";
    upInput.hidden = true;
    upRow.append(upBtn, upInput);

    const dropHint = mk("div", "", "Drop a photo");
    dropHint.id = "dropHint";
    dropHint.setAttribute("aria-hidden", "true");

    const ptrSec = mk("div", "sec-block");
    ptrSec.append(
      mk("span", "sec-lbl", "Pointer"),
      mkModeGrid("ptrGrp", [
        ["magnet", "Magnet", "magnet"],
        ["repel", "Repel", "repel"],
        ["halo", "Orbital halo", "halo"],
        ["swirl", "Swirl", "swirl"],
      ])
    );

    const shiftSec = mk("div", "sec-block");
    shiftSec.append(
      mk("span", "sec-lbl", "Transition"),
      mkModeGrid("shiftGrp", [
        ["random", "Any", "random"],
        ["silk", "Silk", "silk"],
        ["cascade", "Cascade", "cascade"],
        ["gust", "Gust", "gust"],
        ["vortex", "Vortex", "vortex"],
        ["ripple", "Ripple", "ripple"],
        ["burst", "Burst", "burst"],
      ])
    );

    const entrySec = mk("div", "sec-block");
    entrySec.append(
      mk("span", "sec-lbl", "Entrance"),
      mkModeGrid("entryGrp", [
        ["random", "Any", "random"],
        ["drop", "Drop", "drop"],
        ["storm", "Storm", "storm"],
        ["vortex", "Vortex", "vortex"],
        ["scatter", "Scatter", "scatter"],
        ["fountain", "Fountain", "fountain"],
        ["weave", "Weave", "weave"],
      ])
    );

    const foot = mk("div", "panel-foot");
    const kHud = mk("span", "");
    kHud.id = "kHud";
    kHud.setAttribute("aria-live", "off");
    const fps = mk("span", "");
    fps.id = "fpsLine";
    foot.append(kHud, fps);

    const mobTabs = mk("div", "mob-tabs");
    mobTabs.id = "mobTabs";
    for (const [val, label] of [["plates", "Plates"], ["style", "Style"], ["motion", "Motion"]]) {
      const tb = mk("button", val === "plates" ? "mob-tab active" : "mob-tab", label);
      tb.type = "button";
      tb.dataset.tab = val;
      mobTabs.appendChild(tb);
    }

    pg.dataset.mobPane = "plates";
    upRow.dataset.mobPane = "plates";
    refine.dataset.mobPane = "style";
    ptrSec.dataset.mobPane = "motion";
    shiftSec.dataset.mobPane = "motion";
    entrySec.dataset.mobPane = "motion";

    panel.dataset.mobTab = "plates";
    panel.append(head, mobTabs, pg, upRow, refine, ptrSec, shiftSec, entrySec, foot);
    document.body.append(paperSt, st, trWrap, panel, dropHint);
  }

  const PARAMS = new URLSearchParams(location.search);
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PINNED_SEED = PARAMS.get("seed") ? (Number(PARAMS.get("seed")) >>> 0) : 0;

  // --- Load tone grids as scripts on demand ---
  const toneWaiters = new Map();
  const loadedScripts = new Set();

  function injectScript(src, onErr) {
    if (loadedScripts.has(src)) return;
    loadedScripts.add(src);
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onerror = () => {
      loadedScripts.delete(src);
      if (onErr) onErr();
    };
    document.head.appendChild(s);
  }

  function decodeBase64Bytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // Fast O(N) structural salience/density map (Sobel edge energy + local ink density) so detailed
  // subjects resist scroll erosion while sparse skies and margins weather organically.
  function buildDensityMap(plate) {
    const tb = plate.toneBytes;
    const w = plate.toneW;
    const h = plate.toneH;
    if (!tb || w < 4 || h < 4) {
      plate.densityBytes = null;
      return;
    }
    const n = w * h;
    const grad = new Float32Array(n);
    const horiz = new Float32Array(n);
    const blur = new Float32Array(n);

    // 1. Horizontal box blur (radius 4)
    const rad = 4;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let x = -rad; x <= rad; x++) acc += tb[row + Math.max(0, Math.min(w - 1, x))];
      const win = rad * 2 + 1;
      for (let x = 0; x < w; x++) {
        horiz[row + x] = acc / (win * 255);
        const rem = Math.max(0, x - rad);
        const add = Math.min(w - 1, x + rad + 1);
        acc += tb[row + add] - tb[row + rem];
      }
    }
    // 2. Vertical box blur (radius 4)
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -rad; y <= rad; y++) acc += horiz[Math.max(0, Math.min(h - 1, y)) * w + x];
      const win = rad * 2 + 1;
      for (let y = 0; y < h; y++) {
        blur[y * w + x] = acc / win;
        const rem = Math.max(0, y - rad);
        const add = Math.min(h - 1, y + rad + 1);
        acc += horiz[add * w + x] - horiz[rem * w + x];
      }
    }
    // 3. Sobel edge magnitude smoothed locally so linework regions form coherent salience islands
    let maxG = 0.001;
    for (let y = 1; y < h - 1; y++) {
      const rm = (y - 1) * w, r0 = y * w, rp = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        const gx = -tb[rm + x - 1] + tb[rm + x + 1] - 2 * tb[r0 + x - 1] + 2 * tb[r0 + x + 1] - tb[rp + x - 1] + tb[rp + x + 1];
        const gy = -tb[rm + x - 1] - 2 * tb[rm + x] - tb[rm + x + 1] + tb[rp + x - 1] + 2 * tb[rp + x] + tb[rp + x + 1];
        const m = Math.hypot(gx, gy) / 1020;
        grad[r0 + x] = m;
        if (m > maxG) maxG = m;
      }
    }
    // 4. Fast separable smooth edge energy (radius 2) & fuse with local ink density
    const gHoriz = new Float32Array(n);
    const gSmooth = new Float32Array(n);
    const invMaxG = 1 / Math.max(0.15, maxG * 0.75);
    const gRad = 2;
    const gWin = gRad * 2 + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let x = -gRad; x <= gRad; x++) acc += grad[row + Math.max(0, Math.min(w - 1, x))];
      for (let x = 0; x < w; x++) {
        gHoriz[row + x] = acc / gWin;
        acc += grad[row + Math.min(w - 1, x + gRad + 1)] - grad[row + Math.max(0, x - gRad)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -gRad; y <= gRad; y++) acc += gHoriz[Math.max(0, Math.min(h - 1, y)) * w + x];
      for (let y = 0; y < h; y++) {
        gSmooth[y * w + x] = Math.min(1, (acc / gWin) * invMaxG);
        acc += gHoriz[Math.min(h - 1, y + gRad + 1) * w + x] - gHoriz[Math.max(0, y - gRad) * w + x];
      }
    }
    const dens = new Uint8Array(n);
    const blurU8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const v = Math.min(1, 0.56 * gSmooth[i] + 0.44 * blur[i]);
      dens[i] = Math.round(v * 255);
      blurU8[i] = Math.round(Math.min(1, blur[i]) * 255);
    }
    plate.densityBytes = dens;
    plate.blurBytes = blurU8;
  }

  window.__HV_TONE = (id, payload) => {
    const p = PLATES.find((x) => x.raw.id === id);
    if (!p) return;
    p.toneW = payload.w;
    p.toneH = payload.h;
    p.toneBytes = decodeBase64Bytes(payload.b64);
    buildDensityMap(p);
    p.dotsCache = null;
    const list = toneWaiters.get(id);
    if (list) {
      toneWaiters.delete(id);
      list.forEach((fn) => fn(p));
    }
  };

  function ensureSrc(plate) {
    if (plate.srcImg && plate.srcImg.complete && plate.srcImg.naturalWidth) return Promise.resolve(plate);
    if (plate.srcPromise) return plate.srcPromise;
    plate.srcPromise = new Promise((resolve) => {
      const im = new Image();
      if (plate.raw.src && plate.raw.src[0] !== "/") im.crossOrigin = "anonymous";
      im.decoding = "async";
      im.onload = () => resolve(plate);
      im.onerror = () => resolve(plate);
      im.src = plate.raw.src;
      plate.srcImg = im;
    });
    return plate.srcPromise;
  }

  function extractToneFromImage(plate) {
    const im = plate.srcImg;
    if (!im || !im.naturalWidth) return;
    toneFromDrawable(plate, im, im.naturalWidth, im.naturalHeight);
  }

  // Small darkness grid (longest side 260, like the museum tone files), levels stretched 2-98%.
  function toneFromDrawable(plate, im, sw, sh) {
    const k = 260 / Math.max(sw, sh);
    const gw = Math.max(2, Math.round(sw * k));
    const gh = Math.max(2, Math.round(sh * k));
    const tc = document.createElement("canvas");
    tc.width = gw;
    tc.height = gh;
    const tx = tc.getContext("2d", { willReadFrequently: true });
    tx.drawImage(im, 0, 0, gw, gh);
    const px = tx.getImageData(0, 0, gw, gh).data;
    const lums = new Float32Array(gw * gh);
    const hist = new Uint32Array(256);
    for (let i = 0; i < gw * gh; i++) {
      const l = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2];
      lums[i] = l;
      hist[Math.min(255, l | 0)]++;
    }
    let acc = 0, p2 = 0, p98 = 255;
    for (let b = 0; b < 256; b++) {
      acc += hist[b];
      if (acc < gw * gh * 0.02) p2 = b;
      if (acc < gw * gh * 0.98) p98 = b;
    }
    const span = Math.max(12, p98 - p2);
    const dark = new Uint8Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) {
      dark[i] = Math.max(0, Math.min(255, Math.round((1 - Math.max(0, Math.min(1, (lums[i] - p2) / span))) * 255)));
    }
    plate.toneW = gw;
    plate.toneH = gh;
    plate.toneBytes = dark;
    buildDensityMap(plate);
    plate.dotsCache = null;
  }

  function ensureTone(plate) {
    if (plate.toneBytes) return Promise.resolve(plate);
    if (!plate.raw.tone) {
      if (!plate.raw.src) return Promise.resolve(plate);
      return ensureSrc(plate).then(() => {
        try { extractToneFromImage(plate); } catch (_) {}
        return plate;
      });
    }
    return new Promise((resolve) => {
      const id = plate.raw.id;
      if (!toneWaiters.has(id)) toneWaiters.set(id, []);
      toneWaiters.get(id).push(resolve);
      injectScript(plate.raw.tone, () => {
        const list = toneWaiters.get(id);
        toneWaiters.delete(id);
        const done = () => { if (list) list.forEach((fn) => fn(plate)); };
        if (plate.raw.src) {
          ensureSrc(plate).then(() => {
            try { extractToneFromImage(plate); } catch (_) {}
            done();
          });
        } else {
          done();
        }
      });
    });
  }

  // --- DOM ---
  const paperCanvas = document.getElementById("paperStage") || document.createElement("canvas");
  const paperCtx = paperCanvas.getContext("2d", { alpha: false });
  let canvas = document.getElementById("stage");
  const kHud = document.getElementById("kHud");
  const plateGrp = document.getElementById("plateGrp");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const plateCountEl = document.getElementById("plateCount");
  const autoBtn = document.getElementById("autoBtn");
  const replayBtn = document.getElementById("replayBtn");
  const pitchGrp = document.getElementById("pitchGrp");
  const edgeGrp = document.getElementById("edgeGrp");
  const entryGrp = document.getElementById("entryGrp");
  const shiftGrp = document.getElementById("shiftGrp");
  const ptrGrp = document.getElementById("ptrGrp");
  const uploadBtn = document.getElementById("uploadBtn");
  const uploadInput = document.getElementById("uploadInput");
  const surfaceGrp = document.getElementById("surfaceGrp");
  const fpsLine = document.getElementById("fpsLine");
  const infoBtn = document.getElementById("infoBtn");
  const kToggleBtn = document.getElementById("kToggleBtn");
  const creditEl = document.getElementById("credit");

  // --- WebGL2 transform-feedback particle simulation ---
  const createGpuSim = (c) => {
    const gl = c.getContext("webgl2", {
      alpha: true, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: true, preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    if (!gl || typeof gl.createTransformFeedback !== "function") return null;
    c.dataset.gl = "1"; // this canvas is now bound to WebGL2 and can no longer give a 2D context

    let isSoftGpu = false;
    try {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : String(gl.getParameter(gl.RENDERER) || "");
      isSoftGpu = /swiftshader|llvmpipe|basic render|microsoft basic|software|subzero/i.test(rStr);
    } catch (_) {}

    const TF_VS = `#version 300 es
      precision highp float;
      in vec4 a_ab;      // ax, ay, bx, by
      in vec4 a_c12;     // c1x, c1y, c2x, c2y
      in vec4 a_rt;      // ar, at, br, bt
      in vec4 a_meta;    // delay, phase, kSp, dmp
      in vec4 a_posVel;  // settled/drift: (ox, oy, vx, vy) | entry: (px, py, vx, vy)
      in vec4 a_aux;     // (prog, rel, stage, 0)

      uniform int u_mode;       // 0=settled, 1=entry, 2=drift
      uniform int u_entryKind;  // 0=drop, 1=fountain, 2=storm, 3=other
      uniform float u_dt;
      uniform float u_clk;
      uniform float u_dpr;
      uniform float u_elapsed;
      uniform float u_animT;
      uniform float u_dur;
      uniform float u_shrinkEnd;
      uniform float u_bloomStart;
      uniform float u_floorY;
      uniform vec4 u_cursor;    // mx, my, mvx, mvy
      uniform vec4 u_mag;       // charge, holdBoost, canPull, 0
      uniform vec4 u_fld;       // pointer field: kind (0 magnet, 1 repel, 2 orbital halo, 3 swirl), strength, hold, 0

      out vec4 v_posVel;
      out vec4 v_aux;

      float h1(float x) { return fract(sin(x * 12.9898 + 78.233) * 43758.5453); }

      // Repel / orbital halo / swirl, as in the post's pointer sandbox: one field around the
      // pointer on top of a damped spring home. Returns an acceleration (px/s^2).
      vec2 pointerField(vec2 p, vec2 cur, float ph, float hr) {
        float kind = u_fld.x;
        float str = u_fld.y;
        if (kind < 0.5 || str < 0.004) return vec2(0.0);
        float hold = u_fld.z;
        float R = 135.0 * (1.0 + 0.35 * hold) * u_dpr;
        vec2 d = p - cur;
        float dist = length(d);
        if (dist >= R) return vec2(0.0);
        float f = 1.0 - dist / R;
        float f2 = f * f * (3.0 - 2.0 * f) * str * (1.0 + 0.6 * hold);
        if (kind > 1.5 && kind < 2.5) {
          // each dot is pulled toward its own point on a small ring that circles the pointer
          float orb = ph + u_clk * (ph > 3.14159265 ? 1.1 : -1.1);
          float ring = (22.0 + 34.0 * hr) * u_dpr;
          vec2 goal = cur + vec2(cos(orb), sin(orb)) * ring;
          return (goal - p) * 42.0 * f2;
        }
        if (dist < 1.0) return vec2(0.0);
        vec2 n = d / dist;
        if (kind < 1.5) return n * (850.0 * u_dpr * f2);
        return vec2(-n.y, n.x) * (720.0 * u_dpr * f2);
      }

      void main() {
        float dt = u_dt;
        float dpr = u_dpr;
        float ph = a_meta.y;
        float kSp = a_meta.z;
        float dmp = a_meta.w;

        // Per-particle random traits, derived from the phase so they need no extra buffer
        float r2 = h1(ph * 1.37 + 0.13);
        float r3 = h1(ph * 2.19 + 0.41);
        float r4 = h1(ph * 3.07 + 0.73);
        float r5 = h1(ph * 4.13 + 0.91);
        float lin = 0.04 + r2 * (0.85 + 0.15 * r2) * 0.42;
        float sus = 0.18 + r3 * (0.80 + 0.20 * r3) * 0.82;
        float rm  = 0.54 + r4 * 0.94;
        float hr  = 0.24 + sqrt(r5) * 0.76;
        float spinDir = ph > 3.14159265 ? 1.0 : -1.0;

        float charge = u_mag.x;
        float hold = u_mag.y;
        bool canPull = u_mag.z > 0.5 && charge > 0.008;
        vec2 cur = u_cursor.xy;
        vec2 cvel = u_cursor.zw;

        vec2 pv = a_posVel.xy;
        vec2 vel = a_posVel.zw;
        float prog = a_aux.x;
        float reli = a_aux.y;
        float stg = a_aux.z;

        if (u_mode == 1) {
          // --- ENTRY MODE (6 physical entrances on GPU) ---
          float localT = u_elapsed - a_meta.x;
          if (localT > 0.0) {
            vec2 home = a_ab.zw;
            if (u_entryKind == 0 && stg < 0.5) {
              vel.y += 2500.0 * dpr * dt;
              vel.x += sin(ph + u_clk * 5.2) * 55.0 * dpr * dt;
              float overY = min(u_floorY, home.y + (36.0 + (ph / 6.2831853) * 86.0) * dpr);
              if (pv.y + vel.y * dt >= overY || localT > 0.85) { stg = 1.0; vel.y *= -0.34; }
            } else if (u_entryKind == 1 && stg < 0.5) {
              vel.y += 2200.0 * dpr * dt;
              if (vel.y >= 0.0 || pv.y + vel.y * dt <= home.y - 34.0 * dpr || localT > 0.72) { stg = 1.0; vel.y *= 0.25; }
            } else {
              vel += (home - pv) * kSp * dt;
              if (u_entryKind == 2 && localT < 0.72) {
                float gust = (1.0 - localT / 0.72) * 190.0 * dpr;
                float ang = ph + u_clk * 3.1;
                vel += vec2(cos(ang), sin(ang)) * gust * dt;
              }
              float xd = dmp * dt;
              vel *= 1.0 / (1.0 + xd + 0.5 * xd * xd);
            }
            if (canPull) {
              float baseR = (64.0 + 68.0 * charge) * (1.0 + 0.55 * hold) * dpr;
              float effR = baseR * rm;
              vec2 dcur = cur - pv;
              float d2 = dot(dcur, dcur);
              if (d2 < effR * effR) {
                float dist = max(1.0, sqrt(d2));
                float fall = 1.0 - dist / effR;
                float f2 = fall * fall * (3.0 - 2.0 * fall) * sus;
                float orbAng = ph + u_clk * (spinDir * (0.65 + 0.55 * hold));
                float haloR = (34.0 + 46.0 * hold) * dpr;
                vec2 goal = cur + vec2(cos(orbAng), sin(orbAng)) * (haloR * hr);
                vec2 g = goal - pv;
                float gd = max(1.0, length(g));
                float att = min(1.0, gd / (28.0 * dpr));
                float pullBase = (78.0 + 155.0 * charge + 125.0 * hold) * dpr * charge;
                float dragGain = (0.28 + 0.18 * hold) * charge;
                vel += ((g / gd) * pullBase * f2 * att + cvel * dragGain * f2) * (dt * 6.8);
                vel *= 1.0 / (1.0 + (6.2 * f2) * dt);
                if (stg < 0.5 && f2 > 0.25) stg = 1.0;
              }
            }
            if (u_fld.x > 0.5) vel += pointerField(pv, cur, ph, hr) * dt;
            pv += vel * dt;
          }
          v_posVel = vec4(pv, vel);
          v_aux = vec4(prog, reli, stg, 0.0);
          return;
        }

        // --- SETTLED (0) OR DRIFT (2) MODE ---
        vec2 basePos = a_ab.zw;
        if (u_mode == 2) {
          float pSpan = max(0.1, u_bloomStart - u_shrinkEnd);
          float rawU = (prog - a_meta.x) / 0.64;
          float uC = clamp((rawU - u_shrinkEnd) / pSpan, 0.0, 1.0);
          float s = uC * uC * (3.0 - 2.0 * uC);
          float omt = 1.0 - s;
          float omt2 = omt * omt, s2 = s * s;
          basePos = (omt2 * omt) * a_ab.xy + (3.0 * omt2 * s) * a_c12.xy + (3.0 * omt * s2) * a_c12.zw + (s2 * s) * a_ab.zw;
        }

        vec2 p = basePos + pv;
        bool captured = false;
        float capF2 = 0.0;
        if (canPull) {
          float baseR = ((u_mode == 2 ? 66.0 : 62.0) + (u_mode == 2 ? 72.0 : 70.0) * charge) * (1.0 + 0.55 * hold) * dpr;
          float effR = baseR * rm;
          vec2 dcur = cur - p;
          float d2 = dot(dcur, dcur);
          if (d2 < effR * effR) {
            captured = true;
            float dist = max(1.0, sqrt(d2));
            float fall = 1.0 - dist / effR;
            float f2 = fall * fall * (3.0 - 2.0 * fall) * sus;
            capF2 = f2;
            float orbAng = ph + u_clk * (spinDir * (0.65 + 0.55 * hold));
            float haloR = (34.0 + 46.0 * hold) * dpr;
            vec2 goal = cur + vec2(cos(orbAng), sin(orbAng)) * (haloR * hr);
            vec2 g = goal - p;
            float gd = max(1.0, length(g));
            float att = min(1.0, gd / (28.0 * dpr));
            float pullBase = (86.0 + 175.0 * charge + 135.0 * hold) * dpr * charge;
            float dragGain = (0.30 + 0.20 * hold) * charge;
            vel += ((g / gd) * pullBase * f2 * att + cvel * dragGain * f2) * (dt * 7.6);
            reli = max(reli, lin * min(1.15, 0.30 + f2 * 0.95 + hold * 0.35));
          }
        }

        if (u_mode == 2) {
          float baseStep = dt / max(0.2, u_dur);
          if (captured) {
            prog = min(1.0, prog + baseStep * max(0.18, 1.0 - 0.78 * capF2 * charge));
          } else {
            float behind = max(0.0, u_animT - prog);
            prog = min(1.0, prog + baseStep + min(behind, baseStep * 0.45));
          }
        }

        float disp = length(pv);
        float kEff = kSp;
        float cDamp = dmp + (captured ? 5.4 * capF2 : 0.0);
        bool fieldKind = u_fld.x > 0.5;
        if (fieldKind) {
          // stiffer spring, at least critically damped: no overshoot on the way home
          vel += pointerField(p, cur, ph, hr) * dt;
          kEff = 14.0 + 0.6 * kSp;
          cDamp = max(9.0, 2.0 * sqrt(kEff));
          reli = 0.0;
        } else if (!captured && disp > 0.4 * dpr) {
          if (reli > 0.0) {
            reli = max(0.0, reli - dt);
            float holdFrac = reli / max(0.05, lin);
            kEff *= 0.12 + 0.88 * (1.0 - min(1.0, holdFrac));
          }
          float eddyEnv = min(1.0, disp / (28.0 * dpr)) * (0.38 + 0.62 * min(1.0, reli / 0.20 + 0.28));
          float swirlAng = ph + u_clk * 2.1 + (pv.x * 0.014 - pv.y * 0.014) / dpr;
          float turb = eddyEnv * 110.0 * dpr;
          float curlSpin = (spinDir * 1.45) * eddyEnv;
          vel += vec2(cos(swirlAng) * turb - pv.y * curlSpin, sin(swirlAng) * turb + pv.x * curlSpin) * dt;
        } else if (!captured) {
          reli = 0.0;
        }

        float xd = cDamp * dt;
        float damp = 1.0 / (1.0 + xd + 0.5 * xd * xd);
        vel = (vel - pv * kEff * dt) * damp;
        pv += vel * dt;

        float maxOff = (fieldKind ? 300.0 : 115.0 + 65.0 * hold) * dpr;
        float absD = abs(pv.x) + abs(pv.y);
        if (absD > maxOff) { pv *= maxOff / absD; vel *= 0.5; }
        if (absD < 0.05 && (abs(vel.x) + abs(vel.y)) < 0.25) { pv = vec2(0.0); vel = vec2(0.0); reli = 0.0; }

        v_posVel = vec4(pv, vel);
        v_aux = vec4(prog, reli, stg, 0.0);
      }`;

    const TF_FS = `#version 300 es
      precision highp float;
      out vec4 oc;
      void main() { oc = vec4(0.0); }`;

    const DRAW_VS = `#version 300 es
      precision highp float;
      in vec4 a_ab;
      in vec4 a_c12;
      in vec4 a_rt;
      in vec4 a_meta;
      in vec4 a_posVel;
      in vec4 a_aux;

      uniform int u_mode;
      uniform vec2 u_res;
      uniform float u_aa;
      uniform float u_dpr;
      uniform float u_elapsed;
      uniform float u_shrinkEnd;
      uniform float u_bloomStart;

      out vec2 v_ra;
      out float v_t;
      out float v_pad;

      float ease3(float x) {
        float t = clamp(x, 0.0, 1.0);
        return t * t * (3.0 - 2.0 * t);
      }

      void main() {
        vec2 pos;
        float rad;
        float alpha = 0.96;
        float tone;

        if (u_mode == 1) {
          float local = u_elapsed - a_meta.x;
          if (local <= 0.0) {
            gl_Position = vec4(-9.0, -9.0, 0.0, 1.0);
            gl_PointSize = 0.0;
            v_ra = vec2(0.0); v_t = 0.0; v_pad = 0.0;
            return;
          }
          float fade = min(1.0, local * 4.5);
          pos = a_posVel.xy;
          rad = a_rt.z * (0.65 + 0.35 * fade);
          alpha = 0.96 * fade;
          tone = a_rt.w;
        } else if (u_mode == 2) {
          float u = clamp((a_aux.x - a_meta.x) / 0.64, 0.0, 1.0);
          float p0 = u_shrinkEnd;
          float p1 = u_bloomStart;
          float pSpan = max(0.1, p1 - p0);
          float bSpan = max(0.05, 1.0 - p1);
          float moveU = clamp((u - p0) / pSpan, 0.0, 1.0);
          float s = moveU * moveU * (3.0 - 2.0 * moveU);
          float omt = 1.0 - s;
          float omt2 = omt * omt, s2 = s * s;
          pos = (omt2 * omt) * a_ab.xy + (3.0 * omt2 * s) * a_c12.xy + (3.0 * omt * s2) * a_c12.zw + (s2 * s) * a_ab.zw + a_posVel.xy;
          float ar = a_rt.x, br = a_rt.z;
          float rMid = max(0.55 * u_dpr, min(ar > 0.0 ? ar : br, 0.95 * u_dpr));
          if (u < p0) {
            float p = p0 > 0.0 ? ease3(u / p0) : 1.0;
            rad = ar > 0.0 ? mix(ar, rMid, p) : 0.0;
          } else if (u < p1) {
            float m = (u - p0) / pSpan;
            rad = (ar > 0.0 ? rMid : rMid * m) * (1.0 - m) + (br > 0.0 ? rMid : rMid * (1.0 - m)) * m;
          } else {
            float p = ease3((u - p1) / bSpan);
            rad = br > 0.0 ? mix(rMid, br, p) : rMid * (1.0 - p);
          }
          tone = mix(a_rt.y, a_rt.w, s);
        } else {
          pos = a_ab.zw + a_posVel.xy;
          rad = a_rt.z;
          tone = a_rt.w;
        }

        float pad = rad + u_aa;
        if (rad <= 0.26 * u_dpr || alpha <= 0.005) {
          gl_Position = vec4(-9.0, -9.0, 0.0, 1.0);
          gl_PointSize = 0.0;
        } else {
          vec2 ndc = vec2(pos.x / u_res.x * 2.0 - 1.0, 1.0 - pos.y / u_res.y * 2.0);
          gl_Position = vec4(ndc, 0.0, 1.0);
          gl_PointSize = max(1.0, pad * 2.0);
        }
        v_ra = vec2(rad, alpha);
        v_t = tone;
        v_pad = pad;
      }`;

    const DRAW_FS = `#version 300 es
      precision highp float;
      in vec2 v_ra;
      in float v_t;
      in float v_pad;
      uniform vec3 u_ink;
      uniform vec3 u_paper;
      uniform float u_aa;
      out vec4 oc;
      void main() {
        vec2 uv = (gl_PointCoord - 0.5) * (v_pad * 2.0);
        float cov = smoothstep(u_aa, -u_aa, length(uv) - v_ra.x) * v_ra.y;
        if (cov <= 0.004) discard;
        vec3 col = mix(u_paper, u_ink, clamp(v_t, 0.0, 1.0));
        oc = vec4(col * cov, cov);
      }`;

    const comp = (t, src) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(s));
      return s;
    };

    try {
      const tfProg = gl.createProgram();
      gl.attachShader(tfProg, comp(gl.VERTEX_SHADER, TF_VS));
      gl.attachShader(tfProg, comp(gl.FRAGMENT_SHADER, TF_FS));
      gl.transformFeedbackVaryings(tfProg, ["v_posVel", "v_aux"], gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(tfProg);
      if (!gl.getProgramParameter(tfProg, gl.LINK_STATUS)) throw new Error("tf link: " + gl.getProgramInfoLog(tfProg));

      const drawProg = gl.createProgram();
      gl.attachShader(drawProg, comp(gl.VERTEX_SHADER, DRAW_VS));
      gl.attachShader(drawProg, comp(gl.FRAGMENT_SHADER, DRAW_FS));
      gl.linkProgram(drawProg);
      if (!gl.getProgramParameter(drawProg, gl.LINK_STATUS)) throw new Error("draw link: " + gl.getProgramInfoLog(drawProg));

      const staticBuf = gl.createBuffer();
      const stateBuf = [gl.createBuffer(), gl.createBuffer()];
      const tfObj = gl.createTransformFeedback();

      const bindLayout = (prog, stBuf) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, staticBuf);
        const bindAttr = (name, size, stride, off) => {
          const loc = gl.getAttribLocation(prog, name);
          if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); }
        };
        bindAttr("a_ab", 4, 64, 0);
        bindAttr("a_c12", 4, 64, 16);
        bindAttr("a_rt", 4, 64, 32);
        bindAttr("a_meta", 4, 64, 48);
        gl.bindBuffer(gl.ARRAY_BUFFER, stBuf);
        bindAttr("a_posVel", 4, 32, 0);
        bindAttr("a_aux", 4, 32, 16);
        gl.bindVertexArray(null);
        return vao;
      };

      const tfVao = [bindLayout(tfProg, stateBuf[0]), bindLayout(tfProg, stateBuf[1])];
      const drawVao = [bindLayout(drawProg, stateBuf[0]), bindLayout(drawProg, stateBuf[1])];

      const U = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
      const tfU = U(tfProg, ["u_mode", "u_entryKind", "u_dt", "u_clk", "u_dpr", "u_elapsed", "u_animT", "u_dur", "u_shrinkEnd", "u_bloomStart", "u_floorY", "u_cursor", "u_mag", "u_fld"]);
      const drU = U(drawProg, ["u_mode", "u_res", "u_aa", "u_dpr", "u_elapsed", "u_shrinkEnd", "u_bloomStart", "u_ink", "u_paper"]);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      let count = 0;
      let cur = 0;
      let staticStaging = new Float32Array(0);
      let stateStaging = new Float32Array(0);

      const uploadBuffers = (n) => {
        count = n;
        cur = 0;
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, staticBuf);
        gl.bufferData(gl.ARRAY_BUFFER, staticStaging.subarray(0, n * 16), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBuf[0]);
        gl.bufferData(gl.ARRAY_BUFFER, stateStaging.subarray(0, n * 8), gl.DYNAMIC_COPY);
        gl.bindBuffer(gl.ARRAY_BUFFER, stateBuf[1]);
        gl.bufferData(gl.ARRAY_BUFFER, n * 32, gl.DYNAMIC_COPY);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
      };

      const ensureCap = (n) => {
        if (staticStaging.length < n * 16) staticStaging = new Float32Array(n * 16);
        if (stateStaging.length < n * 8) stateStaging = new Float32Array(n * 8);
      };

      return {
        isSoftGpu,
        getCount() { return count; },
        uploadSettled(d) {
          const n = d.count;
          if (!n) { count = 0; return; }
          ensureCap(n);
          const sp = getStochasticProps(n);
          for (let i = 0; i < n; i++) {
            const o = i * 16;
            staticStaging[o] = d.x[i]; staticStaging[o + 1] = d.y[i];
            staticStaging[o + 2] = d.x[i]; staticStaging[o + 3] = d.y[i];
            staticStaging[o + 4] = 0; staticStaging[o + 5] = 0; staticStaging[o + 6] = 0; staticStaging[o + 7] = 0;
            staticStaging[o + 8] = d.r[i]; staticStaging[o + 9] = d.tone[i];
            staticStaging[o + 10] = d.r[i]; staticStaging[o + 11] = d.tone[i];
            staticStaging[o + 12] = 0; staticStaging[o + 13] = sp.ph[i];
            staticStaging[o + 14] = sp.kSp[i]; staticStaging[o + 15] = sp.dmp[i];
          }
          stateStaging.fill(0, 0, n * 8);
          uploadBuffers(n);
        },
        uploadEntry(es) {
          const n = es.n;
          if (!n) { count = 0; return; }
          ensureCap(n);
          for (let i = 0; i < n; i++) {
            const o = i * 16;
            staticStaging[o] = es.px[i]; staticStaging[o + 1] = es.py[i];
            staticStaging[o + 2] = es.hx[i]; staticStaging[o + 3] = es.hy[i];
            staticStaging[o + 4] = 0; staticStaging[o + 5] = 0; staticStaging[o + 6] = 0; staticStaging[o + 7] = 0;
            staticStaging[o + 8] = es.r[i]; staticStaging[o + 9] = es.tone[i];
            staticStaging[o + 10] = es.r[i]; staticStaging[o + 11] = es.tone[i];
            staticStaging[o + 12] = es.delay[i]; staticStaging[o + 13] = es.ph[i];
            staticStaging[o + 14] = es.kSp[i]; staticStaging[o + 15] = es.dmp[i];
            const s = i * 8;
            stateStaging[s] = es.px[i]; stateStaging[s + 1] = es.py[i];
            stateStaging[s + 2] = es.vx[i]; stateStaging[s + 3] = es.vy[i];
            stateStaging[s + 4] = 0; stateStaging[s + 5] = 0; stateStaging[s + 6] = es.stage[i]; stateStaging[s + 7] = 0;
          }
          uploadBuffers(n);
        },
        uploadDrift(dp) {
          const n = dp.n;
          if (!n) { count = 0; return; }
          ensureCap(n);
          const sp = getStochasticProps(n);
          for (let i = 0; i < n; i++) {
            const o = i * 16;
            staticStaging[o] = dp.ax[i]; staticStaging[o + 1] = dp.ay[i];
            staticStaging[o + 2] = dp.bx[i]; staticStaging[o + 3] = dp.by[i];
            staticStaging[o + 4] = dp.c1x[i]; staticStaging[o + 5] = dp.c1y[i];
            staticStaging[o + 6] = dp.c2x[i]; staticStaging[o + 7] = dp.c2y[i];
            staticStaging[o + 8] = dp.ar[i]; staticStaging[o + 9] = dp.at[i];
            staticStaging[o + 10] = dp.br[i]; staticStaging[o + 11] = dp.bt[i];
            staticStaging[o + 12] = dp.delay[i]; staticStaging[o + 13] = sp.ph[i];
            staticStaging[o + 14] = sp.kSp[i]; staticStaging[o + 15] = sp.dmp[i];
            const s = i * 8;
            stateStaging[s] = 0; stateStaging[s + 1] = 0;
            stateStaging[s + 2] = dp.initVx ? dp.initVx[i] : 0;
            stateStaging[s + 3] = dp.initVy ? dp.initVy[i] : 0;
            stateStaging[s + 4] = 0; stateStaging[s + 5] = 0; stateStaging[s + 6] = 0; stateStaging[s + 7] = 0;
          }
          uploadBuffers(n);
        },
        // Read the particles exactly as they are drawn right now (the real state lives in
        // GPU memory, so CPU copies of the entry/drift arrays are stale). Used to start the
        // next transition from what is on screen instead of from a remembered frame.
        readLive(kind, dp, dprV, elapsedV) {
          if (count <= 0 || gl.isContextLost()) return null;
          const n = count, st = new Float32Array(n * 8), S = staticStaging;
          gl.bindBuffer(gl.ARRAY_BUFFER, stateBuf[cur]);
          gl.getBufferSubData(gl.ARRAY_BUFFER, 0, st);
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          const x = new Float32Array(n), y = new Float32Array(n), r = new Float32Array(n), tone = new Float32Array(n);
          const vx = new Float32Array(n), vy = new Float32Array(n);
          const minR = 0.26 * dprV;
          let c = 0;
          for (let i = 0; i < n; i++) {
            const o = i * 16, q = i * 8;
            let px, py, rad, tn;
            if (kind === "entry") {
              const local = elapsedV - S[o + 12];
              if (local <= 0) continue;
              px = st[q]; py = st[q + 1];
              rad = S[o + 10] * (0.65 + 0.35 * Math.min(1, local * 4.5)); tn = S[o + 11];
            } else if (kind === "drift") {
              const p0 = dp.shrinkEnd, p1 = dp.bloomStart, pSpan = Math.max(0.1, p1 - p0), bSpan = Math.max(0.05, 1 - p1);
              const u = Math.max(0, Math.min(1, (st[q + 4] - S[o + 12]) / 0.64));
              const mu = Math.max(0, Math.min(1, (u - p0) / pSpan));
              const sm = mu * mu * (3 - 2 * mu), om = 1 - sm, o2 = om * om, s2 = sm * sm;
              const b0 = o2 * om, b1 = 3 * o2 * sm, b2 = 3 * om * s2, b3 = s2 * sm;
              px = b0 * S[o] + b1 * S[o + 4] + b2 * S[o + 6] + b3 * S[o + 2] + st[q];
              py = b0 * S[o + 1] + b1 * S[o + 5] + b2 * S[o + 7] + b3 * S[o + 3] + st[q + 1];
              const ar = S[o + 8], br = S[o + 10];
              const rMid = Math.max(0.55 * dprV, Math.min(ar > 0 ? ar : br, 0.95 * dprV));
              const e3 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
              if (u < p0) rad = ar > 0 ? ar + (rMid - ar) * (p0 > 0 ? e3(u / p0) : 1) : 0;
              else if (u < p1) { const m = (u - p0) / pSpan; rad = (ar > 0 ? rMid : rMid * m) * (1 - m) + (br > 0 ? rMid : rMid * (1 - m)) * m; }
              else { const pp = e3((u - p1) / bSpan); rad = br > 0 ? rMid + (br - rMid) * pp : rMid * (1 - pp); }
              tn = S[o + 9] + (S[o + 11] - S[o + 9]) * sm;
            } else {
              px = S[o + 2] + st[q]; py = S[o + 3] + st[q + 1]; rad = S[o + 10]; tn = S[o + 11];
            }
            if (rad <= minR) continue;
            x[c] = px; y[c] = py; r[c] = rad; tone[c] = tn; vx[c] = st[q + 2]; vy[c] = st[q + 3]; c++;
          }
          return { count: c, x: x.subarray(0, c), y: y.subarray(0, c), r: r.subarray(0, c), tone: tone.subarray(0, c), vx: vx.subarray(0, c), vy: vy.subarray(0, c) };
        },
        // End of an entrance/transition: keep every particle exactly where it is and let the
        // settled spring bring it home. Re-uploading the settled set would teleport anything
        // the pointer had displaced, or that had not quite arrived. Returns null while a
        // particle is still too far from home for the settled spring to take over.
        handoffToSettled(kind, dp, dprV, maxOffPx) {
          if (count <= 0 || gl.isContextLost()) return null;
          const n = count, st = new Float32Array(n * 8), S = staticStaging;
          gl.bindBuffer(gl.ARRAY_BUFFER, stateBuf[cur]);
          gl.getBufferSubData(gl.ARRAY_BUFFER, 0, st);
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          const off = new Float32Array(n * 2);
          let maxOff = 0;
          for (let i = 0; i < n; i++) {
            const o = i * 16, q = i * 8;
            if (kind === "drift" && S[o + 10] <= 0) continue; // an invisible spare: nothing to carry over
            let dx, dy;
            if (kind === "entry") { dx = st[q] - S[o + 2]; dy = st[q + 1] - S[o + 3]; }
            else {
              const p0 = dp.shrinkEnd, p1 = dp.bloomStart, pSpan = Math.max(0.1, p1 - p0);
              const u = Math.max(0, Math.min(1, (st[q + 4] - S[o + 12]) / 0.64));
              const mu = Math.max(0, Math.min(1, (u - p0) / pSpan));
              const sm = mu * mu * (3 - 2 * mu), om = 1 - sm, o2 = om * om, s2 = sm * sm;
              const b0 = o2 * om, b1 = 3 * o2 * sm, b2 = 3 * om * s2, b3 = s2 * sm;
              dx = b0 * S[o] + b1 * S[o + 4] + b2 * S[o + 6] + b3 * S[o + 2] + st[q] - S[o + 2];
              dy = b0 * S[o + 1] + b1 * S[o + 5] + b2 * S[o + 7] + b3 * S[o + 3] + st[q + 1] - S[o + 3];
            }
            off[i * 2] = dx; off[i * 2 + 1] = dy;
            const m = Math.abs(dx) + Math.abs(dy);
            if (m > maxOff) maxOff = m;
          }
          if (maxOff > maxOffPx) return { ok: false, maxOff };
          ensureCap(n);
          const sp = getStochasticProps(n);
          for (let i = 0; i < n; i++) {
            const o = i * 16, q = i * 8;
            const hx = S[o + 2], hy = S[o + 3], rr = S[o + 10], tt = S[o + 11];
            S[o] = hx; S[o + 1] = hy; S[o + 2] = hx; S[o + 3] = hy;
            S[o + 4] = 0; S[o + 5] = 0; S[o + 6] = 0; S[o + 7] = 0;
            S[o + 8] = rr; S[o + 9] = tt; S[o + 12] = 0;
            S[o + 14] = sp.kSp[i]; S[o + 15] = sp.dmp[i];
            stateStaging[q] = off[i * 2]; stateStaging[q + 1] = off[i * 2 + 1];
            stateStaging[q + 2] = st[q + 2]; stateStaging[q + 3] = st[q + 3];
            stateStaging[q + 4] = 0; stateStaging[q + 5] = st[q + 5]; stateStaging[q + 6] = 0; stateStaging[q + 7] = 0;
          }
          uploadBuffers(n);
          return { ok: true, maxOff };
        },
        step(p) {
          if (gl.isContextLost() || count <= 0) return;
          const next = 1 - cur;
          gl.useProgram(tfProg);
          gl.uniform1i(tfU.u_mode, p.mode);
          gl.uniform1i(tfU.u_entryKind, p.entryKind);
          gl.uniform1f(tfU.u_dt, p.dt);
          gl.uniform1f(tfU.u_clk, p.clk);
          gl.uniform1f(tfU.u_dpr, p.dpr);
          gl.uniform1f(tfU.u_elapsed, p.elapsed);
          gl.uniform1f(tfU.u_animT, p.animT);
          gl.uniform1f(tfU.u_dur, p.dur);
          gl.uniform1f(tfU.u_shrinkEnd, p.shrinkEnd);
          gl.uniform1f(tfU.u_bloomStart, p.bloomStart);
          gl.uniform1f(tfU.u_floorY, p.floorY);
          gl.uniform4f(tfU.u_cursor, p.mx, p.my, p.mvx, p.mvy);
          gl.uniform4f(tfU.u_mag, p.charge, p.hold, p.canPull ? 1.0 : 0.0, 0.0);
          gl.uniform4f(tfU.u_fld, p.fieldKind || 0, p.fieldStr || 0, p.hold, 0.0);

          gl.bindVertexArray(tfVao[cur]);
          gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tfObj);
          gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, stateBuf[next]);
          gl.enable(gl.RASTERIZER_DISCARD);
          gl.beginTransformFeedback(gl.POINTS);
          gl.drawArrays(gl.POINTS, 0, count);
          gl.endTransformFeedback();
          gl.disable(gl.RASTERIZER_DISCARD);
          gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
          gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
          gl.bindVertexArray(null);
          cur = next;
        },
        draw(w, h, inkRgb, paperRgb, aa, p) {
          if (gl.isContextLost()) return;
          gl.viewport(0, 0, w, h);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          if (count <= 0) return;
          gl.useProgram(drawProg);
          gl.uniform1i(drU.u_mode, p.mode);
          gl.uniform2f(drU.u_res, w, h);
          gl.uniform1f(drU.u_aa, aa);
          gl.uniform1f(drU.u_dpr, p.dpr);
          gl.uniform1f(drU.u_elapsed, p.elapsed);
          gl.uniform1f(drU.u_shrinkEnd, p.shrinkEnd);
          gl.uniform1f(drU.u_bloomStart, p.bloomStart);
          gl.uniform3f(drU.u_ink, inkRgb[0] / 255, inkRgb[1] / 255, inkRgb[2] / 255);
          gl.uniform3f(drU.u_paper, paperRgb[0] / 255, paperRgb[1] / 255, paperRgb[2] / 255);
          gl.bindVertexArray(drawVao[cur]);
          gl.drawArrays(gl.POINTS, 0, count);
          gl.bindVertexArray(null);
        },
        clear(w, h) {
          if (gl.isContextLost()) return;
          gl.viewport(0, 0, w, h);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        },
      };
    } catch (err) {
      if (PARAMS.get("debug") === "1") console.warn("WebGL2 setup failed, using Canvas 2D:", err);
      return null;
    }
  };

  let gpuSim = createGpuSim(canvas);
  if (!gpuSim && canvas.dataset.gl) {
    // WebGL2 came up but the shaders did not: the 2D fallback needs a fresh canvas.
    const fresh = document.createElement("canvas");
    fresh.id = "stage";
    canvas.replaceWith(fresh);
    canvas = fresh;
  }
  let gpuMode = 0; // 0=settled, 1=entry, 2=drift
  let gpuUploadedKey = "";
  let gpuEntryKind = 3;
  let gpuElapsed = 0;
  let gpuShrinkEnd = 0.12;
  let gpuBloomStart = 0.86;
  let gpuDriftSettle = 0;
  let magCooldown = 0;
  const ctx = gpuSim ? null : canvas.getContext("2d", { alpha: true });
  let perfTier = (gpuSim && gpuSim.isSoftGpu) || !gpuSim ? 1 : 0;
  let slowWindows = 0;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); });
  canvas.addEventListener("webglcontextrestored", () => {
    gpuSim = createGpuSim(canvas);
    gpuUploadedKey = "";
    renderStage();
  });

  // --- State ---
  let surface = PARAMS.get("surface") === "dark" ? "dark" : "paper";
  let edgesMode = PARAMS.get("edges") === "full" ? "full" : "rough";
  // Only the dot sizes the panel offers; anything else (e.g. ?pitch=0.01) is ignored.
  const PITCHES = [2, 2.5, 3, 4];
  const hasExplicitPitch = PITCHES.includes(Number(PARAMS.get("pitch")));
  let pitchUserChosen = hasExplicitPitch;
  let dotPitchCss = hasExplicitPitch
    ? Number(PARAMS.get("pitch"))
    : (perfTier > 0 ? 4.0 : (window.innerWidth < 680 ? 2.5 : 3.0));
  let autoLoop = PARAMS.get("auto") === "1";
  const reqEntry = String(PARAMS.get("entry") || "").toLowerCase();
  let entryPref = ENTRY_MODES.includes(reqEntry) ? reqEntry : "random";
  const reqShift = String(PARAMS.get("shift") || "").toLowerCase();
  let shiftPref = SHIFT_MODES.includes(reqShift) ? reqShift : "random";
  const reqPointer = String(PARAMS.get("pointer") || "").toLowerCase();
  let pointerMode = POINTER_MODES.includes(reqPointer) ? reqPointer : "magnet";
  let fieldStr = 0; // 0..1 envelope of the repel / halo / swirl field
  let lastEntryUsed = "";
  let lastShiftUsed = "";
  let activeEffectLabel = "";

  let vw = 1, vh = 1, dpr = 1;
  let lastTs = 0;
  let physicsClock = 0;
  let holdTimer = 0;
  let loadSeq = 0;
  let fpsFrames = 0;
  let fpsLastMs = performance.now();

  // Telemetry state for K-mode top-left HUD
  let hudCount = 0;
  let hudAvgVel = 0;
  let hudLastMs = 0;
  let hudMoving = false;

  const PLATES = MANIFEST.map((raw) => ({
    raw,
    w: raw.w,
    h: raw.h,
    toneW: 0,
    toneH: 0,
    toneBytes: null,
    densityBytes: null,
    srcImg: null,
    srcPromise: null,
    erodeState: null,
    dotsCache: null,
    dotsKey: "",
  }));

  let activeIdx = 0;
  let stageMode = "idle"; // "idle" | "entry" | "drift"
  let animT = 1;
  let driftDur = 3.2;
  let driftPairs = null;
  let entrySim = null;

  // --- Unified Momentum + Click-Hold Magnetic State with Stochastic Curl-Eddy Release ---
  const cursor = {
    x: -9999, y: -9999, vx: 0, vy: 0, speed: 0,
    charge: 0, held: false, holdBoost: 0,
    active: false, overUI: false, lastMoveMs: 0,
  };
  let settledWake = null;
  let driftWake = null;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ease(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  }

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-6, e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function dotHash(ix, iy, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function vnoise2(x, y, seed = 17) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = dotHash(ix, iy, seed);
    const b = dotHash(ix + 1, iy, seed);
    const c = dotHash(ix, iy + 1, seed);
    const d = dotHash(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  const POW74_LUT = new Float32Array(256);
  const POW72_LUT = new Float32Array(256);
  const POW52_LUT = new Float32Array(256);
  const POW45_LUT = new Float32Array(256);
  const POW82_LUT = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    POW74_LUT[i] = Math.pow(x, 0.74);
    POW72_LUT[i] = Math.pow(x, 0.72);
    POW52_LUT[i] = Math.pow(x, 0.52);
    POW45_LUT[i] = Math.pow(x, 0.45);
    POW82_LUT[i] = Math.pow(x, 0.82);
  }

  function fbm2Warp(nx, ny, seed = 17) {
    return (
      0.66 * vnoise2(nx * 2.8, ny * 2.8, seed) +
      0.34 * vnoise2(nx * 6.1 + 4.1, ny * 6.1 + 2.7, seed + 13)
    );
  }

  function fbm2Tear(nx, ny, seed = 17) {
    return (
      0.54 * vnoise2(nx * 2.9, ny * 2.9, seed) +
      0.30 * vnoise2(nx * 6.4 + 4.1, ny * 6.4 + 2.7, seed + 13) +
      0.16 * vnoise2(nx * 13.8 + 9.2, ny * 13.8 + 5.8, seed + 29)
    );
  }

  function getInkRgb() { return surface === "dark" ? [216, 203, 176] : [34, 26, 20]; }
  function getBgRgb() { return surface === "dark" ? [15, 16, 18] : [245, 242, 234]; }

  // Return plate indices whose natural orientation matches the current viewport (landscape vs portrait).
  function getMatchedIndices() {
    const vAsp = vw / Math.max(1, vh);
    let matched;
    // a visitor's own photos stay in the rotation whatever their shape
    if (vAsp >= 1.05) matched = PLATES.map((p, i) => (p.raw.aspect >= 1.05 || p.raw.user ? i : -1)).filter((i) => i >= 0);
    else if (vAsp <= 0.95) matched = PLATES.map((p, i) => (p.raw.aspect <= 1.05 || p.raw.user ? i : -1)).filter((i) => i >= 0);
    else matched = PLATES.map((_, i) => i);
    return matched.length >= 2 ? matched : PLATES.map((_, i) => i);
  }

  // Generous screen-filling framing: fills ~86-96% of viewport while keeping subject intact and scroll edges visible
  function getPlateRect(plate) {
    const pw = plate.w;
    const ph = plate.h;
    const W = canvas.width;
    const H = canvas.height;
    const isPhone = vw < 680;
    const sb = plate.raw.subject || [0.06, 0.06, 0.94, 0.94];
    const subW = Math.max(0.35, sb[2] - sb[0]) * pw;
    const subH = Math.max(0.35, sb[3] - sb[1]) * ph;

    if (edgesMode === "full") {
      const coverScale = Math.max(W / pw, H / ph);
      const safeScale = Math.min((W * 0.96) / subW, (H * 0.96) / subH);
      const sc = Math.min(coverScale, safeScale);
      const drawW = pw * sc;
      const drawH = ph * sc;
      const subCx = ((sb[0] + sb[2]) * 0.5) * drawW;
      const subCy = ((sb[1] + sb[3]) * 0.5) * drawH;
      let ox = W * 0.5 - subCx;
      let oy = H * 0.5 - subCy;
      ox = drawW >= W ? Math.min(0, Math.max(W - drawW, ox)) : (W - drawW) * 0.5;
      oy = drawH >= H ? Math.min(0, Math.max(H - drawH, oy)) : (H - drawH) * 0.5;
      return { ox, oy, w: drawW, h: drawH, scale: sc };
    }

    // Allow extra cropping to accommodate the eroded edges.
    const containSc = Math.min(W / pw, H / ph);
    const coverSc = Math.max(W / pw, H / ph);
    const safeSubSc = Math.min((W * (isPhone ? 1.08 : 1.04)) / subW, (H * (isPhone ? 1.08 : 1.04)) / subH);
    const sameOrient = (vw >= vh) === (pw >= ph);
    const maxBoost = sameOrient ? (isPhone ? 1.68 : 1.56) : (isPhone ? 1.32 : 1.26);
    const sc = Math.min(coverSc * 1.03, Math.max(containSc * 1.08, Math.min(safeSubSc, containSc * maxBoost)));
    const drawW = pw * sc;
    const drawH = ph * sc;
    const subCx = ((sb[0] + sb[2]) * 0.5) * drawW;
    const subCy = ((sb[1] + sb[3]) * 0.5) * drawH;
    let ox = W * 0.5 - subCx;
    let oy = H * 0.5 - subCy;
    if (drawW > W) ox = Math.min(0, Math.max(W - drawW, ox));
    else ox = (W - drawW) * 0.5;
    if (drawH > H) oy = Math.min(0, Math.max(H - drawH, oy));
    else oy = (H - drawH) * 0.5;
    return { ox, oy, w: drawW, h: drawH, scale: sc };
  }

  function bakePaper() {
    const ts = 256;
    const tile = document.createElement("canvas");
    tile.width = ts;
    tile.height = ts;
    const tctx = tile.getContext("2d");
    const img = tctx.createImageData(ts, ts);
    const data = img.data;
    const rand = mulberry32(surface === "dark" ? 1761 : 1758);
    const [r0, g0, b0] = getBgRgb();
    const amp = surface === "dark" ? 4.5 : 6.5;
    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() + rand() - 1) * amp;
      data[i] = Math.max(0, Math.min(255, r0 + n));
      data[i + 1] = Math.max(0, Math.min(255, g0 + n * 0.96));
      data[i + 2] = Math.max(0, Math.min(255, b0 + n * 0.92));
      data[i + 3] = 255;
    }
    tctx.putImageData(img, 0, 0);
    const [ir, ig, ib] = getInkRgb();
    tctx.strokeStyle = `rgba(${ir},${ig},${ib},${surface === "dark" ? 0.012 : 0.016})`;
    tctx.lineWidth = 0.6;
    for (let y = 0; y < ts; y += 6) {
      tctx.beginPath();
      tctx.moveTo(0, y + 0.5);
      tctx.lineTo(ts, y + 0.5);
      tctx.stroke();
    }
    paperCanvas.width = canvas.width;
    paperCanvas.height = canvas.height;
    paperCtx.fillStyle = paperCtx.createPattern(tile, "repeat") || "#f5f2ea";
    paperCtx.fillRect(0, 0, paperCanvas.width, paperCanvas.height);
  }

  function samplePlane(bytes, tw, th, u, v) {
    if (!bytes) return 0;
    const fx = Math.max(0, Math.min(tw - 1.001, u * (tw - 1)));
    const fy = Math.max(0, Math.min(th - 1.001, v * (th - 1)));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const dx = fx - x0;
    const dy = fy - y0;
    const row0 = y0 * tw;
    const row1 = (y0 + 1) * tw;
    const top = bytes[row0 + x0] + (bytes[row0 + x0 + 1] - bytes[row0 + x0]) * dx;
    const bot = bytes[row1 + x0] + (bytes[row1 + x0 + 1] - bytes[row1 + x0]) * dx;
    return (top + (bot - top) * dy) / 255;
  }

  const ERODE_MW = 128;
  const ERODE_MH = 96;

  // Precompute the erosion mask (128x96) and sample it bilinearly for each dot.
  function bakeErosionMask(plate) {
    const es = plate.erodeState;
    if (!es || !plate.toneBytes) return;
    const seed = es.seed;
    const mask = new Float32Array(ERODE_MW * ERODE_MH);
    const tb = plate.toneBytes;
    const db = plate.densityBytes;
    const tw = plate.toneW;
    const th = plate.toneH;
    const bites = es.bites;
    const spots = es.spots;
    const cw = es.cornerWear;
    const wox = es.warpOffX;
    const woy = es.warpOffY;

    for (let gy = 0; gy < ERODE_MH; gy++) {
      const v = gy / (ERODE_MH - 1);
      const row = gy * ERODE_MW;
      const cv = v > 0.5 ? 2 : 0;
      const vEdge = v > 0.5 ? 1 - v : v;
      for (let gx = 0; gx < ERODE_MW; gx++) {
        const u = gx / (ERODE_MW - 1);
        const dark = samplePlane(tb, tw, th, u, v);
        const sal = db ? samplePlane(db, tw, th, u, v) : dark;

        const wx = (fbm2Warp(u * 2.1 + wox, v * 2.1 + woy, seed + 7) - 0.5) * 0.15;
        const wy = (fbm2Warp(u * 2.1 + wox + 5.7, v * 2.1 + woy + 3.1, seed + 23) - 0.5) * 0.15;
        const wu = u + wx;
        const wv = v + wy;

        const dx = (wu - 0.5) / 0.51;
        const dy = (wv - 0.5) / 0.51;
        const dScroll = Math.pow(Math.pow(Math.abs(dx), 3.6) + Math.pow(Math.abs(dy), 3.6), 1 / 3.6);

        const cIdx = (u > 0.5 ? 1 : 0) + cv;
        const cornerDist = Math.hypot(u - (u > 0.5 ? 1 : 0), v - (v > 0.5 ? 1 : 0));
        const cornerEat = smoothstep(0.32, 0.0, cornerDist) * cw[cIdx];

        const nCoarse = (fbm2Tear(wu * 1.9 + 1.3, wv * 1.9 + 2.7, seed + 41) - 0.5) * 0.35;
        const nTear = (fbm2Warp(wu * 5.2 + 3.9, wv * 5.2 + 6.1, seed + 83) - 0.5) * 0.21;

        const uEdge = u > 0.5 ? 1 - u : u;
        const edgeSafe = uEdge < vEdge ? uEdge : vEdge;
        // Release salience/ink protection near the outer perimeter so dark-bordered plates weather organically
        // instead of hitting a straight rectangular wall.
        const salInner = sal * smoothstep(0.015, 0.18, edgeSafe);
        const darkInner = dark * smoothstep(0.015, 0.14, edgeSafe);
        const vuln = 1.28 - 0.86 * salInner;
        let biteAdd = 0;
        for (let i = 0; i < bites.length; i++) {
          const b = bites[i];
          const du = wu - b.u;
          const dv = wv - b.v;
          const lx = (du * b.ca + dv * b.sa) * b.invRx;
          const ly = (-du * b.sa + dv * b.ca) * b.invRy;
          const d2 = lx * lx + ly * ly;
          if (d2 < 1.8) {
            const w = 1 - smoothstep(0.15, 1.34, Math.sqrt(d2));
            biteAdd += w * b.strength * vuln;
          }
        }

        let spotAdd = 0;
        if (sal < 0.36 && spots.length) {
          const sGate = smoothstep(0.36, 0.14, sal);
          for (let i = 0; i < spots.length; i++) {
            const sp = spots[i];
            const dd = Math.hypot(wu - sp.u, wv - sp.v) * sp.invR;
            if (dd < 1.35) {
              spotAdd += (1 - smoothstep(0.15, 1.25, dd)) * sp.strength * sGate;
            }
          }
        }

        let edgeVal = dScroll + (nCoarse + nTear) * vuln * 0.92 + cornerEat * vuln + biteAdd * 0.88 + spotAdd - (salInner * 0.22 + darkInner * 0.12);
        // Noise-warped perimeter margin (2.6% - 11.4%) breaks up straight borders while letting the artwork stay bold and monumental.
        const bNoise = fbm2Tear(wu * 3.4 + 2.1, wv * 3.4 + 4.3, seed + 157);
        const noisyMargin = 0.026 + 0.088 * bNoise;
        if (edgeSafe < noisyMargin) {
          const b = (noisyMargin - edgeSafe) / noisyMargin;
          edgeVal += b * b * (1.22 + 0.38 * bNoise);
        }
        mask[row + gx] = 1 - smoothstep(0.75, 1.05, edgeVal);
      }
    }
    es.mask = mask;
  }

  function sampleErodeMask(mask, u, v) {
    const fx = Math.max(0, Math.min(ERODE_MW - 1.001, u * (ERODE_MW - 1)));
    const fy = Math.max(0, Math.min(ERODE_MH - 1.001, v * (ERODE_MH - 1)));
    const x0 = fx | 0;
    const y0 = fy | 0;
    const dx = fx - x0;
    const dy = fy - y0;
    const r0 = y0 * ERODE_MW;
    const r1 = r0 + ERODE_MW;
    const top = mask[r0 + x0] + (mask[r0 + x0 + 1] - mask[r0 + x0]) * dx;
    const bot = mask[r1 + x0] + (mask[r1 + x0 + 1] - mask[r1 + x0]) * dx;
    return top + (bot - top) * dy;
  }

  // Vary edge erosion while preserving areas of high detail.
  function randomizeScrollErosion(plate) {
    const seed = PINNED_SEED || (((Math.random() * 0x7fffffff) ^ plate.raw.seed ^ (Date.now() & 0xffff)) >>> 0);
    const rand = mulberry32(seed);
    const bites = [];
    const biteCount = 3 + Math.floor(rand() * 3); // 3-5 organic edge tears / water-eaten inlets
    for (let i = 0; i < biteCount; i++) {
      let bestU = 0.05, bestV = 0.05, bestSal = 9;
      for (let t = 0; t < 5; t++) {
        const side = Math.floor(rand() * 4);
        let u, v;
        if (side === 0) { u = rand(); v = rand() * 0.14; }
        else if (side === 1) { u = rand(); v = 0.86 + rand() * 0.14; }
        else if (side === 2) { u = rand() * 0.14; v = rand(); }
        else { u = 0.86 + rand() * 0.14; v = rand(); }
        const sal = plate.densityBytes ? samplePlane(plate.densityBytes, plate.toneW, plate.toneH, u, v) : 0.4;
        if (sal < bestSal) { bestSal = sal; bestU = u; bestV = v; }
      }
      const ang = rand() * Math.PI;
      const rx = 0.10 + rand() * 0.18;
      const ry = 0.08 + rand() * 0.16;
      bites.push({
        u: bestU,
        v: bestV,
        invRx: 1 / rx,
        invRy: 1 / ry,
        ca: Math.cos(ang),
        sa: Math.sin(ang),
        strength: 0.36 + rand() * 0.38,
      });
    }
    const spots = [];
    const spotCount = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < spotCount; i++) {
      let bestU = 0.16, bestV = 0.16, bestSal = 9;
      for (let t = 0; t < 8; t++) {
        const u = 0.10 + rand() * 0.80;
        const v = 0.10 + rand() * 0.80;
        const distC = Math.hypot(u - 0.5, v - 0.5);
        if (distC < 0.24) continue;
        const sal = plate.densityBytes ? samplePlane(plate.densityBytes, plate.toneW, plate.toneH, u, v) : 0.4;
        if (sal < bestSal) { bestSal = sal; bestU = u; bestV = v; }
      }
      if (bestSal < 0.34) {
        const rad = 0.032 + rand() * 0.045;
        spots.push({ u: bestU, v: bestV, invR: 1 / rad, strength: 0.45 + rand() * 0.35 });
      }
    }
    plate.erodeState = {
      seed,
      bites,
      spots,
      warpOffX: rand() * 11.3,
      warpOffY: rand() * 11.3,
      cornerWear: [0.06 + rand() * 0.12, 0.06 + rand() * 0.12, 0.06 + rand() * 0.12, 0.06 + rand() * 0.12],
      mask: null,
    };
    if (plate.toneBytes) bakeErosionMask(plate);
    plate.dotsCache = null;
  }

  // Flat typed-array halftone grid with true sampled tone + pre-baked salience-guided stochastic scroll edges
  function getHalftoneDots(plate) {
    if (!plate.toneBytes) {
      return {
        count: 0,
        x: new Float32Array(0), y: new Float32Array(0),
        r: new Float32Array(0), tone: new Float32Array(0),
      };
    }
    if (!plate.erodeState) randomizeScrollErosion(plate);
    else if (!plate.erodeState.mask) bakeErosionMask(plate);
    const rect = getPlateRect(plate);
    const eSeed = edgesMode === "rough" ? plate.erodeState.seed : 0;
    const key = `${Math.round(rect.ox)},${Math.round(rect.oy)},${Math.round(rect.w)},${Math.round(rect.h)},${dpr},${dotPitchCss},${edgesMode},${surface},${eSeed}`;
    if (plate.dotsCache && plate.dotsKey === key) return plate.dotsCache;

    const W = canvas.width;
    const H = canvas.height;
    // Hard ceiling on the dot grid (~1.2M cells) so a huge screen cannot exhaust memory.
    const pitch = Math.max(dotPitchCss * dpr, Math.sqrt((W * H) / (0.8660254 * 1200000)));
    const maxR = pitch * 0.47;
    const minRad = 0.34 * dpr;
    const rowStep = pitch * 0.8660254;
    const pad = 2 * pitch;
    const cMin = Math.max(0, Math.floor((-pad - rect.ox) / pitch));
    const cMax = Math.min(Math.ceil(rect.w / pitch), Math.ceil((W + pad - rect.ox) / pitch));
    const rMin = Math.max(0, Math.floor((-pad - rect.oy) / rowStep));
    const rMax = Math.min(Math.ceil(rect.h / rowStep), Math.ceil((H + pad - rect.oy) / rowStep));

    const cap = Math.max(1, (rMax - rMin + 1) * (cMax - cMin + 1));
    const xs = new Float32Array(cap);
    const ys = new Float32Array(cap);
    const rs = new Float32Array(cap);
    const ts = new Float32Array(cap);
    const rough = edgesMode === "rough";
    const eMask = rough ? plate.erodeState.mask : null;
    const seed = eSeed || plate.raw.seed;
    const tb = plate.toneBytes;
    const db = plate.densityBytes;
    const bb = plate.blurBytes;
    const tw = plate.toneW;
    const th = plate.toneH;
    const isDarkSurface = surface === "dark";
    const invW = 1 / rect.w;
    const invH = 1 / rect.h;
    const invCW = 1 / Math.max(1, W);
    const invCH = 1 / Math.max(1, H);
    const clipX = rect.ox < 0 || rect.ox + rect.w > W;
    const clipY = rect.oy < 0 || rect.oy + rect.h > H;
    let count = 0;

    for (let r = rMin; r <= rMax; r++) {
      const py = rect.oy + r * rowStep;
      const v = (py - rect.oy) * invH;
      if (v < 0 || v > 1) continue;
      const xOff = (r & 1) ? pitch * 0.5 : 0;
      const cr = r >> 2;
      const syEdge = clipY ? Math.min(py * invCH, 1 - py * invCH) : 1;
      for (let c = cMin; c <= cMax; c++) {
        const px = rect.ox + c * pitch + xOff;
        const u = (px - rect.ox) * invW;
        if (u < 0 || u > 1) continue;

        const dark = samplePlane(tb, tw, th, u, v);

        let sig;
        let darkToneCap = 0.96;
        if (isDarkSurface) {
          // Preserve fine lines while limiting large bright areas on dark backgrounds.
          if (dark < 0.065) continue;
          const localBlur = bb ? samplePlane(bb, tw, th, u, v) : dark;
          const sal = db ? samplePlane(db, tw, th, u, v) : dark;
          const fineLine = Math.max(0, dark - localBlur * 0.62);
          const shadowSuppress = 1 - smoothstep(0.42, 0.90, localBlur) * 0.56;
          sig = Math.min(0.95, dark * shadowSuppress * 0.78 + fineLine * 0.82 + sal * dark * 0.18);
          if (sig < 0.06) continue;
          darkToneCap = 0.86;
        } else {
          if (dark < 0.048) continue;
          sig = dark;
        }

        let edgeMask = 1.0;
        if (eMask) {
          edgeMask = sampleErodeMask(eMask, u, v);
          if (clipX || clipY) {
            const sxEdge = clipX ? Math.min(px * invCW, 1 - px * invCW) : 1;
            const sEdge = sxEdge < syEdge ? sxEdge : syEdge;
            if (sEdge < 0.075) {
              const sJitter = (dotHash(c >> 1, r >> 1, seed + 211) - 0.5) * 0.035;
              edgeMask *= smoothstep(0.008, 0.068, sEdge + sJitter);
            }
          }
          if (edgeMask <= 0.014) continue;
          if (edgeMask < 0.88) {
            // Crisp per-dot parchment deckle + cluster-correlated crumbling flecks
            const deckle = (dotHash(c, r, seed + 131) - 0.5) * 0.10;
            edgeMask = Math.max(0, Math.min(1, edgeMask + deckle));
            if (edgeMask <= 0.014) continue;
            if (edgeMask < 0.86) {
              const clus = dotHash(c >> 2, cr, seed + 173);
              const fine = dotHash(c, r, seed + 101);
              const thr = clus * 0.52 + fine * 0.48;
              const sIdx = Math.min(255, ((edgeMask / 0.86) * 255) | 0);
              if (thr > POW82_LUT[sIdx]) continue;
            }
          }
        }

        const dIdx = Math.min(255, (sig * 255) | 0);
        const emIdx = edgeMask < 1 ? Math.min(255, (edgeMask * 255) | 0) : 255;
        const rScale = edgeMask < 1 ? (0.44 + 0.56 * POW52_LUT[emIdx]) : 1.0;
        const rad = maxR * POW74_LUT[dIdx] * rScale;
        if (rad < minRad) continue;

        const tScale = edgeMask < 1 ? (0.44 + 0.56 * POW45_LUT[emIdx]) : 1.0;
        let tone = (0.18 + 0.80 * POW72_LUT[dIdx]) * tScale;
        if (tone < 0.14) tone = 0.14;
        else if (tone > darkToneCap) tone = darkToneCap;

        xs[count] = px;
        ys[count] = py;
        rs[count] = rad;
        ts[count] = tone;
        count++;
      }
    }

    const out = {
      count,
      x: xs.subarray(0, count),
      y: ys.subarray(0, count),
      r: rs.subarray(0, count),
      tone: ts.subarray(0, count),
    };
    plate.dotsCache = out;
    plate.dotsKey = key;
    return out;
  }

  // Bucket-sort particle indices into 512 groups.
  function sortIndicesByKey(keys, count) {
    const out = new Int32Array(count);
    if (count <= 1) { if (count === 1) out[0] = 0; return out; }
    let minK = keys[0], maxK = keys[0];
    for (let i = 1; i < count; i++) {
      const k = keys[i];
      if (k < minK) minK = k;
      if (k > maxK) maxK = k;
    }
    const BUCKETS = 512;
    const span = maxK - minK;
    if (span <= 1e-6) {
      for (let i = 0; i < count; i++) out[i] = i;
      return out;
    }
    const counts = new Int32Array(BUCKETS);
    const scale = (BUCKETS - 1) / span;
    for (let i = 0; i < count; i++) {
      counts[((keys[i] - minK) * scale) | 0]++;
    }
    let sum = 0;
    for (let b = 0; b < BUCKETS; b++) {
      const c = counts[b];
      counts[b] = sum;
      sum += c;
    }
    for (let i = 0; i < count; i++) {
      const b = ((keys[i] - minK) * scale) | 0;
      out[counts[b]++] = i;
    }
    return out;
  }

  // Read current particle positions and velocities.
  function captureLiveDots() {
    const plate = PLATES[activeIdx];
    if (gpuSim) {
      let live = null;
      if (stageMode === "entry" && entrySim) live = gpuSim.readLive("entry", null, dpr, gpuElapsed);
      else if (stageMode === "drift" && driftPairs) live = gpuSim.readLive("drift", driftPairs, dpr, 0);
      else if (plate && plate.toneBytes && gpuMode === 0 && gpuUploadedKey.startsWith("s:" + plate.raw.id + ":")) live = gpuSim.readLive("settled", null, dpr, 0);
      if (live && live.count > 0) return live;
    }
    if (stageMode === "drift" && driftPairs) {
      const dp = driftPairs;
      const dw = driftWake && driftWake.n === dp.n ? driftWake : null;
      const n = dp.n;
      const x = new Float32Array(n), y = new Float32Array(n);
      const r = new Float32Array(n), tone = new Float32Array(n);
      const vx = new Float32Array(n), vy = new Float32Array(n);
      const invSpan = 1 / 0.64;
      const p0 = dp.shrinkEnd;
      const p1 = dp.bloomStart;
      const pSpan = Math.max(0.1, p1 - p0);
      const prog = dw ? dw.prog : null;
      let cnt = 0;
      for (let i = 0; i < n; i++) {
        const pT = prog ? prog[i] : animT;
        const u = Math.max(0, Math.min(1, (pT - dp.delay[i]) * invSpan));
        const moveU = Math.max(0, Math.min(1, (u - p0) / pSpan));
        const s = moveU * moveU * (3 - 2 * moveU);
        const omt = 1 - s;
        const omt2 = omt * omt, s2 = s * s;
        const b0 = omt2 * omt, b1 = 3 * omt2 * s, b2 = 3 * omt * s2, b3 = s2 * s;
        const rMid = Math.max(0.55 * dpr, Math.min(dp.ar[i] || dp.br[i], 0.95 * dpr));
        let rad;
        if (u < p0) {
          const p = p0 > 0 ? ease(u / p0) : 1;
          rad = dp.ar[i] > 0 ? dp.ar[i] + (rMid - dp.ar[i]) * p : 0;
        } else if (u < p1) {
          const m = (u - p0) / pSpan;
          rad = (dp.ar[i] > 0 ? rMid : rMid * m) * (1 - m) + (dp.br[i] > 0 ? rMid : rMid * (1 - m)) * m;
        } else {
          const p = ease((u - p1) / Math.max(0.05, 1 - p1));
          rad = dp.br[i] > 0 ? rMid + (dp.br[i] - rMid) * p : rMid * (1 - p);
        }
        if (rad <= 0.25 * dpr) continue;
        x[cnt] = b0 * dp.ax[i] + b1 * dp.c1x[i] + b2 * dp.c2x[i] + b3 * dp.bx[i] + (dw ? dw.ox[i] : 0);
        y[cnt] = b0 * dp.ay[i] + b1 * dp.c1y[i] + b2 * dp.c2y[i] + b3 * dp.by[i] + (dw ? dw.oy[i] : 0);
        r[cnt] = rad;
        tone[cnt] = dp.at[i] + (dp.bt[i] - dp.at[i]) * s;
        vx[cnt] = dw ? dw.vx[i] : 0;
        vy[cnt] = dw ? dw.vy[i] : 0;
        cnt++;
      }
      return {
        count: cnt,
        x: x.subarray(0, cnt), y: y.subarray(0, cnt),
        r: r.subarray(0, cnt), tone: tone.subarray(0, cnt),
        vx: vx.subarray(0, cnt), vy: vy.subarray(0, cnt),
      };
    }
    if (stageMode === "entry" && entrySim) {
      const es = entrySim;
      return {
        count: es.n,
        x: new Float32Array(es.px), y: new Float32Array(es.py),
        r: new Float32Array(es.r), tone: new Float32Array(es.tone),
        vx: new Float32Array(es.vx), vy: new Float32Array(es.vy),
      };
    }
    if (plate && plate.toneBytes) {
      const d = getHalftoneDots(plate);
      const sw = settledWake && settledWake.n === d.count && settledWake.energy > 0.02 ? settledWake : null;
      if (!sw) return { count: d.count, x: d.x, y: d.y, r: d.r, tone: d.tone, vx: null, vy: null };
      const x = new Float32Array(d.count), y = new Float32Array(d.count);
      const vx = new Float32Array(d.count), vy = new Float32Array(d.count);
      for (let i = 0; i < d.count; i++) {
        x[i] = d.x[i] + sw.ox[i];
        y[i] = d.y[i] + sw.oy[i];
        vx[i] = sw.vx[i];
        vy[i] = sw.vy[i];
      }
      return { count: d.count, x, y, r: d.r, tone: d.tone, vx, vy };
    }
    return null;
  }

  function pickShiftMode() {
    if (shiftPref !== "random" && SHIFT_MODES.includes(shiftPref)) return shiftPref;
    const pool = SHIFT_MODES.filter((m) => m !== lastShiftUsed);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || SHIFT_MODES[0];
    lastShiftUsed = chosen;
    return chosen;
  }

  // Pair dots and calculate Bézier control points for each transition.
  function buildOrganicDriftPairs(dotsA, dotsB, mode = "silk", originX = null, originY = null) {
    return pairDots(dotsA, dotsB, mode, originX, originY, canvas.width, canvas.height, dpr,
      (137 + dotsA.count * 7 + dotsB.count * 13 + (Date.now() & 0xfff)) >>> 0);
  }

  // The same pairing in a worker, for a plate change that starts from rest: nothing on
  // screen moves while it runs, so the captured positions are still the live ones when the
  // pairs land. Resolves to null when there is no worker; the caller then pairs in place.
  let pairWorker = null, pairSeq = 0;
  const pairJobs = new Map();
  function getPairWorker() {
    if (pairWorker !== null) return pairWorker;
    try {
      // the worker is these three functions, as written above; nothing else is shared
      const src = `${mulberry32}\n${sortIndicesByKey}\n${pairDots}\n` +
        `onmessage = (e) => { const d = e.data; const p = ${pairDots.name}(d.a, d.b, d.mode, d.ox, d.oy, d.W, d.H, d.dpr, d.seed);\n` +
        `  const keys = ["ax","ay","ar","at","bx","by","br","bt","c1x","c1y","c2x","c2y","delay","initVx","initVy"];\n` +
        `  postMessage({ id: d.id, p }, keys.map((k) => p[k] && p[k].buffer).filter(Boolean)); };`;
      const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
      pairWorker = new Worker(url);
      setTimeout(() => URL.revokeObjectURL(url), 10000); // the worker has its script by then
      pairWorker.onmessage = (e) => { const job = pairJobs.get(e.data.id); if (job) { pairJobs.delete(e.data.id); job(e.data.p); } };
      pairWorker.onerror = () => { for (const job of pairJobs.values()) job(null); pairJobs.clear(); pairWorker = false; };
    } catch (_) { pairWorker = false; }
    return pairWorker;
  }
  function pairDotsAsync(dotsA, dotsB, mode, originX, originY) {
    const wk = getPairWorker();
    if (!wk) return Promise.resolve(null);
    const pick = (d) => ({
      count: d.count, x: d.x.slice(0, d.count), y: d.y.slice(0, d.count), r: d.r.slice(0, d.count), tone: d.tone.slice(0, d.count),
      vx: d.vx ? d.vx.slice(0, d.count) : null, vy: d.vy ? d.vy.slice(0, d.count) : null,
    });
    const id = ++pairSeq;
    return new Promise((resolve) => {
      pairJobs.set(id, resolve);
      wk.postMessage({ id, a: pick(dotsA), b: pick(dotsB), mode, ox: originX, oy: originY, W: canvas.width, H: canvas.height, dpr,
        seed: (137 + dotsA.count * 7 + dotsB.count * 13 + (Date.now() & 0xfff)) >>> 0 });
    });
  }

  function pairDots(dotsA, dotsB, mode, originX, originY, W, H, dpr, seed) {
    mode = mode || "silk";
    const rand = mulberry32(seed);

    const keyOrder = (d, sOff) => {
      const m = d.count;
      const keys = new Float32Array(m);
      const invW = 1 / Math.max(1, W);
      const invH = 1 / Math.max(1, H);
      for (let i = 0; i < m; i++) {
        const nx = d.x[i] * invW;
        const ny = d.y[i] * invH;
        const jx = Math.sin(nx * 13.7 + ny * 9.3 + sOff) * Math.cos(nx * 7.1 - ny * 11.9) * 0.11 + (rand() - 0.5) * 0.08;
        const jy = Math.cos(nx * 11.3 - ny * 14.1 + sOff * 1.7) * Math.sin(ny * 8.3 + nx * 5.9) * 0.11 + (rand() - 0.5) * 0.08;
        const band = ((ny + jy) * 14) | 0;
        const along = (band & 1) ? -(nx + jx) : (nx + jx);
        keys[i] = band * 3.0 + along;
      }
      return sortIndicesByKey(keys, m);
    };

    const ka = keyOrder(dotsA, 0);
    const kb = keyOrder(dotsB, 11);
    const nA = ka.length;
    const nB = kb.length;
    const n = Math.max(nA, nB);

    const ax = new Float32Array(n), ay = new Float32Array(n), ar = new Float32Array(n), at = new Float32Array(n);
    const bx = new Float32Array(n), by = new Float32Array(n), br = new Float32Array(n), bt = new Float32Array(n);
    const c1x = new Float32Array(n), c1y = new Float32Array(n);
    const c2x = new Float32Array(n), c2y = new Float32Array(n);
    const delay = new Float32Array(n);
    const initVx = dotsA.vx ? new Float32Array(n) : null;
    const initVy = dotsA.vy ? new Float32Array(n) : null;
    const invW = 1 / Math.max(1, W);
    const invH = 1 / Math.max(1, H);
    const minDim = Math.min(W, H);

    // Per-transition shared choreography parameters
    const windDir = rand() < 0.5 ? -1 : 1;
    const windSlope = (rand() - 0.5) * 0.36;
    const vCx = W * (0.45 + rand() * 0.10);
    const vCy = H * (0.45 + rand() * 0.10);
    const spinSign = rand() < 0.5 ? 1 : -1;
    const rOx = originX != null ? originX : W * (0.35 + rand() * 0.30);
    const rOy = originY != null ? originY : H * (0.35 + rand() * 0.30);
    const maxR = Math.max(1, Math.hypot(Math.max(rOx, W - rOx), Math.max(rOy, H - rOy)));

    const shrinkEnd = mode === "silk" ? 0.22 : (mode === "ripple" || mode === "burst" ? 0.08 : 0.12);
    const bloomStart = mode === "silk" ? 0.82 : 0.86;
    const dur = mode === "silk" ? 3.0 : mode === "ripple" ? 2.6 : mode === "burst" ? 2.7 : mode === "gust" ? 2.8 : mode === "cascade" ? 2.9 : 3.1;

    for (let i = 0; i < n; i++) {
      const ia = nA ? Math.floor((i * nA) / n) : -1;
      const prevIa = i > 0 && nA ? Math.floor(((i - 1) * nA) / n) : -1;
      const ib = nB ? Math.floor((i * nB) / n) : -1;
      const prevIb = i > 0 && nB ? Math.floor(((i - 1) * nB) / n) : -1;
      const hasA = ia >= 0 && ia !== prevIa;
      const hasB = ib >= 0 && ib !== prevIb;
      const sa = ia >= 0 ? ka[ia] : -1;
      const sb = ib >= 0 ? kb[ib] : -1;

      const x0 = sa >= 0 ? dotsA.x[sa] : dotsB.x[sb] + (rand() - 0.5) * 28 * dpr;
      const y0 = sa >= 0 ? dotsA.y[sa] : dotsB.y[sb] + (rand() - 0.5) * 28 * dpr;
      const x1 = sb >= 0 ? dotsB.x[sb] : dotsA.x[sa] + (rand() - 0.5) * 28 * dpr;
      const y1 = sb >= 0 ? dotsB.y[sb] : dotsA.y[sa] + (rand() - 0.5) * 28 * dpr;

      ax[i] = x0; ay[i] = y0; ar[i] = hasA ? dotsA.r[sa] : 0;
      at[i] = sa >= 0 ? dotsA.tone[sa] : dotsB.tone[sb];
      bx[i] = x1; by[i] = y1; br[i] = hasB ? dotsB.r[sb] : 0;
      bt[i] = sb >= 0 ? dotsB.tone[sb] : dotsA.tone[sa];

      if (initVx && sa >= 0) {
        initVx[i] = dotsA.vx[sa] * 0.72;
        initVy[i] = dotsA.vy[sa] * 0.72;
      }

      if (mode === "cascade") {
        // Drop under gravity, then spring back up into plate B.
        const dropAmt = H * (0.34 + rand() * 0.42);
        const flutter = (rand() - 0.5) * 90 * dpr;
        c1x[i] = x0 + flutter;
        c1y[i] = Math.min(H + 140 * dpr, y0 + dropAmt);
        c2x[i] = x1 - flutter * 0.5;
        c2y[i] = Math.min(H + 120 * dpr, Math.max(y0, y1) + dropAmt * 0.62);
        const colWave = 0.08 * Math.sin(x0 * invW * Math.PI * 2.5);
        delay[i] = Math.max(0, Math.min(0.35, (1 - y0 * invH) * 0.24 + colWave + rand() * 0.09));
      } else if (mode === "gust") {
        // Playful crosswind gale sweeping A off sideways while curling B in on the opposing eddy
        const push = W * (0.42 + rand() * 0.48);
        const eddyY = (rand() - 0.5) * H * 0.26;
        c1x[i] = x0 + windDir * push;
        c1y[i] = y0 + windSlope * push + eddyY;
        c2x[i] = x1 - windDir * push * 0.78;
        c2y[i] = y1 - windSlope * push * 0.65 - eddyY * 0.7;
        const along = windDir > 0 ? (1 - x0 * invW) : (x0 * invW);
        delay[i] = Math.min(0.35, along * 0.27 + rand() * 0.08);
      } else if (mode === "vortex") {
        // Orbital galaxy spiral: A pulls tangentially into a central whorl and unfurls outward into B
        const a0 = Math.atan2(y0 - vCy, x0 - vCx);
        const r0 = Math.sqrt((x0 - vCx) * (x0 - vCx) + (y0 - vCy) * (y0 - vCy));
        const a1 = Math.atan2(y1 - vCy, x1 - vCx);
        const r1 = Math.sqrt((x1 - vCx) * (x1 - vCx) + (y1 - vCy) * (y1 - vCy));
        const ring1 = Math.max(24 * dpr, r0 * (0.28 + rand() * 0.24));
        const ring2 = Math.max(24 * dpr, r1 * (0.28 + rand() * 0.24));
        const ang1 = a0 + spinSign * (1.35 + rand() * 0.85);
        const ang2 = a1 - spinSign * (1.35 + rand() * 0.85);
        c1x[i] = vCx + Math.cos(ang1) * ring1;
        c1y[i] = vCy + Math.sin(ang1) * ring1;
        c2x[i] = vCx + Math.cos(ang2) * ring2;
        c2y[i] = vCy + Math.sin(ang2) * ring2;
        delay[i] = Math.min(0.34, (r0 / Math.max(1, minDim * 0.8)) * 0.20 + rand() * 0.12);
      } else if (mode === "ripple") {
        // A ring spreading from the click (or centre) pushes dots outward as it passes.
        const dxr = x0 - rOx, dyr = y0 - rOy;
        const distR = Math.sqrt(dxr * dxr + dyr * dyr) || 1;
        const ux = dxr / distR, uy = dyr / distR;
        const kick = (48 + rand() * 88) * dpr;
        const tang = (rand() - 0.5) * 62 * dpr;
        c1x[i] = x0 + ux * kick - uy * tang;
        c1y[i] = y0 + uy * kick + ux * tang;
        c2x[i] = x1 - ux * kick * 0.45 + uy * tang * 0.6;
        c2y[i] = y1 - uy * kick * 0.45 - ux * tang * 0.6;
        delay[i] = Math.min(0.35, (distR / maxR) * 0.30 + rand() * 0.05);
      } else if (mode === "burst") {
        // Magnetic polarity pop: dots explode outward with curl turbulence, hang weightlessly, then lock into B
        const dxc = x0 - W * 0.5, dyc = y0 - H * 0.5;
        const dc = Math.sqrt(dxc * dxc + dyc * dyc) || 1;
        const ang = Math.atan2(dyc, dxc) + (rand() - 0.5) * 0.95;
        const blast = minDim * (0.20 + rand() * 0.28);
        const curlA = ang + spinSign * (0.65 + rand() * 0.7);
        c1x[i] = x0 + Math.cos(ang) * blast;
        c1y[i] = y0 + Math.sin(ang) * blast;
        c2x[i] = (x0 + x1) * 0.5 + Math.cos(curlA) * blast * 0.62;
        c2y[i] = (y0 + y1) * 0.5 + Math.sin(curlA) * blast * 0.62;
        delay[i] = Math.min(0.24, (1 - Math.min(1, dc / (minDim * 0.75))) * 0.14 + rand() * 0.09);
      } else {
        // Classic Silk: smooth serpentine glide with gentle organic sway
        const mx = (x0 + x1) * 0.5 * invW;
        const my = (y0 + y1) * 0.5 * invH;
        const ang = (Math.sin(mx * 11.4 + my * 7.8) + Math.cos(mx * 6.3 - my * 12.1)) * Math.PI + (rand() - 0.5) * 1.1;
        const dxp = x1 - x0;
        const dyp = y1 - y0;
        const dist = Math.sqrt(dxp * dxp + dyp * dyp);
        const sway = Math.min(72 * dpr, 16 * dpr + dist * 0.26);
        const ox = Math.cos(ang) * sway;
        const oy = Math.sin(ang) * sway;
        c1x[i] = x0 + dxp * 0.34 + ox;
        c1y[i] = y0 + dyp * 0.34 + oy;
        c2x[i] = x0 + dxp * 0.66 + ox * 0.82;
        c2y[i] = y0 + dyp * 0.66 + oy * 0.82;
        const dWave = 0.5 + 0.28 * Math.sin(x0 * invW * 7.2 + y0 * invH * 5.1) + 0.22 * Math.cos(x0 * invW * 4.3 - y0 * invH * 8.4);
        delay[i] = 0.26 * dWave + 0.08 * rand();
      }
    }

    return { n, mode, dur, shrinkEnd, bloomStart, ax, ay, ar, at, bx, by, br, bt, c1x, c1y, c2x, c2y, delay, initVx, initVy };
  }

  // --- Physical First-Load Entrance Treatments (drop / storm / vortex / scatter / fountain / weave) ---
  function pickEntryMode() {
    if (entryPref !== "random" && ENTRY_MODES.includes(entryPref)) return entryPref;
    const pool = ENTRY_MODES.filter((m) => m !== lastEntryUsed);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || ENTRY_MODES[0];
    lastEntryUsed = chosen;
    return chosen;
  }

  function buildEntrySim(d, mode) {
    const n = d.count;
    const W = canvas.width;
    const H = canvas.height;
    const rand = mulberry32(((Math.random() * 0x7fffffff) ^ (n * 31)) >>> 0);
    const px = new Float32Array(n), py = new Float32Array(n);
    const vx = new Float32Array(n), vy = new Float32Array(n);
    const delay = new Float32Array(n);
    const kSp = new Float32Array(n), dmp = new Float32Array(n), ph = new Float32Array(n);
    const stage = new Uint8Array(n); // 0 = initial ballistic flight, 1 = spring capture home

    const windSide = rand() < 0.5 ? -1 : 1;
    const windSlope = (rand() - 0.5) * 0.55;
    const vCx = W * (0.44 + rand() * 0.12);
    const vCy = H * (0.44 + rand() * 0.12);

    for (let i = 0; i < n; i++) {
      const hx = d.x[i], hy = d.y[i];
      ph[i] = rand() * PI2;
      if (mode === "drop") {
        // Dots drop from above, overshoot their spot slightly and spring back.
        const colWave = Math.sin((hx / Math.max(1, W)) * Math.PI * 2.2) * 0.12;
        px[i] = hx + (rand() - 0.5) * 68 * dpr;
        py[i] = -36 * dpr - rand() * H * 0.72 - Math.max(0, (H - hy) * 0.25);
        vx[i] = (rand() - 0.5) * 90 * dpr;
        vy[i] = (140 + rand() * 240) * dpr;
        delay[i] = Math.max(0, 0.04 + (1 - hy / Math.max(1, H)) * 0.34 + colWave + rand() * 0.14);
        kSp[i] = 16.0 + rand() * 14.0;
        dmp[i] = 3.8 + rand() * 1.9;
        stage[i] = 0;
      } else if (mode === "fountain") {
        // Dots arc up from the bottom centre past their spots, then settle.
        px[i] = W * 0.5 + (rand() - 0.5) * 84 * dpr;
        py[i] = H + 28 * dpr + rand() * 90 * dpr;
        const spreadX = (hx - px[i]) * (1.25 + rand() * 0.45);
        const rise = Math.max(H * 0.42, (H - hy) + 120 * dpr);
        vx[i] = spreadX;
        vy[i] = -Math.sqrt(2 * 2200 * dpr * rise) * (0.85 + rand() * 0.22);
        delay[i] = Math.max(0, (hy / Math.max(1, H)) * 0.22 + rand() * 0.26);
        kSp[i] = 15.0 + rand() * 13.0;
        dmp[i] = 4.0 + rand() * 1.8;
        stage[i] = 0;
      } else if (mode === "weave") {
        // Alternating horizontal bands come in from the left and right edges.
        const band = Math.floor(hy / (28 * dpr));
        const dir = (band & 1) ? 1 : -1;
        const dist = W * (0.55 + rand() * 0.45);
        px[i] = hx + dir * dist;
        py[i] = hy + (rand() - 0.5) * 26 * dpr;
        vx[i] = -dir * (480 + rand() * 440) * dpr;
        vy[i] = (rand() - 0.5) * 90 * dpr;
        const along = dir > 0 ? (1 - hx / Math.max(1, W)) : (hx / Math.max(1, W));
        delay[i] = along * 0.34 + (band % 5) * 0.03 + rand() * 0.08;
        kSp[i] = 15.5 + rand() * 12.5;
        dmp[i] = 4.4 + rand() * 1.8;
        stage[i] = 1;
      } else if (mode === "storm") {
        // Hyperthetical-style turbulent windstorm streaming in from windward edge and catching magnetically
        const travel = W * (0.58 + rand() * 0.72);
        px[i] = hx + windSide * travel;
        py[i] = hy + windSlope * travel + (rand() - 0.5) * H * 0.28;
        vx[i] = -windSide * (540 + rand() * 640) * dpr;
        vy[i] = (-windSlope * 420 + (rand() - 0.5) * 260) * dpr;
        const along = windSide < 0 ? (hx / Math.max(1, W)) : (1 - hx / Math.max(1, W));
        delay[i] = along * 0.36 + rand() * 0.18;
        kSp[i] = 14.5 + rand() * 13.5;
        dmp[i] = 4.2 + rand() * 1.8;
        stage[i] = 1;
      } else if (mode === "vortex") {
        // Coiled nebula vortex unfurling outward into the halftone scroll
        const ang = Math.atan2(hy - vCy, hx - vCx) + (1.1 + rand() * 2.4);
        const rad = (18 + Math.sqrt(rand()) * Math.min(W, H) * 0.22);
        px[i] = vCx + Math.cos(ang) * rad;
        py[i] = vCy + Math.sin(ang) * rad;
        const tang = (220 + rand() * 340) * dpr;
        vx[i] = -Math.sin(ang) * tang;
        vy[i] = Math.cos(ang) * tang;
        delay[i] = rand() * 0.32;
        kSp[i] = 13.0 + rand() * 12.0;
        dmp[i] = 4.1 + rand() * 1.8;
        stage[i] = 1;
      } else {
        // Suspended dust cloud drifting & coalescing across the full canvas
        const spread = Math.min(W, H) * (0.18 + rand() * 0.32);
        const ang = rand() * PI2;
        px[i] = hx + Math.cos(ang) * spread;
        py[i] = hy + Math.sin(ang) * spread;
        vx[i] = (rand() - 0.5) * 140 * dpr;
        vy[i] = (rand() - 0.5) * 140 * dpr;
        delay[i] = rand() * 0.35;
        kSp[i] = 12.0 + rand() * 12.5;
        dmp[i] = 4.0 + rand() * 1.8;
        stage[i] = 1;
      }
    }

    return {
      mode, n, elapsed: 0,
      hx: d.x, hy: d.y, r: d.r, tone: d.tone,
      px, py, vx, vy, delay, kSp, dmp, ph, stage,
      avgVel: 0, energy: 999,
    };
  }

  function stepEntrySim(dt, es) {
    es.elapsed += dt;
    const { n, hx, hy, px, py, vx, vy, delay, kSp, dmp, ph, stage, mode } = es;
    const sp = getStochasticProps(n);
    const { sus, rm, hr } = sp;
    const hold = REDUCED ? 0 : cursor.holdBoost;
    const charge = REDUCED ? 0 : Math.max(cursor.charge, hold * 0.94);
    const canPull = (cursor.active || cursor.held) && !cursor.overUI && charge > 0.008;
    const mx = cursor.x, my = cursor.y, mvx = cursor.vx, mvy = cursor.vy;
    const baseR = (64 + 68 * charge) * (1 + 0.55 * hold) * dpr;
    const maxReach = baseR * 1.5;
    const minX = mx - maxReach, maxX = mx + maxReach, minY = my - maxReach, maxY = my + maxReach;
    const pullBase = (78 + 155 * charge + 125 * hold) * dpr * charge;
    const dragGain = (0.28 + 0.18 * hold) * charge;
    const haloR = (34 + 46 * hold) * dpr;
    const stepPull = dt * 6.8;
    const grav = 2500 * dpr;
    const floorY = canvas.height + 28 * dpr;
    const tNow = es.elapsed;
    const clk = physicsClock;

    let maxErr = 0;
    let velSum = 0;
    let activeCnt = 0;

    for (let i = 0; i < n; i++) {
      const localT = tNow - delay[i];
      if (localT <= 0) {
        maxErr = 999;
        continue;
      }
      activeCnt++;
      let x = px[i], y = py[i], vxi = vx[i], vyi = vy[i];
      const tx = hx[i], ty = hy[i];

      if (mode === "drop" && stage[i] === 0) {
        // Fall with a little flutter; once past the home row, spring back up.
        vyi += grav * dt;
        vxi += Math.sin(ph[i] + clk * 5.2) * 55 * dpr * dt;
        const overshootY = Math.min(floorY, ty + (36 + (ph[i] / PI2) * 86) * dpr);
        if (y + vyi * dt >= overshootY || localT > 0.85) {
          stage[i] = 1;
          vyi *= -0.34;
        }
      } else if (mode === "fountain" && stage[i] === 0) {
        // Rise on a parabola; at the top (or past the target height) the spring takes over.
        vyi += 2200 * dpr * dt;
        if (vyi >= 0 || y + vyi * dt <= ty - 34 * dpr || localT > 0.72) {
          stage[i] = 1;
          vyi *= 0.25;
        }
      } else {
        const dx = tx - x, dy = ty - y;
        const k = kSp[i];
        vxi += dx * k * dt;
        vyi += dy * k * dt;
        if (mode === "storm" && localT < 0.72) {
          const gust = (1 - localT / 0.72) * 190 * dpr;
          const ang = ph[i] + clk * 3.1;
          vxi += Math.cos(ang) * gust * dt;
          vyi += Math.sin(ang) * gust * dt;
        }
        const xd = dmp[i] * dt;
        const damp = 1 / (1 + xd + 0.5 * xd * xd);
        vxi *= damp;
        vyi *= damp;
      }

      // Pointer pull during the entrance (same physics as the settled stage)
      if (canPull && x >= minX && x <= maxX && y >= minY && y <= maxY) {
        const dxm = mx - x, dym = my - y;
        const d2 = dxm * dxm + dym * dym;
        const effR = baseR * rm[i];
        if (d2 < effR * effR) {
          const dist = Math.sqrt(d2) || 1;
          const fall = 1 - dist / effR;
          const f2 = fall * fall * (3 - 2 * fall) * sus[i];
          const orbAng = ph[i] + clk * ((ph[i] > Math.PI ? 1 : -1) * (0.65 + 0.55 * hold));
          const goalX = mx + Math.cos(orbAng) * haloR * hr[i];
          const goalY = my + Math.sin(orbAng) * haloR * hr[i];
          const gx = goalX - x, gy = goalY - y;
          const gd = Math.hypot(gx, gy) || 1;
          const att = Math.min(1, gd / (28 * dpr));
          vxi += ((gx / gd) * pullBase * f2 * att + mvx * dragGain * f2) * stepPull;
          vyi += ((gy / gd) * pullBase * f2 * att + mvy * dragGain * f2) * stepPull;
          const cDamp = 1 / (1 + (6.2 * f2) * dt);
          vxi *= cDamp;
          vyi *= cDamp;
          if (stage[i] === 0 && f2 > 0.25) stage[i] = 1;
        }
      }

      x += vxi * dt;
      y += vyi * dt;

      const err = Math.abs(tx - x) + Math.abs(ty - y);
      const spd = Math.hypot(vxi, vyi);
      if (err > maxErr) maxErr = err;
      velSum += spd;
      px[i] = x; py[i] = y; vx[i] = vxi; vy[i] = vyi;
    }

    es.energy = maxErr;
    es.avgVel = activeCnt > 0 ? (velSum / activeCnt) / dpr : 0;
    return es;
  }

  // --- Pointer simulation for the Canvas 2D fallback (arrays allocated on demand) ---
  let stochPool = null;
  function getStochasticProps(n) {
    if (stochPool && stochPool.cap >= n) return stochPool;
    const cap = Math.max(n, stochPool ? stochPool.cap * 2 : 32768);
    const rand = mulberry32(409 + cap * 17);
    const kSp = new Float32Array(cap);
    const dmp = new Float32Array(cap);
    const ph = new Float32Array(cap);
    const lin = new Float32Array(cap);
    const sus = new Float32Array(cap);
    const rm = new Float32Array(cap);
    const hr = new Float32Array(cap);
    for (let i = 0; i < cap; i++) {
      const r1 = rand(), r2 = rand(), r3 = rand(), r4 = rand();
      kSp[i] = 3.2 + r1 * Math.sqrt(r1) * 10.6;
      dmp[i] = 2.4 + rand() * 2.6;
      ph[i] = rand() * PI2;
      lin[i] = 0.04 + r2 * (0.85 + 0.15 * r2) * 0.42;
      sus[i] = 0.18 + r3 * (0.80 + 0.20 * r3) * 0.82;
      rm[i] = 0.54 + rand() * 0.94;
      hr[i] = 0.24 + Math.sqrt(r4) * 0.76;
    }
    stochPool = { cap, kSp, dmp, ph, lin, sus, rm, hr };
    return stochPool;
  }

  // CPU twin of the shader's pointerField, for the 2D fallback only (the GPU path never runs it).
  const FIELD_KIND = { magnet: 0, repel: 1, halo: 2, swirl: 3 };
  const fieldOut = [0, 0];
  function pointerFieldCpu(px, py, mx, my, ph, hr, kind, str, hold, clk) {
    const R = 135 * (1 + 0.35 * hold) * dpr;
    const dx = px - mx, dy = py - my;
    const dist = Math.hypot(dx, dy);
    if (dist >= R) return false;
    const f = 1 - dist / R;
    const f2 = f * f * (3 - 2 * f) * str * (1 + 0.6 * hold);
    if (kind === 2) {
      const orb = ph + clk * (ph > Math.PI ? 1.1 : -1.1);
      const ring = (22 + 34 * hr) * dpr;
      fieldOut[0] = (mx + Math.cos(orb) * ring - px) * 42 * f2;
      fieldOut[1] = (my + Math.sin(orb) * ring - py) * 42 * f2;
      return true;
    }
    if (dist < 1) return false;
    const g = (kind === 1 ? 850 : 720) * dpr * f2 / dist;
    if (kind === 1) { fieldOut[0] = dx * g; fieldOut[1] = dy * g; }
    else { fieldOut[0] = -dy * g; fieldOut[1] = dx * g; }
    return true;
  }

  function ensureSettledWake(plate, d) {
    const key = `${plate.raw.id}:${plate.dotsKey}:${d.count}`;
    if (!settledWake || settledWake.key !== key) {
      const sp = getStochasticProps(d.count);
      settledWake = {
        key, n: d.count,
        ox: new Float32Array(d.count), oy: new Float32Array(d.count),
        vx: new Float32Array(d.count), vy: new Float32Array(d.count),
        rel: new Float32Array(d.count),
        kSp: sp.kSp, dmp: sp.dmp, ph: sp.ph, lin: sp.lin, sus: sp.sus, rm: sp.rm, hr: sp.hr,
        energy: 0, avgVel: 0,
      };
    }
    return settledWake;
  }

  function ensureDriftWake(dp) {
    const n = dp.n;
    if (!driftWake || driftWake.n !== n) {
      const sp = getStochasticProps(n);
      driftWake = {
        n,
        ox: new Float32Array(n), oy: new Float32Array(n),
        vx: dp.initVx ? new Float32Array(dp.initVx) : new Float32Array(n),
        vy: dp.initVy ? new Float32Array(dp.initVy) : new Float32Array(n),
        prog: new Float32Array(n),
        rel: new Float32Array(n),
        kSp: sp.kSp, dmp: sp.dmp, ph: sp.ph, lin: sp.lin, sus: sp.sus, rm: sp.rm, hr: sp.hr,
        energy: 0, settledFrac: 0, avgVel: 0,
      };
    }
    return driftWake;
  }

  function stepSettledMagnetic(dt, plate) {
    const d = getHalftoneDots(plate);
    const sw = ensureSettledWake(plate, d);
    const { ox, oy, vx, vy, rel, kSp, dmp, ph, lin, sus, rm, hr } = sw;
    const hold = REDUCED ? 0 : cursor.holdBoost;
    const charge = REDUCED ? 0 : Math.max(cursor.charge, hold * 0.94);
    const fKind = FIELD_KIND[pointerMode] || 0;
    const fOn = fKind > 0 && fieldStr > 0.004 && !REDUCED;
    const canPull = fKind === 0 && (cursor.active || cursor.held) && !cursor.overUI && charge > 0.008;
    const mx = cursor.x, my = cursor.y, mvx = cursor.vx, mvy = cursor.vy;
    const baseR = (62 + 70 * charge) * (1 + 0.55 * hold) * dpr;
    const maxReach = fOn ? 135 * (1 + 0.35 * hold) * dpr : baseR * 1.5;
    const minX = mx - maxReach, maxX = mx + maxReach, minY = my - maxReach, maxY = my + maxReach;
    const pullBase = (86 + 175 * charge + 135 * hold) * dpr * charge;
    const dragGain = (0.30 + 0.20 * hold) * charge;
    const haloR = (34 + 46 * hold) * dpr;
    const maxOff = (fKind > 0 ? 300 : 115 + 65 * hold) * dpr;
    const stepPull = dt * 7.6;
    const clk = physicsClock;

    let maxDisp = 0;
    let velSum = 0;
    const xs = d.x, ys = d.y, n = d.count;
    for (let i = 0; i < n; i++) {
      let oxi = ox[i], oyi = oy[i], vxi = vx[i], vyi = vy[i], reli = rel[i];
      const px = xs[i] + oxi, py = ys[i] + oyi;
      const nearCur = (canPull || fOn) && px >= minX && px <= maxX && py >= minY && py <= maxY;
      if (!nearCur && oxi === 0 && oyi === 0 && vxi === 0 && vyi === 0) continue;

      let captured = false;
      let capF2 = 0;
      if (nearCur && fOn && pointerFieldCpu(px, py, mx, my, ph[i], hr[i], fKind, fieldStr, hold, clk)) {
        vxi += fieldOut[0] * dt; vyi += fieldOut[1] * dt;
      }
      if (nearCur && canPull) {
        const dx0 = mx - px, dy0 = my - py;
        const d2 = dx0 * dx0 + dy0 * dy0;
        const effR = baseR * rm[i];
        if (d2 < effR * effR) {
          captured = true;
          const dist = Math.sqrt(d2) || 1;
          const fall = 1 - dist / effR;
          const f2 = fall * fall * (3 - 2 * fall) * sus[i];
          capF2 = f2;
          const orbAng = ph[i] + clk * ((ph[i] > Math.PI ? 1 : -1) * (0.65 + 0.55 * hold));
          const goalX = mx + Math.cos(orbAng) * haloR * hr[i];
          const goalY = my + Math.sin(orbAng) * haloR * hr[i];
          const gx = goalX - px, gy = goalY - py;
          const gd = Math.hypot(gx, gy) || 1;
          const att = Math.min(1, gd / (28 * dpr));
          vxi += ((gx / gd) * pullBase * f2 * att + mvx * dragGain * f2) * stepPull;
          vyi += ((gy / gd) * pullBase * f2 * att + mvy * dragGain * f2) * stepPull;
          const targetRel = lin[i] * Math.min(1.15, 0.30 + f2 * 0.95 + hold * 0.35);
          if (targetRel > reli) reli = targetRel;
        }
      }

      const disp = Math.hypot(oxi, oyi);
      let kEff = kSp[i];
      let cDamp = dmp[i] + (captured ? 5.2 * capF2 : 0);
      if (fKind > 0) {
        kEff = 14 + 0.6 * kSp[i];
        cDamp = Math.max(9, 2 * Math.sqrt(kEff));
        reli = 0;
      } else if (!captured && disp > 0.4 * dpr) {
        if (reli > 0) {
          reli = Math.max(0, reli - dt);
          const holdFrac = reli / Math.max(0.05, lin[i]);
          kEff *= 0.12 + 0.88 * (1 - Math.min(1, holdFrac));
        }
        const eddyEnv = Math.min(1, disp / (28 * dpr)) * (0.38 + 0.62 * Math.min(1, reli / 0.20 + 0.28));
        const swirlAng = ph[i] + clk * 2.1 + (oxi * 0.014 - oyi * 0.014) / dpr;
        const turb = eddyEnv * 110 * dpr;
        const curlSpin = ((ph[i] > Math.PI ? 1 : -1) * 1.45) * eddyEnv;
        vxi += (Math.cos(swirlAng) * turb - oyi * curlSpin) * dt;
        vyi += (Math.sin(swirlAng) * turb + oxi * curlSpin) * dt;
      } else if (!captured) {
        reli = 0;
      }

      const xd = cDamp * dt;
      const damp = 1 / (1 + xd + 0.5 * xd * xd);
      vxi = (vxi - oxi * kEff * dt) * damp;
      vyi = (vyi - oyi * kEff * dt) * damp;
      oxi += vxi * dt;
      oyi += vyi * dt;

      const absDisp = Math.abs(oxi) + Math.abs(oyi);
      if (absDisp > maxOff) {
        const sc = maxOff / absDisp;
        oxi *= sc; oyi *= sc;
        vxi *= 0.5; vyi *= 0.5;
      }
      if (absDisp < 0.05 && Math.abs(vxi) + Math.abs(vyi) < 0.25) { oxi = 0; oyi = 0; vxi = 0; vyi = 0; reli = 0; }
      if (absDisp > maxDisp) maxDisp = absDisp;
      velSum += Math.hypot(vxi, vyi);
      ox[i] = oxi; oy[i] = oyi; vx[i] = vxi; vy[i] = vyi; rel[i] = reli;
    }
    sw.energy = maxDisp;
    sw.avgVel = n > 0 ? (velSum / n) / dpr : 0;
    return sw;
  }

  function stepDriftMagnetic(dt, dp, t) {
    const n = dp.n;
    const dw = ensureDriftWake(dp);
    const { ox, oy, vx, vy, prog, rel, kSp, dmp, ph, lin, sus, rm, hr } = dw;
    const hold = REDUCED ? 0 : cursor.holdBoost;
    const charge = REDUCED ? 0 : Math.max(cursor.charge, hold * 0.94);
    const fKind = FIELD_KIND[pointerMode] || 0;
    const fOn = fKind > 0 && fieldStr > 0.004 && !REDUCED;
    const canPull = fKind === 0 && (cursor.active || cursor.held) && !cursor.overUI && charge > 0.008;
    const mx = cursor.x, my = cursor.y, mvx = cursor.vx, mvy = cursor.vy;
    const baseR = (66 + 72 * charge) * (1 + 0.55 * hold) * dpr;
    const maxReach = fOn ? 135 * (1 + 0.35 * hold) * dpr : baseR * 1.5;
    const minX = mx - maxReach, maxX = mx + maxReach, minY = my - maxReach, maxY = my + maxReach;
    const pullBase = (86 + 175 * charge + 135 * hold) * dpr * charge;
    const dragGain = (0.30 + 0.20 * hold) * charge;
    const haloR = (34 + 46 * hold) * dpr;
    const maxOff = (fKind > 0 ? 300 : 115 + 65 * hold) * dpr;
    const stepPull = dt * 7.6;
    const invSpan = 1 / 0.64;
    const p0 = dp.shrinkEnd;
    const p1 = dp.bloomStart;
    const pSpan = Math.max(0.1, p1 - p0);
    const dur = Math.max(0.2, dp.dur || driftDur);
    const baseStep = dt / dur;
    const dsFactor = invSpan / dur;
    const clk = physicsClock;

    let maxDisp = 0;
    let settledCount = 0;
    let velSum = 0;
    for (let i = 0; i < n; i++) {
      let pt = prog[i];
      const rawU = (pt - dp.delay[i]) * invSpan;
      const moveRaw = (rawU - p0) / pSpan;
      const uClamped = Math.max(0, Math.min(1, moveRaw));
      const s = uClamped * uClamped * (3 - 2 * uClamped);
      const omt = 1 - s;
      const omt2 = omt * omt, s2 = s * s;
      const b0 = omt2 * omt, b1 = 3 * omt2 * s, b2 = 3 * omt * s2, b3 = s2 * s;
      const bx = b0 * dp.ax[i] + b1 * dp.c1x[i] + b2 * dp.c2x[i] + b3 * dp.bx[i];
      const by = b0 * dp.ay[i] + b1 * dp.c1y[i] + b2 * dp.c2y[i] + b3 * dp.by[i];
      let oxi = ox[i], oyi = oy[i], vxi = vx[i], vyi = vy[i], reli = rel[i];
      const px = bx + oxi, py = by + oyi;

      let captured = false;
      let capF2 = 0;
      if (fOn && px >= minX && px <= maxX && py >= minY && py <= maxY && pointerFieldCpu(px, py, mx, my, ph[i], hr[i], fKind, fieldStr, hold, clk)) {
        vxi += fieldOut[0] * dt; vyi += fieldOut[1] * dt;
      }
      if (canPull && px >= minX && px <= maxX && py >= minY && py <= maxY) {
        const dx0 = mx - px, dy0 = my - py;
        const d2 = dx0 * dx0 + dy0 * dy0;
        const effR = baseR * rm[i];
        if (d2 < effR * effR) {
          captured = true;
          const dist = Math.sqrt(d2) || 1;
          const fall = 1 - dist / effR;
          const f2 = fall * fall * (3 - 2 * fall) * sus[i];
          capF2 = f2;
          const orbAng = ph[i] + clk * ((ph[i] > Math.PI ? 1 : -1) * (0.65 + 0.55 * hold));
          const goalX = mx + Math.cos(orbAng) * haloR * hr[i];
          const goalY = my + Math.sin(orbAng) * haloR * hr[i];
          const gx = goalX - px, gy = goalY - py;
          const gd = Math.hypot(gx, gy) || 1;
          const att = Math.min(1, gd / (28 * dpr));
          vxi += ((gx / gd) * pullBase * f2 * att + mvx * dragGain * f2) * stepPull;
          vyi += ((gy / gd) * pullBase * f2 * att + mvy * dragGain * f2) * stepPull;
          const targetRel = lin[i] * Math.min(1.15, 0.30 + f2 * 0.95 + hold * 0.35);
          if (targetRel > reli) reli = targetRel;
        }
      }

      // Monotonic per-particle progression along the Bezier curve: slows smoothly while captured,
      // resumes forward progress gradually after release.
      if (captured) {
        pt = Math.min(1, pt + baseStep * Math.max(0.18, 1 - 0.78 * capF2 * charge));
      } else {
        const behind = Math.max(0, t - pt);
        pt = Math.min(1, pt + baseStep + Math.min(behind, baseStep * 0.45));
      }

      const disp = Math.hypot(oxi, oyi);
      let kEff = kSp[i];
      let cDamp = dmp[i] + (captured ? 5.6 * capF2 : 0);
      if (fKind > 0) {
        kEff = 14 + 0.6 * kSp[i];
        cDamp = Math.max(9, 2 * Math.sqrt(kEff));
        reli = 0;
      } else if (!captured && disp > 0.4 * dpr) {
        if (reli > 0) {
          reli = Math.max(0, reli - dt);
          const holdFrac = reli / Math.max(0.05, lin[i]);
          kEff *= 0.12 + 0.88 * (1 - Math.min(1, holdFrac));
        }
        const eddyEnv = Math.min(1, disp / (28 * dpr)) * (0.38 + 0.62 * Math.min(1, reli / 0.20 + 0.28));
        const swirlAng = ph[i] + clk * 2.1 + (oxi * 0.014 - oyi * 0.014) / dpr;
        const turb = eddyEnv * 110 * dpr;
        const curlSpin = ((ph[i] > Math.PI ? 1 : -1) * 1.45) * eddyEnv;
        vxi += (Math.cos(swirlAng) * turb - oyi * curlSpin) * dt;
        vyi += (Math.sin(swirlAng) * turb + oxi * curlSpin) * dt;
      } else if (!captured) {
        reli = 0;
      }

      const xd = cDamp * dt;
      const damp = 1 / (1 + xd + 0.5 * xd * xd);
      vxi = (vxi - oxi * kEff * dt) * damp;
      vyi = (vyi - oyi * kEff * dt) * damp;
      oxi += vxi * dt;
      oyi += vyi * dt;

      const absDisp = Math.abs(oxi) + Math.abs(oyi);
      if (absDisp > maxOff) {
        const sc = maxOff / absDisp;
        oxi *= sc; oyi *= sc;
        vxi *= 0.5; vyi *= 0.5;
      }
      if (absDisp < 0.05 && Math.abs(vxi) + Math.abs(vyi) < 0.25) { oxi = 0; oyi = 0; vxi = 0; vyi = 0; reli = 0; }
      if (absDisp > maxDisp) maxDisp = absDisp;

      // Analytical cubic-Bezier curve velocity + wake velocity for live HUD telemetry
      let cvx = 0, cvy = 0;
      if (moveRaw > 0 && moveRaw < 1) {
        const dsDt = 6 * uClamped * (1 - uClamped) * (dsFactor / pSpan);
        cvx = (3 * omt2 * (dp.c1x[i] - dp.ax[i]) + 6 * omt * s * (dp.c2x[i] - dp.c1x[i]) + 3 * s2 * (dp.bx[i] - dp.c2x[i])) * dsDt;
        cvy = (3 * omt2 * (dp.c1y[i] - dp.ay[i]) + 6 * omt * s * (dp.c2y[i] - dp.c1y[i]) + 3 * s2 * (dp.by[i] - dp.c2y[i])) * dsDt;
      }
      velSum += Math.hypot(cvx + vxi, cvy + vyi);

      const sAfter = ease((pt - dp.delay[i]) * invSpan);
      if (sAfter >= 0.96 && absDisp < 2.2 * dpr) settledCount++;
      ox[i] = oxi; oy[i] = oyi; vx[i] = vxi; vy[i] = vyi; prog[i] = pt; rel[i] = reli;
    }
    dw.energy = maxDisp;
    dw.settledFrac = settledCount / Math.max(1, n);
    dw.avgVel = n > 0 ? (velSum / n) / dpr : 0;
    return dw;
  }

  function updateKHud(ts) {
    if (!kHud) return;
    if (ts - hudLastMs < 75 && hudMoving === (hudAvgVel > 0.35 || stageMode !== "idle")) return;
    hudLastMs = ts;
    const isMoving = hudAvgVel > 0.35 || stageMode !== "idle" || cursor.held;
    hudMoving = isMoving;
    if (document.body.classList.contains("controls-open")) {
      const countStr = hudCount > 0 ? `${hudCount.toLocaleString()} dots` : "";
      if (isMoving) {
        const tag = activeEffectLabel ? ` · ${activeEffectLabel}` : "";
        kHud.textContent = gpuSim ? `${countStr}${tag}` : `${countStr} · ${hudAvgVel.toFixed(0)} px/s${tag}`;
      } else {
        kHud.textContent = countStr;
      }
    }
  }

  function compositeDots(count, fillFn) {
    const W = canvas.width;
    const H = canvas.height;
    const inkRgb = getInkRgb();
    const bgRgb = getBgRgb();
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    let drawn = 0;
    fillFn((x, y, r, a, _idx, tone) => {
      if (r < 0.35 * dpr || a < 0.05) return;
      drawn++;
      const cr = Math.round(bgRgb[0] + (inkRgb[0] - bgRgb[0]) * tone);
      const cg = Math.round(bgRgb[1] + (inkRgb[1] - bgRgb[1]) * tone);
      const cb = Math.round(bgRgb[2] + (inkRgb[2] - bgRgb[2]) * tone);
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, PI2);
      ctx.fill();
    });
    hudCount = drawn;
    ctx.restore();
  }

  function clearStage() {
    if (gpuSim) gpuSim.clear(canvas.width, canvas.height);
    else if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  let handoffRetryAt = 0;
  // Switch the GPU from entry/drift to settled physics without moving a single particle.
  function gpuHandoff(kind) {
    const plate = PLATES[activeIdx];
    if (!gpuSim || !plate || !plate.toneBytes) { gpuMode = 0; gpuUploadedKey = ""; return true; }
    const res = gpuSim.handoffToSettled(kind, kind === "drift" ? driftPairs : entrySim, dpr, 96 * dpr);
    if (!res) { gpuMode = 0; gpuUploadedKey = ""; return true; }
    if (!res.ok) return false;
    const d = getHalftoneDots(plate);
    gpuMode = 0;
    gpuUploadedKey = `s:${plate.raw.id}:${plate.dotsKey}:${d.count}`;
    if (res.maxOff > 0.3 * dpr) magCooldown = Math.max(magCooldown, 3.2); // keep stepping so stragglers glide home
    return true;
  }

  function ensureGpuSettled(plate) {
    if (!gpuSim || !plate || !plate.toneBytes) return 0;
    const d = getHalftoneDots(plate);
    const key = `s:${plate.raw.id}:${plate.dotsKey}:${d.count}`;
    if (gpuUploadedKey !== key || gpuMode !== 0) {
      gpuSim.uploadSettled(d);
      gpuUploadedKey = key;
      gpuMode = 0;
    }
    hudCount = d.count;
    return d.count;
  }

  function renderStage() {
    const plate = PLATES[activeIdx];
    if (!plate) { clearStage(); return; }

    if (gpuSim) {
      if (stageMode === "idle") {
        if (!ensureGpuSettled(plate)) { clearStage(); return; }
      }
      gpuSim.draw(canvas.width, canvas.height, getInkRgb(), getBgRgb(), 0.62 * dpr, {
        mode: gpuMode,
        dpr,
        elapsed: gpuElapsed,
        shrinkEnd: gpuShrinkEnd,
        bloomStart: gpuBloomStart,
      });
      return;
    }

    if (stageMode === "drift" && driftPairs) {
      const dp = driftPairs;
      const dw = driftWake && driftWake.n === dp.n ? driftWake : null;
      const ox = dw ? dw.ox : null;
      const oy = dw ? dw.oy : null;
      const prog = dw ? dw.prog : null;
      const invSpan = 1 / 0.64;
      const p0 = dp.shrinkEnd;
      const p1 = dp.bloomStart;
      const pSpan = Math.max(0.1, p1 - p0);
      const bSpan = Math.max(0.05, 1 - p1);
      compositeDots(dp.n, (emit) => {
        let out = 0;
        for (let i = 0; i < dp.n; i++) {
          const pT = prog ? prog[i] : animT;
          const u = Math.max(0, Math.min(1, (pT - dp.delay[i]) * invSpan));
          const moveU = Math.max(0, Math.min(1, (u - p0) / pSpan));
          const s = moveU * moveU * (3 - 2 * moveU);
          const omt = 1 - s;
          const omt2 = omt * omt, s2 = s * s;
          const b0 = omt2 * omt, b1 = 3 * omt2 * s, b2 = 3 * omt * s2, b3 = s2 * s;
          const x = b0 * dp.ax[i] + b1 * dp.c1x[i] + b2 * dp.c2x[i] + b3 * dp.bx[i] + (ox ? ox[i] : 0);
          const y = b0 * dp.ay[i] + b1 * dp.c1y[i] + b2 * dp.c2y[i] + b3 * dp.by[i] + (oy ? oy[i] : 0);
          const rMid = Math.max(0.55 * dpr, Math.min(dp.ar[i] || dp.br[i], 0.95 * dpr));
          let r;
          if (u < p0) {
            const p = p0 > 0 ? ease(u / p0) : 1;
            r = dp.ar[i] > 0 ? dp.ar[i] + (rMid - dp.ar[i]) * p : 0;
          } else if (u < p1) {
            const m = (u - p0) / pSpan;
            r = (dp.ar[i] > 0 ? rMid : rMid * m) * (1 - m) + (dp.br[i] > 0 ? rMid : rMid * (1 - m)) * m;
          } else {
            const p = ease((u - p1) / bSpan);
            r = dp.br[i] > 0 ? rMid + (dp.br[i] - rMid) * p : rMid * (1 - p);
          }
          if (r <= 0.28 * dpr) continue;
          const tone = dp.at[i] + (dp.bt[i] - dp.at[i]) * s;
          emit(x, y, r, 0.96, out++, tone);
        }
        return out;
      });
      return;
    }

    if (stageMode === "entry" && entrySim) {
      const es = entrySim;
      const tNow = es.elapsed;
      compositeDots(es.n, (emit) => {
        let out = 0;
        for (let i = 0; i < es.n; i++) {
          const local = tNow - es.delay[i];
          if (local <= 0) continue;
          const fade = Math.min(1, local * 4.5);
          const r = es.r[i] * (0.65 + 0.35 * fade);
          if (r > 0.25 * dpr) emit(es.px[i], es.py[i], r, 0.96 * fade, out++, es.tone[i]);
        }
        return out;
      });
      return;
    }

    const d = getHalftoneDots(plate);
    if (!d.count) { clearStage(); return; }

    const sw = settledWake && settledWake.n === d.count && settledWake.energy > 0.04 ? settledWake : null;
    const ox = sw ? sw.ox : null;
    const oy = sw ? sw.oy : null;
    compositeDots(d.count, (emit) => {
      for (let i = 0; i < d.count; i++) {
        emit(d.x[i] + (ox ? ox[i] : 0), d.y[i] + (oy ? oy[i] : 0), d.r[i], 0.96, i, d.tone[i]);
      }
      return d.count;
    });
  }

  function updateCredit(plate) {
    const r = plate.raw;
    const line = (cls, text) => { const el = document.createElement("span"); el.className = cls; el.textContent = text; return el; };
    const parts = [line("cr-title", r.title)];
    if (r.user) {
      parts.push(line("cr-meta", "Your photo"));
    } else {
      const who = [r.artist, r.date].filter(Boolean).join(", ");
      if (who) parts.push(line("cr-meta", who));
      const src = line("cr-src", [r.museum, r.rights].filter(Boolean).join(" · "));
      if (r.record) {
        const a = document.createElement("a");
        a.href = r.record;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Museum record";
        src.append(r.museum || r.rights ? " · " : "", a);
      }
      parts.push(src);
    }
    creditEl.replaceChildren(...parts);
  }

  function syncUI() {
    let activeBtn = null;
    plateGrp.querySelectorAll("button").forEach((b) => {
      const on = Number(b.dataset.idx) === activeIdx;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
      if (on) activeBtn = b;
    });
    if (plateCountEl) {
      plateCountEl.textContent = `${String(activeIdx + 1).padStart(2, "0")}/${String(PLATES.length).padStart(2, "0")}`;
    }
    if (activeBtn && document.body.classList.contains("controls-open")) {
      activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    autoBtn.classList.toggle("active", autoLoop);
    autoBtn.replaceChildren(mkSvg(autoLoop ? ICONS.pause : ICONS.play, 13));
    autoBtn.title = autoLoop ? "Pause auto-advance" : "Auto-advance";
    if (surfaceGrp) {
      surfaceGrp.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.val === surface));
    }
    if (pitchGrp) {
      pitchGrp.querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.val) === dotPitchCss));
    }
    if (edgeGrp) {
      edgeGrp.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.val === edgesMode));
    }
    if (entryGrp) {
      entryGrp.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.val === entryPref));
    }
    if (shiftGrp) {
      shiftGrp.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.val === shiftPref));
    }
    if (ptrGrp) {
      ptrGrp.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.val === pointerMode));
    }
  }

  function warmPlate(plate) {
    if (!plate) return;
    ensureTone(plate).then((p) => {
      if (!p || !p.toneBytes) return;
      if (!p.erodeState || !p.erodeState.mask) {
        setTimeout(() => {
          if (!p.erodeState) randomizeScrollErosion(p);
          else if (!p.erodeState.mask) bakeErosionMask(p);
          setTimeout(() => getHalftoneDots(p), 36);
        }, 24);
      } else if (!p.dotsCache) {
        setTimeout(() => getHalftoneDots(p), 24);
      }
    }).catch(() => {});
  }

  function scheduleIdleWarm(idx) {
    if (!REDUCED) setTimeout(getPairWorker, 900);
    const pool = getMatchedIndices();
    const pos = pool.indexOf(idx);
    if (pos >= 0 && pool.length > 1) {
      const next1 = pool[(pos + 1) % pool.length];
      const next2 = pool[(pos + 2) % pool.length];
      const prev1 = pool[(pos - 1 + pool.length) % pool.length];
      setTimeout(() => warmPlate(PLATES[next1]), 120);
      setTimeout(() => {
        warmPlate(PLATES[next2]);
        warmPlate(PLATES[prev1]);
      }, 520);
      return;
    }
    const n = PLATES.length;
    setTimeout(() => warmPlate(PLATES[(idx + 1) % n]), 120);
    setTimeout(() => {
      warmPlate(PLATES[(idx + 2) % n]);
      warmPlate(PLATES[(idx - 1 + n) % n]);
    }, 520);
  }

  // Plate changes in flight (tone loading, worker pairing): auto-advance waits for them.
  let navPending = 0;
  async function showPlate(idx, animate, opts = {}) {
    navPending++;
    try { await showPlateNow(idx, animate, opts); } finally { navPending--; }
  }

  async function showPlateNow(idx, animate, opts = {}) {
    const seq = ++loadSeq;
    const prevIdx = activeIdx;
    const prevPlate = PLATES[prevIdx];
    const nextPlate = PLATES[idx];
    if (!nextPlate) return;

    // Remember whether the current stage can supply a transition.
    const hadStage = !opts.forceEntry && (prevIdx !== idx) && (
      stageMode === "drift" || stageMode === "entry" || (prevPlate && prevPlate.toneBytes)
    );

    await ensureTone(nextPlate);
    if (seq !== loadSeq) return;

    // Capture the live positions after the next tone grid loads.
    let liveA = (animate && !REDUCED && hadStage) ? captureLiveDots() : null;

    // From rest the pairing (tens of ms on a large plate) runs in the worker; mid-motion it
    // stays in this task, so the captured positions cannot go stale.
    let pairsA = null, shiftModeA = null;
    if (liveA && liveA.count > 0 && stageMode === "idle" && !(settledWake && settledWake.energy > 0.02)) {
      const dotsB = getHalftoneDots(nextPlate);
      shiftModeA = opts.shiftMode || pickShiftMode();
      pairsA = await pairDotsAsync(liveA, dotsB, shiftModeA, opts.originX ?? null, opts.originY ?? null);
      if (seq !== loadSeq) return;
      // the stage was resized or set going while the worker ran: pair in place instead
      if (pairsA && (stageMode !== "idle" || PLATES[activeIdx] !== prevPlate || getHalftoneDots(nextPlate) !== dotsB)) { pairsA = null; liveA = captureLiveDots(); }
    }

    activeIdx = idx;
    if (opts.freshErosion !== false && (!nextPlate.erodeState || prevIdx === idx)) {
      randomizeScrollErosion(nextPlate);
    }
    updateCredit(nextPlate);
    syncUI();

    holdTimer = 0;
    settledWake = null;
    driftWake = null;
    entrySim = null;

    if (animate && !REDUCED && liveA && liveA.count > 0) {
      const dotsB = getHalftoneDots(nextPlate);
      const shiftMode = shiftModeA || opts.shiftMode || pickShiftMode();
      activeEffectLabel = shiftMode;
      driftPairs = pairsA || buildOrganicDriftPairs(liveA, dotsB, shiftMode, opts.originX ?? null, opts.originY ?? null);
      driftDur = driftPairs.dur || 3.0;
      if (gpuSim) {
        gpuSim.uploadDrift(driftPairs);
        gpuMode = 2;
        gpuUploadedKey = "";
        gpuShrinkEnd = driftPairs.shrinkEnd;
        gpuBloomStart = driftPairs.bloomStart;
        gpuDriftSettle = 0;
        hudCount = driftPairs.n;
      } else {
        driftWake = ensureDriftWake(driftPairs);
      }
      stageMode = "drift";
      animT = 0;
      kick();
    } else if (animate && !REDUCED) {
      driftPairs = null;
      const d = getHalftoneDots(nextPlate);
      const entryMode = pickEntryMode();
      activeEffectLabel = entryMode;
      entrySim = buildEntrySim(d, entryMode);
      if (gpuSim) {
        gpuSim.uploadEntry(entrySim);
        gpuMode = 1;
        gpuUploadedKey = "";
        gpuEntryKind = entryMode === "drop" ? 0 : entryMode === "fountain" ? 1 : entryMode === "storm" ? 2 : 3;
        gpuElapsed = 0;
        hudCount = entrySim.n;
      }
      stageMode = "entry";
      animT = 0;
      kick();
    } else {
      driftPairs = null;
      activeEffectLabel = "";
      stageMode = "idle";
      gpuMode = 0;
      gpuUploadedKey = "";
      animT = 1;
      hudAvgVel = 0;
      renderStage();
      updateKHud(performance.now());
      if (autoLoop) kick();
    }

    // Prepare a new erosion pattern for the departing plate.
    if (prevPlate && prevPlate !== nextPlate && prevPlate.toneBytes) {
      setTimeout(() => {
        if (PLATES[activeIdx] !== prevPlate) {
          randomizeScrollErosion(prevPlate);
          getHalftoneDots(prevPlate);
        }
      }, 1500);
    }

    scheduleIdleWarm(idx);
  }

  function stepPlate(dir, opts = {}) {
    const pool = getMatchedIndices();
    const pos = pool.indexOf(activeIdx);
    const nextIdx = pos >= 0
      ? pool[(pos + dir + pool.length) % pool.length]
      : pool[0];
    showPlate(nextIdx, true, { freshErosion: true, ...opts });
  }

  function advancePlate(opts = {}) {
    stepPlate(1, opts);
  }

  let pendingRelayout = null;
  function rebuildLayout(force = false) {
    const maxDpr = perfTier > 0 ? 1 : 2;
    const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const nextVw = window.innerWidth;
    const nextVh = window.innerHeight;
    if (!force && nextVw === vw && nextVh === vh && nextDpr === dpr) return;
    // Mobile browser chrome sliding in and out changes innerHeight by a few dozen px while the
    // canvas (100vh) does not change; relayout then would only reset the picture.
    if (!force && nextVw === vw && nextDpr === dpr && Math.abs(nextVh - vh) <= Math.max(140, vh * 0.18)) return;
    // Never reset an entrance or transition because of a resize or a quality step: finish it, then lay out.
    if (stageMode !== "idle" && gpuSim) { pendingRelayout = force ? "force" : (pendingRelayout || "soft"); return; }
    pendingRelayout = null;
    dpr = nextDpr;
    vw = nextVw;
    vh = nextVh;
    if (!pitchUserChosen) dotPitchCss = perfTier >= 2 ? 5.0 : perfTier === 1 ? 4.0 : (vw < 680 ? 2.5 : 3.0);
    canvas.width = Math.max(1, Math.round(vw * dpr));
    canvas.height = Math.max(1, Math.round(vh * dpr));
    for (const p of PLATES) p.dotsCache = null;
    settledWake = null;
    driftWake = null;
    driftPairs = null;
    entrySim = null;
    gpuUploadedKey = "";
    gpuMode = 0;
    if (stageMode !== "idle") {
      stageMode = "idle";
      animT = 1;
    }
    bakePaper();
    syncUI();
    renderStage();
  }

  // --- Controls Wiring ---
  function addPlateButton(p, idx) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "plate-item";
    b.setAttribute("role", "option");
    b.setAttribute("aria-selected", "false");
    b.dataset.idx = String(idx);
    const num = document.createElement("span");
    num.className = "plate-num";
    num.textContent = String(idx + 1).padStart(2, "0");
    const name = document.createElement("span");
    name.className = "plate-name";
    name.textContent = p.raw.short;
    b.append(num, name);
    if (p.raw.user) {
      b.classList.add("user-plate");
      b.dataset.user = "1";
      b.dataset.src = p.raw.src;
      b.title = "Your photo (this browser only)";
    }
    b.addEventListener("click", () => {
      if (idx === activeIdx) return;
      showPlate(idx, true, { freshErosion: true });
    });
    plateGrp.appendChild(b);
  }
  PLATES.forEach(addPlateButton);

  // --- Your photo: converted here (a 260 px darkness grid, like the museum tone files) and
  // added to this browser's list. Nothing is uploaded; sessionStorage keeps it for the tab.
  const USER_KEY = "dots-dots-dots:user-plates";
  let userSeq = 0;
  function b64FromBytes(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function pushUserPlate(rec) {
    const id = `user-${++userSeq}`;
    const raw = {
      id, user: true,
      seed: 41 + (idHash(id + rec.name) % 997),
      short: rec.name.length > 26 ? rec.name.slice(0, 25).trim() + "…" : rec.name,
      title: rec.name, artist: "Your photo", date: "",
      w: rec.w, h: rec.h, aspect: rec.w / Math.max(1, rec.h),
      subject: [0, 0, 1, 1], tone: null, src: rec.src,
    };
    const plate = {
      raw, w: raw.w, h: raw.h,
      toneW: rec.toneW, toneH: rec.toneH, toneBytes: rec.toneBytes, densityBytes: null,
      srcImg: null, srcPromise: null, erodeState: null, dotsCache: null, dotsKey: "",
    };
    buildDensityMap(plate);
    PLATES.push(plate);
    addPlateButton(plate, PLATES.length - 1);
    return PLATES.length - 1;
  }
  function saveUserPlates() {
    try {
      const list = PLATES.filter((p) => p.raw.user && p.raw.keep).map((p) => ({
        name: p.raw.title, w: p.raw.w, h: p.raw.h, src: p.raw.keep,
        toneW: p.toneW, toneH: p.toneH, tone: b64FromBytes(p.toneBytes),
      }));
      sessionStorage.setItem(USER_KEY, JSON.stringify(list));
    } catch (_) {}
  }
  function restoreUserPlates() {
    let list = [];
    try { list = JSON.parse(sessionStorage.getItem(USER_KEY) || "[]"); } catch (_) {}
    for (const r of Array.isArray(list) ? list : []) {
      if (!r || !r.tone || !r.src) continue;
      const idx = pushUserPlate({ name: r.name || "Your photo", w: r.w, h: r.h, src: r.src, toneW: r.toneW, toneH: r.toneH, toneBytes: decodeBase64Bytes(r.tone) });
      PLATES[idx].raw.keep = r.src;
    }
  }
  async function addUserPhoto(file) {
    if (!file || !/^image\//.test(file.type || "")) return;
    let im = null, w = 0, h = 0;
    try {
      im = await createImageBitmap(file, { imageOrientation: "from-image" });
      w = im.width; h = im.height;
    } catch (_) {
      im = await new Promise((res) => {
        const el = new Image();
        const url = URL.createObjectURL(file);
        el.onload = () => { URL.revokeObjectURL(url); res(el); };
        el.onerror = () => { URL.revokeObjectURL(url); res(null); };
        el.src = url;
      });
      if (im) { w = im.naturalWidth; h = im.naturalHeight; }
    }
    if (!im || !w || !h) return;
    // A copy at most 1600 px for Source mode (and the session copy); the tone grid comes from it.
    const k = Math.min(1, 1600 / Math.max(w, h));
    const cw = Math.max(2, Math.round(w * k)), ch = Math.max(2, Math.round(h * k));
    const cv = document.createElement("canvas");
    cv.width = cw; cv.height = ch;
    cv.getContext("2d").drawImage(im, 0, 0, cw, ch);
    if (im.close) im.close();
    const tmp = {};
    toneFromDrawable(tmp, cv, cw, ch);
    const keep = cv.toDataURL("image/jpeg", 0.86);
    const name = String(file.name || "Your photo").replace(/\.[a-z0-9]+$/i, "") || "Your photo";
    const idx = pushUserPlate({ name, w: cw, h: ch, src: keep, toneW: tmp.toneW, toneH: tmp.toneH, toneBytes: tmp.toneBytes });
    PLATES[idx].raw.keep = keep;
    saveUserPlates();
    syncUI();
    showPlate(idx, true, { freshErosion: true });
  }
  if (uploadBtn && uploadInput) {
    uploadBtn.addEventListener("click", () => uploadInput.click());
    uploadInput.addEventListener("change", () => {
      const f = uploadInput.files && uploadInput.files[0];
      uploadInput.value = "";
      if (f) addUserPhoto(f);
    });
  }
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  window.addEventListener("dragenter", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    document.body.classList.add("dropping");
  });
  window.addEventListener("dragover", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });
  window.addEventListener("dragleave", (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) document.body.classList.remove("dropping");
  });
  window.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove("dropping");
    const f = Array.from(e.dataTransfer.files || []).find((x) => /^image\//.test(x.type));
    if (f) addUserPhoto(f);
  });

  if (prevBtn) prevBtn.addEventListener("click", () => stepPlate(-1));
  nextBtn.addEventListener("click", () => advancePlate());
  autoBtn.addEventListener("click", () => {
    autoLoop = !autoLoop;
    holdTimer = 0;
    syncUI();
    if (autoLoop) kick();
  });
  replayBtn.addEventListener("click", () => {
    const p = PLATES[activeIdx];
    if (p) randomizeScrollErosion(p);
    showPlate(activeIdx, true, { forceEntry: true, freshErosion: false });
  });
  if (pitchGrp) {
    pitchGrp.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-val]");
      if (!btn) return;
      pitchUserChosen = true;
      dotPitchCss = PITCHES.includes(Number(btn.dataset.val)) ? Number(btn.dataset.val) : 3.0;
      for (const p of PLATES) p.dotsCache = null;
      settledWake = null;
      driftWake = null;
      gpuUploadedKey = "";
      stageMode = "idle";
      gpuMode = 0;
      syncUI();
      renderStage();
      updateKHud(performance.now());
    });
  }
  if (edgeGrp) {
    edgeGrp.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-val]");
      if (!btn) return;
      edgesMode = btn.dataset.val === "full" ? "full" : "rough";
      for (const p of PLATES) p.dotsCache = null;
      settledWake = null;
      driftWake = null;
      gpuUploadedKey = "";
      stageMode = "idle";
      gpuMode = 0;
      syncUI();
      renderStage();
      updateKHud(performance.now());
    });
  }
  if (entryGrp) {
    entryGrp.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-val]");
      if (!btn) return;
      entryPref = ENTRY_MODES.includes(btn.dataset.val) ? btn.dataset.val : "random";
      syncUI();
      showPlate(activeIdx, true, { forceEntry: true, freshErosion: false });
    });
  }
  if (ptrGrp) {
    ptrGrp.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-val]");
      if (!btn) return;
      pointerMode = POINTER_MODES.includes(btn.dataset.val) ? btn.dataset.val : "magnet";
      cursor.charge = 0;
      fieldStr = 0;
      syncUI();
      kick();
    });
  }
  if (shiftGrp) {
    shiftGrp.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-val]");
      if (!btn) return;
      shiftPref = SHIFT_MODES.includes(btn.dataset.val) ? btn.dataset.val : "random";
      syncUI();
      advancePlate();
    });
  }
  if (surfaceGrp) {
    surfaceGrp.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-val]");
      if (!btn || btn.dataset.val === surface) return;
      surface = btn.dataset.val === "dark" ? "dark" : "paper";
      document.documentElement.dataset.surface = surface;
      for (const p of PLATES) p.dotsCache = null;
      settledWake = null;
      gpuUploadedKey = "";
      if (stageMode === "idle") {
        driftWake = null;
        driftPairs = null;
        gpuMode = 0;
      }
      bakePaper();
      syncUI();
      renderStage();
      updateKHud(performance.now());
    });
  }

  const mobTabs = document.getElementById("mobTabs");
  const panelEl = document.getElementById("panel");
  if (mobTabs && panelEl) {
    mobTabs.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest("button[data-tab]");
      if (!btn) return;
      const tab = btn.dataset.tab;
      panelEl.dataset.mobTab = tab;
      mobTabs.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
    });
  }

  function setControlsOpen(open) {
    if (panelEl) {
      if (!open && panelEl.contains(document.activeElement)) kToggleBtn.focus();
      panelEl.inert = !open;
    }
    document.body.classList.toggle("controls-open", open);
    kToggleBtn.setAttribute("aria-expanded", String(open));
    hudLastMs = 0;
    updateKHud(performance.now());
    if (open) {
      const ab = plateGrp.querySelector("button.active");
      if (ab) ab.scrollIntoView({ behavior: "auto", block: "nearest" });
    }
  }
  function toggleControls() {
    setControlsOpen(!document.body.classList.contains("controls-open"));
  }
  kToggleBtn.addEventListener("click", toggleControls);

  let creditPinned = false;
  let creditHover = false;
  function syncCreditVisible() {
    creditEl.classList.toggle("on", creditPinned || creditHover);
    infoBtn.classList.toggle("active", creditPinned);
    infoBtn.setAttribute("aria-expanded", String(creditPinned));
  }
  infoBtn.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") { creditHover = true; syncCreditVisible(); }
  });
  infoBtn.addEventListener("pointerleave", () => {
    creditHover = false;
    syncCreditVisible();
  });
  infoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    creditPinned = !creditPinned;
    if (!creditPinned) creditHover = false;
    syncCreditVisible();
  });

  // Double-click (mouse) advances plate smoothly with click-point ripple origin & live velocity handoff
  canvas.addEventListener("dblclick", (e) => {
    cursor.held = false;
    cursor.holdBoost = 0;
    cursor.charge *= 0.2;
    advancePlate({ originX: e.clientX * dpr, originY: e.clientY * dpr });
  });

  // --- Mouse and touch input through pointer events ---
  let tapDownMs = 0, tapDownX = 0, tapDownY = 0;
  let lastTapMs = 0, lastTapX = 0, lastTapY = 0;

  function onPointer(cx, cy, target) {
    const overUI = Boolean(target && target.closest && target.closest("#panel, #topRight"));
    cursor.overUI = overUI;
    if (overUI && !cursor.held) { cursor.speed = 0; return; }
    const nx = cx * dpr;
    const ny = cy * dpr;
    const now = performance.now();
    const dt = Math.max(0.004, Math.min(0.05, (now - (cursor.lastMoveMs || now - 16)) / 1000));
    if (cursor.active) {
      cursor.vx = cursor.vx * 0.42 + ((nx - cursor.x) / dt) * 0.58;
      cursor.vy = cursor.vy * 0.42 + ((ny - cursor.y) / dt) * 0.58;
      cursor.speed = Math.hypot(cursor.vx, cursor.vy);
      const instant = Math.min(1, cursor.speed / (1100 * dpr));
      cursor.charge = Math.max(cursor.charge, instant);
    } else {
      cursor.vx = 0;
      cursor.vy = 0;
      cursor.speed = 0;
    }
    cursor.x = nx;
    cursor.y = ny;
    cursor.active = true;
    cursor.lastMoveMs = now;
    if (!REDUCED) kick();
  }

  window.addEventListener("pointermove", (e) => {
    if (!e.isPrimary) return;
    onPointer(e.clientX, e.clientY, e.target);
  }, { passive: true });

  window.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    const overUI = Boolean(e.target && e.target.closest && e.target.closest("#panel, #topRight"));
    cursor.overUI = overUI;
    if (!overUI && creditPinned) {
      creditPinned = false;
      creditHover = false;
      syncCreditVisible();
    }
    if (overUI) return;
    if (e.pointerType === "touch") {
      tapDownMs = performance.now();
      tapDownX = e.clientX;
      tapDownY = e.clientY;
    }
    onPointer(e.clientX, e.clientY, e.target);
    if (!REDUCED) {
      cursor.held = true;
      cursor.charge = Math.max(cursor.charge, 0.36);
      kick();
    }
  }, { passive: true });

  const releaseHold = (e) => {
    if (e && e.isPrimary === false) return;
    if (e && e.pointerType === "touch" && tapDownMs) {
      const now = performance.now();
      const dur = now - tapDownMs;
      const moved = Math.hypot(e.clientX - tapDownX, e.clientY - tapDownY);
      tapDownMs = 0;
      const overUI = Boolean(e.target && e.target.closest && e.target.closest("#panel, #topRight"));
      if (!overUI && dur < 260 && moved < 18) {
        if (now - lastTapMs < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 44) {
          lastTapMs = 0;
          cursor.held = false;
          cursor.holdBoost = 0;
          cursor.charge = 0;
          advancePlate({ originX: e.clientX * dpr, originY: e.clientY * dpr });
        } else {
          lastTapMs = now;
          lastTapX = e.clientX;
          lastTapY = e.clientY;
        }
      }
      cursor.active = false;
    }
    cursor.held = false;
    cursor.speed = 0;
    if (!REDUCED && ((settledWake && settledWake.energy > 0.05) || (driftWake && driftWake.energy > 0.05) || entrySim)) kick();
  };
  window.addEventListener("pointerup", releaseHold, { passive: true });
  window.addEventListener("pointercancel", (e) => { tapDownMs = 0; cursor.active = false; releaseHold(e); }, { passive: true });
  window.addEventListener("blur", () => { tapDownMs = 0; cursor.active = false; releaseHold(); }, { passive: true });
  window.addEventListener("pointerleave", (e) => {
    if (e.isPrimary === false) return;
    cursor.active = false;
    cursor.held = false;
    cursor.speed = 0;
  }, { passive: true });

  // Whether the focused control was last reached by pointer (true) or keyboard (false).
  let focusByPointer = true;
  window.addEventListener("pointerdown", () => { focusByPointer = true; }, { capture: true, passive: true });
  window.addEventListener("keydown", (e) => {
    const t = e.target;
    if (t && (t.tagName === "SELECT" || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.key === "Tab") focusByPointer = false;
    // Space on a control reached by keyboard activates that control; after a mouse click it still turns the plate.
    if (e.key === " " && !focusByPointer && t && t.closest && t.closest("button, a")) return;
    if (e.key === "Escape") {
      if (creditPinned) { creditPinned = false; creditHover = false; syncCreditVisible(); }
      if (document.body.classList.contains("controls-open")) setControlsOpen(false);
    } else if (e.key === "k" || e.key === "K") toggleControls();
    else if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); advancePlate(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); stepPlate(-1); }
  });

  // --- Animation Loop ---
  let rafId = 0;
  const rendererLabel = gpuSim ? "WebGL2 GPU" : "2D";
  function setIdleStatus() {
    if (fpsLine) fpsLine.textContent = `${rendererLabel} · idle`;
  }
  function kick() {
    if (!rafId && !document.hidden) {
      lastTs = 0;
      fpsFrames = 0;
      fpsLastMs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick(ts) {
    rafId = 0;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    physicsClock += dt;

    fpsFrames++;
    if (ts - fpsLastMs >= 600) {
      const fps = Math.round((fpsFrames * 1000) / Math.max(1, ts - fpsLastMs));
      fpsLine.textContent = `${fps} fps · ${rendererLabel}`;
      fpsFrames = 0;
      fpsLastMs = ts;
      if (!pitchUserChosen && stageMode !== "idle" && fps > 0 && fps < 26 && perfTier < 2) {
        slowWindows++;
        if (slowWindows >= 2) {
          slowWindows = 0;
          perfTier++;
          rebuildLayout(true);
        }
      } else if (fps >= 32) {
        slowWindows = 0;
      }
    }

    if (cursor.held && !REDUCED) {
      cursor.holdBoost += (1 - cursor.holdBoost) * (1 - Math.exp(-3.4 * dt));
    } else {
      cursor.holdBoost *= Math.exp(-5.4 * dt);
      if (cursor.holdBoost < 0.004) cursor.holdBoost = 0;
    }

    if (performance.now() - cursor.lastMoveMs > 34) {
      cursor.vx *= Math.exp(-10 * dt);
      cursor.vy *= Math.exp(-10 * dt);
      cursor.speed = Math.hypot(cursor.vx, cursor.vy);
      if (cursor.held && !REDUCED) {
        const holdTarget = 0.42 + 0.58 * cursor.holdBoost;
        cursor.charge += (holdTarget - cursor.charge) * (1 - Math.exp(-7 * dt));
      } else {
        cursor.charge *= Math.exp(-3.6 * dt);
        if (cursor.charge < 0.004) cursor.charge = 0;
      }
    } else {
      const moveCharge = Math.min(1, cursor.speed / (1100 * dpr));
      const targetC = cursor.held ? Math.max(moveCharge, 0.42 + 0.58 * cursor.holdBoost) : moveCharge;
      cursor.charge += (targetC - cursor.charge) * (1 - Math.exp(-14 * dt));
    }

    // Repel / halo / swirl: on while the pointer is over the stage, let go after 4 s at rest.
    const fieldKind = FIELD_KIND[pointerMode] || 0;
    const fieldOn = fieldKind > 0 && !REDUCED && cursor.active && !cursor.overUI &&
      (cursor.held || performance.now() - cursor.lastMoveMs < 4000);
    fieldStr += ((fieldOn ? 1 : 0) - fieldStr) * (1 - Math.exp(-(fieldOn ? 8 : 2.5) * dt));
    if (fieldStr < 0.004) fieldStr = 0;
    const fieldBusy = fieldStr > 0.02;

    let keepAlive = false;
    let needRender = false;
    const plate = PLATES[activeIdx];
    const hold = REDUCED ? 0 : cursor.holdBoost;
    const charge = REDUCED ? 0 : Math.max(cursor.charge, hold * 0.94);
    const canPull = fieldKind === 0 && (cursor.active || cursor.held) && !cursor.overUI && charge > 0.008;

    if (gpuSim) {
      // --- Advance the WebGL2 simulation ---
      const tfParams = {
        mode: gpuMode,
        entryKind: gpuEntryKind,
        dt,
        clk: physicsClock,
        dpr,
        elapsed: gpuElapsed,
        animT,
        dur: driftDur,
        shrinkEnd: gpuShrinkEnd,
        bloomStart: gpuBloomStart,
        floorY: canvas.height + 28 * dpr,
        mx: cursor.x,
        my: cursor.y,
        mvx: cursor.vx,
        mvy: cursor.vy,
        charge,
        hold,
        canPull,
        fieldKind,
        fieldStr,
      };
      if (stageMode === "entry" && entrySim) {
        gpuElapsed += dt;
        tfParams.elapsed = gpuElapsed;
        gpuSim.step(tfParams);
        needRender = true;
        hudAvgVel = 1;
        if (gpuElapsed > 3.6 && !cursor.held && !fieldBusy && ts >= handoffRetryAt) {
          if (gpuHandoff("entry")) {
            stageMode = "idle";
            entrySim = null;
            activeEffectLabel = "";
            hudAvgVel = 0;
          } else {
            handoffRetryAt = ts + 250;
            keepAlive = true;
          }
        } else {
          keepAlive = true;
        }
      } else if (stageMode === "drift" && driftPairs) {
        animT = Math.min(1, animT + dt / driftDur);
        tfParams.animT = animT;
        gpuSim.step(tfParams);
        needRender = true;
        hudAvgVel = 1;
        if (animT >= 1 && !cursor.held && !fieldBusy) gpuDriftSettle += dt;
        else gpuDriftSettle = 0;
        if (animT < 1 || gpuDriftSettle < 0.7 || cursor.held || fieldBusy || ts < handoffRetryAt) {
          keepAlive = true;
        } else if (!gpuHandoff("drift")) {
          handoffRetryAt = ts + 250;
          keepAlive = true;
        } else {
          stageMode = "idle";
          driftPairs = null;
          activeEffectLabel = "";
          hudAvgVel = 0;
        }
      } else if (plate && plate.toneBytes) {
        if (canPull || cursor.held || cursor.holdBoost > 0.006 || cursor.charge > 0.006 || fieldStr > 0) {
          magCooldown = 2.6;
        }
        if (magCooldown > 0) {
          ensureGpuSettled(plate);
          tfParams.mode = 0;
          gpuSim.step(tfParams);
          magCooldown = Math.max(0, magCooldown - dt);
          needRender = true;
          keepAlive = true;
          hudAvgVel = 1;
        } else {
          hudAvgVel = 0;
        }
        if (autoLoop && !cursor.held) {
          holdTimer += dt;
          keepAlive = true;
          if (holdTimer >= 6.5 && !navPending) { holdTimer = 0; advancePlate(); }
        }
      }
    } else if (stageMode === "entry" && entrySim) {
      const es = stepEntrySim(dt, entrySim);
      hudAvgVel = es.avgVel;
      needRender = true;
      if ((es.energy < 0.75 * dpr && es.avgVel < 1.2 && es.elapsed > 1.2) || es.elapsed > 5.0) {
        stageMode = "idle";
        entrySim = null;
        activeEffectLabel = "";
        hudAvgVel = 0;
      } else {
        keepAlive = true;
      }
    } else if (stageMode === "drift" && driftPairs) {
      animT = Math.min(1, animT + dt / driftDur);
      const dw = stepDriftMagnetic(dt, driftPairs, animT);
      hudAvgVel = dw.avgVel;
      needRender = true;
      if (animT < 1 || dw.energy > 0.35 || dw.settledFrac < 0.90 || cursor.held || fieldBusy) {
        keepAlive = true;
      } else {
        stageMode = "idle";
        driftPairs = null;
        driftWake = null;
        activeEffectLabel = "";
        hudAvgVel = 0;
      }
    } else if (plate && plate.toneBytes) {
      const had = settledWake && settledWake.energy > 0.05;
      if (had || cursor.charge > 0.006 || cursor.held || cursor.holdBoost > 0.006 || fieldStr > 0) {
        const sw = stepSettledMagnetic(dt, plate);
        hudAvgVel = sw.avgVel;
        needRender = true;
        if (sw.energy > 0.05 || cursor.charge > 0.006 || cursor.held || cursor.holdBoost > 0.006 || fieldStr > 0) keepAlive = true;
        else hudAvgVel = 0;
      } else {
        hudAvgVel = 0;
      }
      if (autoLoop && !cursor.held) {
        holdTimer += dt;
        keepAlive = true;
        if (holdTimer >= 6.5 && !navPending) { holdTimer = 0; advancePlate(); }
      }
    }

    if (pendingRelayout && stageMode === "idle" && cursor.charge < 0.01 && !cursor.held) {
      const f = pendingRelayout === "force";
      pendingRelayout = null;
      rebuildLayout(f);
      needRender = true;
    }
    if (needRender) renderStage();
    updateKHud(ts);
    if (cursor.charge > 0.004 || cursor.held || cursor.holdBoost > 0.004 || fieldStr > 0) keepAlive = true;
    if (autoLoop) keepAlive = true; // the slideshow timer lives in this loop
    if (keepAlive && !document.hidden) rafId = requestAnimationFrame(tick);
    else if (!keepAlive) setIdleStatus();
  }

  function boot() {
    document.documentElement.dataset.surface = surface;
    setIdleStatus();
    if (PARAMS.get("k") === "1") setControlsOpen(true);

    rebuildLayout(true);
    restoreUserPlates();
    const reqPlate = PARAMS.get("plate");
    const pool = getMatchedIndices();
    const museumPool = pool.filter((i) => !PLATES[i].raw.user);
    let startIdx = reqPlate
      ? PLATES.findIndex((p) => p.raw.id === reqPlate)
      : (museumPool.length ? museumPool : pool)[Math.floor(Math.random() * (museumPool.length || pool.length))];
    if (startIdx < 0) startIdx = pool[Math.floor(Math.random() * pool.length)];

    showPlate(startIdx, reqEntry !== "0", { forceEntry: true, freshErosion: true });

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => rebuildLayout(false), 120);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      else if (!document.hidden) { renderStage(); if (stageMode !== "idle" || pendingRelayout || autoLoop) kick(); }
    });
  }

  boot();
})();
