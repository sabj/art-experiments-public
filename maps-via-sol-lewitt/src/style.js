import { fogWeatherFor } from './fog-weather.js';

const BAY_WEATHER = fogWeatherFor('redwood-city');

export const STYLE = Object.freeze({
  land: Object.freeze([
    [44, 58, 48], [62, 78, 62], [86, 98, 74], [122, 126, 92],
    [158, 152, 116], [196, 190, 164], [226, 224, 214],
  ]),
  waterDeep: [16, 42, 82],
  waterShoal: [96, 140, 162],
  ink: [201, 214, 228],
  warmInk: [95, 70, 50],
  paperNight: [9, 18, 31],
  paperDay: [145, 158, 161],
  roadWidths: [1.55, 1.15, .88, .66, .48, .40],
  roadAlpha: [1, .9, .74, .58, .44, .34],
  coastBands: [1, .72, .50, .33],
  coastWidths: [1, .92, .86, .8],
  // Prioritize crisp geography with AA at the user's revised 30 Hz target.
  // Keep one backing size throughout gestures; only viewport changes resize it.
  pixelBudget: 4_000_000,
  // Compatibility renderers shade on the CPU. Preserve every authored layer
  // and motion lane, but keep their backing store near CSS-pixel resolution so
  // the UI remains interruptible instead of becoming technically alive but
  // unusable. Native ANGLE/Metal/D3D paths never use these caps.
  softwarePixelBudget: 800_000,
});

export const DEFAULT_VIEW = Object.freeze({
  zoom: 3.05,
  rotation: 0,
  pitch: .52,
  elevation: .48,
  hour: 21,
  liveTime: true,
  fog: BAY_WEATHER.density,
  fogDepth: BAY_WEATHER.depth,
  fogWindTurns: BAY_WEATHER.windFrom,
  fogWindSpeed: BAY_WEATHER.windSpeed,
  fogPattern: 0,
  fogMotion: 1,
  topBlur: .72,
  focusBoundary: 0,
  streetInk: 1,
  offplateInk: 1.35,
  coastInk: 1,
  contourInk: 1,
  hachureInk: .72,
  isobathInk: 1,
  waveInk: 1,
  plateWeight: 1,
  topology: 'hex',
  resolution: 256,
});
