import './choreography-spec.js';

const S = globalThis.PlateChoreographySpec;
if (!S) throw new Error('The choreography contract must load before the rebuild.');

const settledAmounts = S.enterAt(S.EXPERIENCE);
const emptyDetail = S.tailAt(0).amounts;
const freeze = value => Object.freeze(value);
const PLACE_PARK_AT = S.LEAVE * ((S.ERASE_END + S.REDRAW_AT) / 2);
const smooth = value => value * value * (3 - 2 * value);
const amountMap = (source, transform) => freeze(Object.fromEntries(
  Object.entries(source).map(([key, value]) => [key, transform(value, key)]),
));
const maxAmounts = (a, b) => amountMap(a,
  (value, key) => Math.max(value, b[key] || 0));
const scaleAmounts = (a, b) => amountMap(a,
  (value, key) => value * (b[key] || 0));
const frozenLayer = layer => freeze({
  name: layer.name,
  amounts: freeze({ ...layer.amounts }),
  detail: freeze({ ...layer.detail }),
});

export class MotionController {
  #state;
  #pending = { place: null, view: null };
  #readyAt = null;
  #readyPlaces = new Set();
  #view;

  constructor(now, place, view) {
    this.#view = freeze({ ...view });
    this.#state = freeze({ kind: 'boot', startedAt: now, place });
  }

  markReady(now) {
    if (this.#readyAt === null) {
      this.#readyAt = now;
      this.#readyPlaces.add(this.#state.place);
    }
  }

  markPlaceReady(place, now) {
    this.#readyPlaces.add(place);
    const state = this.#state;
    if (state.kind === 'place' && state.target === place) {
      const elapsed = now - state.startedAt;
      if (elapsed > PLACE_PARK_AT) {
        this.#state = freeze({ ...state, startedAt: now - PLACE_PARK_AT });
      }
    }
  }

