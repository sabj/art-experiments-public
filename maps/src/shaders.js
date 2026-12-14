export const FULLSCREEN_VERTEX = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Data-tier and authored mesh replacements must use one screen-independent
// ownership field. If each source mesh hashes its own cell centres, a coarse
// source and fine target disagree about which pixels have changed hands and
// briefly expose holes or double paint.
const SHARED_OWNERSHIP_FRAGMENT = `
float sharedOwnershipTrigger(vec2 world) {
  float revealRadius = max(18000.0, uRevealSpan * .62);
  float radial = length(world) / revealRadius * .78;
  float wrinkle = (sin(world.x * .00021 + world.y * .00009)
    + sin(world.y * .00017 - world.x * .00007)) * .012;
  return clamp(radial + wrinkle, 0.0, .84);
}

float sharedOwnershipFront(vec2 world) {
  float trigger = sharedOwnershipTrigger(world);
  // Replacement is categorical. Crossfading complementary alphas with normal
  // source-over blending yields only 75% opacity at the midpoint—the exact
  // shadow-gap regression this ownership field exists to prevent.
  return step(trigger + .08, uOwnershipFront);
}

float resolvedOwnership(vec2 world, float authored) {
  if (uOwnership == 0) return authored;
  float replacement = sharedOwnershipFront(world);
  float dataOwner = uOwnership == -1 ? 1.0 - replacement : replacement;
  // Streaming can decide which packet supplies an already-authored cell; it
  // can never reveal a cell the choreography has not painted yet.
  return authored * dataOwner;
}

`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform float uAmbient;
uniform float uTopBlur;
uniform float uDetail;
uniform float uAspect;
uniform vec2 uObserver;
uniform vec3 uSkyTone;
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uMoonPhase;
uniform int uPass;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  if (uPass == 1) {
    vec2 iso = vec2((uv.x - .50) * 1.18 - (uv.y - .58) * .28,
      (uv.y - .58) * .72);
    float radius = length(iso / vec2(.74, .57));
    float edge = smoothstep(.57, 1.03, radius);
    float top = smoothstep(.72, .04, uv.y) * .32;
    outColor = vec4(.025, .052, .09, (edge * .25 + top) * uTopBlur);
    return;
  }

  float daylight = uSkyTone.x;
  float twilight = uSkyTone.y;
  float night = uSkyTone.z;
  vec3 nightTop = vec3(.035, .071, .122);
  vec3 nightBottom = vec3(.075, .12, .18);
  // Daylight changes the drawing's temperature and legibility without
  // replacing the unfinished dark paper with a white UI canvas. The pale
  // placeholder exposed every fractional relief cell as a black cutout and
  // recreated the "weird white background" regression.
  // Day has a real blue-grey drawing canvas. Only night falls back into the
  // deep void; the earlier near-black daylight made the local clock invisible.
  vec3 dayTop = mix(vec3(.115, .16, .18), vec3(.19, .135, .115), twilight * .6);
  vec3 dayBottom = mix(vec3(.19, .22, .21), vec3(.235, .17, .125), twilight * .7);
  vec3 color = mix(mix(nightTop, dayTop, daylight),
    mix(nightBottom, dayBottom, daylight), smoothstep(0.0, 1.0, uv.y));

  // A continuous sky field drifts slowly; cells enter at the edge without
  // wrapping the whole star pattern. The shared ambient clock freezes for
  // reduced motion, and the existing night weight removes stars in daylight.
  vec2 starDrift = vec2(.00022, -.000065) * uAmbient;
  vec2 starGrid = (uv + starDrift + uObserver * vec2(.31, .12)) * vec2(96.0, 54.0);
  vec2 cell = floor(starGrid);
  vec2 point = fract(starGrid) - .5;
  float seed = hash21(cell);
  float star = smoothstep(.075, .0, length(point - vec2(hash21(cell + 1.3), hash21(cell + 8.1)) * .5 + .25));
  float twinkle = .68 + .32 * sin(uAmbient * (.55 + seed * .6) + seed * 19.0);
  color += vec3(.72, .82, .94) * star * step(.968, seed) * night * twinkle * .62 * uDetail;

  // Bodies use their real altitude/azimuth and an aspect-correct circular
  // footprint. The old lean placeholder was a wide fixed Gaussian that read
  // as a studio lamp reflection rather than a sun or moon.
  float sunRadius = length((uv - uSun.xy) * vec2(uAspect, 1.0));
  float sunCore = smoothstep(.014, .006, sunRadius);
  float sunHalo = smoothstep(.095, .016, sunRadius);
  color += (vec3(.99, .91, .72) * sunCore * .40
    + vec3(.98, .68, .38) * sunHalo * .026) * uSun.z * uDetail;

  float moonRadius = length((uv - uMoon.xy) * vec2(uAspect, 1.0));
  float moonCore = smoothstep(.012, .006, moonRadius);
  float moonHalo = smoothstep(.072, .014, moonRadius);
  float moonLight = .24 + .54 * uMoonPhase;
  color += (vec3(.82, .87, .94) * moonCore * moonLight
    + vec3(.62, .72, .88) * moonHalo * .028) * uMoon.z * night * uDetail;
  outColor = vec4(color, 1.0);
}`;

export const WORLD_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 aLocal;
layout(location=1) in vec2 aCenter;
layout(location=2) in float aCellSize;
uniform float uAdaptive;
uniform bool uKeepCellShape;
out vec2 vUv;
out vec2 vWorld;
out float vOwnership;
out vec2 vScreen;
flat out float vCellPlate;
flat out float vCellFocus;
flat out float vCellDrawn;
flat out float vCellHeight;
uniform sampler2D uElevation;
uniform sampler2D uWet;
uniform sampler2D uDepth;
uniform sampler2D uPlate;
uniform sampler2D uFocusField;
uniform sampler2D uDrawn;
uniform vec2 uOrigin;
uniform float uWorldSpan;
uniform float uSea;
uniform float uRangeM;
uniform float uDepthFloorM;
uniform float uWaterRelief;
uniform vec2 uViewport;
uniform float uZoom;
uniform float uRotation;
uniform float uPitch;
uniform vec2 uCameraCenter;
uniform vec2 uSeat;
uniform float uElevationScale;
uniform float uRise;
uniform float uCellSize;
uniform float uRevealSpan;
uniform float uFront;
uniform int uOwnership;
uniform int uSurveySpace;
uniform int uMode;
uniform int uLevel;

float hash21(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

float screenRevealDistance(vec2 world) {
  float c = cos(uRotation), s = sin(uRotation);
  vec2 turned = vec2(world.x * c - world.y * s,
    world.x * s + world.y * c);
  return length(vec2(turned.x, turned.y * uPitch)
    / 76000.0 * uZoom);
}

float revealAt(vec2 world) {
  // Survey choreography is screen-consistent even though its persistent
  // support mesh is deliberately much larger than the viewport. Coupling the
  // clock to that 360 km mesh completed the visible drawing in the first few
  // hundred milliseconds and left the rest of the 1.4 s lane looking static.
  if (uSurveySpace == 1 && uLevel == 0) {
    float surveyTrigger = clamp(screenRevealDistance(world) * .42,
      .001, .94);
    return step(surveyTrigger, uFront);
  }
  // Storage extent is not choreography. The surface texture ranges from 36 km
  // in New Haven to a 260 km surround in the Bay; normalising by those spans
  // compressed most visible land into one 200 ms slab. Spend the authored
  // tile lane crossing the visible composition instead, from the focal origin.
  float radial = screenRevealDistance(world) * .48;
  // Terrain paint keeps a lightly irregular fish-scale edge.
  float noise = hash21(world * .00137 + vec2(17.0, 31.0)) * .12;
  // A cell owns a .16-wide settling envelope. Capping its trigger at 1 left
  // the outer band permanently half-drawn even when the authored amount was
  // complete. Every cell must be able to finish by uFront == 1.
  float trigger = clamp(radial + noise, 0.0, .84);
  return smoothstep(trigger, trigger + .16, uFront);
}

vec4 projectWorld(vec2 world, float height, float rise) {
  world -= uCameraCenter;
  float angle = uRotation;
  float c = cos(angle), s = sin(angle);
  vec2 turned = vec2(world.x * c - world.y * s, world.x * s + world.y * c);
  float basis = min(uViewport.x, uViewport.y);
  vec2 clip = vec2(
    turned.x / 76000.0 * basis / uViewport.x,
    (turned.y * uPitch + height * uElevationScale * rise)
      / 76000.0 * basis / uViewport.y
  ) * uZoom + uSeat;
  return vec4(clip, 0.0, 1.0);
}

void main() {
  float cellSize = mix(uCellSize, aCellSize, uAdaptive);
  // Instance centers enumerate the complete prepared geography in its raw
  // texture space. Projection and choreography are focal-relative. Keeping
  // those spaces distinct prevents a non-zero authored origin from shifting
  // the finite support mesh until it cuts the drawn field with a straight
  // edge during the slow tail.
  vec2 centerSample = aCenter;
  vec2 centerWorld = aCenter - uOrigin;
  // The persistent survey belongs to the page/focus, not to a place texture's
  // arbitrary raster origin. Sample the geography at the authored origin but
  // keep the projected lattice stable through place ownership changes.
  if (uSurveySpace == 1) {
    centerSample = aCenter + uOrigin;
    centerWorld = aCenter;
  }
  // Reject whole off-screen cells before their elevation/coverage reads.
  // Bounds include a complete rotated cell, maximum land lift and basin drop,
  // so relief and coastlines cannot pop at the viewport edge while turning.
  vec2 flatCenter = projectWorld(centerWorld, 0.0, 0.0).xy;
  vec2 pixelScale = min(uViewport.x, uViewport.y) / uViewport
    * uZoom / 76000.0;
  vec2 padding = vec2(cellSize * 1.6) * pixelScale + .02;
  float liftBound = max(0.0, uElevationScale * uRise) * pixelScale.y;
  if (abs(flatCenter.x) > 1.0 + padding.x
      || flatCenter.y - padding.y - liftBound * .20 > 1.0
      || flatCenter.y + padding.y + liftBound < -1.0) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    return;
  }
  float replacement = uFront >= 1.0 ? 1.0 : revealAt(centerWorld);
  float admitted = replacement;
  // Filled terrain grows as fish scales. A graticule is connected linework;
  // shrinking each polygon away from its neighbours manufactures visible
  // holes, so survey cells retain their true geometry and reveal by ink.
  float scale = uSurveySpace == 1 || uKeepCellShape ? 1.0 : mix(.08, 1.0, replacement);
  // Replacement ownership is resolved per world-space fragment below. Both
  // meshes retain full geometry so a shrinking target cell cannot reveal
  // paper underneath its source, but each retains the authored admission.
  if (uOwnership != 0) scale = 1.0;
  vec2 sampleWorld = centerSample + aLocal * cellSize * scale;
  vec2 world = sampleWorld - uOrigin;
  vec2 uv = vec2(sampleWorld.x / uWorldSpan + .5,
    .5 - sampleWorld.y / uWorldSpan);
  bool inside = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)));
  vec2 centerUv = vec2(aCenter.x / uWorldSpan + .5,
    .5 - aCenter.y / uWorldSpan);
  bool centerInside = all(greaterThanEqual(centerUv, vec2(0.0)))
    && all(lessThanEqual(centerUv, vec2(1.0)));
  // Geometry reads a gently prefiltered level while material shading keeps
  // the full-resolution relief. That preserves local hills but prevents a
  // one-pixel land/sea jump from becoming an isometric saw-tooth cliff.
  float centerHeight = centerInside
    ? textureLod(uElevation, centerUv, 2.75).r : uSea;
  float vertexHeight = inside ? textureLod(uElevation, uv, 2.75).r : uSea;
  // Coarse surround and halo passes need the cell's own authored coverage.
  // Keeping this flat across each polygon restores the low-poly pigment rim
  // without changing the fine plate's geography or adding another mesh.
  vCellPlate = 0.0;
  vCellFocus = centerInside ? texture(uFocusField, centerUv).r : 0.0;
  vCellDrawn = 0.0;
  if (centerInside && (uMode == 1 || uMode == 3)) {
    // The old painter judged a coarse rim from corner coverage, not from a
    // single centre threshold. Four texture samples recover that area measure
    // only for the two 64-grid feather passes; the fine terrain stays lean.
    vec2 d = vec2(cellSize / max(1.0, uWorldSpan) * .48);
    vec2 c0 = centerUv + vec2(-d.x, -d.y);
    vec2 c1 = centerUv + vec2( d.x, -d.y);
    vec2 c2 = centerUv + vec2(-d.x,  d.y);
    vec2 c3 = centerUv + vec2( d.x,  d.y);
    vCellPlate = (texture(uPlate, c0).r + texture(uPlate, c1).r
      + texture(uPlate, c2).r + texture(uPlate, c3).r) * .25;
    vCellFocus = (texture(uFocusField, c0).r + texture(uFocusField, c1).r
      + texture(uFocusField, c2).r + texture(uFocusField, c3).r) * .25;
    vCellDrawn = (texture(uDrawn, c0).r + texture(uDrawn, c1).r
      + texture(uDrawn, c2).r + texture(uDrawn, c3).r) * .25;
  }
  vCellHeight = centerHeight;
  // Fish scales stay planar while they paint. Relief begins later, at which
  // point shared vertex samples smoothly take ownership so settled terrain is
  // continuous rather than a field of raised postage stamps.
  float sampledHeight = mix(centerHeight, vertexHeight, smoothstep(0.0, .22, uRise));
  float height = max(0.0, sampledHeight - uSea) / max(.001, 1.0 - uSea);
  // Depth owns a physical metre axis separate from land elevation. Carve only
  // confidently wet vertices so shoreline interpolation cannot manufacture a
  // dark saw-tooth rim. The late rise clock lowers this measured basin while
  // the painted land lifts, matching the original water-relief contract.
  float wetVertex = inside ? texture(uWet, uv).r : 0.0;
  float depthM = inside ? texture(uDepth, uv).r * uDepthFloorM : 0.0;
  float landColumnM = max(1.0, (1.0 - uSea) * uRangeM);
  float waterDrop = min(.20, depthM / landColumnM * uWaterRelief)
    * smoothstep(.72, .98, wetVertex);
  height -= waterDrop;
  vUv = uv;
  vWorld = world;
  vOwnership = admitted;
  gl_Position = projectWorld(world, height, uRise);
  vScreen = gl_Position.xy * .5 + .5;
}`;

