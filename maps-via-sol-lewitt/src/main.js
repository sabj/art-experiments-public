import { PlaceStore } from './data.js?build=20260901b';
import { MotionController, choreography } from './motion.js';
import { PlateRenderer } from './renderer.js?build=20260904f';
import { DEFAULT_VIEW } from './style.js?build=20260904b';
import { CameraController, UniformController,
  MAX_ZOOM } from './camera.js?build=20260905a';
import { FOG_OBSERVATION_SOURCE, fogWeatherFor } from './fog-weather.js';

const canvas = document.querySelector('#plate');
const params = new URLSearchParams(location.search);
let adaptiveTiles = params.get('detail') !== 'uniform';
const comparingSeams = params.get('compare') === 'seams';
const comparisonPlace = document.querySelector('#comparison-place');
const mapCanvases = comparingSeams
  ? [canvas, document.querySelector('#plate-compare')] : [canvas];
const onMap = (type, listener, options) => mapCanvases.forEach(map =>
  map.addEventListener(type, listener, options));
const seamStyles = ['a', 'b', 'c', 'd', 'e', 'f'];
const comparisonStyles = ['left', 'right'].map((side, index) => {
  const requested = seamStyles.indexOf(params.get(side));
  return requested < 0 ? index + 3 : requested;
});
// One camera, one loading pipeline, and one frame feed both canvases.
// Split the normal pixel budget; only this opt-in workspace draws twice.
const createRenderer = () => {
  if (!comparingSeams) return new PlateRenderer(canvas, { adaptiveTiles });
  const makePane = index => {
    const pane = new PlateRenderer(mapCanvases[index], { pixelBudgetScale: .5, adaptiveTiles });
    pane.setSeamStyle(comparisonStyles[index]);
    return pane;
  };
  const panes = mapCanvases.map((_, index) => makePane(index));
  return {
    panes,
    get stats() { return panes[0].stats; },
    get sky() { return panes[0].sky; },
    prepareDetail() { panes.forEach(pane => pane.prepareDetail()); },
    prepareSpatial(place) { return Promise.all(panes.map(pane => pane.prepareSpatial(place))); },
    setAdaptiveTiles(enabled) { panes.forEach(pane => pane.setAdaptiveTiles(enabled)); },
    setPixelBudget(setting) { panes.forEach(pane => pane.setPixelBudget(setting)); },
    setPlaces(places) { panes.forEach(pane => pane.setPlaces(places)); },
    upgradePlace(...args) { panes.forEach(pane => pane.upgradePlace(...args)); },
    isUpgrading(name) { return panes.some(pane => pane.isUpgrading(name)); },
    present(frame) {
      const now = performance.now();
      const date = new Date();
      panes.forEach(pane => pane.present(frame, now, date));
    },
    setSeamStyle(index, style) {
      comparisonStyles[index] = style;
      panes[index].setSeamStyle(style);
    },
    restoreCanvas(map, places) {
      const index = mapCanvases.indexOf(map);
      panes[index] = makePane(index);
      panes[index].setPlaces(places);
    },
  };
};
const status = document.querySelector('#status');
const phase = document.querySelector('#phase');
const controls = document.querySelector('#controls');
const pixelControl = document.querySelector('#pixel-quality');
const pixelSetting = params.get('pixels') || 'auto';
pixelControl.value = [...pixelControl.options].some(option => option.value === pixelSetting)
  ? pixelSetting : 'auto';
pixelControl.addEventListener('change', () => {
  renderer.setPixelBudget(pixelControl.value);
  const url = new URL(location.href);
  if (pixelControl.value === 'auto') url.searchParams.delete('pixels');
  else url.searchParams.set('pixels', pixelControl.value);
  history.replaceState(history.state, '', url);
});

