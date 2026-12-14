// The intended plate choreography, independent of renderer and resource state.
//
// This file deliberately contains no module syntax so the local documentation
// artifact can load it directly from file://. The replacement renderer may
// import it for its side effect and read the same frozen global. It is authored
// state, not live application state: nothing here mutates after construction.
(() => {
  const clamp01 = value => Math.max(0, Math.min(1, value));
  const seg = (value, start, end) =>
    clamp01((value - start) / Math.max(1e-6, end - start));
  const smooth = value => value * value * (3 - 2 * value);
  const accelerate = value => value * value * value;
  const K_EXP = 5.2;
  const expOut = value => value <= 0 ? 0 : value >= 1 ? 1
    : (1 - Math.exp(-K_EXP * value)) / (1 - Math.exp(-K_EXP));

  const lane = (key, at, ms, curve, group, note) =>
    Object.freeze({ key, at, ms, curve, group, note });
  const AUTHORED_LAYERS = Object.freeze([
    lane('grid', 0, 1400, 'smooth', 'survey',
      'the persistent survey field draws first'),
    lane('front', 250, 3900, 'smooth', 'survey',
      'roads begin before color and keep searching after the flat plate completes'),
    lane('coast', 450, 2100, 'expOut', 'survey',
      'shoreline and plate outline'),
    // `tile` is the flat, colored fish-scale front. It is deliberately not
    // relief: the whole plate is painted before physical height begins.
    lane('tile', 650, 2400, 'smooth', 'surface',
      'flat color arrives one fish scale at a time'),
    lane('contours', 700, 2550, 'smooth', 'surface',
      'topographic lines write onto the flat color'),
    lane('isobaths', 750, 2500, 'smooth', 'surface',
      'off-plate depth lines extend the chart'),
    lane('hachures', 900, 2450, 'smooth', 'surface',
      'slope marks accumulate through the field'),
    lane('waves', 900, 2400, 'smooth', 'surface',
      'coastal water marks and surf'),
    lane('focusMaterial', 1800, 2100, 'smooth', 'focus',
      'emotional focus material, independent of whether the place is urban'),
    lane('massing', 1950, 1950, 'smooth', 'landmark',
      'optional place massing, separate from the focal field'),
    lane('story', 2100, 1800, 'smooth', 'landmark',
      'independent place landmarks and annotations'),
    lane('crew', 2300, 1500, 'smooth', 'focus',
      'travellers and small inhabited marks'),
    lane('glimmers', 3000, 1300, 'smooth', 'finish',
      'tile paths, frontier, and boundary glimmers'),
    // Painter order is underneath the terrain; authored time is after the flat
    // plate is complete. Those are independent facts.
    lane('halo', 3150, 1100, 'smooth', 'finish',
      'the completed flat plate receives its halo'),
    // Relief is the last operation: already-painted cells and their surface ink
    // lift together. It may never be used as the terrain-color envelope.
    lane('rise', 3500, 1400, 'smooth', 'finish',
      'the completed drawing lifts as one surface'),
  ]);
  const COMPOSITION_GROUPS = Object.freeze([
    Object.freeze({ key: 'sky', label: 'sky', note: 'time, bodies, stars, geographic fog, screen blur' }),
    Object.freeze({ key: 'survey', label: 'survey', note: 'grid, roads, coast' }),
    Object.freeze({ key: 'surface', label: 'surface', note: 'color, relief ink, water' }),
    Object.freeze({ key: 'focus', label: 'focus', note: 'high-resolution focal material and small inhabited marks' }),
    Object.freeze({ key: 'landmark', label: 'landmarks', note: 'independent late place marks and annotations' }),
    Object.freeze({ key: 'finish', label: 'finish', note: 'glimmers, halo, rise' }),
  ]);
  // Resolution and completeness accumulate inward. The outer canvas is never
  // a failed plate: it is deliberately less finished than the drawn field,
  // which is less finished than the plate, focus, and final inhabited marks.
  const SPATIAL_DOMAINS = Object.freeze([
    Object.freeze({ key: 'screen', note: 'paper, sky, atmosphere, persistent survey' }),
    Object.freeze({ key: 'drawn', note: 'partial geographic ink and wash' }),
    Object.freeze({ key: 'fringe', note: 'irregular handoff into plate material' }),
    Object.freeze({ key: 'plate', note: 'complete colored terrain cells' }),
    Object.freeze({ key: 'focus', note: 'highest road and material resolution' }),
    Object.freeze({ key: 'landmark', note: 'massing, stories, and inhabited marks' }),
  ]);
  const painter = (key, domain, identity, place, rewrite, lanes = [], tailLanes = []) =>
    Object.freeze({
      key, domain, identity, place, rewrite,
      lanes: Object.freeze(lanes),
      tailLanes: Object.freeze(tailLanes),
    });
  const PAINTER_INVENTORY = Object.freeze([
    painter('paper', 'screen', 'persistent', 'persist', 'stay'),
    painter('stars', 'screen', 'observer', 'travel', 'tween'),
    painter('celestial', 'screen', 'observer', 'travel', 'tween'),
    painter('fog', 'screen', 'observer-geography', 'retarget-continuously', 'tween'),
    painter('topBlur', 'screen', 'setting-owned', 'persist', 'tween'),
    painter('surveyGrid', 'screen', 'persistent-geometry', 'persist-flat',
      'topology-fish-scale;resolution-stay', ['grid', 'rise']),
    painter('terrainSeams', 'plate', 'place-owned', 'erase',
      'mesh-fish-scale', ['tile', 'rise']),
    painter('surroundContours', 'drawn', 'place-owned', 'erase', 'stay',
      ['contours', 'rise']),
    painter('ghostRoads', 'drawn', 'place-owned', 'erase', 'stay', ['front']),
    painter('isobaths', 'drawn', 'place-owned', 'erase', 'stay', ['isobaths']),
    painter('offPlateCoast', 'drawn', 'place-owned', 'erase', 'stay', ['coast']),
    painter('terrain', 'plate', 'place-owned', 'erase', 'mesh-fish-scale',
      ['tile', 'rise']),
    painter('landMaterial', 'plate', 'place-owned', 'erase', 'tween', ['tile']),
    painter('waterMaterial', 'plate', 'place-owned', 'erase', 'tween', ['tile']),
    painter('emotionalMaterial', 'focus', 'place-owned', 'erase', 'tween',
      ['focusMaterial', 'rise'], ['focusDetail']),
    painter('shading', 'plate', 'place-aware', 'erase', 'tween', ['tile', 'rise']),
    painter('coast', 'fringe', 'place-owned', 'erase', 'stay', ['coast']),
    painter('plateContours', 'drawn', 'place-owned', 'erase', 'stay',
      ['contours', 'rise']),
    painter('hachures', 'drawn', 'place-owned', 'erase', 'stay',
      ['hachures', 'rise']),
    painter('waves', 'plate', 'place-owned', 'erase', 'tween', ['waves']),
    painter('roads', 'focus', 'place-owned', 'erase', 'stay',
      ['front', 'rise'], ['lineDetail']),
    painter('massing', 'landmark', 'place-owned', 'erase', 'tween',
      ['massing', 'rise']),
    painter('cityEdge', 'landmark', 'place-owned', 'erase', 'stay', ['massing', 'rise']),
    painter('story', 'landmark', 'place-owned-opt-in', 'erase', 'tween',
      ['story', 'rise']),
    painter('crew', 'focus', 'place-owned', 'erase', 'stay', ['crew', 'rise']),
    painter('tileGlimmers', 'focus', 'place-owned', 'erase', 'stay', ['glimmers']),
    painter('frontierGlimmers', 'fringe', 'place-owned', 'erase', 'stay',
      ['glimmers']),
    painter('boundaryGlimmers', 'fringe', 'place-owned', 'erase', 'stay',
      ['glimmers']),
    painter('focusBoundary', 'focus', 'setting-owned', 'persist', 'tween'),
    painter('halo', 'fringe', 'place-owned', 'erase', 'stay', ['halo']),
    painter('masks', 'screen', 'derived', 'retarget', 'tween'),
  ]);
  const EXPERIENCE = 5000;
  // Retained detail begins while the finished flat plate is receiving its
  // halo and lift. The road crawl therefore has no dead beat at "hold".
  const TAIL_START = 3600;
  const TAIL_MS = 7000;
  const TOTAL_EXPERIENCE = TAIL_START + TAIL_MS;
  const TAIL_LANES = Object.freeze([
    Object.freeze({ key: 'focusDetail', at: 0, ms: 4200,
      note: 'focus material and local line density enrich retained fine terrain' }),
    Object.freeze({ key: 'lineDetail', at: 0, ms: 6200,
      note: 'secondary road branches and contours continue the primary crawl' }),
    Object.freeze({ key: 'worldDetail', at: 400, ms: 6400,
      note: 'off-plate contour, coast, and chart fragments extend outward' }),
    Object.freeze({ key: 'glimmerDetail', at: 1300, ms: 2400,
      note: 'quiet surface glimmers breathe only after the completed plate has risen' }),
  ]);
  const LEAVE = 3750;

  // A place is erased far enough to be unambiguously gone before another place
  // begins. The paper is never empty because the graticule is not place ink:
  // it remains fully visible, lies flat through this beat, then re-elevates.
  const ERASE_END = 0.38;
  const REDRAW_AT = 0.54;

  // Topology and resolution are not place changes. The old mesh remains on the
  // page while its replacement is admitted cell-by-cell from the origin.
  const MESH_REWRITE = 3600;
  // A broad local envelope prevents the moving boundary from reading as a
  // circular wipe. Individual cells still begin at zero and settle once.
  const CELL_REVEAL_SPAN = 0.16;
  // Network readiness starts place ink; it must not be followed by an
  // additional authored hold. The graticule already supplies the opening beat.
  const COLD_READY_AT = 0;
  const FAR_SURVEY_RESOLUTION = 32;
  const SURVEY_RESOLUTION = 64;
  const PLATE_RESOLUTION = 256;
  const rewritePlan = (key, kind, from, to, affectedMeshes) => Object.freeze({
    key,
    kind,
    from: Object.freeze(from),
    to: Object.freeze(to),
    affectedMeshes: Object.freeze(affectedMeshes),
  });
  const REWRITE_PLANS = Object.freeze({
    quadToHex: rewritePlan('quadToHex', 'topology',
      { topology: 'quad', resolution: PLATE_RESOLUTION },
      { topology: 'hex', resolution: PLATE_RESOLUTION },
      ['survey', 'terrain']),
    hexToQuad: rewritePlan('hexToQuad', 'topology',
      { topology: 'hex', resolution: PLATE_RESOLUTION },
      { topology: 'quad', resolution: PLATE_RESOLUTION },
      ['survey', 'terrain']),
    refinePlate: rewritePlan('refinePlate', 'resolution',
      { topology: 'hex', resolution: SURVEY_RESOLUTION },
      { topology: 'hex', resolution: PLATE_RESOLUTION },
      ['terrain']),
    coarsenPlate: rewritePlan('coarsenPlate', 'resolution',
      { topology: 'hex', resolution: PLATE_RESOLUTION },
      { topology: 'hex', resolution: SURVEY_RESOLUTION },
      ['terrain']),
  });

  const curveFor = layer => layer.curve === 'accelerate' ? accelerate
    : layer.curve === 'smooth' ? smooth : expOut;

  const frozenAmounts = values => Object.freeze(values);
  const withoutPlaceGrid = amounts => frozenAmounts({ ...amounts, grid: 0 });

  const enterAt = time => {
    const values = {};
    for (const layer of AUTHORED_LAYERS) {
      values[layer.key] = curveFor(layer)(seg(time, layer.at, layer.at + layer.ms));
    }
    const tile = AUTHORED_LAYERS.find(layer => layer.key === 'tile');
    values.resolve = smooth(seg(time, tile.at, tile.at + tile.ms));
    return frozenAmounts(values);
  };

  // Cold loading is part of the drawing, not an intro layered in front of it.
  // The data-free world graticule starts immediately and crosses readiness
  // without resetting. Place-owned lanes start from zero when their minimum
  // resources become usable.
  const coldStartAt = time => {
    const placeTime = Math.max(0, time - COLD_READY_AT);
    const amounts = { ...enterAt(placeTime) };
    amounts.grid = enterAt(time).grid;
    return Object.freeze({
      phase: time < COLD_READY_AT ? 'surveying' : 'arrival',
      placeTime,
      amounts: frozenAmounts(amounts),
    });
  };

  // The primary drawing is already complete when this begins. Tail progress
  // only enriches retained paint; it never gates interaction, changes phase,
  // or replaces a usable frame with blank paper.
  const tailAt = time => {
    const tailTime = Math.max(0, time - TAIL_START);
    const values = {};
    for (const item of TAIL_LANES) {
      values[item.key] = smooth(seg(tailTime, item.at, item.at + item.ms));
    }
    return Object.freeze({
      active: tailTime > 0 && tailTime < TAIL_MS,
      complete: tailTime >= TAIL_MS,
      time: Math.min(TAIL_MS, tailTime),
      amounts: frozenAmounts(values),
    });
  };

  const leaveAt = time => {
    const values = {};
    for (const layer of AUTHORED_LAYERS) {
      const start = (EXPERIENCE - (layer.at + layer.ms)) / EXPERIENCE * LEAVE;
      const end = (EXPERIENCE - layer.at) / EXPERIENCE * LEAVE;
      values[layer.key] = curveFor(layer)(1 - seg(time, start, end));
    }
    const tile = AUTHORED_LAYERS.find(layer => layer.key === 'tile');
    const start = (EXPERIENCE - (tile.at + tile.ms)) / EXPERIENCE * LEAVE;
    const end = (EXPERIENCE - tile.at) / EXPERIENCE * LEAVE;
    values.resolve = smooth(1 - seg(time, start, end));
    return frozenAmounts(values);
  };

  const transitionPairAt = time => {
    const progress = clamp01(time / LEAVE);
    const leaving = leaveAt(seg(progress, 0, ERASE_END) * LEAVE);
    // Departure erases an already-raised drawing; it does not lower the land
    // back into the paper. Keep physical relief at its current height until
    // the colored plate is effectively gone. The persistent survey uses the
    // authored reverse-rise below and therefore settles flat independently.
    const source = withoutPlaceGrid(frozenAmounts({
      ...leaving,
      rise: leaving.tile > .01 ? 1 : 0,
    }));
    const destination = withoutPlaceGrid(
      enterAt(seg(progress, REDRAW_AT, 1) * EXPERIENCE),
    );
    const phase = progress < ERASE_END ? 'erase'
      : progress < REDRAW_AT ? 'flat beat' : 'redraw';
    const graticule = Object.freeze({
      ink: 1,
      rise: Math.max(leaving.rise, destination.rise),
      placeMix: smooth(seg(progress, ERASE_END, REDRAW_AT)),
    });
    return Object.freeze({ progress, phase, source, destination, graticule });
  };

  const transitionAt = time => {
    const pair = transitionPairAt(time);
    const amounts = Object.fromEntries(
      Object.keys(pair.source).map(key => [
        key, Math.max(pair.source[key], pair.destination[key]),
      ]),
    );
    amounts.grid = pair.graticule.ink;
    amounts.gridRise = pair.graticule.rise;
    return frozenAmounts(amounts);
  };

  const SETTLED = enterAt(EXPERIENCE);
  const meshRewriteAt = (plan, time) => {
    if (!plan || !Array.isArray(plan.affectedMeshes)) {
      throw new TypeError('meshRewriteAt requires an explicit rewrite plan');
    }
    const progress = clamp01(time / MESH_REWRITE);
    const front = smooth(progress);
    const affects = mesh => plan.affectedMeshes.includes(mesh);
    const replacement = frozenAmounts({
      ...SETTLED,
      grid: affects('survey') ? front : 0,
      front: 0,
      tile: affects('terrain') ? front : 0,
      resolve: affects('terrain') ? front : 0,
    });
    return Object.freeze({
      plan,
      progress,
      phase: progress < 1 ? 'fish-scale replacement' : 'settled',
      source: SETTLED,
      replacement,
      coverage: Object.freeze({
        survey: affects('survey') ? front : 1,
        terrain: affects('terrain') ? front : 1,
      }),
    });
  };

  // Shader-equivalent per-cell reveal. A topology or resolution change uses
  // the same function on the replacement cells; no whole-mesh alpha pop.
  const cellReveal = (frontProgress, trigger) =>
    smooth(clamp01((frontProgress - trigger) / CELL_REVEAL_SPAN));

  // Replacement and retirement are the same local coverage measurement. This
  // prevents either a hole or a double-strength seam at a moving mesh front.
  const meshCellHandoff = (plan, mesh, frontProgress, trigger) => {
    const affected = plan.affectedMeshes.includes(mesh);
    const replacement = affected ? cellReveal(frontProgress, trigger) : 0;
    return Object.freeze({
      source: affected ? 1 - replacement : 1,
      replacement,
    });
  };

  const api = Object.freeze({
    revision: 16,
    AUTHORED_LAYERS,
    TAIL_LANES,
    COMPOSITION_GROUPS,
    SPATIAL_DOMAINS,
    PAINTER_INVENTORY,
    EXPERIENCE,
    TAIL_START,
    TAIL_MS,
    TOTAL_EXPERIENCE,
    LEAVE,
    REDRAW_AT,
    ERASE_END,
    MESH_REWRITE,
    CELL_REVEAL_SPAN,
    COLD_READY_AT,
    FAR_SURVEY_RESOLUTION,
    SURVEY_RESOLUTION,
    PLATE_RESOLUTION,
    REWRITE_PLANS,
    clamp01,
    smooth,
    enterAt,
    coldStartAt,
    tailAt,
    leaveAt,
    transitionAt,
    transitionPairAt,
    meshRewriteAt,
    meshCellHandoff,
    cellReveal,
  });

  Object.defineProperty(globalThis, 'PlateChoreographySpec', {
    configurable: true,
    enumerable: false,
    value: api,
    writable: false,
  });
})();
