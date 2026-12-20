import type { BBox, Line, TrackPoint } from "./types";

const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function lineKm(l: [number, number][]): number {
  let d = 0;
  for (let i = 1; i < l.length; i++) d += haversineKm(l[i - 1], l[i]);
  return d;
}

export function bboxOf(lines: [number, number][][]): BBox | null {
  let b: BBox | null = null;
  for (const l of lines)
    for (const [x, y] of l) {
      if (!b) b = [x, y, x, y];
      else b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    }
  return b;
}

export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

export interface TrackStats {
  distanceKm: number;
  movingMs: number;
  points: number;
}

/** Max plausible walking/hiking speed used to reject GPS jumps (km/h). */
export const MAX_PLAUSIBLE_KMH = 20;
export const MAX_ACCURACY_M = 50;

/**
 * Filters noisy GPS samples: drops poor-accuracy fixes and implausible jumps.
 * Returns the cleaned track. Pure and deterministic for testing.
 */
export function cleanTrack(points: TrackPoint[]): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (const p of points) {
    if (p[3] != null && p[3] > MAX_ACCURACY_M) continue;
    const prev = out[out.length - 1];
    if (prev) {
      const km = haversineKm([prev[0], prev[1]], [p[0], p[1]]);
      const h = Math.max(1, p[2] - prev[2]) / 3_600_000;
      if (km / h > MAX_PLAUSIBLE_KMH) continue;
      if (km < 0.003) continue; // < 3 m: jitter while standing
    }
    out.push(p);
  }
  return out;
}

export function trackDistanceKm(t: TrackPoint[]): number {
  return lineKm(t.map((p) => [p[0], p[1]] as [number, number]));
}

/** Pace in minutes per km, or null if not meaningful. */
export function paceMinPerKm(ms: number, km: number): number | null {
  if (km < 0.05 || ms <= 0) return null;
  return ms / 60000 / km;
}

export function formatPace(p: number | null): string {
  if (p == null || !isFinite(p)) return "—";
  const m = Math.floor(p);
  const s = Math.round((p - m) * 60);
  return `${m}:${String(s === 60 ? 0 : s).padStart(2, "0")}`;
}

export function formatDuration(min: number | null | undefined): string {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} דק׳`;
  return m ? `${h}:${String(m).padStart(2, "0")} ש׳` : `${h} ש׳`;
}

export function formatElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export function formatKm(km: number | null | undefined, digits = 1): string {
  if (km == null) return "—";
  return km >= 100 ? Math.round(km).toLocaleString("he-IL") : km.toFixed(digits);
}

/**
 * Approximate fraction of a segment's geometry that lies within `toleranceKm`
 * of a recorded track. Used only to *suggest* segments after a GPS/GPX hike.
 */
export function coverage(lines: Line[], track: [number, number][], toleranceKm = 0.15): number {
  if (!lines.length || track.length < 2) return 0;
  const tb = bboxOf([track]);
  if (!tb) return 0;
  const pad = toleranceKm / 100;
  let total = 0,
    hit = 0;
  for (const l of lines) {
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      total++;
      if (p[0] < tb[0] - pad || p[0] > tb[2] + pad || p[1] < tb[1] - pad || p[1] > tb[3] + pad) continue;
      for (let j = 0; j < track.length; j++) {
        if (haversineKm(p, track[j]) <= toleranceKm) {
          hit++;
          break;
        }
      }
    }
  }
  return total ? hit / total : 0;
}

/** Drop the first and last `fraction` of a line's length — used to hide home/trailhead in public cards. */
export function trimEnds(line: [number, number][], fraction = 0.1): [number, number][] {
  if (line.length < 4) return line;
  const total = lineKm(line);
  const cut = total * fraction;
  let acc = 0,
    start = 0,
    end = line.length - 1;
  for (let i = 1; i < line.length; i++) {
    acc += haversineKm(line[i - 1], line[i]);
    if (acc >= cut) {
      start = i;
      break;
    }
  }
  acc = 0;
  for (let i = line.length - 1; i > 0; i--) {
    acc += haversineKm(line[i - 1], line[i]);
    if (acc >= cut) {
      end = i - 1;
      break;
    }
  }
  return end > start ? line.slice(start, end + 1) : line;
}

export function parseGpx(xml: string): TrackPoint[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("קובץ GPX לא תקין");
  const nodes = [...Array.from(doc.getElementsByTagName("trkpt")), ...Array.from(doc.getElementsByTagName("rtept"))];
  const pts: TrackPoint[] = [];
  nodes.forEach((n, i) => {
    const lat = parseFloat(n.getAttribute("lat") || "");
    const lon = parseFloat(n.getAttribute("lon") || "");
    if (!isFinite(lat) || !isFinite(lon)) return;
    const t = n.getElementsByTagName("time")[0]?.textContent;
    const ms = t ? Date.parse(t) : NaN;
    pts.push([lon, lat, isFinite(ms) ? ms : i * 1000]);
  });
  if (pts.length < 2) throw new Error("לא נמצאו נקודות מסלול בקובץ");
  return pts;
}
