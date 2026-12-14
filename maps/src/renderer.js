import {
  FULLSCREEN_VERTEX, SKY_FRAGMENT, WORLD_VERTEX, TERRAIN_FRAGMENT,
  GRID_FRAGMENT, LINE_VERTEX, LINE_FRAGMENT, TRAVELLER_VERTEX,
  TRAVELLER_FRAGMENT, CITY_VERTEX, CITY_FRAGMENT, FOG_COMPOSITE_FRAGMENT,
} from './shaders.js?build=20260904e';
import { STYLE } from './style.js?build=20260904b';
import { HeroMeshLayer } from './hero-mesh-layer.js?build=20260830l';
import { prepareRoads, roadCountAt, advanceRoadTail, selectSailboats } from './road-detail.js';

import { prepareSpatialDetail, releaseSpatialDetail } from './detail-preparation.js';

const RAD = Math.PI / 180;
const SEAM_ALPHA = Object.freeze([.105, .035, .050, .085, .085, .095]);
const julian = date => date.getTime() / 86400000 + 2440587.5;
const gmst = jd => {
  const days = jd - 2451545.0;
  return ((18.697374558 + 24.06570982441908 * days) % 24 + 24) % 24;
};
const altaz = (raDeg, decDeg, jd, lat, lon) => {
  const lst = ((gmst(jd) * 15 + lon) % 360) * RAD;
  const hourAngle = lst - raDeg * RAD;
  const declination = decDeg * RAD, latitude = lat * RAD;
  const sinAlt = Math.sin(latitude) * Math.sin(declination)
    + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const azimuth = Math.atan2(-Math.sin(hourAngle) * Math.cos(declination),
    Math.cos(latitude) * Math.sin(declination)
      - Math.sin(latitude) * Math.cos(declination) * Math.cos(hourAngle));
  return [altitude / RAD, ((azimuth / RAD) + 360) % 360];
};
const sunEq = jd => {
  const days = jd - 2451545.0;
  const meanLongitude = (280.460 + 0.9856474 * days) % 360;
  const anomaly = ((357.528 + 0.9856003 * days) % 360) * RAD;
  const longitude = (meanLongitude + 1.915 * Math.sin(anomaly)
    + .020 * Math.sin(2 * anomaly)) * RAD;
  const obliquity = (23.439 - .0000004 * days) * RAD;
  return [
    Math.atan2(Math.cos(obliquity) * Math.sin(longitude), Math.cos(longitude)) / RAD,
    Math.asin(Math.sin(obliquity) * Math.sin(longitude)) / RAD,
    longitude / RAD,
  ];
};
const moonEq = jd => {
  const centuries = (jd - 2451545.0) / 36525;
  const meanLongitude = 218.316 + 481267.881 * centuries;
  const anomaly = (134.963 + 477198.867 * centuries) * RAD;
  const argument = (93.272 + 483202.017 * centuries) * RAD;
  const longitude = (meanLongitude + 6.289 * Math.sin(anomaly)) * RAD;
  const latitude = 5.128 * Math.sin(argument) * RAD;
  const obliquity = 23.439 * RAD;
  const rightAscension = Math.atan2(
    Math.sin(longitude) * Math.cos(obliquity)
      - Math.tan(latitude) * Math.sin(obliquity), Math.cos(longitude));
  const declination = Math.asin(Math.sin(latitude) * Math.cos(obliquity)
    + Math.cos(latitude) * Math.sin(obliquity) * Math.sin(longitude));
  return [((rightAscension / RAD) + 360) % 360,
    declination / RAD, longitude / RAD];
};
const moonPhase = jd => {
  const [, , solarLongitude] = sunEq(jd);
  const [, , lunarLongitude] = moonEq(jd);
  const elong = (((lunarLongitude - solarLongitude) % 360) + 360) % 360;
  return { elong, illum: (1 - Math.cos(elong * RAD)) / 2 };
};
const zonedFormatters = new Map();
const zonedParts = (date, timeZone) => {
  let formatter = zonedFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    zonedFormatters.set(timeZone, formatter);
  }
  const output = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') output[part.type] = Number(part.value);
  }
  return output;
};
const zonedOffsetMs = (date, timeZone) => {
  const part = zonedParts(date, timeZone);
  const asUTC = Date.UTC(part.year, part.month - 1, part.day,
    part.hour, part.minute, part.second);
  return asUTC - Math.trunc(date.getTime() / 1000) * 1000;
};
const dateAtZonedDayFraction = (baseDate, timeZone, fraction) => {
  const base = baseDate instanceof Date ? baseDate : new Date(baseDate);
  const day = zonedParts(base, timeZone);
  const withinDay = ((Number(fraction) || 0) % 1 + 1) % 1;
  const wallTime = Date.UTC(day.year, day.month - 1, day.day)
    + withinDay * 86400000;
  let instant = wallTime - zonedOffsetMs(new Date(wallTime), timeZone);
  instant = wallTime - zonedOffsetMs(new Date(instant), timeZone);
  return new Date(instant);
};
const zonedDayFraction = (date, timeZone) => {
  const part = zonedParts(date instanceof Date ? date : new Date(date), timeZone);
  return (part.hour * 3600 + part.minute * 60 + part.second) / 86400;
};

const PLACE_OBSERVER = Object.freeze({
  'redwood-city': Object.freeze({ lon: -122.236, lat: 37.485,
    timeZone: 'America/Los_Angeles' }),
  'new-haven': Object.freeze({ lon: -72.927, lat: 41.308,
    timeZone: 'America/New_York' }),
  boston: Object.freeze({ lon: -71.059, lat: 42.360,
    timeZone: 'America/New_York' }),
  'new-york': Object.freeze({ lon: -74.006, lat: 40.713,
    timeZone: 'America/New_York' }),
});

const clamp01 = value => Math.max(0, Math.min(1, value));
const smooth01 = value => {
  const q = clamp01(value);
  return q * q * (3 - 2 * q);
};
const wrappedRadians = degrees => {
  let value = degrees * Math.PI / 180;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
};
const bodyPosition = (altitude, azimuth) => Object.freeze([
  .5 + wrappedRadians(azimuth - 180) * .30,
  .60 - Math.sin(altitude * Math.PI / 180) * .62,
  altitude > -3 ? 1 : 0,
]);

const skyStateFor = (frame, now = new Date()) => {
  const weighted = frame.observer?.length
    ? frame.observer : [{ name: frame.place || 'redwood-city', weight: 1 }];
  let lon = 0, lat = 0, total = 0;
  let dominant = PLACE_OBSERVER[weighted[0]?.name] || PLACE_OBSERVER['redwood-city'];
  let dominantWeight = -1;
  for (const item of weighted) {
    const observer = PLACE_OBSERVER[item.name] || dominant;
    const weight = Math.max(0, Number(item.weight) || 0);
    lon += observer.lon * weight;
    lat += observer.lat * weight;
    total += weight;
    if (weight > dominantWeight) {
      dominant = observer;
      dominantWeight = weight;
    }
  }
  lon /= total || 1;
  lat /= total || 1;
  const live = frame.view.liveTime !== false;
  const date = live ? now : dateAtZonedDayFraction(now, dominant.timeZone,
    (Number(frame.view.hour) || 0) / 24);
  const jd = julian(date);
  const [sunRa, sunDec] = sunEq(jd);
  const [sunAlt, sunAz] = altaz(sunRa, sunDec, jd, lat, lon);
  const [moonRa, moonDec] = moonEq(jd);
  const [moonAlt, moonAz] = altaz(moonRa, moonDec, jd, lat, lon);
  const night = smooth01((-sunAlt + 6) / 24);
  const day = 1 - night;
  const twilight = day * clamp01((28 - Math.max(0, sunAlt)) / 28);
  const sunAngle = sunAz * Math.PI / 180;
  const direction = smooth01((sunAlt + 6) / 14);
  const solarX = Math.sin(sunAngle), solarY = -Math.cos(sunAngle);
  const lightX = -.55 + (solarX + .55) * direction;
  const lightY = .38 + (solarY - .38) * direction;
  return Object.freeze({
    day, night, twilight,
    observer: Object.freeze([lon / 180, lat / 90]),
    sun: bodyPosition(sunAlt, sunAz),
    moon: bodyPosition(moonAlt, moonAz),
    moonPhase: moonPhase(jd).illum,
    light: Object.freeze([lightX, lightY, .74]),
    localHour: zonedDayFraction(date, dominant.timeZone) * 24,
    live,
  });
};

const LINE_WIDTH = Object.freeze({
  0: .88, 1: .94, 2: .92, 3: .78, 4: .62, 5: .58,
  6: 1.15, 7: .72, 8: .96, 9: .96, 11: 1.90,
});

