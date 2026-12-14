const BINS = 256;
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

// Keep the wire packets intact. Bucket the retained roads once, at upload,
// so an unfinished crawl submits only its visible prefix to the GPU.
export const prepareRoads = source => {
  const count = source.length / 8;
  const counts = new Uint32Array(BINS);
  let extent = .000001;
  for (let i = 0; i < source.length; i += 8) {
    extent = Math.max(extent, source[i + 2], source[i + 6]);
  }
  const bucket = index => Math.floor(clamp(
    Math.min(source[index + 2], source[index + 6]) / extent, 0, 1) * (BINS - 1));
  for (let i = 0; i < source.length; i += 8) counts[bucket(i)]++;
  const ends = new Uint32Array(BINS);
  const offsets = new Uint32Array(BINS);
  let total = 0;
  for (let bin = 0; bin < BINS; bin++) {
    offsets[bin] = total;
    total += counts[bin];
    ends[bin] = total;
  }
  const values = new Float32Array(count * 8);
  for (let i = 0; i < source.length; i += 8) {
    const at = offsets[bucket(i)]++ * 8;
    const reverse = source[i + 2] > source[i + 6];
    const first = i + (reverse ? 4 : 0);
    const second = i + (reverse ? 0 : 4);
    for (let component = 0; component < 4; component++) {
      values[at + component] = source[first + component];
      values[at + 4 + component] = source[second + component];
    }
    // Leave room for the shader's .11-wide pen front to finish every street.
    const start = values[at + 2], end = values[at + 6];
    values[at + 2] = start < 0 ? -1 : clamp(start / extent, 0, 1) * .89;
    values[at + 6] = end < 0 ? -1 : clamp(end / extent, 0, 1) * .89;
  }
  return { values, ends };
};

export const roadCountAt = (ends, amount) => amount <= 0 ? 0
  : ends[Math.floor(clamp(amount / .89, 0, 1) * (BINS - 1))];

// Time is accumulated only while this place is being drawn. A late download,
// background tab, or revisit cannot consume or restart its remaining crawl.
export const advanceRoadTail = (clock, now, visible) => {
  if (clock.lastAt !== null && visible) {
    clock.elapsed += clamp(now - clock.lastAt, 0, 64);
  }
  clock.lastAt = now;
  const t = clamp(clock.elapsed / 12000, 0, 1);
  return t * t * (3 - 2 * t);
};

// Extend a retained water route only through confidently wet samples. This
// uses the existing mask once at upload; no per-frame routing or new data.
const sailingRoute = (route, place) => {
  if (!place?.wet || !place.grid || !place.span) return route;
  const { wet, grid, span } = place;
  const waterAt = (x, y) => {
    const u = (x / span + .5) * grid - .5;
    const v = (.5 - y / span) * grid - .5;
    const ix = Math.floor(u), iy = Math.floor(v);
    if (ix < 0 || iy < 0 || ix >= grid - 1 || iy >= grid - 1) return false;
    return Math.min(wet[iy * grid + ix], wet[iy * grid + ix + 1],
      wet[(iy + 1) * grid + ix], wet[(iy + 1) * grid + ix + 1]) >= 192;
  };
  const x = (route[0] + route[2]) / 2, y = (route[1] + route[3]) / 2;
  if (!waterAt(x, y)) return route;
  const step = Math.min(50, span / grid / 4);
  const reach = Math.min(1800, span * .04);
  let best = route, longest = Math.hypot(route[2] - route[0], route[3] - route[1]);
  for (let direction = 0; direction < 4; direction++) {
    const angle = direction * Math.PI / 4;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const ends = [-1, 1].map(sign => {
      let distance = 0;
      while (distance + step <= reach && waterAt(x + dx * sign * (distance + step),
        y + dy * sign * (distance + step))) distance += step;
      return distance * sign;
    });
    if (ends[1] - ends[0] <= longest) continue;
    longest = ends[1] - ends[0];
    best = [x + dx * ends[0], y + dy * ends[0], x + dx * ends[1],
      y + dy * ends[1], route[4], route[5], 0];
  }
  return best;
};

export const selectSailboats = (travellers, limit = 3, place = null) => {
  if (place?.name === 'redwood-city' && place.wet) {
    // Authored local-metre anchors: SF waterfront (37.805, -122.38),
    // South Bay (37.52, -122.16), Pacific offshore (37.68, -122.56).
    // The existing wet-mask route builder keeps each whole journey on water.
    const anchors = [[-12685, 35362, .25], [6749, 3848, .61], [-28585, 21540, .83]];
    const routes = anchors.map(([x, y, phase]) =>
      sailingRoute([x, y, x, y, phase, 1, 0], place))
      .filter(route => Math.hypot(route[2] - route[0], route[3] - route[1]) >= 250);
    return new Float32Array(routes.slice(0, Math.max(0, limit)).flatMap(route => [...route]));
  }
  const routes = [];
  for (let i = 0; i < travellers.length; i += 14) {
    if (travellers[i + 5] <= .5) continue;
    const route = sailingRoute(travellers.subarray(i, i + 7), place);
    if (place && Math.hypot(route[2] - route[0], route[3] - route[1]) < 250) continue;
    routes.push(route);
  }
  routes.sort((a, b) => (a[0] + a[2]) ** 2 + (a[1] + a[3]) ** 2
    - (b[0] + b[2]) ** 2 - (b[1] + b[3]) ** 2);
  const selected = [];
  // Anchor one boat centrally, then maximize separation from those chosen.
  while (routes.length && selected.length < limit) {
    let best = 0, bestDistance = -1;
    for (let i = 0; selected.length && i < routes.length; i++) {
      const distance = Math.min(...selected.map(other => Math.hypot(
        (routes[i][0] + routes[i][2] - other[0] - other[2]) / 2,
        (routes[i][1] + routes[i][3] - other[1] - other[3]) / 2)));
      if (distance > bestDistance) { bestDistance = distance; best = i; }
    }
    if (selected.length && bestDistance < 900) break;
    selected.push(routes.splice(best, 1)[0]);
  }
  return new Float32Array(selected.flatMap(route => [...route]));
};
