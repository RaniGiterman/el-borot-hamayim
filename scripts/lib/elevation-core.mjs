/**
 * Elevation from a terrain model, for the ingest. Pure functions (no I/O), so they're unit-tested.
 *
 * Source: AWS Terrain Tiles ("terrarium" encoding, Mapzen; SRTM, GMTED2010, ETOPO1 and
 * others — https://registry.opendata.aws/terrain-tiles/). At zoom 12 a pixel is ~33 m
 * at Israel's latitude, close to the underlying ~30 m SRTM resolution.
 *
 * Gain from a DEM is noisy: summing every up-step overstates climbing by ~50%.
 * We sample every SAMPLE_M metres, smooth with a moving average, and count a climb
 * or descent only once it exceeds HYSTERESIS_M. Checked against the one published
 * figure in the catalog (Yam le-Yam, 1,560 m): within 6%.
 */

export const DEM_ZOOM = 12;
export const DEM_TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export const DEM_SOURCE = "AWS Terrain Tiles (Mapzen): SRTM, GMTED2010, ETOPO1";
export const SAMPLE_M = 30;
export const SMOOTH_WINDOW = 5;
export const HYSTERESIS_M = 5;
export const PROFILE_POINTS = 120;

const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;

export function havKm(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Points every `stepM` metres along a line, with their distance from the start (km). Always ends on the last point. */
export function densify(line, stepM = SAMPLE_M) {
  const out = [];
  if (!line || line.length < 2) return out;
  const step = stepM / 1000;
  let along = 0;
  let next = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const seg = havKm(a, b);
    while (seg > 0 && next <= along + seg) {
      const t = (next - along) / seg;
      out.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], km: next });
      next += step;
    }
    along += seg;
  }
  if (!out.length || out[out.length - 1].km < along - 1e-6) out.push({ p: line[line.length - 1], km: along });
  return out;
}

/** Tile x/y and the fractional pixel inside it for a lon/lat at zoom z (256 px tiles). */
export function tilePixel(lon, lat, z = DEM_ZOOM) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const s = Math.sin(rad(lat));
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return { tx, ty, px: (x - tx) * 256, py: (y - ty) * 256 };
}

/** Terrarium RGB → metres. */
export const decodeTerrarium = (r, g, b) => r * 256 + g + b / 256 - 32768;

/**
 * Bilinear elevation at a point. `getTile(tx, ty)` returns RGBA bytes of a 256×256 tile,
 * or null. Pixels past a tile edge are clamped to it (well under a metre at this zoom).
 */
export function elevationAt(lon, lat, getTile, z = DEM_ZOOM) {
  const { tx, ty, px, py } = tilePixel(lon, lat, z);
  const data = getTile(tx, ty);
  if (!data) return null;
  const clamp = (v) => Math.min(255, Math.max(0, v));
  const x0 = clamp(Math.floor(px - 0.5));
  const y0 = clamp(Math.floor(py - 0.5));
  const x1 = clamp(x0 + 1);
  const y1 = clamp(y0 + 1);
  const fx = Math.min(1, Math.max(0, px - 0.5 - x0));
  const fy = Math.min(1, Math.max(0, py - 0.5 - y0));
  const at = (x, y) => {
    const i = (y * 256 + x) * 4;
    return decodeTerrarium(data[i], data[i + 1], data[i + 2]);
  };
  const top = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const bot = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
  return top * (1 - fy) + bot * fy;
}

/** Every tile the sample points of these lines fall in, as "x/y" keys. */
export function tilesFor(lines, z = DEM_ZOOM) {
  const keys = new Set();
  for (const l of lines)
    for (const { p } of densify(l)) {
      const { tx, ty } = tilePixel(p[0], p[1], z);
      keys.add(`${tx}/${ty}`);
    }
  return [...keys];
}

export function smooth(values, window = SMOOTH_WINDOW) {
  if (window <= 1) return values.slice();
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(values.length - 1, i + half); j++) {
      s += values[j];
      n++;
    }
    return s / n;
  });
}

/** Total climb and descent, counting a change only once it exceeds `threshold` metres. */
export function gainLoss(values, threshold = HYSTERESIS_M) {
  let gain = 0;
  let loss = 0;
  if (!values.length) return { gain, loss };
  let ref = values[0];
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - ref;
    if (d >= threshold) {
      gain += d;
      ref = values[i];
    } else if (d <= -threshold) {
      loss -= d;
      ref = values[i];
    }
  }
  return { gain, loss };
}

/** At most `n` evenly spaced points, always including the first and last. */
export function downsample(points, n = PROFILE_POINTS) {
  if (points.length <= n) return points;
  const out = [];
  for (let i = 0; i < n; i++) out.push(points[Math.round((i * (points.length - 1)) / (n - 1))]);
  return out;
}

/**
 * Elevation summary for a route made of one or more lines, measured in order. Gaps
 * between lines aren't walked, so they add no climb. Null if any sample has no tile.
 * profile: [km from start, metres][], at most PROFILE_POINTS points.
 */
export function elevationSummary(lines, getTile, z = DEM_ZOOM) {
  let gain = 0;
  let loss = 0;
  let min = Infinity;
  let max = -Infinity;
  let offset = 0;
  const profile = [];
  for (const l of lines) {
    const pts = densify(l);
    if (pts.length < 2) continue;
    const raw = [];
    for (const { p } of pts) {
      const e = elevationAt(p[0], p[1], getTile, z);
      if (e == null || !Number.isFinite(e)) return null;
      raw.push(e);
    }
    const sm = smooth(raw);
    const gl = gainLoss(sm);
    gain += gl.gain;
    loss += gl.loss;
    for (let i = 0; i < sm.length; i++) {
      min = Math.min(min, sm[i]);
      max = Math.max(max, sm[i]);
      profile.push([offset + pts[i].km, sm[i]]);
    }
    offset += pts[pts.length - 1].km;
  }
  if (!profile.length) return null;
  return {
    gainM: Math.round(gain),
    lossM: Math.round(loss),
    minM: Math.round(min),
    maxM: Math.round(max),
    profile: downsample(profile).map(([k, e]) => [+k.toFixed(2), Math.round(e)]),
  };
}