// Preserve the authored default at 1 while giving the debug control's upper
// half enough leverage to be judged on a phone. Linear 0..2 controls left
// these sparse line families below the scene's own idle-motion noise.
const lineControlInk = (kind, value) => {
  const strength = value === undefined ? 1 : Math.max(0, value);
  if (strength <= 1) return strength;
  const gain = kind === 3 ? 15 : kind === 4 ? 23 : kind === 5 ? 11 : 1;
  return 1 + (strength - 1) * gain;
};

// New York's legacy class-6 source includes coast, riverbank, reservoir, and
// basin outlines. Keep the geometry, but prevent that dense water network from
// overpowering Manhattan and Queens. Other places retain their authored ink.
const PLACE_COAST_GAIN = Object.freeze({ 'new-york': .72 });

const CITY_STYLE = Object.freeze({
  'redwood-city': Object.freeze({ palette: [.34, .40, .32], scale: .96,
    // City vertices are stored in story-centre metres, then translated by the
    // place origin in the shader. Reveal centres must use that same translated
    // space. Absolute centres delayed both Bay districts until the end of the
    // massing lane and left Stanford at the distant-context opacity floor.
    centres: [[121, -1830], [23121, -38230]], revealSpan: 4100 }),
  'new-haven': Object.freeze({ palette: [.27, .28, .23], scale: .58,
    centres: [[0, 0], [0, 0]], revealSpan: 1900 }),
  boston: Object.freeze({ palette: [.35, .42, .40], scale: 1.06,
    centres: [[-2200, -700], [200, -100]], revealSpan: 3600 }),
  'new-york': Object.freeze({ palette: [.31, .39, .40], scale: 1.10,
    // Lower Manhattan and Midtown are both genuine reveal origins. Uptown
    // remains present as the quiet, unfinished continuation of the drawing.
    centres: [[-3300, -6900], [-800, -2500]], revealSpan: 5100 }),
});

const createShader = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
};

const createProgram = (gl, vertex, fragment) => {
  const program = gl.createProgram();
  gl.attachShader(program, createShader(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, createShader(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  return program;
};

const texture = (gl, values, size, mipmapped = false) => {
  const result = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, result);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0,
    gl.RED, gl.UNSIGNED_BYTE, values);
  if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER,
    mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return result;
};

const geometryFor = (gl, topology) => {
  const fill = [], outline = [];
  if (topology === 'quad') {
    fill.push(-.5,-.5, .5,-.5, .5,.5, -.5,-.5, .5,.5, -.5,.5);
    outline.push(-.5,-.5, .5,-.5, .5,.5, -.5,.5);
  } else {
    for (let side = 0; side < 6; side++) {
      const a = Math.PI / 6 + side * Math.PI / 3;
      const b = a + Math.PI / 3;
      fill.push(0, 0, Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b));
      outline.push(Math.cos(a), Math.sin(a));
    }
  }
  const make = values => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
    return { buffer, count: values.length / 2 };
  };
  return { fill: make(fill), outline: make(outline) };
};

const instanceCenters = (gl, topology, resolution, span) => {
  const values = [];
  let cellSize;
  if (topology === 'quad') {
    cellSize = span / resolution;
    for (let row = 0; row < resolution; row++) {
      for (let col = 0; col < resolution; col++) {
        values.push(-span / 2 + (col + .5) * cellSize,
          span / 2 - (row + .5) * cellSize);
      }
    }
  } else {
    const radius = span / (Math.sqrt(3) * resolution);
    const xStep = Math.sqrt(3) * radius, yStep = radius * 1.5;
    cellSize = radius;
    const rows = Math.ceil(span / yStep) + 2;
    for (let row = -1; row < rows; row++) {
      const y = span / 2 - row * yStep;
      const offset = row & 1 ? xStep * .5 : 0;
      for (let col = -1; col <= resolution; col++) {
        values.push(-span / 2 + col * xStep + offset, y);
      }
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
  return { buffer, count: values.length / 2, cellSize };
};

const lineUnitBuffer = gl => {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    0,-1, 1,-1, 0,1, 0,1, 1,-1, 1,1,
  ]), gl.STATIC_DRAW);
  return buffer;
};

const lineBuffer = (gl, values, unit, roads = false) => {
  const ordered = roads ? prepareRoads(values) : null;
  if (ordered) values = ordered.values;
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, unit);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.vertexAttribDivisor(0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);
  return { vao, buffer, count: values.length / 8, roadEnds: ordered?.ends };
};

const travellerBuffer = (gl, values) => {
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
  gl.bindVertexArray(null);
  return { vao, buffer, count: values.length / 7 };
};

const cityUnitBuffer = gl => {
  const values = [];
  const face = (a, b, c, d, normal) => {
    for (const point of [a, b, c, a, c, d]) values.push(...point, ...normal);
  };
  face([-.5,-.5,0], [ .5,-.5,0], [ .5,-.5,1], [-.5,-.5,1], [0,-1,0]);
  face([ .5,-.5,0], [ .5, .5,0], [ .5, .5,1], [ .5,-.5,1], [1,0,0]);
  face([ .5, .5,0], [-.5, .5,0], [-.5, .5,1], [ .5, .5,1], [0,1,0]);
  face([-.5, .5,0], [-.5,-.5,0], [-.5,-.5,1], [-.5, .5,1], [-1,0,0]);
  face([-.5,-.5,1], [ .5,-.5,1], [ .5, .5,1], [-.5, .5,1], [0,0,1]);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
  return { buffer, count: values.length / 6 };
};

const cityBuffer = (gl, values, unit) => {
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, unit.buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribDivisor(0, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.vertexAttribDivisor(1, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 0);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 24, 8);
  gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 24, 16);
  gl.vertexAttribDivisor(4, 1);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 24, 20);
  gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);
  return { vao, buffer, count: values.length / 6 };
};

const TAIL_BUFFER_KEYS = Object.freeze([
  'roadsMinor', 'cityEdge', 'travellers', 'sailboats', 'tileGlimmers',
  'frontierGlimmers', 'boundaryGlimmers', 'focusBoundary', 'cityFine',
]);

export class PlateRenderer {
  #canvas;
  #gl;
  #programs;
  #geometry;
  #lineUnit;
  #cityUnit = null;
  #cityStudy = false;
  #uniforms = new Map();
  #instances = new Map();
  #spatial = new Map();
  #spatialCounts = null;
  #adaptiveTiles = true;
  #fogTarget = null;
  #antialias = false;
  #reviewDpr = 0;
  #places = new Map();
  #upgrades = new Map();
  #roadTails = new Map();
  #dummy;
  #frameTimes = [];
  #roadSubmitted = 0;
  #roadTotal = 0;
  #pixelRatio = 1;
  #gridInkScale = 1;
  #referencePixelBudget = 4_000_000;
  #heroFocus = -1;
  #heroReducedMotion = false;
  #skyState = null;
  #pixelBudget = STYLE.pixelBudget;
  #defaultPixelBudget = STYLE.pixelBudget;
  #pixelBudgetScale = 1;
  #rendererLabel = 'webgl2-single';
  #seamStyle = 3; // D · Balanced

