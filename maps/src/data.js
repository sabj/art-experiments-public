const FLOAT_FIELDS = Object.freeze([
  'roadsMajor', 'roadsMinor', 'coast', 'contours', 'isobaths', 'hachures', 'cityEdge',
  'waves', 'travellers', 'tileGlimmers', 'frontierGlimmers',
  'boundaryGlimmers', 'focusBoundary',
]);
const SURFACE_FIELDS = Object.freeze([
  'elevation', 'wet', 'marine', 'depth', 'plate', 'focus', 'drawn',
]);
const TIERS = Object.freeze(['base', 'detail', 'tail']);
const EMPTY_FLOATS = new Float32Array(0);

const align4 = value => (value + 3) & ~3;
const compressedPlace = url => /\.gz(?:[?#]|$)/.test(url);
const rawPlaceUrl = url => url.replace(/\.gz(?=[?#]|$)/, '');
const gzipBuffer = buffer => {
  const bytes = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  return bytes[0] === 0x1f && bytes[1] === 0x8b;
};

const fetchBuffer = async url => {
  const compressed = compressedPlace(url);
  const fallbackUrl = compressed ? rawPlaceUrl(url) : url;
  let response = await fetch(url);
  if (!response.ok && compressed) response = await fetch(fallbackUrl);
  if (!response.ok) {
    throw new Error(`Unable to load geography ${url}: ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  if (!gzipBuffer(buffer)) return buffer;
  try {
    if (typeof DecompressionStream !== 'function') throw new Error('gzip unsupported');
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).arrayBuffer();
  } catch (_) {
    if (!compressed) throw new Error(`Unable to decode geography ${url}`);
    const raw = await fetch(fallbackUrl);
    if (!raw.ok) {
      throw new Error(`Unable to load geography ${fallbackUrl}: ${raw.status}`);
    }
    return raw.arrayBuffer();
  }
};

const decodePacket = buffer => {
  const view = new DataView(buffer);
  const headerBytes = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(
    new Uint8Array(buffer, 4, headerBytes),
  ));
  const bodyAt = align4(4 + headerBytes);
  const fields = {};
  for (const [key, entry] of Object.entries(header.entries)) {
    const offset = bodyAt + entry.offset;
    fields[key] = entry.type === 'f32'
      ? new Float32Array(buffer, offset, entry.byteLength / 4)
      : new Uint8Array(buffer, offset, entry.byteLength);
  }
  return Object.freeze({ header: Object.freeze(header), fields: Object.freeze(fields) });
};

const packetField = (packets, key) => {
  for (let index = TIERS.length - 1; index >= 0; index--) {
    const value = packets.get(TIERS[index])?.fields[key];
    if (value) return value;
  }
  return null;
};

const assembledPlace = packets => {
  const base = packets.get('base');
  if (!base) throw new Error('A place cannot render without its base packet.');
  const detail = packets.get('detail');
  const tail = packets.get('tail');
  const city = packets.get('city');
  const header = detail?.header || base.header;
  const level = tail ? 2 : detail ? 1 : 0;
  const field = key => packetField(packets, key);
  const grid = header.grid;
  const surroundGrid = header.surroundGrid;
  const zero = size => new Uint8Array(size * size);
  const place = {
    name: header.name,
    label: header.label,
    tier: level === 0 ? 'sketch' : TIERS[level],
    level,
    renderResolution: level ? 256 : grid,
    origin: Object.freeze(header.origin || [0, 0]),
    span: header.span || 100000,
    grid,
    sea: header.sea,
    minM: header.minM,
    rangeM: header.rangeM,
    depthFloorM: header.depthFloorM ?? Math.max(1, Math.abs(header.minM || 1)),
    waterToneM: header.waterToneM ?? Math.max(1, Math.abs(header.minM || 1)),
    waterRelief: header.waterRelief ?? 0,
  };
  for (const key of SURFACE_FIELDS) place[key] = field(key) || zero(grid);
  place.fog = Object.freeze({
    grid: base.header.fogGrid || 64,
    values: field('fog') || zero(base.header.fogGrid || 64),
  });
  place.massing = Object.freeze({
    grid: tail?.header.massingGrid || 2,
    values: field('massing') || zero(tail?.header.massingGrid || 2),
  });
  place.surround = Object.freeze({
    origin: place.origin,
    grid: surroundGrid,
    span: header.surroundSpan,
    sea: header.surroundSea,
    minM: header.surroundMinM,
    rangeM: header.surroundRangeM,
    depthFloorM: header.surroundDepthFloorM
      ?? Math.max(1, Math.abs(header.surroundMinM || 1)),
    waterToneM: header.waterToneM ?? Math.max(1, Math.abs(header.minM || 1)),
    waterRelief: header.waterRelief ?? 0,
    ...Object.fromEntries(SURFACE_FIELDS.map(key => [key,
      field(`surround${key[0].toUpperCase()}${key.slice(1)}`) || zero(surroundGrid)])),
    fog: Object.freeze({
      grid: base.header.surroundFogGrid || 64,
      values: field('surroundFog') || zero(base.header.surroundFogGrid || 64),
    }),
  });
  for (const key of FLOAT_FIELDS) place[key] = field(key) || EMPTY_FLOATS;
  // The optional city sidecar can arrive early, but it joins the visible
  // place only at the existing detail/tail handoffs. Production never asks
  // for this packet and therefore pays neither its wire bytes nor GPU buffers.
  place.cityCoarse = detail ? city?.fields.cityCoarse || EMPTY_FLOATS : EMPTY_FLOATS;
  place.cityFine = tail ? city?.fields.cityFine || EMPTY_FLOATS : EMPTY_FLOATS;
  place.heroVertices = detail
    ? city?.fields.heroVertices || EMPTY_FLOATS : EMPTY_FLOATS;
  place.heroAnchors = detail
    ? city?.fields.heroAnchors || EMPTY_FLOATS : EMPTY_FLOATS;
  return Object.freeze(place);
};

const tierUrl = (entry, tier) => {
  if (typeof entry === 'string') return tier === 'base' ? entry : null;
  return entry?.[tier] || null;
};

export class PlaceStore {
  #manifest;
  #places = new Map();
  #packets = new Map();
  #inflight = new Map();

  constructor(manifest = globalThis.LeanPlateManifest) {
    if (!manifest) throw new Error('The generated place manifest did not load.');
    this.#manifest = Object.freeze({ ...manifest });
  }

  get names() { return Object.freeze(Object.keys(this.#manifest)); }
  get(name) { return this.#places.get(name) || null; }
  has(name) { return this.#places.has(name); }

  async #loadTier(name, tier) {
    if (!(name in this.#manifest)) throw new Error(`Unknown place: ${name}`);
    if (tier !== 'base' && !this.#packets.get(name)?.has('base')) await this.load(name);
    const packets = this.#packets.get(name);
    if (packets?.has(tier)) return this.#places.get(name);
    const url = tierUrl(this.#manifest[name], tier);
    if (!url) return this.#places.get(name) || null;
    const key = `${name}:${tier}`;
    if (!this.#inflight.has(key)) {
      const pending = fetchBuffer(url).then(decodePacket).then(packet => {
        const placePackets = this.#packets.get(name) || new Map();
        placePackets.set(tier, packet);
        this.#packets.set(name, placePackets);
        const place = assembledPlace(placePackets);
        this.#places.set(name, place);
        this.#inflight.delete(key);
        return place;
      }, error => {
        this.#inflight.delete(key);
        throw error;
      });
      this.#inflight.set(key, pending);
    }
    return this.#inflight.get(key);
  }

  load(name) {
    if (this.#packets.get(name)?.has('base')) return Promise.resolve(this.#places.get(name));
    return this.#loadTier(name, 'base');
  }

  loadDetail(name) { return this.#loadTier(name, 'detail'); }
  loadTail(name) { return this.#loadTier(name, 'tail'); }
  loadCity(name) { return this.#loadTier(name, 'city'); }
}
