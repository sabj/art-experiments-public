// Manually normalized 2026-08-25 23:56Z METAR snapshot. This small
// record is the acquisition seam: a Worker can replace it without changing
// fog geography, shaders, choreography, or controls.
const SOURCE = 'AviationWeather.gov METAR';
const OBSERVATION = Object.freeze({
  observedAt: '2026-08-25T23:56:00Z', condition: 'low coastal stratus',
  density: .52, depth: 185, windFrom: 340 / 360, windSpeed: .56,
  stations: 'KHAF KSFO KOAK KSQL KSJC',
});

export const FOG_OBSERVATION_SOURCE = SOURCE;
export const fogWeatherFor = place => place === 'redwood-city' ? OBSERVATION : null;