export const TERRAIN_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
in vec2 vWorld;
in float vOwnership;
flat in float vCellPlate;
flat in float vCellFocus;
flat in float vCellDrawn;
flat in float vCellHeight;
out vec4 outColor;
uniform sampler2D uElevation;
uniform sampler2D uWet;
uniform sampler2D uMarine;
uniform sampler2D uDepth;
uniform sampler2D uFogField;
uniform sampler2D uMassing;
uniform sampler2D uPlate;
uniform sampler2D uFocusField;
uniform sampler2D uDrawn;
uniform float uAlpha;
uniform float uFocus;
uniform float uFog;
uniform float uFogDepth;
uniform float uFogWindTurns;
uniform float uFogWindSpeed;
uniform float uFogPattern;
uniform float uFogMotion;
uniform float uAmbient;
uniform float uSea;
uniform float uRangeM;
uniform float uSlopeScale;
uniform float uDepthFloorM;
uniform float uWaterToneM;
uniform float uWaterRelief;
uniform float uRise;
uniform float uWorldSpan;
uniform float uRevealSpan;
uniform float uFront;
uniform float uOwnershipFront;
uniform vec3 uSkyTone;
uniform vec3 uLight;
uniform int uMode;
uniform int uOwnership;
uniform int uSurveySpace;

${SHARED_OWNERSHIP_FRAGMENT}

float plateCoverage(vec2 uv, float h) {
  return texture(uPlate, uv).r;
}

float drawnCoverage(vec2 uv, float h) {
  return texture(uDrawn, uv).r;
}

vec3 landRamp(float h) {
  vec3 c0 = vec3(39.,49.,43.) / 255.;
  vec3 c1 = vec3(52.,64.,53.) / 255.;
  vec3 c2 = vec3(69.,78.,61.) / 255.;
  vec3 c3 = vec3(91.,93.,69.) / 255.;
  vec3 c4 = vec3(118.,113.,81.) / 255.;
  vec3 c5 = vec3(143.,137.,108.) / 255.;
  vec3 c6 = vec3(174.,170.,146.) / 255.;
  float p = clamp(h * 6.0, 0.0, 5.999);
  if (p < 1.0) return mix(c0, c1, p);
  if (p < 2.0) return mix(c1, c2, p - 1.0);
  if (p < 3.0) return mix(c2, c3, p - 2.0);
  if (p < 4.0) return mix(c3, c4, p - 3.0);
  if (p < 5.0) return mix(c4, c5, p - 4.0);
  return mix(c5, c6, p - 5.0);
}

float fogHash(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

float fogNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fogHash(cell), fogHash(cell + vec2(1.0, 0.0)), f.x),
    mix(fogHash(cell + vec2(0.0, 1.0)), fogHash(cell + 1.0), f.x), f.y);
}

vec3 cloudStrata(vec2 world, vec2 wind, float time) {
  vec2 crossWind = vec2(-wind.y, wind.x);
  vec2 q = vec2(dot(world, wind), dot(world, crossWind))
    * vec2(.000029, .000024) + vec2(time * .006, -time * .002);
  // One atmospheric pass, three incommensurate scales: a broad marine floor,
  // a rolling body, and a fine crown. This restores the billowy depth of the
  // older fog without bringing back its stacked meshes and extra draw calls.
  float floorFold = fogNoise(q);
  float bodyFold = fogNoise(q * vec2(1.83, 1.57) + vec2(7.1, 13.7));
  vec2 crownQ = vec2(q.x * 3.65 - q.y * .38,
    q.y * 3.12 + q.x * .27);
  float crownFold = fogNoise(crownQ + vec2(19.3, 3.8));
  return vec3(floorFold, bodyFold, crownFold);
}