const debugToggle = document.querySelector('#debug-toggle');
const debugClose = document.querySelector('#debug-close');
const exploreAction = document.querySelector('#explore-action');
const placeName = document.querySelector('#place-name');
const placeCount = document.querySelector('#place-count');
const debugPlace = document.querySelector('#debug-place');
controls.querySelector('#zoom').max = String(MAX_ZOOM);
const errorBox = document.querySelector('#error');
const setDebugOpen = open => {
  controls.hidden = !open;
  debugToggle.setAttribute('aria-expanded', String(open));
  debugToggle.setAttribute('aria-label', open ? 'Close debug mode' : 'Open debug mode');
  document.body.dataset.debug = open ? 'open' : 'closed';
  if (open) {
    lastStatusAt = -Infinity;
    renderStatus(performance.now(), latestFrame);
    requestAnimationFrame(() => debugClose.focus());
  }
};
debugToggle.addEventListener('click', () => setDebugOpen(controls.hidden));
if (params.get('debug') === '1') requestAnimationFrame(() => setDebugOpen(true));
debugClose.addEventListener('click', () => {
  setDebugOpen(false);
  debugToggle.focus();
});
const pauseReasons = new Set(document.hidden ? ['hidden'] : []);
let pausedAt = pauseReasons.size ? performance.now() : null;
let pausedTotal = 0;
const visualNow = () => (pausedAt === null ? performance.now() : pausedAt) - pausedTotal;
const pauseVisual = reason => {
  if (!pauseReasons.size) pausedAt = performance.now();
  pauseReasons.add(reason);
};
const resumeVisual = reason => {
  pauseReasons.delete(reason);
  if (!pauseReasons.size && pausedAt !== null) {
    pausedTotal += performance.now() - pausedAt;
    pausedAt = null;
  }
};
let renderer;
try {
  renderer = createRenderer();
  document.documentElement.classList.add('webgl-active');
  document.querySelector('.fallback-scene')?.setAttribute('aria-hidden', 'true');
} catch (error) {
  document.documentElement.classList.add('no-webgl');
  throw error;
}
const cityStudy = location.search.includes('storylab=1');
const placeNames = new Set(['redwood-city', 'new-haven', 'boston', 'new-york']);
const placeSequence = Object.freeze([
  Object.freeze({ id: 'redwood-city', label: 'The Bay' }),
  Object.freeze({ id: 'new-haven', label: 'New Haven' }),
  Object.freeze({ id: 'boston', label: 'Boston' }),
  Object.freeze({ id: 'new-york', label: 'New York' }),
]);
const requestedPlace = params.get('place');
const initialPlace = (cityStudy || comparingSeams) && placeNames.has(requestedPlace)
  ? requestedPlace : 'redwood-city';
let publicPlace = null;
const reflectPublicPlace = place => {
  if (place === publicPlace) return;
  publicPlace = place;
  const index = Math.max(0, placeSequence.findIndex(item => item.id === place));
  const item = placeSequence[index];
  placeName.textContent = item.label;
  debugPlace.textContent = item.label;
  placeCount.textContent = `${String(index + 1).padStart(2, '0')} / ${String(placeSequence.length).padStart(2, '0')}`;
  document.body.dataset.place = item.id;
  if (comparingSeams) comparisonPlace.value = item.id;
};
reflectPublicPlace(initialPlace);
const controller = new MotionController(visualNow(), initialPlace, DEFAULT_VIEW);
const camera = new CameraController(DEFAULT_VIEW, initialPlace,
  performance.now(), canvas.getBoundingClientRect());
const uniforms = new UniformController(DEFAULT_VIEW, performance.now());
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const reflectMotionPreference = () => {
  uniforms.set({ fogMotion: motionPreference.matches ? 0 : 1 });
};
reflectMotionPreference();
motionPreference.addEventListener?.('change', reflectMotionPreference);
document.querySelectorAll('[data-route]').forEach(link => {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey
      || event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = new URL(link.href, location.href);
    if (destination.origin !== location.origin) return;
    event.preventDefault();
    document.documentElement.classList.add('is-leaving');
    const delay = motionPreference.matches ? 0 : 220;
    setTimeout(() => location.assign(destination.href), delay);
  });
});
addEventListener('pageshow', () => document.documentElement.classList.remove('is-leaving'));
const store = new PlaceStore();
const places = new Map();
const refinements = new Map();
const refinementQueue = new Map();
const nextRefinementAt = new Map();
let deferredView = null;
let cameraPlace = initialPlace;
let latestFrame = null;
// The first procedural frame must also own the visible control state. Waiting
// for the normal status throttle left "the bay" selected for one paint while
// a direct Manhattan story was already active.
let lastStatusAt = -Infinity;
let preparedMs = 0;
let contextLost = false;
let fogPlace = initialPlace;

const format = value => Number(value).toFixed(1);
const showError = error => {
  errorBox.hidden = false;
  errorBox.textContent = error.message;
  console.error(error);
};

