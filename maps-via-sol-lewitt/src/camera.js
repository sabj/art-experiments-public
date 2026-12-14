const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const ease = value => value * value * (3 - 2 * value);
const mix = (a, b, amount) => a + (b - a) * amount;
// Magnification is perceived as a ratio: halfway from 4x to 16x is 8x.
const mixZoom = (a, b, amount) => amount <= 0 ? a : amount >= 1 ? b
  : a * Math.exp(Math.log(b / a) * amount);
const mixAngle = (a, b, amount) => {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * amount;
};

// The widest authored composition still reads as an unfinished regional map.
// Below this the focal geography collapses into a bright speck inside the
// survey field, so every zoom input shares this floor.
export const MIN_ZOOM = 1.25;
// The production map keeps its authored regional range. The isolated story
// study opts into a closer inspection camera without changing normal framing.
export const MAX_ZOOM = globalThis.location?.search.includes('storylab=1')
  ? 1280 : 24;

// A home is an authored geographic composition, not a pair of desktop/mobile
// zoom constants. Boston is the first hybrid frame: the author supplies its
// axis, visual anchor, and meaningful edge geography; the camera fits those
// facts into the unobscured part of the current viewport.
const HYBRID_HOME = Object.freeze({
  boston: Object.freeze({
    // Local camera metres. The place packet is seeded at [-398, -583], so the
    // geographic centre of Boston lands at [398, 583] after uOrigin is removed.
    anchor: Object.freeze([398, 583]),
    rotation: 0,
    pitch: .52,
    // Corresponding wide/core points let a narrow screen crop optional regional
    // context without shrinking the actual city. Wide frames retain the full
    // Charles-to-harbor gesture; portrait frames retain Harvard/Cambridge,
    // Back Bay, downtown, and enough harbor to balance the city on a phone.
    framePairs: Object.freeze([
      Object.freeze([Object.freeze([-5_500, 1_300]), Object.freeze([-6_000, 2_700])]),
      Object.freeze([Object.freeze([398, 4_500]), Object.freeze([-1_600, 5_000])]),
      Object.freeze([Object.freeze([4_500, 800]), Object.freeze([5_200, 1_500])]),
      Object.freeze([Object.freeze([600, -3_800]), Object.freeze([700, -5_000])]),
      Object.freeze([Object.freeze([-1_560, -611]), Object.freeze([-1_560, -611])]),
    ]),
    landscapeTarget: Object.freeze([.52, .38]),
    portraitTarget: Object.freeze([.50, .60]),
  }),
});

// Authored homes from the last-known-good responsive framing. Rotation is the
// deliberate per-place correction; the projection supplies the isometric
// vertical squash without changing the geography's orientation.
const HOME = Object.freeze({
  'redwood-city': Object.freeze({
    landscapeZoom: 3.05, portraitZoom: 3.05, rotation: -.38,
    // The home is an estuary composition, not a Pacific-ocean composition:
    // keep the peninsula left of centre so the Bay carries comparable weight.
    centerX: 1_000, centerY: -13_000,
    portraitCenterX: 9_000, portraitCenterY: -11_500,
    // A closer inspection has a different geographic subject. Ease toward
    // San Bruno Mountain as magnification rises instead of zooming deeper into
    // the wide frame's deliberately east-shifted negative space.
    zoomFocusX: -1_350, zoomFocusY: -10_100,
  }),
  'new-haven': Object.freeze({
    landscapeZoom: 11.20, portraitZoom: 11.60, rotation: 0,
    centerX: 0, centerY: 0,
  }),
  boston: Object.freeze({
    // Fallback values for environments without a measurable viewport. Normal
    // rendering uses the authored hybrid fit below.
    landscapeZoom: 14, portraitZoom: 17, rotation: 0,
    centerX: 0, centerY: 0,
  }),
  'new-york': Object.freeze({
    // Keep the harbor diagonal, but let Manhattan carry the composition
    // instead of reading as a small bright mark in a regional survey.
    landscapeZoom: 7.70, portraitZoom: 8.40, rotation: -Math.PI / 4,
    centerX: -350, centerY: -800,
  }),
});