  requestPlace(place, now, ready = true) {
    if (ready) this.markPlaceReady(place, now);
    this.#advance(now);
    if (place === this.targetPlace) return;
    const state = this.#state;
    if (state.kind === 'place') {
      const snapshot = this.#placeSnapshot(state, this.#placeElapsed(state, now));
      this.#pending.place = null;
      this.#state = freeze({
        kind: 'place', startedAt: now, place: state.place, target: place,
        layers: snapshot.layers, observerStart: snapshot.observer,
      });
      return;
    }
    this.#pending.place = place;
    this.#advance(now);
  }

  requestView(patch, now) {
    const activeTarget = this.#pending.view
      || (this.#state.kind === 'rewrite' ? this.#state.targetView : this.#view);
    const target = { ...activeTarget, ...patch };
    if (target.topology === activeTarget.topology
      && target.resolution === activeTarget.resolution) return;
    this.#pending.view = freeze(target);
    this.#advance(now);
  }

  updateView(patch) {
    this.#view = freeze({ ...this.#view, ...patch });
    if (this.#state.kind === 'rewrite') {
      this.#state = freeze({
        ...this.#state,
        sourceView: freeze({ ...this.#state.sourceView, ...patch }),
        targetView: freeze({ ...this.#state.targetView, ...patch }),
      });
    }
    if (this.#pending.view) this.#pending.view = freeze({ ...this.#pending.view, ...patch });
  }

  get targetPlace() {
    return this.#state.kind === 'place'
      ? this.#state.target : this.#pending.place || this.#state.place;
  }

  get targetView() {
    return this.#pending.view
      || (this.#state.kind === 'rewrite' ? this.#state.targetView : this.#view);
  }

  get view() { return this.#view; }

  #detailAt(floor, startedAt, now) {
    const tail = S.tailAt(S.EXPERIENCE + Math.max(0, now - startedAt)).amounts;
    return maxAmounts(floor || emptyDetail, tail);
  }

  #placeElapsed(state, now) {
    const elapsed = Math.max(0, now - state.startedAt);
    return this.#readyPlaces.has(state.target)
      ? elapsed : Math.min(elapsed, PLACE_PARK_AT);
  }

  #placeSnapshot(state, elapsed) {
    const pair = S.transitionPairAt(Math.min(elapsed, S.LEAVE));
    const destinationTime = S.EXPERIENCE * Math.max(0, Math.min(1,
      (pair.progress - S.REDRAW_AT) / (1 - S.REDRAW_AT)));
    const destinationDetail = S.tailAt(destinationTime).amounts;
    const byName = new Map();
    for (const start of state.layers) {
      const amounts = start.name === state.target
        ? maxAmounts(start.amounts, pair.destination)
        : scaleAmounts(start.amounts, pair.source);
      const detail = start.name === state.target
        ? maxAmounts(start.detail, destinationDetail) : start.detail;
      byName.set(start.name, frozenLayer({ ...start, amounts, detail }));
    }
    if (!byName.has(state.target)) {
      byName.set(state.target, frozenLayer({
        name: state.target, amounts: pair.destination, detail: destinationDetail,
      }));
    }

    const mix = smooth(pair.progress);
    const weights = new Map();
    for (const item of state.observerStart) {
      weights.set(item.name, (weights.get(item.name) || 0) + item.weight * (1 - mix));
    }
    weights.set(state.target, (weights.get(state.target) || 0) + mix);
    const observer = freeze([...weights]
      .filter(([, weight]) => weight > .0001)
      .map(([name, weight]) => freeze({ name, weight })));
    return freeze({
      pair,
      layers: freeze([...byName.values()]),
      observer,
    });
  }

  #beginPlace(target, now) {
    const state = this.#state;
    const source = state.place;
    this.#pending.place = null;
    if (!target || target === source) return;
    const detail = this.#detailAt(state.detailFloor, state.startedAt, now);
    this.#state = freeze({
      kind: 'place', startedAt: now, place: source, target,
      layers: freeze([frozenLayer({ name: source, amounts: settledAmounts, detail })]),
      observerStart: freeze([freeze({ name: source, weight: 1 })]),
    });
  }

  #beginRewrite(targetView, now) {
    const state = this.#state;
    this.#pending.view = null;
    const topologyChanged = targetView.topology !== this.#view.topology;
    const plan = topologyChanged
      ? (targetView.topology === 'hex' ? S.REWRITE_PLANS.quadToHex : S.REWRITE_PLANS.hexToQuad)
      : (targetView.resolution === 256 ? S.REWRITE_PLANS.refinePlate : S.REWRITE_PLANS.coarsenPlate);
    this.#state = freeze({
      kind: 'rewrite', startedAt: now, place: state.place,
      detailStartedAt: state.startedAt, detailFloor: state.detailFloor,
      plan, sourceView: this.#view, targetView: freeze(targetView),
    });
  }

  #startPending(now) {
    if (this.#pending.place === this.#state.place) this.#pending.place = null;
    if (this.#pending.place && this.#pending.place !== this.#state.place) {
      this.#beginPlace(this.#pending.place, now);
      return true;
    }
    if (this.#pending.view) {
      this.#beginRewrite(this.#pending.view, now);
      return true;
    }
    return false;
  }

  #advance(now) {
    const state = this.#state;
    const elapsed = state.kind === 'place'
      ? this.#placeElapsed(state, now) : now - state.startedAt;
    if (state.kind === 'boot') {
      const arrivalAt = this.#readyAt === null ? Infinity
        : Math.max(this.#readyAt, state.startedAt + S.COLD_READY_AT);
      if (now < arrivalAt + S.EXPERIENCE) return;
      this.#state = freeze({
        kind: 'hold', startedAt: arrivalAt + S.EXPERIENCE,
        place: state.place, detailFloor: S.tailAt(S.EXPERIENCE).amounts,
      });
      this.#startPending(now);
    } else if (state.kind === 'place' && elapsed >= S.LEAVE) {
      const snapshot = this.#placeSnapshot(state, S.LEAVE);
      const target = snapshot.layers.find(layer => layer.name === state.target);
      this.#state = freeze({
        kind: 'hold', startedAt: state.startedAt + S.LEAVE,
        place: state.target, detailFloor: target?.detail || emptyDetail,
      });
      this.#startPending(now);
    } else if (state.kind === 'rewrite' && elapsed >= S.MESH_REWRITE) {
      this.#view = state.targetView;
      this.#state = freeze({
        kind: 'hold', startedAt: state.detailStartedAt,
        place: state.place, detailFloor: state.detailFloor,
      });
      this.#startPending(now);
    } else if (state.kind === 'hold') {
      this.#startPending(now);
    }
  }

  evaluate(now, ambientTime = now) {
    this.#advance(now);
    const state = this.#state;
    const elapsed = state.kind === 'place'
      ? this.#placeElapsed(state, now) : Math.max(0, now - state.startedAt);
    const base = { ambientTime, view: this.#view, pending: freeze({ ...this.#pending }) };

    if (state.kind === 'boot') {
      const readyAt = this.#readyAt === null ? Infinity
        : Math.max(this.#readyAt, state.startedAt + S.COLD_READY_AT);
      const placeTime = Math.max(0, now - readyAt);
      const amounts = { ...S.enterAt(Math.min(placeTime, S.EXPERIENCE)) };
      amounts.grid = S.enterAt(elapsed).grid;
      // The fine plate lattice is geography, not a loading placeholder. Coast
      // begins first; fine cells join only with the painted tile wash so boot
      // never previews the future plate as a phantom high-resolution outline.
      const detailInk = amounts.tile;
      const detail = S.tailAt(placeTime).amounts;
      return freeze({ ...base, kind: 'arrival', phase: placeTime > 0 ? 'arrival' : 'surveying',
        place: state.place, amounts: freeze(amounts), detail,
        observer: freeze([freeze({ name: state.place, weight: 1 })]),
        survey: freeze({ ink: amounts.grid, detailInk, rise: amounts.rise }) });
    }

    if (state.kind === 'place') {
      const snapshot = this.#placeSnapshot(state, elapsed);
      // Fine tessellation belongs to visible place paint, never to the
      // persistent survey. The flat beat is therefore exactly one coarse,
      // data-free graticule even when two place observers are crossfading.
      const detailInk = snapshot.pair.phase === 'flat beat' ? 0
        : Math.max(0, ...snapshot.layers.map(layer => layer.amounts.tile || 0));
      return freeze({ ...base, kind: 'place', phase: snapshot.pair.phase,
        source: state.place, target: state.target, pair: snapshot.pair,
        layers: snapshot.layers,
        observer: snapshot.observer,
        survey: freeze({ ink: 1, detailInk,
          rise: snapshot.pair.graticule.rise }) });
    }

    if (state.kind === 'rewrite') {
      const rewrite = S.meshRewriteAt(state.plan, Math.min(elapsed, S.MESH_REWRITE));
      const detail = this.#detailAt(state.detailFloor, state.detailStartedAt, now);
      return freeze({ ...base, kind: 'rewrite', phase: rewrite.phase, place: state.place,
        rewrite, sourceView: state.sourceView, targetView: state.targetView,
        amounts: settledAmounts, detail,
        observer: freeze([freeze({ name: state.place, weight: 1 })]),
        survey: freeze({ ink: 1, detailInk: 1, rise: 1 }) });
    }

    const detail = this.#detailAt(state.detailFloor, state.startedAt, now);
    return freeze({ ...base, kind: 'hold', phase: 'hold', place: state.place,
      amounts: settledAmounts, detail,
      observer: freeze([freeze({ name: state.place, weight: 1 })]),
      survey: freeze({ ink: 1, detailInk: 1, rise: 1 }) });
  }
}

export { S as choreography };