const ensurePlace = async name => {
  if (places.has(name)) return places.get(name);
  const place = await store.load(name);
  if (!places.has(name)) {
    places.set(name, place);
    renderer.setPlaces(new Map([[name, place]]));
  }
  return place;
};

const wantsRefinement = name => controller.targetPlace === name;

const refinePlace = name => {
  if (refinements.has(name)) return refinements.get(name);
  const pending = (async () => {
    if (!wantsRefinement(name)) return null;
    const detailReady = store.loadDetail(name);
    // City boxes are an optional story condition. Fetch their compact
    // sidecar beside detail, then admit coarse/fine boxes through the same
    // two retained handoffs as the normal map instead of adding a third pop.
    const cityReady = cityStudy
      ? store.loadCity(name).catch(error => {
          console.warn(`Story city unavailable for ${name}`, error);
          return null;
        })
      : Promise.resolve(null);
    await Promise.all([detailReady, cityReady]);
    const detail = store.get(name);
    // Start the existing tail transfer while the worker stitches terrain. Base
    // geography stays interactive, and mesh work cannot block first paint.
    const tailReady = (wantsRefinement(name) ? store.loadTail(name) : Promise.resolve(null))
      .then(tail => ({ tail }), error => ({ error }));
    if (detail?.level >= 1) await renderer.prepareSpatial(detail);
    if (detail?.level === 1 && wantsRefinement(name)) {
      const queue = refinementQueue.get(name) || [];
      queue.push(detail);
      refinementQueue.set(name, queue);
    }
    // A superseded destination keeps its already-fetched base/detail packet in
    // memory, but cannot start another megabyte-scale transfer. Revisiting it
    // resumes here without re-fetching completed tiers.
    if (!wantsRefinement(name)) return detail;
    const { tail, error } = await tailReady;
    if (error) throw error;
    if (tail?.level === 2 && wantsRefinement(name)) {
      const queue = refinementQueue.get(name) || [];
      queue.push(tail);
      refinementQueue.set(name, queue);
    }
    return tail || detail;
  })().catch(error => {
    showError(error);
    throw error;
  }).finally(() => refinements.delete(name));
  refinements.set(name, pending);
  return pending;
};

const admitRefinements = (frame, now) => {
  if (frame.kind === 'rewrite' || deferredView) return;
  const visible = frame.kind === 'place'
    ? frame.layers.map(layer => [layer.name, layer.amounts.tile || 0])
    : [[frame.place, frame.amounts?.tile || 0]];
  for (const [name, tile] of visible) {
    const queue = refinementQueue.get(name);
    if (!queue?.length || tile < .18 || now < (nextRefinementAt.get(name) || 0)) continue;
    const place = queue.shift();
    if (!queue.length) refinementQueue.delete(name);
    // Revisiting a cached place can queue its retained tier again. Only newer
    // geography should upload buffers or replay the refinement handoff.
    if (place.level <= (places.get(name)?.level ?? -1)) continue;
    places.set(name, place);
    renderer.upgradePlace(name, place, now);
    nextRefinementAt.set(name, now + (place.level === 1 ? 860 : 1000));
  }
};

const framePlaceNames = frame => frame?.kind === 'place'
  ? frame.layers.map(layer => layer.name) : [frame?.place];
const visibleRefinementActive = frame => framePlaceNames(frame)
  .some(name => name && renderer.isUpgrading(name));
const requestView = (patch, now) => {
  const intended = deferredView || controller.targetView;
  const target = { ...intended, ...patch };
  if (latestFrame.kind !== 'hold' || visibleRefinementActive(latestFrame)) {
    deferredView = target;
  } else controller.requestView(target, now);
};