// The opt-in city study is a different authored composition, not a camera
// move layered on top of the regional map.  Starting from HOME and asking the
// SVG overlay to zoom again after hold produced the conspicuous
// load-out/zoom-in beat.  Story framing now belongs to the camera from frame
// one and remains the sole destination used by place transitions.
const STORY_HOME = Object.freeze({
  'redwood-city': Object.freeze({
    // The Bay packet contains two distant authored districts. A midpoint
    // camera made both of them tiny and then forced the first landmark click
    // to perform the real composition. Boot directly into the featured San
    // Francisco study; Stanford remains an explicit, close camera target.
    landscapeZoom: 14.5, portraitZoom: 13.0, rotation: -.32,
    centerX: 900, centerY: 450, pitch: .50,
    landscapeSeatX: 0, portraitSeatX: 0,
    landscapeSeatY: -.08, portraitSeatY: -.16,
  }),
  'new-haven': Object.freeze({
    // One campus composition: Trumbull remains the heart, while Sterling,
    // Old Campus, the Green, and the beginning of Hillhouse all stay legible.
    // The former 300x inspection view made ordinary houses larger than the
    // street network and could not read as Yale or New Haven.
    landscapeZoom: 176, portraitZoom: 152, rotation: -.18,
    centerX: 95, centerY: 20, pitch: .56,
    landscapeSeatX: -.10, portraitSeatX: -.10,
    landscapeSeatY: -.03, portraitSeatY: -.08,
  }),
  boston: Object.freeze({
    landscapeZoom: 34, portraitZoom: 31, rotation: -.08,
    centerX: -680, centerY: -340, pitch: .42,
    landscapeSeatX: -.05, portraitSeatX: -.05,
    landscapeSeatY: -.04, portraitSeatY: -.10,
  }),
  'new-york': Object.freeze({
    // Hold Downtown Brooklyn and Manhattan through roughly 125th in the same
    // opening survey. Landmark clicks can still take the closer 72x view.
    landscapeZoom: 22, portraitZoom: 20, rotation: -.04,
    centerX: -1_200, centerY: -1_200, pitch: .34,
    landscapeSeatX: 0, portraitSeatX: 0,
    landscapeSeatY: -.02, portraitSeatY: -.08,
  }),
});

const storyStudy = globalThis.location?.search.includes('storylab=1');

const portraitAmount = (width, height) => {
  const aspect = Math.max(1, Number(width) || 1)
    / Math.max(1, Number(height) || 1);
  const q = clamp((aspect - .46) / (1.22 - .46), 0, 1);
  return 1 - ease(q);
};

const compactCompositionAmount = (width, height) => {
  const aspect = Math.max(1, Number(width) || 1)
    / Math.max(1, Number(height) || 1);
  // A square is already a compact composition. Waiting until phone portrait
  // to remove optional regional context made tablets look like zoomed-out
  // desktop maps, despite having half the horizontal storytelling room.
  const q = clamp((aspect - .70) / (1.65 - .70), 0, 1);
  return 1 - ease(q);
};

const safeViewport = (width, height) => {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  // Mobile stacks the controls; short touch landscapes use taller controls.
  // Reserve their actual territory rather than moving the map by breakpoint.
  const narrow = clamp((720 - w) / 330, 0, 1);
  const short = clamp((520 - h) / 180, 0, 1);
  const obstruction = Math.max(narrow, short);
  const side = mix(.035, .045, narrow);
  return Object.freeze({
    left: side,
    right: 1 - side,
    top: .065 + .105 * obstruction,
    bottom: .95,
  });
};

const hybridHome = (source, width, height) => {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const basis = Math.min(w, h);
  const compact = compactCompositionAmount(w, h);
  const safe = safeViewport(w, h);
  const targetX = mix(source.landscapeTarget[0], source.portraitTarget[0], compact);
  // A short landscape needs the subject below its controls even though it is
  // not portrait. This is a continuous safe-area correction, not a new crop.
  const short = clamp((520 - h) / 180, 0, 1);
  const targetY = mix(
    mix(source.landscapeTarget[1], .58, short),
    source.portraitTarget[1], compact,
  );
  const seatX = targetX * 2 - 1;
  const seatY = 1 - targetY * 2;
  const left = safe.left * 2 - 1;
  const right = safe.right * 2 - 1;
  const top = 1 - safe.top * 2;
  const bottom = 1 - safe.bottom * 2;
  const c = Math.cos(source.rotation), s = Math.sin(source.rotation);
  let zoom = Infinity;

  for (const pair of source.framePairs) {
    const pointX = mix(pair[0][0], pair[1][0], compact) - source.anchor[0];
    const pointY = mix(pair[0][1], pair[1][1], compact) - source.anchor[1];
    const turnedX = pointX * c - pointY * s;
    const turnedY = pointX * s + pointY * c;
    const clipX = turnedX / 76_000 * basis / w;
    const clipY = turnedY * source.pitch / 76_000 * basis / h;
    if (clipX < 0) zoom = Math.min(zoom, (seatX - left) / -clipX);
    if (clipX > 0) zoom = Math.min(zoom, (right - seatX) / clipX);
    if (clipY < 0) zoom = Math.min(zoom, (seatY - bottom) / -clipY);
    if (clipY > 0) zoom = Math.min(zoom, (top - seatY) / clipY);
  }

  zoom = clamp(zoom * .97, MIN_ZOOM, MAX_ZOOM);
  return Object.freeze({
    zoom,
    homeZoom: zoom,
    rotation: source.rotation,
    centerX: source.anchor[0],
    centerY: source.anchor[1],
    seatX,
    seatY,
    pitch: source.pitch,
  });
};