void main() {
  float ownership = resolvedOwnership(vWorld, vOwnership);
  if (ownership <= .002 || any(lessThan(vUv, vec2(0.0))) || any(greaterThan(vUv, vec2(1.0)))) discard;
  float height = texture(uElevation, vUv).r;
  float wet = texture(uWet, vUv).r;
  float marine = texture(uMarine, vUv).r;
  float depth = texture(uDepth, vUv).r;
  float depthM = depth * uDepthFloorM;
  // Convert the byte lane back to metres before applying the place-authored
  // response. Compact 20 m and regional 200 m fields now agree at equal real
  // depths instead of changing character at their storage seam.
  float bathy = 1.0 - exp(-depthM / max(1.0, uWaterToneM));
  float plate = plateCoverage(vUv, height);
  float drawn = drawnCoverage(vUv, height);
  float focus = texture(uFocusField, vUv).r;

  // These plate values cannot reach the pass's final alpha threshold. Skip
  // slope/material work on unpainted paper without changing the feather.
  if (uMode == 0 && plate < .004) discard;
  if (uMode == 4 && plate * uAlpha * ownership < .006) discard;

  if (uMode == 3) {
    // The halo follows the continuous authored fields. Coarse cell averages
    // here produced dark polygon islands and visible blank gaps when this pass
    // arrived after the plate. Topology remains in the paint underneath; the
    // halo itself is light and unbroken. In water, bend that continuous band
    // along bathymetry so clear weather never exposes a synthetic parallel
    // glow around the plate. Low-frequency drift only loosens the isobaths;
    // it does not become a separate noise edge.
    float waterMix = smoothstep(.18, .82, marine);
    float clearWater = waterMix * (1.0 - smoothstep(.08, .42, uFog));
    float landRelief = clamp((height - uSea) / max(.001, 1.0 - uSea),
      0.0, 1.0);
    float slowDrift = fogNoise(vWorld * .000020 + vec2(7.3, 19.1)) - .5;
    vec2 depthGradient = vec2(dFdx(bathy), dFdy(bathy));
    float bandRate = length(depthGradient) * 31.4159;
    float isobathVisibility = smoothstep(.015, .10, bandRate)
      * (1.0 - smoothstep(.30, .85, bandRate));
    float isobathFold = sin((bathy + slowDrift * .028) * 31.4159)
      * isobathVisibility;
    float edgeFlow = mix((landRelief - .42) * .045,
      (.45 - bathy) * .090
        + isobathFold * mix(.018, .034, clearWater), waterMix);
    float flowingPlate = clamp(plate + edgeFlow, 0.0, 1.0);
    float flowingFocus = clamp(focus + edgeFlow * .72, 0.0, 1.0);
    float plateBand = smoothstep(.012, .22, flowingPlate)
      * (1.0 - smoothstep(.54, .97, flowingPlate));
    float focusBand = smoothstep(.008, .23, flowingFocus)
      * (1.0 - smoothstep(.56, .98, flowingFocus));
    float oceanRelease = mix(1.0,
      mix(.56, .86, 1.0 - bathy) * mix(.88, 1.06, slowDrift + .5),
      waterMix);
    float contourBreak = .58 + .42
      * smoothstep(-.68, .72, isobathFold + slowDrift * .42);
    oceanRelease *= mix(1.0, contourBreak, clearWater);
    float plateInk = plateBand * .046 * oceanRelease
      * smoothstep(.02, .42, drawn);
    float focusInk = focusBand * uFocus * .066 * oceanRelease;
    float pigment = (plateInk + focusInk) * uAlpha * ownership;
    if (pigment < .003) discard;
    float night = uSkyTone.z;
    vec3 cool = mix(vec3(.73, .70, .60), vec3(.40, .59, .67), night);
    vec3 warm = mix(vec3(.72, .61, .45), vec3(.58, .50, .34), night);
    outColor = vec4(mix(cool, warm,
      focusInk / max(.001, plateInk + focusInk)), pigment);
    return;
  }

  if (uMode == 2) {
    float affinity = texture(uFogField, vUv).r;
    float windAngle = uFogWindTurns * 6.2831853;
    // METAR wind is the direction it comes from; transport points away.
    vec2 wind = -vec2(sin(windAngle), cos(windAngle));
    float heightM = max(0.0, (height - uSea) * uRangeM);
    float ceilingM = max(120.0, uFogDepth);
    float floorM = ceilingM * .35;
    // Pattern is continuous so switching studies morphs rather than pops.
    // The valley study deliberately keeps the more etched terrain edge; the
    // observed and offshore defaults use the broad atmospheric shoulder.
    float pattern = clamp(uFogPattern, 0.0, 2.0);
    float observedWeight = clamp(1.0 - abs(pattern), 0.0, 1.0);
    float offshoreWeight = clamp(1.0 - abs(pattern - 1.0), 0.0, 1.0);
    float valleyWeight = clamp(1.0 - abs(pattern - 2.0), 0.0, 1.0);
    // The bank settles against real elevation contours on land and follows
    // isobath depth offshore. This is its visible edge; the plate and drawn
    // masks never own atmospheric opacity.
    float heightPhase = (heightM - floorM)
      / max(1.0, ceilingM - floorM);
    float softLandHold = 1.0 - smoothstep(-.28, 1.48, heightPhase);
    float etchedLandHold = pow(clamp(1.0 - heightPhase, 0.0, 1.0), 1.28);
    // A broad marine shoulder fills valleys; high ridges remain honest clear
    // islands instead of receiving a synthetic all-land opacity floor.
    float atmosphericLandHold = mix(.025, 1.0, softLandHold);
    float landHold = mix(atmosphericLandHold, etchedLandHold, valleyWeight);
    float waterMix = smoothstep(.18, .82, marine);
    float deepOcean = smoothstep(.10, .68, bathy);
    float oceanHold = mix(.76, 1.0, deepOcean);
    float groundHold = mix(landHold, oceanHold, waterMix);
    // A marine layer is an ocean bank first. Deep Pacific water carries the
    // fullest deck, the shallower Bay is lighter, and terrain openings admit
    // the bank inland without turning every ridge into a black cutout.
    float observedLand = affinity * landHold;
    float observedOcean = max(affinity * .68,
      mix(.64, .98, deepOcean)) * oceanHold;
    float observed = mix(observedLand, observedOcean, waterMix);
    float offshore = mix(affinity * .48 * landHold,
      max(affinity * .58, mix(.72, 1.0, deepOcean)) * oceanHold,
      waterMix);
    float valley = max(affinity, waterMix * .42) * groundHold
      + affinity * .08;
    float geography = observed * observedWeight + offshore * offshoreWeight
      + valley * valleyWeight;
    float patternGain = .94 * observedWeight + 1.04 * offshoreWeight
      + 1.18 * valleyWeight;

    float weatherTime = uAmbient * uFogMotion
      * mix(.34, 1.0, clamp(uFogWindSpeed, 0.0, 1.0));
    vec3 cloud = cloudStrata(vWorld, wind, weatherTime);
    float breath = sin(uAmbient * .075) * uFogMotion;
    float geographicBank = smoothstep(mix(-.03, .06, valleyWeight),
      mix(.92, .74, valleyWeight),
      geography * patternGain + (cloud.x - .5) * .24);
    float cloudCover = smoothstep(.30, .72,
      cloud.x * .55 + cloud.y * .30 + cloud.z * .15 + breath * .025);
    float cloudFloor = mix(.66, .28, valleyWeight);
    float bank = geographicBank * mix(cloudFloor, 1.0, cloudCover);
    float bankEdge = geographicBank * (1.0 - geographicBank) * 4.0;
    float billow = (cloud.x - .5) * .46 + (cloud.y - .5) * .25
      + (cloud.z - .5) * .09;
    bank = clamp(bank + bankEdge * (billow + breath * .055), 0.0, 1.0);

    // The body and crown overlap the marine floor instead of replacing it.
    // Pockets only break the rolling edge, so a dense bank reads as substantial
    // cloud rather than a transparent noise texture or a card with holes.
    float bodyTexture = smoothstep(.27, .76,
      cloud.x * .44 + cloud.y * .56);
    float crownTexture = smoothstep(.46, .77,
      cloud.x * .25 + cloud.y * .25 + cloud.z * .50);
    float bodyBank = clamp(bank * mix(.34, 1.0, bodyTexture)
      + bankEdge * (cloud.y - .5) * .24, 0.0, 1.0);
    float crownBank = clamp(bank * crownTexture
      + bankEdge * max(0.0, cloud.z - .56) * .22, 0.0, 1.0);
    float pocket = smoothstep(.54, .86, cloud.z - cloud.y * .18)
      * bankEdge;
    bodyBank *= 1.0 - pocket * .22;

    // An elliptical safety feather reaches exact transparency before the finite
    // geographic texture ends. Its contour shifts with height/depth, preventing
    // a geometric ring from becoming the visible fog edge.
    float supportRadius = length((vUv - .5) * 2.0);
    float supportFlow = mix((heightM / ceilingM - .42) * .07,
      (.48 - bathy) * .12, waterMix);
    float fogSupport = 1.0 - smoothstep(.62 + supportFlow, .995,
      supportRadius);
    float opticalDepth = bank * .46 + bodyBank * .62 + crownBank * .34;
    float density = 1.0 - exp(-max(0.0, uFog) * 1.65 * opticalDepth);
    float body = mix(.76, .90, offshoreWeight * .38 + valleyWeight);
    float fogAlpha = fogSupport * density * body * uAlpha * ownership;
    if (fogAlpha < .004) discard;
    vec3 nightFog = vec3(.50, .56, .61);
    vec3 dayFog = vec3(.90, .91, .89);
    vec3 fogColor = mix(nightFog, dayFog, uSkyTone.x);
    fogColor = mix(fogColor, vec3(.74, .75, .73), uSkyTone.y * .28);
    fogColor *= .70 + cloud.x * .08 + bodyTexture * .14
      + crownTexture * .18;
    outColor = vec4(fogColor * fogAlpha, fogAlpha);
    return;
  }

  if (uMode == 4) {
    float mass = texture(uMassing, vUv).r;
    float massAlpha = mass * plate * uAlpha * ownership * .62;
    if (massAlpha < .004) discard;
    vec2 texel = 1.0 / vec2(textureSize(uMassing, 0));
    float mx = texture(uMassing, vUv + vec2(texel.x, 0)).r
      - texture(uMassing, vUv - vec2(texel.x, 0)).r;
    float my = texture(uMassing, vUv + vec2(0, texel.y)).r
      - texture(uMassing, vUv - vec2(0, texel.y)).r;
    float light = .60 + dot(normalize(vec3(-mx * 4.5, my * 4.5, 1.0)),
      normalize(vec3(-.55, .38, .75))) * .24;
    outColor = vec4(mix(vec3(.27, .30, .27), vec3(.84, .78, .62), light), massAlpha);
    return;
  }

  vec3 deep = vec3(18.,37.,61.) / 255.;
  vec3 shoal = vec3(66.,100.,119.) / 255.;
  float landHeight = clamp((height - uSea) / max(.001, 1.0 - uSea), 0.0, 1.0);
  vec3 coastalWater = mix(deep, shoal, pow(1.0 - bathy, .62));
  vec3 inlandWater = mix(landRamp(landHeight), vec3(.10, .19, .24), .58);
  // The authored wet mask owns the shoreline. A threshold below its midpoint
  // allowed linearly filtered water samples to bleed inland by a cell edge.
  vec3 color = wet > .50
    ? mix(inlandWater, coastalWater, smoothstep(.30, .70, marine))
    : landRamp(landHeight);
  // Match Demo3's real slope field: an eight-cell baseline converted through
  // metres-per-cell. A raw one-texel normalized difference flattened the
  // lower Peninsula while leaving only its broadest mountains legible.
  vec2 texel = 4.0 / vec2(textureSize(uElevation, 0));
  // Land and water are broad coherent regions. Sample only the relevant
  // height field instead of paying for both normals at every fragment.
  vec3 normal;
  if (wet > .50) {
    float dx = texture(uDepth, vUv + vec2(texel.x, 0)).r
      - texture(uDepth, vUv - vec2(texel.x, 0)).r;
    float dy = texture(uDepth, vUv + vec2(0, texel.y)).r
      - texture(uDepth, vUv - vec2(0, texel.y)).r;
    float depthSlopeScale = uSlopeScale * uDepthFloorM
      / max(1.0, uRangeM) * uWaterRelief;
    normal = normalize(vec3(dx * depthSlopeScale,
      -dy * depthSlopeScale, 1.0));
  } else {
    float hx = texture(uElevation, vUv + vec2(texel.x, 0)).r
      - texture(uElevation, vUv - vec2(texel.x, 0)).r;
    float hy = texture(uElevation, vUv + vec2(0, texel.y)).r
      - texture(uElevation, vUv - vec2(0, texel.y)).r;
    normal = normalize(vec3(-hx * uSlopeScale, hy * uSlopeScale, 1.0));
  }
  // Pigment arrives flat; form lighting belongs to the later physical rise.
  // Driving full slope contrast before that beat made dark facets blink on as
  // apparent holes. Keep night shadows painted and put drama in the highlights.
  float formLight = clamp(.88 + dot(normal, normalize(uLight)) * .28,
    .78, 1.18);
  float light = mix(1.0, formLight, smoothstep(.04, .72, uRise));
  float exposure = mix(.69, 1.0, uSkyTone.x);
  color *= light * exposure;
  color = mix(color, color * vec3(1.10, .95, .82), uSkyTone.y * .18);
  color += vec3(.010, .018, .032) * uSkyTone.z * .38;
  float focusPigment = mix(focus, vCellFocus, .34);
  color = mix(color, color * vec3(1.10, .98, .84),
    focusPigment * uFocus * .34);

  // A place texture is only finite storage, never an authored rectangular
  // plate. Fade its support well before the texture edge so the broad
  // surround wash and off-plate ink take over without exposing that storage
  // boundary (especially on New Haven's smaller 36 km field).
  float supportRadius = length((vUv - .5) * 2.0);
  float supportFlow = mix((landHeight - .40) * .16,
    (.44 - bathy) * .22, step(.50, wet));
  float support = 1.0 - smoothstep(.62 + supportFlow, .995, supportRadius);
  // Feather the finished paint along real terrain and bathymetry before the
  // coarse polygon under-paint meets it. Ridges and shoals hold pigment;
  // valleys and deep water release it. This breaks the geometric focus oval
  // without introducing synthetic noise or changing the shoreline mask.
  float plateRim = plate * (1.0 - plate) * 4.0;
  float plateLandBias = (landHeight - .40) * .26;
  float plateWaterBias = (.44 - bathy) * .30;
  float organicPlate = clamp(plate + mix(plateLandBias, plateWaterBias,
    step(.50, wet)) * plateRim, 0.0, 1.0);
  float platePaint = smoothstep(.01, .88, organicPlate);
  // The surrounding wash is deliberately evaluated partly at the cell
  // centre. Neighbouring 64-grid cells fade by different amounts, producing
  // the large unfinished hex/quad fringe instead of a sterile blurred oval.
  // On land, a small height bias lets ridges hold pigment longer so the edge
  // wanders along the terrain; water retains the geographic field unchanged.
  // Deep marine water carries little positional detail, so let the 64-grid
  // cell coverage speak more strongly there. Shoals and land keep a mostly
  // continuous field because their coast/relief information warrants it.
  float deepMarine = step(.50, wet) * smoothstep(.38, .78, bathy)
    * smoothstep(.35, .72, marine);
  // Large cells are a fringe gesture, not holes punched through a settled
  // wash. Let their averaged coverage speak only in the transition band;
  // the continuous field owns both the painted interior and untouched paper.
  float cellWeight = mix(.055, .13, deepMarine);
  float drawnFringe = drawn * (1.0 - drawn) * 4.0;
  float cellVoice = cellWeight * drawnFringe;
  float coarseDrawn = mix(drawn, vCellDrawn, cellVoice);
  float coarseBand = coarseDrawn * (1.0 - coarseDrawn) * 4.0;
  float centreLand = clamp((vCellHeight - uSea)
    / max(.001, 1.0 - uSea), 0.0, 1.0);
  float landBias = (centreLand - .40) * .18;
  // Shoal water holds a little more wash and deep water releases it sooner.
  // The ocean edge therefore wanders along its isobaths instead of ending on
  // a rectangular texture or on a random-noise contour.
  float waterBias = (.44 - bathy) * .12;
  coarseDrawn = clamp(coarseDrawn + mix(landBias, waterBias,
    step(.50, wet)) * coarseBand, 0.0, 1.0);
  // The fine plate yields gradually to the coarse under-paint in deep ocean.
  // Both overlap across a wide depth band, so resolution ownership changes
  // without a blank frame, slab, or visible LOD switch.
  float fineOwnership = 1.0 - deepMarine * .78;
  float underpaintStrength = mix(.40, .58, deepMarine);
  float coverage = uMode == 1
    ? coarseDrawn * support * (1.0 - platePaint * .56) * underpaintStrength
    : platePaint * support * fineOwnership;
  float alpha = coverage * uAlpha * ownership;
  if (alpha < .003) discard;
  outColor = vec4(color, alpha);
}`;

export const CITY_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 aLocal;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aCenter;
layout(location=3) in vec2 aSize;
layout(location=4) in float aHeight;
layout(location=5) in float aAngle;
flat out float vVisibility;
flat out float vLand;
flat out float vTone;
flat out float vLod;
out vec3 vNormal;
out float vTop;
uniform sampler2D uElevation;
uniform sampler2D uWet;
uniform vec2 uOrigin;
uniform float uWorldSpan;
uniform float uSea;
uniform vec2 uViewport;
uniform float uZoom;
uniform float uRotation;
uniform float uPitch;
uniform vec2 uCameraCenter;
uniform vec2 uSeat;
uniform float uElevationScale;
uniform float uRise;
uniform float uAmount;
uniform float uRefine;
uniform float uLod;
uniform int uOwnership;
uniform float uCityScale;
uniform vec2 uRevealCenterA;
uniform vec2 uRevealCenterB;
uniform float uCityRevealSpan;

float triggerAt(vec2 world) {
  // Ordinary city fabric flowers from its own urban core. Normalising by the
  // whole 76 km plate made a 2–8 km district share effectively one trigger,
  // which read as a city-sized pop even though the ownership was correct.
  float radial = min(length(world - uRevealCenterA),
    length(world - uRevealCenterB)) / max(1.0, uCityRevealSpan) * .72;
  float wrinkle = sin(world.x * .00023 + world.y * .00011) * .018;
  return clamp(radial + wrinkle, .001, .78);
}

void main() {
  vec2 centerWorld = aCenter - uOrigin;
  float trigger = triggerAt(centerWorld);
  float authored = smoothstep(trigger, trigger + .22, uAmount);
  float refinement = uOwnership == 0 ? 1.0
    : smoothstep(trigger, trigger + .18, uRefine);
  float owner = uOwnership < 0 ? 1.0 - smoothstep(.66, 1.0, refinement)
    : uOwnership > 0 ? smoothstep(0.0, .58, refinement) : 1.0;
  float coreDistance = min(length(centerWorld - uRevealCenterA),
    length(centerWorld - uRevealCenterB)) / max(1.0, uCityRevealSpan);
  // The city is an unfinished drawing, not a uniformly extruded GIS carpet.
  // Keep distant blocks as a quiet context wash while the focal fabric and
  // authored landmarks carry the skyline. The same continuous falloff also
  // prevents the retained packet's rectangular selection bounds from reading
  // as a hard edge.
  float contextInk = mix(.14, 1.0, 1.0 - smoothstep(.38, 1.18, coreDistance));
  vVisibility = authored * owner * contextInk;
  vTone = fract(sin(dot(aCenter, vec2(.00117, .00193))) * 43758.5453);
  vLod = uLod;

  float localScale = mix(.42, 1.0, authored);
  if (uOwnership > 0) localScale *= mix(.16, 1.0, refinement);
  float ca = cos(aAngle), sa = sin(aAngle);
  // Coarse boxes are a low district underpainting, not temporary skyscrapers.
  // Their footprint and lift stay quiet while fine surveyed buildings replace
  // them continuously on the retained refinement front.
  vec2 footprint = aLocal.xy * aSize * localScale * mix(1.0, .72, uLod);
  vec2 surfacePoint = aCenter + vec2(footprint.x * ca - footprint.y * sa,
    footprint.x * sa + footprint.y * ca);
  vec2 uv = vec2(aCenter.x / uWorldSpan + .5,
    .5 - aCenter.y / uWorldSpan);
  float wet = texture(uWet, uv).r;
  vLand = 1.0 - step(.50, wet);
  float ground = max(0.0, textureLod(uElevation, uv, 2.0).r - uSea)
    / max(.001, 1.0 - uSea) * uElevationScale * uRise;
  float buildingRise = authored * uRise
    * (uOwnership > 0 ? refinement : 1.0);
  float lift = aLocal.z * aHeight * uCityScale * buildingRise
    * mix(1.0, .28, uLod);

  vec2 world = surfacePoint - uOrigin - uCameraCenter;
  float cr = cos(uRotation), sr = sin(uRotation);
  vec2 turned = vec2(world.x * cr - world.y * sr,
    world.x * sr + world.y * cr);
  float basis = min(uViewport.x, uViewport.y);
  vec2 clip = vec2(
    turned.x / 76000.0 * basis / uViewport.x,
    (turned.y * uPitch + ground + lift) / 76000.0
      * basis / uViewport.y
  ) * uZoom + uSeat;
  float depth = clamp((turned.y - lift * .40) / 240000.0, -.92, .92);
  gl_Position = vec4(clip, depth, 1.0);

  vec2 normalXY = vec2(aNormal.x * ca - aNormal.y * sa,
    aNormal.x * sa + aNormal.y * ca);
  vNormal = normalize(vec3(normalXY, aNormal.z));
  vTop = aNormal.z;
}`;