const requestPlace = name => {
  if (!name) return;
  const now = visualNow();
  const ready = places.has(name);
  controller.requestPlace(name, now, ready);
  if (ready) {
    refinePlace(name).catch(() => {});
    return;
  }
  ensurePlace(name).then(() => {
    controller.markPlaceReady(name, visualNow());
    refinePlace(name).catch(() => {});
  }).catch(showError);
};
const setRangeOutput = (input, live = false) => {
  const output = document.querySelector(`[data-output="${input.id}"]`);
  if (!output) return;
  const value = Number(input.value);
  if (input.id === 'hour') {
    if (live) {
      output.textContent = 'live';
      return;
    }
    const hour = Math.floor(value);
    const minute = Math.round((value - hour) * 60);
    output.textContent = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  } else if (input.id === 'fog-depth') {
    output.textContent = `${Math.round(value)} m`;
  } else {
    output.textContent = value.toFixed(2);
  }
};
const UNIFORM_INPUTS = Object.freeze({
  hour: 'hour', relief: 'elevation', fog: 'fog', 'fog-depth': 'fogDepth',
  'top-blur': 'topBlur',
  boundary: 'focusBoundary', streets: 'streetInk', 'off-plate': 'offplateInk',
  coast: 'coastInk', contours: 'contourInk', hachures: 'hachureInk',
  isobaths: 'isobathInk', waves: 'waveInk', 'plate-weight': 'plateWeight',
});
const fogInput = controls.querySelector('#fog');
const fogDepthInput = controls.querySelector('#fog-depth');
const fogButton = controls.querySelector('[data-action="fog"]');
const fogControls = [fogInput, fogDepthInput].flatMap(input => [
  controls.querySelector(`label[for="${input.id}"]`), input,
  controls.querySelector(`[data-output="${input.id}"]`),
]);
let fogLevel = 1;
const fogStudy = (level, observation) => {
  if (level === 0) return {
    label: 'Fog: off', short: 'clear', density: 0,
    depth: observation.depth, speed: observation.windSpeed, pattern: 0,
  };
  if (level === 1) return {
    label: `Fog: observed ${observation.condition}`, short: 'fog',
    density: observation.density, depth: observation.depth,
    speed: observation.windSpeed, pattern: 0,
  };
  if (level === 2) return {
    label: 'Fog study: offshore blanket', short: 'deck', density: 1.02,
    depth: Math.max(320, observation.depth * 1.7),
    speed: Math.max(.32, observation.windSpeed * .72), pattern: 1,
  };
  return {
    label: 'Fog study: etched gate and valley spill', short: 'spill', density: 1.34,
    depth: Math.max(520, observation.depth * 2.7),
    speed: Math.max(.68, observation.windSpeed), pattern: 2,
  };
};
const reflectFog = () => {
  const observation = fogWeatherFor(fogPlace);
  if (!observation) return;
  const study = fogLevel < 0 ? null : fogStudy(fogLevel, observation);
  const label = study?.label || 'Fog: custom';
  fogButton.textContent = study?.short || 'fog · custom';
  fogButton.dataset.level = String(fogLevel);
  fogButton.setAttribute('aria-pressed', String(fogLevel !== 0));
  fogButton.setAttribute('aria-label', label);
  fogButton.title = `${label} · ${observation.observedAt.slice(11, 16)}Z · ${observation.stations} · ${FOG_OBSERVATION_SOURCE}`;
};
const setFogLevel = level => {
  const observation = fogWeatherFor(fogPlace);
  if (!observation) {
    uniforms.set({ fog: 0 });
    return;
  }
  fogLevel = (level + 4) % 4;
  const study = fogStudy(fogLevel, observation);
  const { density, depth } = study;
  fogInput.value = String(density);
  fogDepthInput.value = String(depth);
  setRangeOutput(fogInput);
  setRangeOutput(fogDepthInput);
  reflectFog();
  uniforms.set({ fog: density, fogDepth: depth,
    fogWindTurns: observation.windFrom,
    fogWindSpeed: study.speed, fogPattern: study.pattern });
};
const setFogPlace = place => {
  fogPlace = place;
  const available = Boolean(fogWeatherFor(place));
  fogButton.hidden = !available;
  fogControls.forEach(element => { element.hidden = !available; });
  if (available) setFogLevel(fogLevel < 0 ? 1 : fogLevel);
  else uniforms.set({ fog: 0 });
};
reflectFog();

const updateButtons = frame => {
  controls.querySelectorAll('[data-place]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.place === controller.targetPlace));
  });
  const intendedView = deferredView || (frame.kind === 'rewrite'
    ? frame.targetView : controller.view);
  const topology = intendedView.topology;
  const resolution = intendedView.resolution;
  controls.querySelector('[data-action="topology"]').textContent = topology;
  controls.querySelector('[data-action="resolution"]').textContent = String(resolution);
  const tileMode = controls.querySelector('[data-action="tile-mode"]');
  tileMode.textContent = adaptiveTiles ? 'Adaptive tiles' : 'Uniform tiles';
  tileMode.setAttribute('aria-pressed', String(adaptiveTiles));
  tileMode.disabled = cityStudy || topology !== 'hex' || resolution !== 256;
  reflectFog();
};