export const responsiveHome = (place, width, height) => {
  if (!storyStudy && HYBRID_HOME[place]) {
    return hybridHome(HYBRID_HOME[place], width, height);
  }
  const source = storyStudy
    ? STORY_HOME[place] || STORY_HOME['redwood-city']
    : HOME[place] || HOME['redwood-city'];
  const portrait = portraitAmount(width, height);
  const nySquash = !storyStudy && place === 'new-york' ? 1 + .30 * portrait : 1;
  const zoom = mix(source.landscapeZoom, source.portraitZoom, portrait);
  return Object.freeze({
    zoom,
    // Ink quieting is authored relative to this composition, not an absolute
    // zoom number. It therefore stays consistent across aspect ratios.
    homeZoom: zoom,
    rotation: source.rotation,
    centerX: mix(source.centerX, source.portraitCenterX ?? source.centerX, portrait),
    centerY: mix(source.centerY, source.portraitCenterY ?? source.centerY, portrait),
    zoomFocusX: source.zoomFocusX,
    zoomFocusY: source.zoomFocusY,
    // Narrow frames keep real sky above the plate instead of vertically
    // centering and shrinking the old composition.
    seatX: mix(source.landscapeSeatX ?? 0, source.portraitSeatX ?? 0, portrait),
    seatY: mix(source.landscapeSeatY ?? -.10,
      source.portraitSeatY ?? -.26, portrait),
    pitch: (source.pitch ?? .52) * nySquash,
  });
};

const interpolateView = (from, to, amount) => ({
  zoom: mixZoom(from.zoom, to.zoom, amount),
  homeZoom: mixZoom(from.homeZoom ?? from.zoom, to.homeZoom ?? to.zoom, amount),
  rotation: mixAngle(from.rotation, to.rotation, amount),
  centerX: mix(from.centerX, to.centerX, amount),
  centerY: mix(from.centerY, to.centerY, amount),
  seatX: mix(from.seatX, to.seatX, amount),
  seatY: mix(from.seatY, to.seatY, amount),
  pitch: mix(from.pitch, to.pitch, amount),
});

export class CameraController {
  #current;
  #target;
  #home;
  #place;
  #viewport;
  #homing = null;
  #keys = new Set();
  #lastAt;
  #driftPhase = 0;
  #driftAmount = 0;
  #interaction = 0;
  #activeUntil = 0;
  #manual = false;