export const CITY_FRAGMENT = `#version 300 es
precision highp float;
flat in float vVisibility;
flat in float vLand;
flat in float vTone;
flat in float vLod;
in vec3 vNormal;
in float vTop;
out vec4 outColor;
uniform float uAlpha;
uniform vec3 uCityPalette;
uniform vec3 uLight;
void main() {
  float alpha = uAlpha * vVisibility * vLand;
  if (alpha < .004) discard;
  vec3 light = normalize(vec3(uLight.xy, max(.35, uLight.z)));
  float faceLight = .48 + max(0.0, dot(normalize(vNormal), light)) * .42;
  vec3 cool = uCityPalette * vec3(.86, .94, 1.06);
  vec3 warm = uCityPalette * vec3(1.14, 1.03, .86);
  vec3 material = mix(cool, warm, smoothstep(.14, .86, vTone));
  vec3 walls = material * mix(.46, .92, faceLight);
  vec3 roof = mix(material, vec3(.42, .47, .45), .16)
    * mix(.72, 1.02, faceLight);
  vec3 color = mix(walls, roof, smoothstep(.55, .95, vTop));
  float materialAlpha = mix(.48, .64, smoothstep(.55, .95, vTop))
    * mix(1.0, .48, vLod);
  outColor = vec4(color, alpha * materialAlpha);
}`;