const renderStatus = (now, frame) => {
  reflectPublicPlace(controller.targetPlace);
  if (controls.hidden || now - lastStatusAt < 350) return;
  lastStatusAt = now;
  const stats = renderer.stats;
  const queued = frame.pending.place || frame.pending.view ? ' · queued' : '';
  phase.textContent = `${frame.phase}${queued}`;
  const activePlace = places.get(frame.place || frame.target || frame.source);
  status.textContent = places.size
    ? `${frame.place || frame.target || frame.source} · ${activePlace?.tier || 'base'} · ${controller.view.topology} ${controller.view.resolution} · AA ${stats.antialias ? 'on' : 'off'} · ${(stats.pixels / 1e6).toFixed(2)} MP · draw ${format(stats.median)} / ${format(stats.p95)} ms · roads ${stats.roadSubmitted || 0}/${stats.roadTotal || 0} · prep ${format(preparedMs)} ms`
    : 'surveying · preparing geography';
  const zoomInput = controls.querySelector('#zoom');
  if (document.activeElement !== zoomInput) {
    zoomInput.value = String(camera.view.zoom);
    setRangeOutput(zoomInput);
  }
  const hourInput = controls.querySelector('#hour');
  if (renderer.sky?.live && document.activeElement !== hourInput) {
    hourInput.value = String(renderer.sky.localHour);
    setRangeOutput(hourInput, true);
  }
  updateButtons(frame);
};

const loop = now => {
  try {
    const cameraView = camera.step(now, latestFrame?.kind === 'hold');
    controller.updateView({ ...uniforms.step(now), ...cameraView });
    latestFrame = controller.evaluate(visualNow(), now);
    const refinementActive = visibleRefinementActive(latestFrame);
    // Mesh rewrites and data-tier rewrites share one ownership channel. Keep
    // the user's latest mesh intent, then begin it as soon as the visible data
    // handoff has finished and the place controller is settled.
    if (deferredView && latestFrame.kind === 'hold' && !refinementActive) {
      const target = deferredView;
      deferredView = null;
      controller.requestView(target, visualNow());
      latestFrame = controller.evaluate(visualNow(), now);
    }
    admitRefinements(latestFrame, now);
    // Hold the source framing through both erase and flat beat. The persistent
    // survey literally stays put; camera travel begins with destination redraw.
    const cameraTarget = latestFrame.kind === 'place'
      ? latestFrame.target : latestFrame.place;
    const cameraMayTravel = latestFrame.kind === 'place'
      ? latestFrame.phase === 'redraw' : Boolean(cameraTarget);
    if (cameraMayTravel && cameraTarget && cameraPlace !== cameraTarget) {
      cameraPlace = cameraTarget;
      camera.setPlace(cameraPlace, now,
        latestFrame.kind === 'place'
          ? choreography.LEAVE * (1 - choreography.REDRAW_AT) : 1200);
    }
    if (!contextLost) {
      renderer.present(latestFrame);
      renderStatus(now, latestFrame);
    }
  } catch (error) {
    showError(error);
    return;
  }
  requestAnimationFrame(loop);
};

// Establish the real backing store, sky, and aligned coarse survey before the
// browser gets a chance to paint the canvas's 300x150 default bitmap.
const firstFrameAt = performance.now();
controller.updateView({ ...uniforms.step(firstFrameAt),
  ...camera.step(firstFrameAt, false) });
latestFrame = controller.evaluate(visualNow(), firstFrameAt);
renderer.present(latestFrame);
renderStatus(firstFrameAt, latestFrame);
requestAnimationFrame(loop);

// Paint the sky and honest coarse survey once before doing any geographic work.
requestAnimationFrame(() => setTimeout(async () => {
  try {
    const began = performance.now();
    // Start the base packet before shader preparation. Network and GPU work
    // overlap, but neither is allowed to precede the first procedural frame.
    const base = store.load(initialPlace);
    renderer.prepareDetail();
    const place = await base;
    places.set(initialPlace, place);
    renderer.setPlaces(new Map([[initialPlace, place]]));
    preparedMs = performance.now() - began;
    controller.markReady(visualNow());
    refinePlace(initialPlace).catch(() => {});
  } catch (error) {
    showError(error);
  }
}, 0));

