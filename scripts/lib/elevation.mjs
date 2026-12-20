// Cumulative elevation estimate from SRTM 30 m via the free, keyless OpenTopoData API (≤1 req/s, ≤1000/day).
// Results are cached in data/snapshot/elevation.json so builds rarely call the API. Always labelled an estimate.
const API = "https://api.opentopodata.org/v1/srtm30m";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function samplePoints(lines, n = 100) {
  const pts = lines.flat();
  if (pts.length <= n) return pts;
  const out = [];
  for (let i = 0; i < n; i++) out.push(pts[Math.round((i * (pts.length - 1)) / (n - 1))]);
  return out;
}

/** Gain/loss with a hysteresis threshold so DEM noise on flat ground isn't counted. */
export function gainLoss(elev, threshold = 4) {
  let gain = 0,
    loss = 0,
    ref = elev[0];
  for (const e of elev.slice(1)) {
    if (e == null || ref == null) continue;
    const d = e - ref;
    if (d >= threshold) {
      gain += d;
      ref = e;
    } else if (d <= -threshold) {
      loss -= d;
      ref = e;
    }
  }
  return { gain: Math.round(gain), loss: Math.round(loss) };
}

export function makeElevation(getJson, cache, { maxCalls = 250 } = {}) {
  let calls = 0;
  return async function elevation(key, lines) {
    if (cache[key]) return cache[key];
    if (calls >= maxCalls) return null;
    const pts = samplePoints(lines, 100);
    if (pts.length < 4) return null;
    calls++;
    try {
      const res = await getJson(`${API}?locations=${pts.map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join("|")}`);
      await sleep(1100);
      const elev = (res.results || []).map((r) => (typeof r.elevation === "number" ? r.elevation : null));
      if (elev.filter((e) => e != null).length < pts.length * 0.8) return null;
      const gl = gainLoss(elev);
      cache[key] = { ...gl, src: "SRTM30m", n: pts.length };
      return cache[key];
    } catch {
      await sleep(1100);
      return null;
    }
  };
}