export const GRID_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
in vec2 vWorld;
in float vOwnership;
in vec2 vScreen;
out vec4 outColor;
uniform sampler2D uElevation;
uniform sampler2D uWet;
uniform sampler2D uMarine;
uniform sampler2D uDepth;
uniform sampler2D uPlate;
uniform sampler2D uDrawn;
uniform float uAlpha;
uniform float uPlaceInk;
uniform float uTopBlur;
uniform float uWorldSpan;
uniform float uGridSpan;
uniform float uInnerGridSpan;
uniform float uRevealSpan;
uniform float uFront;
uniform float uOwnershipFront;
uniform float uSea;
uniform float uRangeM;
uniform float uDepthFloorM;
uniform float uWaterToneM;
uniform int uLevel;
uniform int uSeamStyle;
uniform int uOwnership;
uniform int uSurveySpace;

${SHARED_OWNERSHIP_FRAGMENT}

void main() {
  float ownership = resolvedOwnership(vWorld, vOwnership);
  float inside = float(all(greaterThanEqual(vUv, vec2(0.0))) && all(lessThanEqual(vUv, vec2(1.0))));
  float local = inside > .5 ? texture(uDrawn, vUv).r : 0.0;
  float plate = inside > .5 ? texture(uPlate, vUv).r : 0.0;
  float wet = inside > .5 ? texture(uWet, vUv).r : 0.0;
  float marine = inside > .5 ? texture(uMarine, vUv).r : 0.0;
  float depth = inside > .5 ? texture(uDepth, vUv).r : 0.0;
  float depthM = depth * uDepthFloorM;
  float bathy = 1.0 - exp(-depthM / max(1.0, uWaterToneM));
  float height = inside > .5 ? texture(uElevation, vUv).r : uSea;
  float relief = clamp((height - uSea) / max(.001, 1.0 - uSea), 0.0, 1.0);
  // Readiness alone must not alter the survey. Coarse ink yields only as
  // place paint actually arrives; fine ink belongs to the drawn geography.
  float levelAlpha = uLevel == 0
    ? (1.0 - local * .58 * uPlaceInk) : local;
  float terrainPaint = max(plate * mix(.68, .84, relief), local * .34);
  float paintHush = 1.0 - terrainPaint * uPlaceInk;
  float paintedWater = wet * mix(.20, 1.0, marine)
    * smoothstep(.05, .68, local + plate * .72) * uPlaceInk;
  // Painted marine water belongs to the coarse terrain wash, not to a bright
  // graph-paper overlay. Deep water quiets most; unfinished paper outside the
  // geographic field retains the confident survey line.
  float waterFloor = mix(uLevel == 1 ? .12 : .24,
    uLevel == 1 ? .055 : .12, smoothstep(.35, .78, bathy));
  float waterHush = mix(1.0, waterFloor, paintedWater);
  if (uLevel == 2) {
    float seamInk = 1.0;
    if (uSeamStyle == 1) {
      seamInk = waterHush;
    } else if (uSeamStyle == 2) {
      // Retain C as a reference: elevation/depth bands interrupt the ink.
      float heightM = max(0.0, height - uSea) * uRangeM;
      float contourPhase = mix(heightM / 28.0, depthM / 3.5,
        smoothstep(.35, .65, wet)) + .35;
      contourPhase += .07 * sin(dot(vWorld, vec2(.00073, .00049)));
      float contourDistance = abs(fract(contourPhase + .5) - .5);
      float contourInk = mix(.18, 1.16,
        smoothstep(.055, .24, contourDistance));
      contourInk = mix(contourInk, .84,
        smoothstep(.20, .65, fwidth(contourPhase)));
      float seamWaterHush = mix(1.0, mix(.62, .42,
        smoothstep(.35, .78, bathy)), paintedWater);
      seamInk = seamWaterHush * contourInk;
    } else if (uSeamStyle >= 3) {
      // D–F keep a continuous grid. Water, including lakes and rivers,
      // receives less ink while land keeps most of the original structure.
      // Depth changes the weight gradually; it never cuts a contour band.
      float water = smoothstep(.15, .85, wet);
      float deep = smoothstep(.15, .80, bathy);
      float waterInk = uSeamStyle == 5
        ? mix(.50, .40, deep) : mix(.40, .30, deep);
      seamInk = mix(1.0, waterInk, water);
      if (uSeamStyle == 4) {
        // E varies gently across kilometres, anchored to geography. Keep
        // every edge connected, with no cell randomness or animated noise.
        float variation = sin(dot(vWorld, vec2(.00041, .00029)))
          * sin(dot(vWorld, vec2(-.00023, .00037)) + 1.1);
        seamInk *= 1.0 + mix(.07, .14, water) * variation;
      }
    }
    float seamAlpha = uAlpha * plate * uPlaceInk * ownership
      * seamInk;
    if (seamAlpha < .003) discard;
    outColor = vec4(vec3(.055, .085, .10), seamAlpha);
    return;
  }
  // Each finite tessellation hands off through a broad radial feather. The
  // last implementation exposed its rectangular support as a sharp border.
  // Geometry and sampled geography have different extents. The far survey is
  // 1,200 km wide while the regional texture is 260 km; using texture span
  // here made valid grid geometry disappear at the data boundary.
  float supportRadius = length(vWorld) / max(1.0, uGridSpan * .5);
  float support = exp(-1.8 * supportRadius * supportRadius)
    * (1.0 - smoothstep(.62, 1.0, supportRadius));
  float innerOwnership = 1.0;
  if (uInnerGridSpan > 0.0) {
    float innerRadius = length(vWorld) / max(1.0, uInnerGridSpan * .5);
    float innerSupport = 1.0 - smoothstep(.38, 1.06, innerRadius);
    innerOwnership = 1.0 - innerSupport;
  }

  // A camera-aligned Gaussian vignette and an independent top fade quiet the
  // survey without dimming the completed plate. This is intentionally
  // analytic: no framebuffer blur or extra pass on the Windows hot path.
  vec2 iso = vec2((vScreen.x - .50) * 1.12 - (vScreen.y - .54) * .26,
    (vScreen.y - .54) * .78);
  vec2 gaussianPoint = iso / vec2(.76, .60);
  float gaussian = exp(-.5 * dot(gaussianPoint, gaussianPoint));
  float vignette = mix(.24, 1.0, gaussian);
  float topFade = mix(.025, 1.0,
    1.0 - smoothstep(.22, .98, vScreen.y));
  float atmosphere = mix(1.0, vignette * topFade,
    clamp(uTopBlur, 0.0, 1.0));
  float alpha = uAlpha * levelAlpha * paintHush * waterHush
    * support * innerOwnership * atmosphere * ownership;
  if (alpha < .0002) discard;
  outColor = vec4(vec3(.70, .78, .86), alpha);
}`;

export const LINE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 aUnit;
layout(location=1) in vec4 aA;
layout(location=2) in vec4 aB;
out vec2 vUv;
out vec2 vWorld;
out vec2 vScreen;
flat out vec2 vStart;
flat out vec2 vEnd;
flat out float vRadius;
flat out float vGhostRadius;
out float vTrigger;
flat out float vClass;
flat out float vWaveInk;
flat out float vGlimmerLife;
out vec2 vPixel;
uniform sampler2D uElevation;
uniform vec2 uOrigin;
uniform float uWorldSpan;
uniform float uSea;
uniform vec2 uViewport;
uniform float uZoom;
uniform float uRotation;
uniform float uPitch;
uniform vec2 uCameraCenter;
uniform vec2 uSeat;
uniform float uElevationScale;
uniform float uRise;
uniform float uPixelRatio;
uniform bool uHardwareAA;
uniform float uWidth;
uniform float uAmount;
uniform float uAmbient;
uniform int uKind;
uniform int uStrokeDraw;

vec2 flatPixel(vec2 sampleWorld) {
  vec2 cameraWorld = sampleWorld - uOrigin - uCameraCenter;
  float angle = uRotation;
  float c = cos(angle), s = sin(angle);
  vec2 turned = vec2(cameraWorld.x * c - cameraWorld.y * s,
    cameraWorld.x * s + cameraWorld.y * c);
  float basis = min(uViewport.x, uViewport.y);
  vec2 clip = vec2(
    turned.x / 76000.0 * basis / uViewport.x,
    turned.y * uPitch / 76000.0 * basis / uViewport.y
  ) * uZoom + uSeat;
  return (clip * .5 + .5) * uViewport;
}

vec2 projectedPixel(vec2 sampleWorld, vec2 basePixel) {
  // Water ink belongs to the sea plane, including at discontinuous shores.
  if (uKind == 1 || uKind == 4 || uKind == 5) return basePixel;
  vec2 uv = vec2(sampleWorld.x / uWorldSpan + .5,
    .5 - sampleWorld.y / uWorldSpan);
  bool inside = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)));
  float h = inside ? textureLod(uElevation, uv, 1.35).r : uSea;
  float relief = max(0.0, h - uSea) / max(.001, 1.0 - uSea);
  float lift = relief * uElevationScale * uRise / 76000.0
    * min(uViewport.x, uViewport.y) * uZoom * .5;
  return basePixel + vec2(0.0, lift);
}

float classWidth(float roadClass) {
  if (roadClass < .5) return 1.55;
  if (roadClass < 1.5) return 1.15;
  if (roadClass < 2.5) return .88;
  if (roadClass < 3.5) return .66;
  if (roadClass < 4.5) return .48;
  return .40;
}

// Demo3's restrained wave trains, evaluated once per retained segment. Bands
// crossfade into their neighbours; dormant bands never rasterize capsules.
float waveInk() {
  float family = floor(aA.w / 100.0);
  float period = family < .5 ? 30.0 : family < 1.5 ? 52.0 : 36.0;
  float count = family < .5 ? 3.0 : family < 1.5 ? 4.0 : 5.0;
  float phase = fract(uAmbient / period);
  // Open swell follows distance from the sea into the bay. Shore and depth
  // fronts advance toward the coast, where their distance decreases.
  float front = family > .5 && family < 1.5 ? phase : 1.0 - phase;
  float offset = (fract((aA.z - front) * count + .5) - .5) / count;
  float target = aA.z - offset;
  float progress = family > .5 && family < 1.5 ? target : 1.0 - target;
  if (progress <= 0.0 || progress >= 1.0 || aA.z <= .00001) return 0.0;
  float bands = (mod(aA.w, 100.0) - 1.0) / aA.z;
  float crest = 1.0 - smoothstep(0.0, 1.4, abs(offset) * bands);
  float envelope = sin(3.14159265 * progress);
  if (family > 1.5) envelope = smoothstep(0.0, .14, progress)
    * (1.0 - smoothstep(.88, 1.0, progress))
    * (.32 + .40 * smoothstep(.20, .82, progress));
  float strength = family < .5 ? .13 : family < 1.5 ? .10 : .26;
  return crest * envelope * strength;
}

void main() {
  // Existing sparse edge marks breathe independently over roughly 20–32 s.
  // Keep their old peak ink; no added geometry, texture, or fragment noise.
  vGlimmerLife = .72;
  if (uKind == 6 || uKind == 8 || uKind == 9) {
    float seed = fract(sin(dot(aA.xy, vec2(.0017, .0023))) * 43758.5453);
    float pulse = sin(uAmbient * mix(.20, .31, seed) + seed * 6.2831853);
    vGlimmerLife = .34 + .38 * smoothstep(-.5, 1.0, pulse);
  }
  vWaveInk = uKind == 5 ? waveInk() : 1.0;
  if (vWaveInk < .001) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    return;
  }
  vec2 flatStart = flatPixel(aA.xy), flatEnd = flatPixel(aB.xy);
  float margin = 8.0 * uPixelRatio;
  float liftBound = max(0.0, uElevationScale * uRise) / 76000.0
    * min(uViewport.x, uViewport.y) * uZoom * .5;
  if (max(flatStart.x, flatEnd.x) < -margin
      || min(flatStart.x, flatEnd.x) > uViewport.x + margin
      || min(flatStart.y, flatEnd.y) > uViewport.y + margin
      || max(flatStart.y, flatEnd.y) + liftBound < -margin) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    return;
  }
  vec2 start = projectedPixel(aA.xy, flatStart);
  vec2 end = projectedPixel(aB.xy, flatEnd);
  float visibleEnd = 1.0;
  if (uKind == 0 || uStrokeDraw == 1) {
    if (aA.z < 0.0 || aB.z < 0.0 || aA.z > uAmount) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      vUv = vec2(-1.0); vWorld = vec2(0.0);
      vScreen = vec2(-1.0);
      vStart = vec2(0.0); vEnd = vec2(0.0); vRadius = 0.0;
      vTrigger = 2.0; vClass = aA.w; vPixel = vec2(-1.0e6);
      return;
    }
    if (aB.z > aA.z && aB.z > uAmount) {
      visibleEnd = clamp((uAmount - aA.z)
        / max(1e-6, aB.z - aA.z), 0.0, 1.0);
      end = mix(start, end, visibleEnd);
    }
  }
  vec2 delta = end - start;
  float span = length(delta);
  vec2 tangent = span > 1e-5 ? delta / span : vec2(1.0, 0.0);
  vec2 normal = vec2(-tangent.y, tangent.x);
  float widthScale = uKind == 0 ? classWidth(aA.w)
    : uKind == 5 ? (aA.w < 100.0 ? .68 : aA.w < 200.0 ? .76 : 1.0)
    : 1.0;
  float minimumRadius = uKind == 5 ? .30 : .35;
  float radius = max(minimumRadius * uPixelRatio, uWidth * widthScale * uPixelRatio * .5);
  // Use a tight cartographic footprint with a one-CSS-pixel hairline floor.
  // Hardware AA handles its boundary. The wider
  // software-AA shoulder overlaps neighbouring short segments, making quiet
  // roads/coasts/contours look beaded after multisampling is restored.
  float extent = uHardwareAA && uKind <= 2
    ? max(radius, .5 * uPixelRatio) : radius + max(.75, .75 * uPixelRatio);
  float along = mix(-extent, span + extent, aUnit.x);
  vec2 pixel = start + tangent * along + normal * aUnit.y * extent;
  gl_Position = vec4(pixel / uViewport * 2.0 - 1.0, 0.0, 1.0);
  vScreen = pixel / uViewport;
  float t = clamp(aUnit.x, 0.0, 1.0) * visibleEnd;
  vec2 sampleWorld = mix(aA.xy, aB.xy, t);
  vUv = vec2(sampleWorld.x / uWorldSpan + .5,
    .5 - sampleWorld.y / uWorldSpan);
  vWorld = sampleWorld - uOrigin;
  vStart = start;
  vEnd = end;
  vRadius = radius;
  vGhostRadius = max(.35 * uPixelRatio, .48 * widthScale * uPixelRatio * .5);
  vTrigger = mix(aA.z, aB.z, t);
  vClass = aA.w;
  vPixel = pixel;
}`;