const rememberStoryPlace = place => {
  if (!cityStudy || parent === window) return;
  const storyUrl = new URL(parent.location.href);
  storyUrl.searchParams.set('place', place);
  parent.history.replaceState(parent.history.state, '', storyUrl);
};

controls.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  button.blur();
  const now = visualNow();
  if (button.dataset.place) {
    setFogPlace(button.dataset.place);
    requestPlace(button.dataset.place);
    rememberStoryPlace(button.dataset.place);
  } else if (button.dataset.action === 'random') {
    const choices = store.names.filter(name => name !== controller.targetPlace);
    const place = choices[Math.floor(Math.random() * choices.length)];
    setFogPlace(place);
    requestPlace(place);
    rememberStoryPlace(place);
  } else if (button.dataset.action === 'topology') {
    const current = (deferredView || controller.targetView).topology;
    requestView({ topology: current === 'hex' ? 'quad' : 'hex' }, now);
  } else if (button.dataset.action === 'resolution') {
    const current = (deferredView || controller.targetView).resolution;
    requestView({ resolution: current === 256 ? 64 : 256 }, now);
  } else if (button.dataset.action === 'tile-mode') {
    adaptiveTiles = !adaptiveTiles;
    button.textContent = adaptiveTiles ? 'Adaptive tiles' : 'Uniform tiles';
    button.setAttribute('aria-pressed', String(adaptiveTiles));
    renderer.setAdaptiveTiles(adaptiveTiles);
    if (adaptiveTiles) for (const place of places.values()) renderer.prepareSpatial(place)
      .catch(error => console.warn('Adaptive tiles unavailable; keeping uniform detail.', error));
    const url = new URL(location.href);
    if (adaptiveTiles) url.searchParams.delete('detail');
    else url.searchParams.set('detail', 'uniform');
    history.replaceState(history.state, '', url);
  } else if (button.dataset.action === 'fog') {
    setFogLevel((fogLevel < 0 ? 1 : fogLevel) + 1);
  } else if (button.dataset.action === 'live-time') {
    uniforms.useLiveTime();
  }
});

exploreAction.addEventListener('click', () => {
  const current = Math.max(0, placeSequence.findIndex(item => item.id === controller.targetPlace));
  const next = placeSequence[(current + 1) % placeSequence.length];
  setFogPlace(next.id);
  requestPlace(next.id);
  rememberStoryPlace(next.id);
  reflectPublicPlace(next.id);
});

if (comparingSeams) {
  document.title = 'Live seam comparison · Four Places';
  canvas.setAttribute('aria-label', 'Left map; drag to rotate both maps, scroll to zoom');
  const rememberComparison = () => {
    const url = new URL(location.href);
    url.searchParams.set('place', comparisonPlace.value);
    ['left', 'right'].forEach((side, index) =>
      url.searchParams.set(side, seamStyles[comparisonStyles[index]]));
    history.replaceState(history.state, '', url);
  };
  ['left', 'right'].forEach((side, index) => {
    const select = document.querySelector(`#seam-${side}`);
    select.value = seamStyles[comparisonStyles[index]];
    select.addEventListener('change', () => {
      renderer.setSeamStyle(index, seamStyles.indexOf(select.value));
      rememberComparison();
    });
  });
  comparisonPlace.addEventListener('change', () => {
    setFogPlace(comparisonPlace.value);
    requestPlace(comparisonPlace.value);
    rememberComparison();
    reflectPublicPlace(comparisonPlace.value);
  });
  document.querySelector('#comparison-reset').addEventListener('click', () =>
    camera.recenter(performance.now()));
}

controls.querySelectorAll('input[type="range"]').forEach(input => {
  setRangeOutput(input);
  input.addEventListener('input', () => {
    setRangeOutput(input);
    const value = Number(input.value);
    if (input.id === 'zoom') camera.setZoom(value);
    else {
      uniforms.set({ [UNIFORM_INPUTS[input.id]]: value });
      if (input.id === 'fog' || input.id === 'fog-depth') {
        fogLevel = -1;
        reflectFog();
      }
    }
  });
});

onMap('wheel', event => {
  event.preventDefault();
  camera.nudgeZoom(Math.exp(-event.deltaY * .0007));
}, { passive: false });