  constructor(canvas, { pixelBudgetScale = 1, adaptiveTiles = true } = {}) {
    this.#canvas = canvas;
    this.#adaptiveTiles = adaptiveTiles;
    this.#cityStudy = globalThis.location?.search.includes('storylab=1');
    const gl = canvas.getContext('webgl2', {
      // Keep hardware AA at the stable pixel budget. Analytic line coverage
      // remains active when a low-power device opts out with ?aa=off.
      alpha: false, antialias: this.#cityStudy || new URLSearchParams(globalThis.location?.search || '').get('aa') !== 'off', depth: this.#cityStudy, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('WebGL2 is required for the replacement renderer.');
    this.#gl = gl;
    this.#antialias = gl.getContextAttributes().antialias;
    const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = String(rendererInfo
      ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER));
    if (/swiftshader|software rasterizer|llvmpipe|basic render|warp|microsoft basic|mesa offscreen/i.test(rendererName)) {
      this.#pixelBudget = STYLE.softwarePixelBudget;
      this.#referencePixelBudget = 1_000_000;
      this.#rendererLabel = 'webgl2-software';
    }
    const reviewDpr = Number(new URLSearchParams(globalThis.location?.search || '').get('dpr'));
    if ([1,1.5,2,3].includes(reviewDpr)) this.#reviewDpr = reviewDpr;
    this.#defaultPixelBudget = this.#pixelBudget;
    this.#pixelBudgetScale = pixelBudgetScale;
    this.setPixelBudget(new URLSearchParams(globalThis.location?.search || '').get('pixels') || 'auto');
    this.#referencePixelBudget *= pixelBudgetScale;
    // First paint owns only the procedural sky and honest coarse survey.
    // Place programs prepare after that frame, so geography and its larger
    // meshes cannot delay or impersonate the loading state.
    this.#programs = {};
    this.#registerProgram('sky', FULLSCREEN_VERTEX, SKY_FRAGMENT);
    this.#registerProgram('grid', WORLD_VERTEX, GRID_FRAGMENT);
    this.#geometry = {
      quad: geometryFor(gl, 'quad'),
      hex: geometryFor(gl, 'hex'),
    };
    this.#lineUnit = null;
    const zeros = new Uint8Array(4);
    const bootSurveyOrigins = Object.freeze({
      'redwood-city': Object.freeze([-16221, 32530]),
      'new-haven': Object.freeze([-173, 275]),
      boston: Object.freeze([-398, -583]),
      'new-york': Object.freeze([-1186, -2777]),
    });
    const requestedPlace = new URLSearchParams(globalThis.location?.search || '')
      .get('place');
    this.#dummy = {
      name: 'survey', grid: 2,
      // First paint is data-free, but not placeless: align its coarse survey
      // to the requested city's authored origin before any packet arrives.
      // A Bay-only placeholder left New Haven's story camera staring at one
      // remote cell edge, then visibly changed lattices at readiness.
      origin: bootSurveyOrigins[requestedPlace] || bootSurveyOrigins['redwood-city'],
      span: 100000,
      sea: 0,
      rangeM: 1,
      depthFloorM: 1,
      waterToneM: 1,
      waterRelief: 0,
      textures: {
        elevation: texture(gl, zeros, 2, true), wet: texture(gl, zeros, 2),
        marine: texture(gl, zeros, 2), depth: texture(gl, zeros, 2),
        fog: texture(gl, zeros, 2),
        massing: texture(gl, zeros, 2), plate: texture(gl, zeros, 2),
        focus: texture(gl, zeros, 2), drawn: texture(gl, zeros, 2),
      },
    };
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  #registerProgram(name, vertexSource, fragmentSource) {
    const gl = this.#gl;
    const program = createProgram(gl, vertexSource, fragmentSource);
    this.#programs[name] = program;
    const uniforms = new Map();
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let index = 0; index < count; index++) {
      const uniform = gl.getActiveUniform(program, index).name.replace(/\[0\]$/, '');
      uniforms.set(uniform, gl.getUniformLocation(program, uniform));
    }
    this.#uniforms.set(program, uniforms);
  }

  setAdaptiveTiles(enabled) { this.#adaptiveTiles = Boolean(enabled); }

  async prepareSpatial(place) {
    if (this.#cityStudy || !this.#adaptiveTiles) return;
    if (this.#spatial.has(place.name)) return;
    const mesh = await prepareSpatialDetail(place);
    if (!mesh || this.#gl.isContextLost()) {releaseSpatialDetail(place.name);return;}
    if (this.#spatial.has(place.name)) return;
    const gl = this.#gl;
    const upload = (target, values) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, values, gl.STATIC_DRAW);
      return buffer;
    };
    gl.bindVertexArray(null);
    this.#spatial.set(place.name, {
      vertices: upload(gl.ARRAY_BUFFER, mesh.vertices),
      fill: upload(gl.ELEMENT_ARRAY_BUFFER, mesh.fill),
      lines: upload(gl.ELEMENT_ARRAY_BUFFER, mesh.lines),
      fillCount: mesh.fill.length, lineCount: mesh.lines.length, counts: mesh.counts,
    });
    releaseSpatialDetail(place.name);
  }

  prepareDetail() {
    if (this.#programs.terrain) return;
    this.#registerProgram('terrain', WORLD_VERTEX, TERRAIN_FRAGMENT);
    this.#registerProgram('fogComposite', FULLSCREEN_VERTEX, FOG_COMPOSITE_FRAGMENT);
    this.#registerProgram('line', LINE_VERTEX, LINE_FRAGMENT);
    this.#registerProgram('traveller', TRAVELLER_VERTEX, TRAVELLER_FRAGMENT);
    if (this.#cityStudy) {
      this.#registerProgram('city', CITY_VERTEX, CITY_FRAGMENT);
      this.#cityUnit = cityUnitBuffer(this.#gl);
    }
    this.#lineUnit = lineUnitBuffer(this.#gl);
    this.#gl.flush();
  }

  #placeGpu(place) {
    const gl = this.#gl;
    const heroMesh = this.#cityStudy && place.heroVertices?.length
      && place.heroAnchors?.length === 12
      ? new HeroMeshLayer(gl, {
        vertices: place.heroVertices,
        anchors: place.heroAnchors,
      }) : null;
    heroMesh?.setFocus(this.#heroFocus, this.#heroReducedMotion);
    const textures = {
      elevation: texture(gl, place.elevation, place.grid, true),
      wet: texture(gl, place.wet, place.grid),
      marine: texture(gl, place.marine, place.grid),
      depth: texture(gl, place.depth, place.grid),
      fog: texture(gl, place.fog.values, place.fog.grid),
      massing: texture(gl, place.massing.values, place.massing.grid),
      plate: texture(gl, place.plate, place.grid),
      focus: texture(gl, place.focus, place.grid),
      drawn: texture(gl, place.drawn, place.grid),
    };
    return {
      ...place,
      heroMesh,
      textures,
      surround: Object.freeze({
        ...place.surround,
        renderResolution: place.renderResolution,
        textures: Object.freeze({
          elevation: texture(gl, place.surround.elevation,
            place.surround.grid, true),
          wet: texture(gl, place.surround.wet, place.surround.grid),
          marine: texture(gl, place.surround.marine, place.surround.grid),
          depth: texture(gl, place.surround.depth, place.surround.grid),
          plate: texture(gl, place.surround.plate, place.surround.grid),
          focus: texture(gl, place.surround.focus, place.surround.grid),
          drawn: texture(gl, place.surround.drawn, place.surround.grid),
          fog: texture(gl, place.surround.fog.values,
            place.surround.fog.grid),
          massing: textures.massing,
        }),
      }),
      buffers: {
        roadsMajor: lineBuffer(gl, place.roadsMajor, this.#lineUnit, true),
        roadsMinor: lineBuffer(gl, place.roadsMinor, this.#lineUnit, true),
        coast: lineBuffer(gl, place.coast, this.#lineUnit),
        contours: lineBuffer(gl, place.contours, this.#lineUnit),
        isobaths: lineBuffer(gl, place.isobaths, this.#lineUnit),
        hachures: lineBuffer(gl, place.hachures, this.#lineUnit),
        cityEdge: lineBuffer(gl, place.cityEdge, this.#lineUnit),
        waves: lineBuffer(gl, place.waves, this.#lineUnit),
        travellers: travellerBuffer(gl, place.travellers),
        sailboats: travellerBuffer(gl, selectSailboats(place.travellers, 3, place)),
        tileGlimmers: lineBuffer(gl, place.tileGlimmers, this.#lineUnit),
        frontierGlimmers: lineBuffer(gl, place.frontierGlimmers, this.#lineUnit),
        boundaryGlimmers: lineBuffer(gl, place.boundaryGlimmers, this.#lineUnit),
        focusBoundary: lineBuffer(gl, place.focusBoundary, this.#lineUnit),
        cityCoarse: this.#cityStudy
          ? cityBuffer(gl, place.cityCoarse, this.#cityUnit) : null,
        cityFine: this.#cityStudy
          ? cityBuffer(gl, place.cityFine, this.#cityUnit) : null,
      },
    };
  }

  #tailGpu(source, place) {
    const gl = this.#gl;
    const massing = texture(gl, place.massing.values, place.massing.grid);
    const buffers = {
      ...source.buffers,
      roadsMinor: lineBuffer(gl, place.roadsMinor, this.#lineUnit, true),
      cityEdge: lineBuffer(gl, place.cityEdge, this.#lineUnit),
      travellers: travellerBuffer(gl, place.travellers),
      sailboats: travellerBuffer(gl, selectSailboats(place.travellers, 3, place)),
      tileGlimmers: lineBuffer(gl, place.tileGlimmers, this.#lineUnit),
      frontierGlimmers: lineBuffer(gl, place.frontierGlimmers, this.#lineUnit),
      boundaryGlimmers: lineBuffer(gl, place.boundaryGlimmers, this.#lineUnit),
      focusBoundary: lineBuffer(gl, place.focusBoundary, this.#lineUnit),
      cityFine: this.#cityStudy
        ? cityBuffer(gl, place.cityFine, this.#cityUnit) : null,
    };
    // Detail already owns every surface texture and primary line buffer. Tail
    // changes only massing and retained ink, so replace those small resources
    // in place instead of re-uploading and duplicating the complete terrain.
    gl.deleteTexture(source.textures.massing);
    for (const key of TAIL_BUFFER_KEYS) {
      const item = source.buffers[key];
      if (!item) continue;
      if (item.vao) gl.deleteVertexArray(item.vao);
      if (item.buffer) gl.deleteBuffer(item.buffer);
    }
    const textures = Object.freeze({ ...source.textures, massing });
    return {
      ...place,
      heroMesh: source.heroMesh,
      textures,
      surround: Object.freeze({
        ...place.surround,
        renderResolution: place.renderResolution,
        textures: Object.freeze({
          ...source.surround.textures,
          massing,
        }),
      }),
      buffers,
    };
  }

  #destroyPlace(place) {
    const gl = this.#gl;
    place.heroMesh?.destroy();
    const textures = new Set([
      ...Object.values(place.textures),
      ...Object.values(place.surround.textures),
    ]);
    for (const item of textures) gl.deleteTexture(item);
    for (const item of Object.values(place.buffers)) {
      if (!item) continue;
      if (item.vao) gl.deleteVertexArray(item.vao);
      if (item.buffer) gl.deleteBuffer(item.buffer);
    }
  }

  setPlaces(places) {
    this.prepareDetail();
    for (const [name, place] of places) {
      const previous = this.#places.get(name);
      if (previous) this.#destroyPlace(previous);
      this.#places.set(name, this.#placeGpu(place));
      if (place.level > 0) this.prepareSpatial(place)
        .catch(error => console.warn('Adaptive tiles unavailable; keeping uniform detail.', error));
      if (place.level === 2 && !this.#roadTails.has(name)) {
        this.#roadTails.set(name, { lastAt: null, elapsed: 0 });
      }
    }
  }

  upgradePlace(name, place, now = performance.now()) {
    this.prepareDetail();
    const active = this.#upgrades.get(name);
    if (active) {
      active.queued = place;
      return;
    }
    const source = this.#places.get(name);
    if (!source) {
      this.#places.set(name, this.#placeGpu(place));
      return;
    }
    const reusesSource = place.level === 2 && source.level === 1;
    const target = reusesSource
      ? this.#tailGpu(source, place) : this.#placeGpu(place);
    if (place.level === 2 && !this.#roadTails.has(name)) {
      this.#roadTails.set(name, { lastAt: null, elapsed: 0 });
    }
    this.#places.set(name, target);
    this.#upgrades.set(name, {
      source, target, startedAt: now, lastAt: now,
      duration: place.level === 1 ? 780 : 920,
      reusesSource,
      queued: null,
    });
  }

  #upgradeAt(name, now, paused = false) {
    const upgrade = this.#upgrades.get(name);
    if (!upgrade) return null;
    if (paused) upgrade.startedAt += Math.max(0, now - upgrade.lastAt);
    upgrade.lastAt = now;
    const linear = Math.max(0, Math.min(1,
      (now - upgrade.startedAt) / upgrade.duration));
    const amount = linear * linear * (3 - 2 * linear);
    if (linear < 1) return { ...upgrade, amount };
    this.#upgrades.delete(name);
    if (!upgrade.reusesSource) this.#destroyPlace(upgrade.source);
    if (upgrade.queued) this.upgradePlace(name, upgrade.queued, now);
    return this.#upgradeAt(name, now, paused);
  }

  isUpgrading(name) { return this.#upgrades.has(name); }

  heroReadiness(name, now = performance.now()) {
    const upgrade = this.#upgrades.get(name);
    if (!upgrade) return this.#places.get(name)?.heroMesh ? 1 : 0;
    if (!upgrade.target.heroMesh) return 0;
    if (upgrade.target.level !== 1) return 1;
    const linear = Math.max(0, Math.min(1,
      (now - upgrade.startedAt) / upgrade.duration));
    return linear * linear * (3 - 2 * linear);
  }

  setHeroFocus(name, index = -1, { reducedMotion = false } = {}) {
    this.#heroFocus = name === 'new-haven'
      && Number.isInteger(index) && index >= 0 && index < 6 ? index : -1;
    this.#heroReducedMotion = Boolean(reducedMotion);
    this.#places.get('new-haven')?.heroMesh?.setFocus(
      this.#heroFocus, this.#heroReducedMotion,
    );
  }

  get stats() {
    const samples = [...this.#frameTimes].sort((a, b) => a - b);
    const pick = amount => samples[Math.min(samples.length - 1,
      Math.floor(samples.length * amount))] || 0;
    return Object.freeze({
      renderer: this.#rendererLabel, samples: samples.length,
      median: pick(.5), p95: pick(.95), max: samples.at(-1) || 0,
      roadSubmitted: this.#roadSubmitted, roadTotal: this.#roadTotal,
      pixels: this.#canvas.width * this.#canvas.height,
      detailCells: this.#spatialCounts, adaptiveTiles: this.#adaptiveTiles, antialias: this.#antialias,
    });
  }

  setPixelBudget(setting) {
    const value = Number(setting);
    const budget = setting === 'native' ? Infinity
      : [800000,1200000,1600000,2400000,4000000].includes(value) ? value
      : this.#defaultPixelBudget;
    this.#pixelBudget = budget * this.#pixelBudgetScale;
  }

  get sky() { return this.#skyState; }

  setSeamStyle(style) {
    if (!Number.isInteger(style) || style < 0 || style >= SEAM_ALPHA.length) {
      throw new RangeError('Unknown seam style');
    }
    this.#seamStyle = style;
  }

  #u(program, name) { return this.#uniforms.get(program).get(name) ?? null; }

  #resize() {
    const gl = this.#gl, canvas = this.#canvas;
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, rect.width);
    const cssHeight = Math.max(1, rect.height);
    const dpr = Math.min(this.#reviewDpr || devicePixelRatio || 1,
      Math.sqrt(this.#pixelBudget / Math.max(1, cssWidth * cssHeight)));
    const width = Math.max(1, Math.round(cssWidth * dpr));
    const height = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    // All stroke families share this frame's measurement. Reading layout in
    // each line pass did the same work another ten times per settled frame.
    this.#pixelRatio = width / cssWidth;
    // WebGL line loops are one backing-store pixel wide. Preserve their ink
    // coverage when the stable canvas cap makes that pixel larger in CSS.
    const referenceRatio = Math.min(this.#reviewDpr || devicePixelRatio || 1,
      Math.sqrt(this.#referencePixelBudget / (cssWidth * cssHeight)));
    this.#gridInkScale = Math.min(1, this.#pixelRatio / referenceRatio);
    gl.viewport(0, 0, width, height);
  }

  #bindPlace(program, place) {
    const gl = this.#gl;
    const origin = place.origin || [0, 0];
    gl.uniform2f(this.#u(program, 'uOrigin'), origin[0], origin[1]);
    gl.uniform1f(this.#u(program, 'uWorldSpan'), place.span || 100000);
    gl.uniform1f(this.#u(program, 'uSea'), place.sea || 0);
    gl.uniform1f(this.#u(program, 'uRangeM'), place.rangeM || 1);
    gl.uniform1f(this.#u(program, 'uDepthFloorM'), place.depthFloorM || 1);
    gl.uniform1f(this.#u(program, 'uWaterToneM'), place.waterToneM || 1);
    gl.uniform1f(this.#u(program, 'uWaterRelief'), place.waterRelief || 0);
    const metresPerCell = (place.span || 100000)
      / Math.max(1, (place.grid || 2) - 1);
    gl.uniform1f(this.#u(program, 'uSlopeScale'),
      (place.rangeM || 1) / metresPerCell);
    [['uElevation', 'elevation', 0], ['uWet', 'wet', 1], ['uDepth', 'depth', 2],
      ['uFogField', 'fog', 3], ['uMassing', 'massing', 4],
      ['uPlate', 'plate', 5], ['uFocusField', 'focus', 6], ['uDrawn', 'drawn', 7],
      ['uMarine', 'marine', 8]]
      .forEach(([uniform, key, unit]) => {
        const location = this.#u(program, uniform);
        if (location === null) return;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, place.textures[key]);
        gl.uniform1i(location, unit);
      });
  }

  #viewUniforms(program, view, rise, place = null) {
    const gl = this.#gl;
    gl.uniform2f(this.#u(program, 'uViewport'), this.#canvas.width, this.#canvas.height);
    gl.uniform1f(this.#u(program, 'uZoom'), view.zoom);
    gl.uniform1f(this.#u(program, 'uHomeZoom'), view.homeZoom ?? view.zoom);
    gl.uniform1f(this.#u(program, 'uRotation'), view.rotation);
    gl.uniform1f(this.#u(program, 'uPitch'), view.pitch);
    gl.uniform2f(this.#u(program, 'uCameraCenter'),
      view.centerX || 0, view.centerY || 0);
    gl.uniform2f(this.#u(program, 'uSeat'),
      view.seatX || 0, view.seatY || 0);
    // The packed field is normalized independently per place. Giving every
    // normalized maximum the same screen height made New York's 215 m relief
    // as tall as the Bay's 1,162 m mountains—the fishbowl/saw-tooth defect.
    // Preserve geographic scale, with a square-root exaggeration so modest
    // East Coast relief stays legible rather than disappearing.
    const maxMetres = Math.max(1,
      (place?.rangeM || 1182) + Math.min(0, place?.minM || 0));
    const geographicScale = Math.max(.38, Math.min(1.10,
      Math.sqrt(maxMetres / 1162)));
    gl.uniform1f(this.#u(program, 'uElevationScale'),
      4200 * view.elevation * geographicScale * (place?.name === 'boston' ? 1.35 : 1));
    gl.uniform1f(this.#u(program, 'uRise'), rise);
  }

  #mesh(topology, resolution, span) {
    const key = `${topology}:${resolution}:${span}`;
    if (!this.#instances.has(key)) {
      this.#instances.set(key,
        instanceCenters(this.#gl, topology, resolution, span));
    }
    return this.#instances.get(key);
  }

  #bindSpatial(program, place, view, fill) {
    const mesh = this.#adaptiveTiles && view.topology === 'hex' && view.resolution === 256
      && place.level > 0 && this.#spatial.get(place.name);
    if (!mesh) return null;
    const gl = this.#gl;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertices);
    for (const [index,size,offset] of [[0,2,0],[1,2,8],[2,1,16]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,20,offset);
      gl.vertexAttribDivisor(index,0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fill ? mesh.fill : mesh.lines);
    gl.uniform1f(this.#u(program, 'uAdaptive'), 1);
    gl.uniform1f(this.#u(program, 'uRevealSpan'), place.span || 100000);
    this.#spatialCounts = mesh.counts;
    return {indexed:true,count:fill ? mesh.fillCount : mesh.lineCount};
  }

  #drawMesh(mesh, fill) {
    const gl = this.#gl;
    if (mesh.indexed) gl.drawElements(fill ? gl.TRIANGLES : gl.LINES,
      mesh.count,gl.UNSIGNED_INT,0);
    else gl.drawArraysInstanced(fill ? gl.TRIANGLES : gl.LINE_LOOP,
      0,mesh.geometry.count,mesh.instances.count);
  }

  #bindMesh(program, topology, resolution, span, fill) {
    const gl = this.#gl;
    gl.uniform1f(this.#u(program, 'uAdaptive'), 0);
    gl.disableVertexAttribArray(2);
    gl.vertexAttrib1f(2,0);
    const geometry = this.#geometry[topology][fill ? 'fill' : 'outline'];
    const instances = this.#mesh(topology, resolution, span);
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.vertexAttribDivisor(0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, instances.buffer);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 8, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.uniform1f(this.#u(program, 'uCellSize'), instances.cellSize);
    gl.uniform1f(this.#u(program, 'uRevealSpan'), span);
    return { geometry, instances };
  }

  #sky(frame, pass = 0) {
    const gl = this.#gl, program = this.#programs.sky;
    gl.useProgram(program);
    gl.uniform1f(this.#u(program, 'uAmbient'),
      frame.ambientTime / 1000 * (frame.view.fogMotion ?? 1));
    gl.uniform1f(this.#u(program, 'uTopBlur'), frame.view.topBlur);
    const sky = this.#skyState;
    gl.uniform1f(this.#u(program, 'uAspect'),
      this.#canvas.width / Math.max(1, this.#canvas.height));
    gl.uniform2f(this.#u(program, 'uObserver'), ...sky.observer);
    gl.uniform3f(this.#u(program, 'uSkyTone'), sky.day, sky.twilight, sky.night);
    gl.uniform3f(this.#u(program, 'uSun'), ...sky.sun);
    gl.uniform3f(this.#u(program, 'uMoon'), ...sky.moon);
    gl.uniform1f(this.#u(program, 'uMoonPhase'), sky.moonPhase);
    const skyDetail = frame.kind === 'arrival'
      ? Math.max(0, Math.min(1, (frame.survey.ink - .08) / .42)) : 1;
    gl.uniform1f(this.#u(program, 'uDetail'), skyDetail);
    gl.uniform1i(this.#u(program, 'uPass'), pass);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  #terrain(place, amounts, detail, view, alpha, mode, ownership = 0,
    front = null, ambient = 0) {
    if (alpha <= .002 || (mode !== 2 && mode !== 3 && amounts.tile <= .002)) return;
    const gl = this.#gl, program = this.#programs.terrain;
    gl.useProgram(program);
    const surface = (mode === 1 || mode === 2) && place.surround
      ? place.surround : place;
    this.#bindPlace(program, surface);
    gl.uniform1i(this.#u(program, 'uSurveySpace'), 0);
    gl.uniform1i(this.#u(program, 'uKeepCellShape'), 0);
    // Surround wash, fog, and halo remain on the prepared paper. The plate's
    // physical elevation is always geographic; paint masks affect alpha only.
    const renderRise = mode === 1 || mode === 2 || mode === 3
      ? 0 : amounts.rise;
    this.#viewUniforms(program, view, renderRise, surface);
    const fixed = mode === 1 || mode === 3 || mode === 4;
    // Surround and halo are intentionally coarse, but their outer pigment
    // should speak the currently authored hex/quad language.
    const topology = mode === 1 || mode === 3 ? view.topology
      : fixed || mode === 2 ? 'quad' : view.topology;
    const resolution = mode === 2 ? 1 : fixed ? 64
      : Math.min(view.resolution, place.renderResolution || view.resolution);
    const mesh = (mode === 0 && this.#bindSpatial(program, place, view, true))
      || this.#bindMesh(program, topology, resolution, surface.span || 100000, true);
    // Authored paint and asynchronous data replacement are independent clocks.
    // A ready detail packet may take ownership only inside terrain the
    // choreography has already painted; it must never reveal the terrain.
    gl.uniform1f(this.#u(program, 'uFront'), amounts.tile);
    gl.uniform1f(this.#u(program, 'uOwnershipFront'), front ?? amounts.tile);
    gl.uniform1i(this.#u(program, 'uOwnership'), ownership);
    gl.uniform1f(this.#u(program, 'uAlpha'), alpha);
    gl.uniform1f(this.#u(program, 'uFocus'), amounts.focusMaterial || 0);
    gl.uniform1f(this.#u(program, 'uFog'), view.fog);
    gl.uniform1f(this.#u(program, 'uFogDepth'), view.fogDepth);
    gl.uniform1f(this.#u(program, 'uFogWindTurns'), view.fogWindTurns);
    gl.uniform1f(this.#u(program, 'uFogWindSpeed'), view.fogWindSpeed);
    gl.uniform1f(this.#u(program, 'uFogPattern'), view.fogPattern ?? 0);
    gl.uniform1f(this.#u(program, 'uFogMotion'), view.fogMotion ?? 1);
    gl.uniform1f(this.#u(program, 'uAmbient'), ambient / 1000);
    const sky = this.#skyState;
    gl.uniform3f(this.#u(program, 'uSkyTone'), sky.day, sky.twilight, sky.night);
    gl.uniform3f(this.#u(program, 'uLight'), ...sky.light);
    gl.uniform1i(this.#u(program, 'uMode'), mode);
    this.#drawMesh(mesh, true);
  }

  #city(place, amounts, detail, view, alpha, readiness = 1) {
    if (!this.#cityStudy || globalThis.__cityStudyEnabled === false
      || alpha <= .002 || amounts.massing <= .002) return;
    const coarse = place.buffers.cityCoarse;
    const fine = place.buffers.cityFine;
    if (!coarse?.count && !fine?.count) return;
    const gl = this.#gl, program = this.#programs.city;
    const style = CITY_STYLE[place.name] || CITY_STYLE['redwood-city'];
    // Bytes only establish an upper bound. Fine surveyed boxes replace the
    // coarse district tessellation on the authored slow-detail lane, so a
    // warm cache cannot compress the whole city refinement into one second.
    const refine = fine?.count
      ? Math.min(readiness, detail.focusDetail ?? 0) : readiness;
    // Each place owns one retained city layer. A place transition composites
    // two such layers, so stale source depth must not reject the target city.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.useProgram(program);
    this.#bindPlace(program, place);
    this.#viewUniforms(program, view, amounts.rise, place);
    gl.uniform1f(this.#u(program, 'uAmount'), amounts.massing);
    // A selected Yale hero owns the architectural foreground. Anonymous city
    // boxes remain as geographic context, but recede instead of competing at
    // the same value and chopping the collegiate silhouette into GIS noise.
    const storyContext = place.name === 'new-haven' && this.#heroFocus >= 0
      ? .34 : 1;
    gl.uniform1f(this.#u(program, 'uAlpha'), alpha * storyContext);
    gl.uniform1f(this.#u(program, 'uCityScale'), style.scale);
    gl.uniform2f(this.#u(program, 'uRevealCenterA'), ...style.centres[0]);
    gl.uniform2f(this.#u(program, 'uRevealCenterB'), ...style.centres[1]);
    gl.uniform1f(this.#u(program, 'uCityRevealSpan'), style.revealSpan);
    gl.uniform3f(this.#u(program, 'uCityPalette'), ...style.palette);
    gl.uniform3f(this.#u(program, 'uLight'), ...this.#skyState.light);
    const draw = (buffer, ownership, front, lod) => {
      if (!buffer?.count) return;
      gl.uniform1i(this.#u(program, 'uOwnership'), ownership);
      gl.uniform1f(this.#u(program, 'uRefine'), front);
      gl.uniform1f(this.#u(program, 'uLod'), lod);
      gl.bindVertexArray(buffer.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.#cityUnit.count, buffer.count);
    };
    if (fine?.count && coarse?.count && refine < .999) {
      draw(coarse, -1, refine, 1);
      draw(fine, 1, refine, 0);
    } else if (fine?.count) {
      draw(fine, 0, 1, 0);
    } else if (refine < .999) {
      // The first retained city packet is itself a resolution reveal. Let its
      // coarse blocks inherit the same centre-out ownership front instead of
      // appearing as one slab when detail decoding finishes.
      draw(coarse, 1, refine, 1);
    } else {
      draw(coarse, 0, 1, 1);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  }

  #hero(place, amounts, view, alpha, readiness = 1) {
    if (!this.#cityStudy || globalThis.__cityStudyEnabled === false
      || place.name !== 'new-haven' || !place.heroMesh
      || alpha <= .002 || amounts.massing <= .002) return;
    place.heroMesh.draw({
      place,
      view,
      viewport: [this.#canvas.width, this.#canvas.height],
      elevationTexture: place.textures.elevation,
      amount: amounts.massing,
      readiness,
      rise: amounts.rise,
      alpha,
      viewportWidth: this.#canvas.width,
      viewportHeight: this.#canvas.height,
      light: this.#skyState.light,
    });
  }

  #grid(place, survey, view, placeInk, alpha = 1, ownership = 0, front = null) {
    if (alpha <= .002 || survey.ink <= .002) return;
    const gl = this.#gl, program = this.#programs.grid;
    gl.useProgram(program);
    this.#bindPlace(program, place);
    gl.uniform1i(this.#u(program, 'uSurveySpace'), 1);
    gl.uniform1i(this.#u(program, 'uKeepCellShape'), 1);
    this.#viewUniforms(program, view, survey.rise, place);
    const loadingSurvey = place === this.#dummy;
    // Cold paper is the same persistent lattice used after readiness. Its
    // vertex admission is categorical, so complete cells arrive center-out
    // without either fractional line holes or a whole-sheet opacity pop.
    gl.uniform1i(this.#u(program, 'uOwnership'), ownership);
    gl.uniform1f(this.#u(program, 'uPlaceInk'), placeInk);
    gl.uniform1f(this.#u(program, 'uTopBlur'), view.topBlur ?? 0);
    // Persistent far paper stays coarse. Geographic context uses the same
    // stitched 32/64/128/256 cells as the terrain once preparation is ready;
    // the authored soft support controls its admission and outer fade.
    const settledLevels = [
      { resolution: 32, span: 360000, innerSpan: 0,
        level: 0, alpha: .070 },
      { resolution: 64, span: 112000, innerSpan: 0,
        level: 1, alpha: .045 },
    ];
    // Before geography exists, use the identical far paper lattice. The
    // nearer geographic grid joins through its own authored reveal lane.
    const levels = place === this.#dummy
      ? [{ resolution: 32, span: 360000, innerSpan: 0,
        level: 0, alpha: .070 }]
      : settledLevels;
    for (const level of levels) {
      const mesh = (level.level === 1 && this.#bindSpatial(program, place, view, false))
        || this.#bindMesh(program, view.topology, level.resolution, level.span, false);
      gl.uniform1i(this.#u(program, 'uSurveySpace'), mesh.indexed ? 0 : 1);
      gl.uniform1f(this.#u(program, 'uGridSpan'), mesh.indexed ? place.span : level.span);
      gl.uniform1f(this.#u(program, 'uInnerGridSpan'), level.innerSpan);
      const authoredReveal = level.level === 0
        ? survey.ink : survey.detailInk ?? survey.ink;
      // The authored grid lane is already eased by choreography-spec. Feeding
      // it through another power curve compressed the useful middle and made
      // the arrival read as a pop on fast machines.
      const reveal = authoredReveal;
      gl.uniform1f(this.#u(program, 'uFront'), reveal);
      gl.uniform1f(this.#u(program, 'uOwnershipFront'), front ?? reveal);
      const fineArrival = level.level === 1 && ownership === 0
        ? Math.min(1, reveal * 1.35) : 1;
      gl.uniform1f(this.#u(program, 'uAlpha'),
        alpha * level.alpha * fineArrival * this.#gridInkScale);
      gl.uniform1i(this.#u(program, 'uLevel'), level.level);
      this.#drawMesh(mesh, false);
    }
  }

  #line(place, key, kind, amount, amounts, detail, view, alpha, ambient,
    ownership = 0, front = null) {
    const strength = kind === 1 ? view.coastInk
      : kind === 2 ? view.contourInk
        : kind === 3 ? view.hachureInk
          : kind === 4 ? view.isobathInk
            : kind === 5 ? view.waveInk : 1;
    const placeGain = kind === 1 ? PLACE_COAST_GAIN[place.name] ?? 1
      : kind === 2 && place.name === 'boston' ? 2.4 : 1;
    const ink = lineControlInk(kind, strength) * placeGain;
    if (amount <= .002 || alpha * ink <= .002) return;
    const gl = this.#gl, program = this.#programs.line;
    const buffer = place.buffers[key];
    const count = buffer.roadEnds ? roadCountAt(buffer.roadEnds, amount) : buffer.count;
    if (kind === 0) {
      this.#roadSubmitted += count;
      this.#roadTotal += buffer.count;
    }
    if (!count) return;
    gl.useProgram(program);
    this.#bindPlace(program, place);
    this.#viewUniforms(program, view, amounts.rise, place);
    gl.uniform1f(this.#u(program, 'uAmount'), amount);
    gl.uniform1f(this.#u(program, 'uDetail'), detail.lineDetail || 0);
    gl.uniform1f(this.#u(program, 'uWorldDetail'), detail.worldDetail || 0);
    gl.uniform1f(this.#u(program, 'uAlpha'), alpha * ink);
    gl.uniform1f(this.#u(program, 'uControlStrength'),
      kind === 11 ? amount : strength ?? 1);
    // The shared reduced-motion preference also covers waves, glimmers and boats.
    gl.uniform1f(this.#u(program, 'uAmbient'),
      ambient / 1000 * (view.fogMotion ?? 1));
    gl.uniform1f(this.#u(program, 'uOffplateInk'), view.offplateInk ?? 1);
    gl.uniform1f(this.#u(program, 'uTopBlur'), view.topBlur ?? 0);
    gl.uniform1f(this.#u(program, 'uRevealSpan'), place.span || 100000);
    gl.uniform1f(this.#u(program, 'uOwnershipFront'), front ?? amounts.tile);
    gl.uniform1i(this.#u(program, 'uOwnership'), ownership);
    gl.uniform1i(this.#u(program, 'uKind'), kind);
    gl.uniform1i(this.#u(program, 'uStrokeDraw'), place.level === 0 ? 1 : 0);
    gl.uniform1f(this.#u(program, 'uPixelRatio'), this.#pixelRatio);
    gl.uniform1i(this.#u(program, 'uHardwareAA'), this.#antialias ? 1 : 0);
    gl.uniform1f(this.#u(program, 'uInkMode'),
      1 - Math.max(0, Math.min(1, amounts.tile)));
    gl.bindVertexArray(buffer.vao);
    if (kind === 0) {
      gl.uniform1f(this.#u(program, 'uStreetInk'), view.streetInk ?? 1);
      gl.uniform1f(this.#u(program, 'uWidth'), .90);
      gl.uniform1f(this.#u(program, 'uBandAlpha'), 1);
      gl.uniform1i(this.#u(program, 'uBand'), -1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    } else if (kind === 1) {
      gl.uniform1i(this.#u(program, 'uRoadZone'), 0);
      for (let band = 3; band >= 0; band--) {
        const turnInk = band === 0 ? 1 : (view.turnDetail ?? 1);
        if (turnInk <= .002) continue;
        gl.uniform1f(this.#u(program, 'uWidth'),
          LINE_WIDTH[kind] * STYLE.coastWidths[band]);
        gl.uniform1f(this.#u(program, 'uBandAlpha'),
          STYLE.coastBands[band] * turnInk);
        gl.uniform1i(this.#u(program, 'uBand'), band);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, buffer.count);
      }
    } else {
      gl.uniform1i(this.#u(program, 'uRoadZone'), 0);
      const highControl = Math.max(0, (strength ?? 1) - 1);
      const widthGain = kind === 3 ? 1 + highControl * .50
        : kind === 4 ? 1 + highControl * 4
          : kind === 5 ? 1 + highControl : 1;
      gl.uniform1f(this.#u(program, 'uWidth'),
        (LINE_WIDTH[kind] || .8) * widthGain);
      gl.uniform1f(this.#u(program, 'uBandAlpha'), 1);
      gl.uniform1i(this.#u(program, 'uBand'), -1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, buffer.count);
    }
    gl.bindVertexArray(null);
  }

  #travellers(place, amount, amounts, detail, view, alpha, ambient) {
    if (amount <= .002 || alpha <= .002) return;
    const gl = this.#gl, program = this.#programs.traveller;
    const buffer = place.buffers.travellers;
    if (!buffer.count) return;
    gl.useProgram(program);
    this.#bindPlace(program, place);
    this.#viewUniforms(program, view, amounts.rise, place);
    gl.uniform1f(this.#u(program, 'uAmount'), amount);
    gl.uniform1f(this.#u(program, 'uDetail'), detail.lineDetail || 0);
    gl.uniform1f(this.#u(program, 'uWorldDetail'), detail.worldDetail || 0);
    gl.uniform1f(this.#u(program, 'uAlpha'), alpha);
    // The shared reduced-motion preference also covers waves, glimmers and boats.
    gl.uniform1f(this.#u(program, 'uAmbient'),
      ambient / 1000 * (view.fogMotion ?? 1));
    gl.uniform1i(this.#u(program, 'uKind'), 10);
    gl.uniform1i(this.#u(program, 'uSailboats'), 0);
    gl.uniform1f(this.#u(program, 'uPixelRatio'), this.#pixelRatio);
    gl.bindVertexArray(buffer.vao);
    gl.drawArrays(gl.LINES, 0, buffer.count);
    const boats = place.buffers.sailboats;
    if (boats?.count) {
      gl.uniform1i(this.#u(program, 'uSailboats'), 1);
      gl.bindVertexArray(boats.vao);
      gl.drawArrays(gl.POINTS, 0, boats.count);
    }
    gl.bindVertexArray(null);
  }

  #seams(place, amounts, view, alpha = 1, ownership = 0, front = null) {
    if (amounts.tile <= .002 || alpha <= .002) return;
    const gl = this.#gl, program = this.#programs.grid;
    gl.useProgram(program);
    this.#bindPlace(program, place);
    gl.uniform1i(this.#u(program, 'uSurveySpace'), 0);
    gl.uniform1i(this.#u(program, 'uKeepCellShape'), 0);
    this.#viewUniforms(program, view, amounts.rise, place);
    gl.uniform1i(this.#u(program, 'uOwnership'), ownership);
    gl.uniform1f(this.#u(program, 'uFront'), amounts.tile);
    gl.uniform1f(this.#u(program, 'uOwnershipFront'), front ?? amounts.tile);
    gl.uniform1f(this.#u(program, 'uPlaceInk'), 1);
    gl.uniform1f(this.#u(program, 'uAlpha'),
      alpha * SEAM_ALPHA[this.#seamStyle] * (view.plateWeight ?? 1) * this.#gridInkScale);
    gl.uniform1i(this.#u(program, 'uLevel'), 2);
    gl.uniform1i(this.#u(program, 'uSeamStyle'), this.#seamStyle);
    const resolution = Math.min(view.resolution,
      place.renderResolution || view.resolution);
    const mesh = this.#bindSpatial(program, place, view, false)
      || this.#bindMesh(program, view.topology, resolution, place.span || 100000, false);
    gl.uniform1f(this.#u(program, 'uGridSpan'), place.span || 100000);
    this.#drawMesh(mesh, false);
  }

  #ink(place, amounts, detail, view, alpha, ambient, admission = {},
    ownership = 0, front = null) {
    const fine = view.turnDetail ?? 1;
    const detailed = admission.detail ?? 1;
    const tail = admission.tail ?? 1;
    const coast = admission.coast ?? 1;
    this.#line(place, 'isobaths', 4, amounts.isobaths,
      amounts, detail, view, alpha * fine * detailed, ambient, ownership, front);
    this.#line(place, 'contours', 2, amounts.contours,
      amounts, detail, view, alpha * fine * detailed, ambient, ownership, front);
    this.#line(place, 'hachures', 3, amounts.hachures,
      amounts, detail, view, alpha * fine * detailed, ambient, ownership, front);
    this.#line(place, 'coast', 1, amounts.coast,
      amounts, detail, view, alpha * coast, ambient, ownership, front);
    this.#line(place, 'waves', 5, amounts.waves,
      amounts, detail, view, alpha * detailed, ambient, ownership, front);
    this.#line(place, 'roadsMajor', 0, amounts.front,
      amounts, detail, view, alpha * detailed, ambient, ownership, front);
    // Primary streets arrive with the plate. The retained minor network keeps
    // crawling along its authored shortest-path trigger during the slow tail.
    const roadClock = this.#roadTails.get(place.name);
    const roadDetail = roadClock && place.level === 2
      ? Math.min(detail.lineDetail || 0,
          advanceRoadTail(roadClock, ambient,
            amounts.front > .95 && alpha * tail > .05)) : 0;
    const minorFront = Math.min(amounts.front, roadDetail);
    this.#line(place, 'roadsMinor', 0, minorFront,
      amounts, { ...detail, lineDetail: roadDetail }, view,
      alpha * tail * (view.turnDetail ?? 1), ambient,
      ownership, front);
    this.#line(place, 'cityEdge', 7, amounts.massing,
      amounts, detail, view, alpha * fine * tail, ambient, ownership, front);
    this.#travellers(place, amounts.crew, amounts, detail, view,
      alpha * tail, ambient);
    const glimmerAmount = amounts.glimmers * (detail.glimmerDetail || 0);
    this.#line(place, 'tileGlimmers', 6, glimmerAmount,
      amounts, detail, view, alpha * fine * tail, ambient, ownership, front);
    this.#line(place, 'frontierGlimmers', 8, glimmerAmount,
      amounts, detail, view, alpha * fine * tail, ambient, ownership, front);
    this.#line(place, 'boundaryGlimmers', 9, glimmerAmount,
      amounts, detail, view, alpha * fine * tail, ambient, ownership, front);
    this.#line(place, 'focusBoundary', 11, view.focusBoundary || 0,
      amounts, detail, view, alpha * tail, ambient, ownership, front);
  }

  #fog(place, amounts, detail, view, alpha, ambient) {
    if (place.name !== 'redwood-city') return;
    // Fog is atmosphere, not a geography-readiness placeholder. The former
    // tile-weighted admission began while the flat plate was still tiny; when
    // a detail packet arrived, the one-quad fog field exposed its complete
    // geographic silhouette in a frame and read as the land popping in.
    // Let the authored terrain finish painting, then breathe the bank in on
    // the existing finish lane. Reusing the smooth halo amount gives the fog
    // a full 1.1 s entrance after flat color is complete, with no extra clock
    // and no dependency on packet timing.
    const admission = amounts.halo || 0;
    if (admission <= .002) return;
    const fogAmounts = { ...amounts, tile: 1, rise: 0 };
    const fogView = { ...view, topology: 'quad', resolution: 1 };
    // Fog has kilometre-scale structure and no sharp cartographic edges.
    // Keep its established 0.4 MP budget as the sharp canvas grows, then
    // composite premultiplied colour. Terrain, roads and grids retain full AA.
    const gl = this.#gl;
    const scale = Math.min(.5, Math.sqrt(400_000 / (this.#canvas.width * this.#canvas.height)));
    const width = Math.max(1, Math.ceil(this.#canvas.width * scale));
    const height = Math.max(1, Math.ceil(this.#canvas.height * scale));
    if (!this.#fogTarget) this.#fogTarget = {
      texture: gl.createTexture(), framebuffer: gl.createFramebuffer(), width: 0, height: 0,
    };
    const target = this.#fogTarget;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    if (target.width !== width || target.height !== height) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.texture,0);
      target.width=width;target.height=height;
      target.complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    }
    if (!target.complete) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      this.#terrain(place,fogAmounts,detail,fogView,alpha*admission,2,0,1,ambient);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      return;
    }
    gl.viewport(0,0,width,height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.BLEND);
    this.#terrain(place, fogAmounts, detail, fogView,
      alpha * admission, 2, 0, 1, ambient);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.clearColor(0,0,0,1);
    gl.viewport(0,0,this.#canvas.width,this.#canvas.height);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const program=this.#programs.fogComposite;
    gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,target.texture);
    gl.uniform1i(this.#u(program,'uFogImage'),0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }

  #scene(place, amounts, detail, view, alpha = 1, drawGrid = true,
    survey = null, ambient = 0, ownership = 0, front = null,
    admission = {}) {
    const surroundAt = Math.max(0, Math.min(1, (view.zoom - 2.6) / 1.8));
    const surroundFade = 1 - surroundAt * surroundAt * (3 - 2 * surroundAt);
    // The broad under-paint arrives with the flat plate. worldDetail is a
    // line-only slow tail; letting it claim terrain caused a second ground
    // reveal several seconds after the composition was already painted.
    this.#terrain(place, amounts, detail, view,
      alpha * .30 * surroundFade, 1, ownership,
      front ?? amounts.tile, ambient);
    // Halo is one continuous atmospheric wash. Its coarse mesh is already
    // settled, so the halo can breathe in without individual shadow cells.
    this.#terrain(place, amounts, detail, view, alpha * amounts.halo, 3,
      ownership, front ?? 1, ambient);
    this.#terrain(place, amounts, detail, view, alpha, 0,
      ownership, front, ambient);
    if (this.#cityStudy) {
      this.#city(place, amounts, detail, view, alpha, admission.city ?? 1);
      this.#hero(place, amounts, view, alpha, admission.hero ?? 1);
    } else {
      this.#terrain(place, amounts, detail, view,
        alpha * amounts.massing * (admission.massing ?? 1), 4,
        ownership, front, ambient);
    }
    this.#seams(place, amounts, view,
      alpha * (view.turnDetail ?? 1), ownership, front);
    if (drawGrid) {
      const activeSurvey = survey ||
        { ink: amounts.grid, detailInk: amounts.grid, rise: amounts.rise };
      this.#grid(place, activeSurvey, view, amounts.tile,
        alpha, ownership, front);
    }
    this.#ink(place, amounts, detail, view, alpha, ambient, admission,
      ownership, front);
  }

  #settledAdmission(place) {
    return {
      coast: 1,
      // The compact first packet intentionally carries sparse construction
      // ink. Full detail replaces it through the same local ownership field.
      detail: 1,
      tail: place.level >= 2 ? 1 : 0,
      massing: place.level >= 2 ? 1 : 0,
      city: place.level >= 1 ? 1 : 0,
      hero: place.level >= 1 ? 1 : 0,
    };
  }

  #sceneFor(name, amounts, detail, view, alpha, drawGrid,
    survey, ambient, now) {
    const place = this.#places.get(name);
    if (!place) return;
    const upgrade = this.#upgradeAt(name, now);
    if (!upgrade) {
      this.#scene(place, amounts, detail, view, alpha, drawGrid,
        survey, ambient, 0, null, this.#settledAdmission(place));
      return;
    }
    if (upgrade.target.level === 1) {
      // The 32² sketch and the full field exchange ownership through the same
      // centre-out fish-scale front as an authored resolution rewrite. Sparse
      // construction ink yields locally beneath a short detail overlap, with
      // no geometry gap or restart of the choreography clocks.
      this.#scene(upgrade.source, amounts, detail, view, alpha, drawGrid,
        survey, ambient, -1, upgrade.amount,
        { coast: 1, detail: 1, tail: 0, massing: 0, city: 0, hero: 0 });
      this.#scene(upgrade.target, amounts, detail, view, alpha, drawGrid,
        survey, ambient, 1, upgrade.amount,
        { coast: 1, detail: 1, tail: 0, massing: 0,
          city: upgrade.amount, hero: upgrade.amount });
      return;
    }
    // Tail packets do not change the terrain. Preserve the completed surface
    // and admit minor streets, landmarks and glimmers on a long soft ramp.
    this.#scene(upgrade.target, amounts, detail, view, alpha, drawGrid,
      survey, ambient, 0, null,
      { coast: 1, detail: 1, tail: upgrade.amount, massing: upgrade.amount,
        city: upgrade.amount, hero: 1 });
  }

  #gridFor(name, survey, view, placeInk, alpha, now) {
    const place = this.#places.get(name);
    if (!place) return;
    const upgrade = this.#upgradeAt(name, now);
    if (upgrade?.target.level === 1) {
      this.#grid(upgrade.source, survey, view, placeInk,
        alpha, -1, upgrade.amount);
      this.#grid(upgrade.target, survey, view, placeInk,
        alpha, 1, upgrade.amount);
      return;
    }
    this.#grid(place, survey, view, placeInk, alpha);
  }

  #fogFor(name, amounts, detail, view, alpha, ambient, now) {
    const place = this.#places.get(name);
    if (!place) return;
    const upgrade = this.#upgradeAt(name, now);
    if (upgrade?.target.level === 1) {
      // Fog geography is carried unchanged from the base packet. Drawing it
      // twice with complementary alpha creates a false density dip under
      // source-over compositing, so the active target owns one stable pass.
      this.#fog(upgrade.target, amounts, detail, view, alpha, ambient);
      return;
    }
    this.#fog(place, amounts, detail, view, alpha, ambient);
  }

  present(frame, sceneAt = performance.now(), date = new Date()) {
    const began = performance.now();
    this.#roadSubmitted = 0;
    this.#roadTotal = 0;
    this.#spatialCounts = null;
    this.#resize();
    this.#skyState = skyStateFor(frame, date);
    const gl = this.#gl;
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT
      | (this.#cityStudy ? gl.DEPTH_BUFFER_BIT : 0));
    this.#sky(frame, 0);

    if (!this.#places.size || frame.phase === 'surveying') {
      this.#grid(this.#dummy, frame.survey, frame.view, 0, 1);
    } else if (frame.kind === 'place') {
      const layerByName = new Map(frame.layers.map(layer => [layer.name, layer]));
      for (const layer of frame.layers) {
        this.#sceneFor(layer.name, layer.amounts, layer.detail,
          frame.view, 1, false, null, frame.ambientTime, sceneAt);
      }
      // The survey is one page-stable sheet, not place content.  Drawing it
      // once per observer produced two differently elevated lattices during a
      // place change.  Keep source ownership through erase and the flat beat;
      // switch its data binding only when redraw begins, while the authored
      // frame.survey remains the sole ink/rise authority.
      const surveyName = frame.phase === 'redraw' ? frame.target : frame.source;
      const fallbackName = frame.layers.find(layer => this.#places.has(layer.name))?.name;
      const placeInk = Math.max(0,
        ...frame.layers.map(layer => layer.amounts.tile || 0));
      this.#gridFor(this.#places.has(surveyName) ? surveyName : fallbackName,
        frame.survey, frame.view, placeInk, 1, sceneAt);
      let weighted = frame.observer
        .map(item => ({ ...item, place: this.#places.get(item.name) }))
        .filter(item => item.place);
      if (!weighted.length) {
        const fallback = frame.layers.find(layer => this.#places.has(layer.name));
        if (fallback) weighted = [{ name: fallback.name, weight: 1,
          place: this.#places.get(fallback.name) }];
      }
      const total = weighted.reduce((sum, item) => sum + item.weight, 0) || 1;
      for (const item of weighted) {
        const layer = layerByName.get(item.name) || frame.layers[0];
        const alpha = item.weight / total;
        this.#fogFor(item.name, layer.amounts, layer.detail,
          frame.view, alpha, frame.ambientTime, sceneAt);
      }
    } else if (frame.kind === 'rewrite') {
      // One ownership front at a time. Pause a data refinement while an
      // explicitly authored topology/resolution rewrite is in flight.
      const upgrade = this.#upgradeAt(frame.place, sceneAt, true);
      const place = upgrade?.source || this.#places.get(frame.place);
      const front = frame.rewrite.replacement.tile;
      this.#terrain(place, frame.amounts, frame.detail, frame.sourceView,
        .20, 1, 0, 1, frame.ambientTime);
      this.#terrain(place, frame.amounts, frame.detail, frame.sourceView,
        frame.amounts.halo, 3, 0, 1, frame.ambientTime);
      this.#terrain(place, frame.amounts, frame.detail, frame.sourceView,
        1, 0, -1, front, frame.ambientTime);
      this.#terrain(place, frame.amounts, frame.detail, frame.targetView,
        1, 0, 1, front, frame.ambientTime);
      if (this.#cityStudy) {
        this.#city(place, frame.amounts, frame.detail,
          frame.sourceView, 1, 1);
        this.#hero(place, frame.amounts, frame.sourceView, 1, 1);
      } else {
        this.#terrain(place, frame.amounts, frame.detail, frame.sourceView,
          frame.amounts.massing, 4, 0, 1, frame.ambientTime);
      }
      this.#seams(place, frame.amounts, frame.sourceView, 1, -1, front);
      this.#seams(place, frame.amounts, frame.targetView, 1, 1, front);
      if (frame.rewrite.plan.kind === 'topology') {
        this.#grid(place, frame.survey, frame.sourceView, 1, 1, -1,
          frame.rewrite.replacement.grid);
        this.#grid(place, frame.survey, frame.targetView, 1, 1, 1,
          frame.rewrite.replacement.grid);
      } else {
        this.#grid(place, frame.survey, frame.sourceView, 1);
      }
      this.#ink(place, frame.amounts, frame.detail, frame.view,
        1, frame.ambientTime, this.#settledAdmission(place));
      this.#fog(place, frame.amounts, frame.detail, frame.view, 1, frame.ambientTime);
    } else {
      this.#sceneFor(frame.place, frame.amounts, frame.detail, frame.view,
        1, true, frame.survey, frame.ambientTime, sceneAt);
      this.#fogFor(frame.place, frame.amounts, frame.detail,
        frame.view, 1, frame.ambientTime, sceneAt);
    }

    this.#sky(frame, 1);
    const elapsed = performance.now() - began;
    this.#frameTimes.push(elapsed);
    if (this.#frameTimes.length > 180) this.#frameTimes.shift();
  }
}