export const TRAVELLER_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec4 aRoute;
layout(location=1) in vec3 aMeta;
out vec2 vUv;
out vec2 vWorld;
out float vTrigger;
out float vClass;
out float vBoatCoverage;
uniform sampler2D uElevation;
uniform vec2 uOrigin;
uniform float uWorldSpan;
uniform float uSea;
uniform vec2 uViewport;
uniform float uZoom;
uniform float uRotation;
uniform float uPitch;
uniform vec2 uCameraCenter;
uniform vec2 uSeat;
uniform float uElevationScale;
uniform float uRise;
uniform float uAmbient;
uniform float uPixelRatio;
uniform float uHomeZoom;
uniform int uSailboats;

void main() {
  float speed = mix(.020, .012, aMeta.y);
  // Routes are in metres. Bound peak sailing speed to 2–3 m/s (~4–6 knots),
  // independent of route length; cosine eases gently at each turnaround.
  float sailingSpeed = mix(2.0, 3.0, fract(aMeta.x * 17.0));
  float sailingRate = sailingSpeed / (3.14159265 * max(1.0, length(aRoute.zw - aRoute.xy)));
  float head = uSailboats == 1
    ? .5 - .5 * cos((uAmbient * sailingRate + aMeta.x) * 6.2831853)
    : fract(uAmbient * speed + aMeta.x);
  float progress = max(0.0, head - aMeta.z * mix(.050, .075, aMeta.y));
  vec2 sampleWorld = mix(aRoute.xy, aRoute.zw, progress);
  vec2 world = sampleWorld - uOrigin;
  vec2 uv = vec2(sampleWorld.x / uWorldSpan + .5,
    .5 - sampleWorld.y / uWorldSpan);
  bool inside = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)));
  float h = inside ? textureLod(uElevation, uv, 1.35).r : uSea;
  if (aMeta.y > .5) h = uSea;
  float relief = max(0.0, h - uSea) / max(.001, 1.0 - uSea);
  float lift = relief;
  vec2 cameraWorld = world - uCameraCenter;
  float angle = uRotation;
  float c = cos(angle), s = sin(angle);
  vec2 turned = vec2(cameraWorld.x * c - cameraWorld.y * s,
    cameraWorld.x * s + cameraWorld.y * c);
  float basis = min(uViewport.x, uViewport.y);
  vec2 clip = vec2(
    turned.x / 76000.0 * basis / uViewport.x,
    (turned.y * uPitch + lift * uElevationScale * uRise)
      / 76000.0 * basis / uViewport.y
  ) * uZoom + uSeat;
  gl_Position = vec4(clip, 0.0, 1.0);
  // Same metre-to-framebuffer projection as the map. The 20m sprite box
  // contains a ~15m mast/hull silhouette, not a fixed-size map icon.
  float boatPixels = 20.0 * basis * uZoom / 152000.0;
  float pointSize = mix(11.0, 16.0,
    smoothstep(uHomeZoom, uHomeZoom * 2.0, uZoom)) * uPixelRatio;
  gl_PointSize = uSailboats == 1 ? max(1.0, boatPixels) : pointSize;
  // GL clamps point sprites to one pixel: compensate their area below that
  // size so distant boats don't become oversized, equally bright dots.
  vBoatCoverage = min(1.0, boatPixels * boatPixels);
  vUv = uv;
  vWorld = world;
  vTrigger = aMeta.x;
  vClass = aMeta.y;
}`;

export const LINE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
in vec2 vWorld;
in vec2 vScreen;
flat in vec2 vStart;
flat in vec2 vEnd;
flat in float vRadius;
flat in float vGhostRadius;
in float vTrigger;
flat in float vClass;
flat in float vWaveInk;
flat in float vGlimmerLife;
in vec2 vPixel;
out vec4 outColor;
uniform sampler2D uElevation;
uniform sampler2D uWet;
uniform sampler2D uMarine;
uniform sampler2D uPlate;
uniform sampler2D uFocusField;
uniform sampler2D uDrawn;
uniform float uAmount;
uniform float uDetail;
uniform float uWorldDetail;
uniform float uAlpha;
uniform float uAmbient;
uniform float uControlStrength;
uniform float uZoom;
uniform float uHomeZoom;
uniform float uPixelRatio;
uniform float uInkMode;
uniform float uBandAlpha;
uniform float uOffplateInk;
uniform float uTopBlur;
uniform float uRevealSpan;
uniform float uOwnershipFront;
uniform int uBand;
uniform int uKind;
uniform int uRoadZone;
uniform float uStreetInk;
uniform int uOwnership;

${SHARED_OWNERSHIP_FRAGMENT}

float resolvedLineOwnership(vec2 world) {
  if (uOwnership == 0) return 1.0;
  float trigger = sharedOwnershipTrigger(world);
  // Detail is pencilled over the retained sketch before that sketch lifts.
  // Two local fronts provide overlap without the 50/50 alpha shadow gap or a
  // categorical geometry swap at the moving refinement boundary.
  float detailIn = smoothstep(trigger, trigger + .08, uOwnershipFront);
  float sketchOut = 1.0 - smoothstep(
    trigger + .09, trigger + .14, uOwnershipFront);
  return uOwnership == -1 ? sketchOut : detailIn;
}

float plateCoverage(vec2 uv, float h) {
  return texture(uPlate, uv).r;
}

float drawnCoverage(vec2 uv, float h) {
  return texture(uDrawn, uv).r;
}

float capsuleDistance(vec2 point, vec2 start, vec2 end) {
  vec2 segment = end - start;
  float span = dot(segment, segment);
  float along = span > 1e-8
    ? clamp(dot(point - start, segment) / span, 0.0, 1.0) : 0.0;
  return length(point - (start + segment * along));
}

float classAlpha(float roadClass) {
  if (roadClass < .5) return 1.0;
  if (roadClass < 1.5) return .90;
  if (roadClass < 2.5) return .74;
  if (roadClass < 3.5) return .58;
  if (roadClass < 4.5) return .44;
  return .34;
}

void main() {
  bool inside = all(greaterThanEqual(vUv, vec2(0.0))) && all(lessThanEqual(vUv, vec2(1.0)));
  float h = inside ? texture(uElevation, vUv).r : 0.0;
  float wet = inside ? texture(uWet, vUv).r : 0.0;
  float marine = inside ? texture(uMarine, vUv).r : 0.0;
  float plate = inside ? plateCoverage(vUv, h) : 0.0;
  float reach = smoothstep(135000.0, 76000.0, length(vWorld));
  float field = inside ? drawnCoverage(vUv, h) : 0.0;
  float drawn = (uKind == 0 || uKind == 1) ? max(field, reach * .16) : field;
  float focus = inside ? texture(uFocusField, vUv).r : 0.0;
  // The same source line can cross unfinished paper, fringe, and finished
  // plate. Those regions need different ink weight, not different geometry.
  // This preserves continuous coast/contour paths while preventing the broad
  // off-plate field from becoming as loud as the focal drawing.
  float plateZone = smoothstep(.04, .58, plate);
  float fieldZone = smoothstep(.03, .72, field);
  float reveal = smoothstep(vTrigger, vTrigger + .11, uAmount);
  float distanceFromLine = capsuleDistance(vPixel, vStart, vEnd);
  float aa = max(fwidth(distanceFromLine), .5 * uPixelRatio);
  float coverage = smoothstep(-aa, aa, vRadius - distanceFromLine);
  float alpha = 0.0;
  float ghostAlpha = 0.0;
  vec3 color = vec3(.72, .80, .88);
  // Regional views need the entire network to recede, not only highways.
  // Restore ink smoothly during inspection, including cities whose home is
  // already near the normal 24x limit. Farther-out context keeps fading.
  float inspectionZoom = max(uHomeZoom * 1.10,
    min(24.0, uHomeZoom + max(3.4, uHomeZoom * .65)));
  float overview = 1.0 - smoothstep(uHomeZoom, inspectionZoom, uZoom);
  float regionalInk = mix(.22, 1.0,
    smoothstep(.30, 1.0, uZoom / max(.01, uHomeZoom)));

  if (uKind == 0) {
    float secondary = vClass < 2.5 ? 1.0
      : smoothstep((vClass - 2.0) * .13, (vClass - 2.0) * .13 + .34, uDetail);
    float plateInk = smoothstep(.04, .58, plate);
    float ghostInk = (1.0 - smoothstep(.02, .68, plate))
      * mix(.10, 1.0, drawn);
    float baseInk = reveal * secondary * classAlpha(vClass) * mix(.76, 1.0, focus);
    alpha = baseInk * plateInk * .30 * uStreetInk;
    ghostAlpha = baseInk * ghostInk * (.07 + .18 * uWorldDetail) * uOffplateInk;
    color = mix(vec3(142.,160.,151.) / 255., vec3(95.,70.,50.) / 255., uInkMode);
    float trunk = 1.0 - smoothstep(1.45, 2.05, vClass);
    float streetScale = regionalInk * mix(1.0, .38, overview);
    alpha *= streetScale * mix(1.0, .72, overview * trunk);
    ghostAlpha *= streetScale * mix(1.0, .45, overview);
    color *= mix(vec3(1.0), vec3(.82, .88, .85), overview);
  } else if (uKind == 1) {
    int band = int(clamp(floor((1.0 - max(plate, field * .70)) * 4.0), 0.0, 3.0));
    if (uBand >= 0 && band != uBand) discard;
    float marineInk = smoothstep(.04, .28, marine);
    // Several restrained weights on one continuous path read as a pencil
    // coast, with enough core contrast to survive the terrain wash.
    float coastGrain = .92 + .08 * sin(vTrigger * 61.0
      + dot(vWorld, vec2(.00017, -.00013)));
    alpha = reveal * uBandAlpha * coastGrain
      * mix(.38 * uOffplateInk, .56, plateZone)
      * mix(.72, 1.0, fieldZone) * mix(.30, 1.0, marineInk);
    color = mix(vec3(160.,190.,204.) / 255.,
      vec3(126.,103.,74.) / 255., uInkMode);
    alpha *= regionalInk * mix(1.0, .60, overview);
    color *= mix(vec3(1.0), vec3(.86, .90, .94), overview);
  } else if (uKind == 2) {
    float major = mod(vClass, 2.0) < .5 ? 1.0 : .58;
    float contourField = max(drawn, reach * .13 * uWorldDetail);
    alpha = reveal * major * contourField * mix(.29, .18, focus)
      * mix(.54 * uOffplateInk, 1.0, plateZone)
      * (.38 + .62 * uWorldDetail);
    // Enlarged source segments expose their simplification at close zoom.
    // Keep the overview tone, then recede gently instead of spotlighting them.
    alpha *= regionalInk * .35 * mix(.65, 1.0, overview);
    color = vec3(.52, .61, .55);
  } else if (uKind == 3) {
    alpha = reveal * drawn * (1.0 - focus * .82)
      * mix(.58 * uOffplateInk, 1.0, plateZone) * (.06 + .07 * uDetail);
    color = mix(vec3(20., 27., 22.) / 255., vec3(.48, .54, .50),
      smoothstep(1.0, 2.0, uControlStrength) * .72);
  } else if (uKind == 4) {
    float controlReach = smoothstep(1.0, 2.0, uControlStrength);
    float chartField = max(drawn,
      mix(reach * .18, 1.0, controlReach) * uWorldDetail);
    alpha = reveal * chartField * mix(.68 * uOffplateInk, 1.0, plateZone)
      * (.035 + .16 * uWorldDetail);
    color = mix(vec3(.48, .66, .78), vec3(.84, .92, .97),
      smoothstep(1.0, 2.0, uControlStrength) * .72);
  } else if (uKind == 5) {
    float family = floor(vClass / 100.0);
    float familyDetail = family < .5 ? (.38 + .62 * uWorldDetail) : 1.0;
    float controlReach = smoothstep(1.0, 2.0, uControlStrength);
    float waveField = max(max(drawn, plate * .8),
      mix(0.0, 1.0, controlReach) * uWorldDetail);
    alpha = reveal * wet * waveField * familyDetail
      * mix(.68, 1.0, plateZone) * vWaveInk * mix(1.0, 1.8, controlReach);
    color = family < 1.5 ? vec3(178., 211., 232.) / 255.
      : vec3(184., 216., 236.) / 255.;
    color = mix(color, vec3(.70, .83, .90), controlReach * .72);
  } else if (uKind == 6) {
    float life = vGlimmerLife;
    alpha = reveal * life * focus * .16;
    color = vec3(.96, .78, .46);
  } else if (uKind == 7) {
    alpha = reveal * plate * (.30 + .16 * uWorldDetail);
    color = vec3(.76, .74, .64);
  } else if (uKind == 8) {
    float life = vGlimmerLife;
    alpha = reveal * life * mix(.12, .30, field) * (1.0 - plate * .28);
    color = vec3(.59, .78, .88);
  } else if (uKind == 9) {
    float life = vGlimmerLife;
    alpha = reveal * life * (4.0 * plate * (1.0 - plate)) * .16;
    color = vec3(.92, .72, .42);
  } else if (uKind == 11) {
    alpha = reveal * (4.0 * focus * (1.0 - focus));
    color = vec3(.78, .58, .34);
  } else {
    float life = .74 + .26 * sin(uAmbient * 1.7 + vTrigger * 29.0);
    alpha = uAmount * life * mix(.70, .48, vClass) * mix(.45, 1.0, plate);
    color = mix(vec3(.95, .71, .37), vec3(.58, .79, .91), vClass);
  }
  // Off-plate ink shares the soft isometric vignette with the survey while
  // plate ink stays crisp. This removes hard screen-space shelves without
  // pretending the unfinished context is absent.
  vec2 iso = vec2((vScreen.x - .50) * 1.12 - (vScreen.y - .54) * .26,
    (vScreen.y - .54) * .78);
  vec2 gaussianPoint = iso / vec2(.80, .64);
  float gaussian = exp(-.5 * dot(gaussianPoint, gaussianPoint));
  float vignette = mix(.30, 1.0, gaussian);
  float topFade = mix(.12, 1.0,
    1.0 - smoothstep(.50, 1.0, vScreen.y));
  float contextFade = mix(1.0, vignette * topFade,
    clamp(uTopBlur, 0.0, 1.0) * (1.0 - plateZone));
  float inkFactor = uAlpha * contextFade * resolvedLineOwnership(vWorld);
  alpha *= inkFactor * coverage;
  if (uKind == 0) {
    float ghostCoverage = smoothstep(-aa, aa, vGhostRadius - distanceFromLine);
    ghostAlpha *= inkFactor * ghostCoverage;
    // Same-colour source-over composition of the two former road passes.
    // Preserve both widths and their overlapping ink with one geometry draw.
    if (alpha < .004) alpha = 0.0;
    if (ghostAlpha < .004) ghostAlpha = 0.0;
    alpha = 1.0 - (1.0 - alpha) * (1.0 - ghostAlpha);
  }
  if (alpha < .004) discard;
  outColor = vec4(color, alpha);
}`;