let lastSpace = 0;
addEventListener('keydown', event => {
  if (event.key === 'Escape' && !controls.hidden) {
    setDebugOpen(false);
    debugToggle.focus();
    event.preventDefault();
    return;
  }
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey || event.altKey
    || (event.target instanceof Element && event.target.closest(
      'a, button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])',
    ))) return;
  if (['w', 'a', 's', 'd'].includes(key)) {
    camera.press(key);
    event.preventDefault();
  } else if (event.key === ' ') {
    event.preventDefault();
    const now = performance.now();
    if (now - lastSpace < 420) {
      lastSpace = 0;
      camera.recenter(now);
    } else {
      lastSpace = now;
    }
  }
});
addEventListener('keyup', event => camera.release(event.key.toLowerCase()));
addEventListener('blur', () => camera.clearKeys());
addEventListener('resize', () => {
  const { width, height } = canvas.getBoundingClientRect();
  camera.setViewport(width, height, performance.now());
});
onMap('dblclick', () => camera.recenter(performance.now()));
let turnDrag = null;
const touches = new Map();
let touchGesture = null;
const touchPose = () => {
  const [a, b] = [...touches.values()];
  return { span: Math.hypot(b.x - a.x, b.y - a.y),
    angle: Math.atan2(b.y - a.y, b.x - a.x) };
};
onMap('pointerdown', event => {
  if (event.button !== 0) return;
  try { event.currentTarget.setPointerCapture(event.pointerId); } catch (_) { /* continue */ }
  if (event.pointerType !== 'touch') {
    turnDrag = { id: event.pointerId, x: event.clientX };
    return;
  }
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (touches.size === 1) {
    turnDrag = { id: event.pointerId, x: event.clientX };
  } else if (touches.size === 2) {
    const pose = touchPose();
    touchGesture = { span: Math.max(1, pose.span), angle: pose.angle,
      zoom: camera.target.zoom, rotation: camera.target.rotation };
    turnDrag = null;
  }
});
onMap('pointermove', event => {
  if (touches.has(event.pointerId)) {
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchGesture && touches.size >= 2) {
      const pose = touchPose();
      camera.setZoom(touchGesture.zoom * pose.span / touchGesture.span);
      camera.setRotation(touchGesture.rotation + pose.angle - touchGesture.angle);
      return;
    }
  }
  if (!turnDrag || turnDrag.id !== event.pointerId) return;
  camera.nudgeRotation((event.clientX - turnDrag.x) * .0042);
  turnDrag.x = event.clientX;
});
const endTurn = event => {
  if (turnDrag?.id === event.pointerId) turnDrag = null;
  touches.delete(event.pointerId);
  if (touchGesture && touches.size < 2) touchGesture = null;
  if (touches.size === 1) {
    const [id, point] = touches.entries().next().value;
    turnDrag = { id, x: point.x };
  }
};
onMap('pointerup', endTurn);
onMap('pointercancel', endTurn);
onMap('lostpointercapture', endTurn);

addEventListener('visibilitychange', () => {
  if (document.hidden) pauseVisual('hidden');
  else resumeVisual('hidden');
});

const lostCanvases = new Set();
onMap('webglcontextlost', event => {
  event.preventDefault();
  lostCanvases.add(event.currentTarget);
  pauseVisual('context');
  contextLost = true;
  document.documentElement.classList.remove('webgl-active');
  phase.textContent = 'restoring drawing';
});

onMap('webglcontextrestored', event => {
  try {
    if (comparingSeams) renderer.restoreCanvas(event.currentTarget, places);
    else {
      renderer = createRenderer();
      renderer.setPlaces(places);
    }
    lostCanvases.delete(event.currentTarget);
    if (lostCanvases.size) return;
    contextLost = false;
    document.documentElement.classList.add('webgl-active');
    resumeVisual('context');
    errorBox.hidden = true;
  } catch (error) {
    showError(error);
  }
});

Object.defineProperty(window, '__plateNext', {
  configurable: true,
  value: Object.freeze({
    controller,
    camera,
    store,
    uniforms,
    get renderer() { return renderer; },
    get frame() { return latestFrame; },
    get loading() {
      return Object.freeze({
        places: Object.freeze(Object.fromEntries(
          [...places].map(([name, place]) => [name, place.tier]))),
        queued: Object.freeze(Object.fromEntries(
          [...refinementQueue].map(([name, queue]) => [name,
            Object.freeze(queue.map(place => place.tier))]))),
      });
    },
  }),
});
