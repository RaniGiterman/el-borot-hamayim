/**
 * Post-processing applied to the final trail list, whether it came from a fresh import
 * or from the snapshot:
 *  - cut a trail's line into its official segments at catalogued boundary points;
 *  - elevation (climb, descent, low/high point, profile) from a terrain model.
 */
import { havKm } from "./elevation-core.mjs";

const K = Math.cos((31.5 * Math.PI) / 180);

/** Nearest point on a polyline: distance off it (km) and position along it (km). */
export function project(line, p) {
  let best = { off: Infinity, along: 0 };
  let along = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const dx = (b[0] - a[0]) * K;
    const dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    let t = L ? ((p[0] - a[0]) * K * dx + (p[1] - a[1]) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const off = havKm(q, p);
    const seg = havKm(a, b);
    if (off < best.off) best = { off, along: along + seg * t };
    along += seg;
  }
  return best;
}

/** Cut a line at positions along it (km, ascending). Returns cuts.length + 1 pieces. */
export function cutLine(line, cuts) {
  const pieces = [];
  let cur = [line[0]];
  let along = 0;
  let c = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const seg = havKm(a, b);
    while (c < cuts.length && cuts[c] <= along + seg) {
      const t = seg ? (cuts[c] - along) / seg : 0;
      const q = [+(a[0] + (b[0] - a[0]) * t).toFixed(5), +(a[1] + (b[1] - a[1]) * t).toFixed(5)];
      cur.push(q);
      pieces.push(cur);
      cur = [q];
      c++;
    }
    cur.push(b);
    along += seg;
  }
  pieces.push(cur);
  while (pieces.length < cuts.length + 1) pieces.push([]);
  // Drop repeated points where a cut fell exactly on a vertex.
  return pieces.map((p) => p.filter((pt, i) => i === 0 || pt[0] !== p[i - 1][0] || pt[1] !== p[i - 1][1]));
}

const lineKm = (l) => l.reduce((acc, p, i) => (i ? acc + havKm(l[i - 1], p) : 0), 0);
function bbox(lines) {
  let b = [180, 90, -180, -90];
  for (const l of lines) for (const [x, y] of l) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b.map((v) => +v.toFixed(5));
}

/**
 * Gives official segments their own lines by cutting the trail line at catalogued boundary
 * points. Only when: the segments have no geometry yet, the trail is one continuous line,
 * there is one point per boundary, every point lies within `maxOffKm` of the line, and the
 * points fall in segment order (in either direction). Returns a note for the report.
 */
export function splitAtBoundaries(trail, boundaries, { maxOffKm = 1.0 } = {}) {
  const pts = boundaries?.points;
  if (!pts?.length) return null;
  if (trail.segments.some((s) => s.lines.length)) return "segments already have geometry — not split";
  if (trail.lines.length !== 1) return `trail line is in ${trail.lines.length} pieces — not split`;
  if (pts.length !== trail.segments.length - 1) return `expected ${trail.segments.length - 1} boundary points, got ${pts.length} — not split`;
  let line = trail.lines[0];
  const sorted = [...pts].sort((a, b) => a.after - b.after);
  let proj = sorted.map((b) => ({ ...b, ...project(line, b.lonLat) }));
  const far = proj.find((b) => b.off > maxOffKm);
  if (far) return `${far.label} is ${far.off.toFixed(2)} km off the line — not split`;
  const inc = proj.every((b, i) => !i || b.along > proj[i - 1].along);
  const dec = proj.every((b, i) => !i || b.along < proj[i - 1].along);
  if (!inc && !dec) return "boundary points are out of order along the line — not split";
  if (dec) {
    line = [...line].reverse();
    proj = sorted.map((b) => ({ ...b, ...project(line, b.lonLat) }));
  }
  const pieces = cutLine(line, proj.map((b) => b.along));
  trail.segments = trail.segments.map((s, i) => {
    const l = pieces[i];
    if (!l || l.length < 2) return s;
    return { ...s, computedKm: +lineKm(l).toFixed(2), lines: [l], bbox: bbox([l]), geometrySource: "split-at-boundaries" };
  });
  return `split into ${trail.segments.length} segments${dec ? " (line reversed to segment order)" : ""}`;
}

/** Adds `elevation` to every trail and segment that has a line. Returns counts for the report. */
export async function addElevation(trails, dem, log = () => {}) {
  let trailCount = 0;
  let segCount = 0;
  for (const t of trails) {
    try {
      const e = await dem.summarize(t.lines);
      if (e) {
        t.elevation = e;
        trailCount++;
      }
      for (const s of t.segments) {
        if (!s.lines.length) continue;
        // A whole-trail segment shares the trail's numbers; its profile is already on the trail.
        const se = t.segments.length === 1 ? e : await dem.summarize(s.lines);
        if (!se) continue;
        s.elevation = t.segments.length === 1 ? { gainM: se.gainM, lossM: se.lossM, minM: se.minM, maxM: se.maxM, profile: null } : se;
        segCount++;
      }
    } catch (err) {
      log(`elevation ${t.id}: ${err?.message || err}`);
    }
  }
  return { trails: trailCount, segments: segCount };
}