  constructor(view, place, now = performance.now(), viewport = {}) {
    this.#place = place;
    this.#viewport = {
      width: viewport.width || globalThis.innerWidth || 1,
      height: viewport.height || globalThis.innerHeight || 1,
    };
    this.#home = responsiveHome(place,
      this.#viewport.width, this.#viewport.height);
    // Beginning at a generic camera and correcting on frame two is itself a
    // visible first-load pop, so boot directly into the authored home.
    this.#current = { ...this.#home };
    this.#target = { ...this.#home };
    this.#lastAt = now;
  }

  get view() { return Object.freeze({ ...this.#current }); }
  get target() { return Object.freeze({ ...this.#target }); }
  get home() { return Object.freeze({ ...this.#home }); }

  press(key) { this.#keys.add(key); }
  release(key) { this.#keys.delete(key); }
  clearKeys() { this.#keys.clear(); }

  setZoom(value) {
    this.#homing = null;
    this.#manual = true;
    this.#activeUntil = performance.now() + 180;
    this.#aimZoom(value);
  }

  nudgeZoom(factor) { this.setZoom(this.#target.zoom * factor); }

  #aimZoom(value, target = this.#target) {
    target.zoom = clamp(value, MIN_ZOOM, MAX_ZOOM);
    if (!storyStudy) {
      // As a portrait map retreats, seat its geographic anchor lower so the
      // regional silhouette fills the bottom instead of floating mid-page.
      // Use relative zoom and a smooth aspect blend, not a phone breakpoint.
      // The existing framing spring lets this trail the zoom in a soft swoop.
      const portrait = portraitAmount(this.#viewport.width, this.#viewport.height);
      const retreat = ease(clamp(Math.log(this.#home.zoom / target.zoom)
        / Math.log(3), 0, 1));
      target.seatY = mix(this.#home.seatY, Math.min(this.#home.seatY, -.50),
        portrait * retreat);
    }
    if (!Number.isFinite(this.#home.zoomFocusX)
      || !Number.isFinite(this.#home.zoomFocusY)) return;
    const ratio = target.zoom / Math.max(.001, this.#home.zoom);
    const q = ease(clamp(Math.log(ratio) / Math.log(2.25), 0, 1));
    target.centerX = mix(this.#home.centerX, this.#home.zoomFocusX, q);
    target.centerY = mix(this.#home.centerY, this.#home.zoomFocusY, q);
  }

  nudgeRotation(amount) {
    this.setRotation(this.#target.rotation + amount);
  }

  setRotation(value) {
    this.#homing = null;
    this.#manual = true;
    this.#activeUntil = performance.now() + 180;
    this.#target.rotation = Number(value) || 0;
  }

  // Opt-in authored studies can compose a closer view without replacing the
  // production home. Values still flow through the normal camera easing, so
  // entering a story remains a camera move rather than a cut.
  setView(view = {}) {
    this.#homing = null;
    this.#manual = true;
    this.#activeUntil = performance.now() + 180;
    if (Number.isFinite(view.zoom)) {
      this.#target.zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
    }
    for (const key of ['rotation', 'centerX', 'centerY', 'seatX', 'seatY', 'pitch']) {
      if (Number.isFinite(view[key])) this.#target[key] = view[key];
    }
  }

  setPlace(place, now, duration = 2400) {
    this.#place = place;
    this.#home = responsiveHome(place,
      this.#viewport.width, this.#viewport.height);
    this.#manual = false;
    this.recenter(now, duration);
  }

  setViewport(width, height, now = performance.now(), duration = 760) {
    const oldHome = this.#home;
    this.#viewport = {
      width: Math.max(1, Number(width) || 1),
      height: Math.max(1, Number(height) || 1),
    };
    this.#home = responsiveHome(this.#place,
      this.#viewport.width, this.#viewport.height);
    const to = { ...this.#home };
    if (this.#manual) {
      const zoomRatio = this.#target.zoom / Math.max(.001, oldHome.zoom);
      this.#aimZoom(this.#home.zoom * zoomRatio, to);
      to.rotation = this.#home.rotation
        + (this.#target.rotation - oldHome.rotation);
    }
    this.#homing = {
      startedAt: now,
      duration,
      from: { ...this.#current },
      to,
    };
    this.#target = { ...to };
  }

  recenter(now = performance.now(), duration = 1500) {
    this.#keys.clear();
    this.#manual = false;
    this.#homing = {
      startedAt: now,
      duration,
      from: { ...this.#current },
      to: { ...this.#home },
    };
    this.#target = { ...this.#home };
  }

  #takeCamera() {
    this.#homing = null;
    this.#manual = true;
  }

  step(now, allowDrift = false) {
    const dt = clamp(now - this.#lastAt, 0, 34);
    this.#lastAt = now;
    const turning = this.#keys.has('a') || this.#keys.has('d');
    const zooming = this.#keys.has('w') || this.#keys.has('s');
    if (turning || zooming) {
      this.#takeCamera();
      // Screen-space rotation is opposite the projection's positive angle:
      // normal WASD therefore turns D/right negative and A/left positive.
      const turn = (this.#keys.has('a') ? 1 : 0) - (this.#keys.has('d') ? 1 : 0);
      const zoom = (this.#keys.has('w') ? 1 : 0) - (this.#keys.has('s') ? 1 : 0);
      this.#target.rotation += turn * dt * .000625;
      this.#aimZoom(this.#target.zoom * Math.exp(zoom * dt * .00130));
    }

    if (this.#homing) {
      const k = clamp((now - this.#homing.startedAt) / this.#homing.duration, 0, 1);
      this.#current = interpolateView(
        this.#homing.from, this.#homing.to, ease(k),
      );
      if (k >= 1) this.#homing = null;
    } else {
      const zoomEase = 1 - Math.exp(-dt / 140);
      const turnEase = 1 - Math.exp(-dt / 92);
      const frameEase = 1 - Math.exp(-dt / 260);
      this.#current.zoom += (this.#target.zoom - this.#current.zoom) * zoomEase;
      this.#current.rotation = mixAngle(this.#current.rotation,
        this.#target.rotation, turnEase);
      for (const key of ['centerX', 'centerY', 'seatX', 'seatY', 'pitch']) {
        this.#current[key] += (this.#target[key] - this.#current[key]) * frameEase;
      }
    }

    const drifting = allowDrift && !turning && !this.#homing;
    if (drifting) {
      this.#driftPhase += dt / (7_200_000 / (Math.PI * 2));
    }
    // Ambient drift is a camera layer with its own envelope. Switching it as
    // a boolean restored the retained phase at full strength on the first
    // post-transition frame, producing a small but unmistakable rotation snap.
    const driftEase = 1 - Math.exp(-dt / (drifting ? 900 : 220));
    this.#driftAmount += ((drifting ? 1 : 0) - this.#driftAmount) * driftEase;
    const active = turning || zooming || Boolean(this.#homing)
      || now < this.#activeUntil;
    const interactionTarget = active ? 1 : 0;
    const interactionEase = 1 - Math.exp(-dt / (active ? 72 : 420));
    this.#interaction += (interactionTarget - this.#interaction) * interactionEase;
    const drift = Math.sin(this.#driftPhase) * .035 * this.#driftAmount;
    return Object.freeze({
      ...this.#current,
      rotation: this.#current.rotation + drift,
      // Retain interaction state for consumers; neither geographic detail nor
      // canvas resolution changes during a turn.
      turnDetail: 1,
      interaction: this.#interaction,
    });
  }
}

export class UniformController {
  #current;
  #target;
  #lastAt;
  #liveTime;

  constructor(view, now = performance.now()) {
    this.#current = {
      hour: view.hour, elevation: view.elevation, fog: view.fog,
      fogDepth: view.fogDepth, fogWindTurns: view.fogWindTurns,
      fogWindSpeed: view.fogWindSpeed, fogPattern: view.fogPattern,
      fogMotion: view.fogMotion,
      topBlur: view.topBlur, focusBoundary: view.focusBoundary,
      streetInk: view.streetInk, offplateInk: view.offplateInk,
      coastInk: view.coastInk, contourInk: view.contourInk,
      hachureInk: view.hachureInk, isobathInk: view.isobathInk,
      waveInk: view.waveInk, plateWeight: view.plateWeight,
    };
    this.#target = { ...this.#current };
    this.#lastAt = now;
    this.#liveTime = view.liveTime !== false;
  }

  set(patch) {
    // Motion preference is a switch, not a weather transition. Easing this
    // multiplier would race the ambient clock backward before it stopped.
    if (Object.hasOwn(patch, 'fogMotion')) this.#current.fogMotion = patch.fogMotion;
    if (Object.hasOwn(patch, 'hour')) this.#liveTime = false;
    Object.assign(this.#target, patch);
  }

  useLiveTime() { this.#liveTime = true; }

  step(now) {
    const dt = clamp(now - this.#lastAt, 0, 34);
    this.#lastAt = now;
    for (const key of Object.keys(this.#current)) {
      const tau = key.startsWith('fog') ? 900
        : key === 'hour' ? 520 : 420;
      const amount = 1 - Math.exp(-dt / tau);
      if (key === 'hour') {
        const raw = ((this.#target.hour - this.#current.hour + 12) % 24 + 24) % 24 - 12;
        this.#current.hour = (this.#current.hour + raw * amount + 24) % 24;
      } else if (key === 'fogWindTurns') {
        const raw = ((this.#target[key] - this.#current[key] + .5) % 1 + 1) % 1 - .5;
        this.#current[key] = (this.#current[key] + raw * amount + 1) % 1;
      } else {
        this.#current[key] += (this.#target[key] - this.#current[key]) * amount;
      }
    }
    return Object.freeze({ ...this.#current, liveTime: this.#liveTime });
  }
}