export const TRAVELLER_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
in vec2 vWorld;
in float vTrigger;
in float vClass;
in float vBoatCoverage;
out vec4 outColor;
uniform sampler2D uPlate;
uniform sampler2D uWet;
uniform float uAmount;
uniform float uAlpha;
uniform float uAmbient;
uniform int uSailboats;

float edge(vec2 a, vec2 b, vec2 p) {
  vec2 d = b - a;
  return (d.x * (p.y - a.y) - d.y * (p.x - a.x)) / length(d);
}
float triangle(vec2 p, vec2 a, vec2 b, vec2 c) {
  float d = min(edge(a, b, p), min(edge(b, c, p), edge(c, a, p)));
  return smoothstep(-.055, .055, d);
}
void main() {
  bool inside = all(greaterThanEqual(vUv, vec2(0.0)))
    && all(lessThanEqual(vUv, vec2(1.0)));
  float plate = inside ? texture(uPlate, vUv).r : 0.0;
  if (uSailboats == 1) {
    float wet = inside ? texture(uWet, vUv).r : 0.0;
    if (wet < .6) discard;
    vec2 p = (gl_PointCoord - .5) * vec2(2.0, -2.0);
    p.x += sin(uAmbient * .8 + vTrigger * 6.0) * .025 * p.y;
    float sail = max(
      triangle(p, vec2(-.62, -.30), vec2(-.06, -.30), vec2(-.06, .78)),
      triangle(p, vec2(.06, -.30), vec2(.60, -.30), vec2(.06, .48)));
    float hull = triangle(p, vec2(-.72, -.39), vec2(0.0, -.70), vec2(.72, -.39));
    float mast = (1.0 - smoothstep(.025, .075, abs(p.x)))
      * smoothstep(-.46, -.40, p.y) * (1.0 - smoothstep(.76, .82, p.y));
    float ink = max(sail, max(hull, mast));
    float alpha = ink * uAmount * uAlpha * .90 * vBoatCoverage;
    if (alpha < .004) discard;
    outColor = vec4(mix(vec3(.54, .69, .77), vec3(.94, .92, .82), sail), alpha);
    return;
  }
  float life = .74 + .26 * sin(uAmbient * 1.7 + vTrigger * 29.0);
  float alpha = uAmount * uAlpha * life * mix(.70, .48, vClass)
    * mix(.45, 1.0, plate);
  if (alpha < .004) discard;
  vec3 color = mix(vec3(.95, .71, .37), vec3(.58, .79, .91), vClass);
  outColor = vec4(color, alpha);
}`;


export const FOG_COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uFogImage;
out vec4 outColor;
void main() { outColor = texture(uFogImage, vUv); }
`;
