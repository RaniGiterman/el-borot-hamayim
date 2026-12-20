// LOCAL DEMO ONLY. Writes clearly-labelled synthetic geometry so the UI can be
// exercised without network access. Production builds overwrite it via ingest.
import fs from "node:fs";
const cat = JSON.parse(fs.readFileSync("data/catalog.json", "utf8"));
const anchors = {
  "israel-national-trail": [[35.75, 33.28], [34.95, 29.55], "national"],
  "golan-trail": [[35.77, 33.3], [35.66, 32.72], "golan"],
  "yam-le-yam": [[35.1, 33.05], [35.52, 32.85], "galilee"],
  "sovev-kinneret": [[35.53, 32.86], [35.57, 32.72], "galilee"],
  "jerusalem-trail": [[35.13, 31.76], [35.24, 31.78], "jerusalem"],
  "gospel-trail": [[35.29, 32.68], [35.57, 32.88], "galilee"],
};
const wave = (a, b, n, amp, seed) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, nx = -(b[1] - a[1]), ny = b[0] - a[0], L = Math.hypot(nx, ny) || 1;
  const w = Math.sin(t * Math.PI * 5 + seed) * amp + Math.sin(t * Math.PI * 13 + seed * 2) * amp * 0.3;
  return [+(a[0] + (b[0] - a[0]) * t + (nx / L) * w).toFixed(5), +(a[1] + (b[1] - a[1]) * t + (ny / L) * w).toFixed(5)];
});
const km = (l) => l.reduce((s, p, i) => i ? s + Math.hypot((p[0] - l[i-1][0]) * 94.5, (p[1] - l[i-1][1]) * 111) : 0, 0);
const bb = (l) => [Math.min(...l.map(p => p[0])), Math.min(...l.map(p => p[1])), Math.max(...l.map(p => p[0])), Math.max(...l.map(p => p[1]))];
const trails = cat.trails.map((c, ti) => {
  const [a, b, region] = anchors[c.id];
  const off = c.official.segments ?? Array.from({ length: c.id === "israel-national-trail" ? 8 : 1 }, (_, i) => ({ n: i + 1, nameHe: c.id === "israel-national-trail" ? `מקטע הדגמה ${i + 1}` : "המסלול כולו", difficulty: c.official.difficulty ?? null }));
  const full = wave(a, b, off.length * 30, c.id === "israel-national-trail" ? 0.08 : 0.02, ti);
  const segments = off.map((s, i) => {
    const l = full.slice(i * 30, i * 30 + 31);
    return { id: `${c.id}-${s.n}`, n: s.n, nameHe: s.nameHe, difficulty: s.difficulty ?? null, difficultyNote: s.difficultyNote ?? null, officialKm: null, computedKm: +km(l).toFixed(2), lines: [l], bbox: bb(l), geometrySource: "demo" };
  });
  return { id: c.id, nameHe: c.nameHe, nameEn: c.nameEn, kind: c.kind, curated: true, region, official: { ...c.official, segments: undefined }, sources: c.sources, safety: c.safety, osm: null, computedKm: +km(full).toFixed(1), bbox: bb(full), lines: [full], segmentsNote: c.official.segmentsNote ?? null, segments, verifiedAt: cat.verifiedAt };
});
const report = { generatedAt: new Date().toISOString(), source: "DEMO", license: "synthetic", ok: false, endpoint: null, osmRelations: 0, catalogMatched: [], catalogUnmatched: trails.map(t => ({ id: t.id })), notImported: cat.notImported, routes: 0, segments: 0, segmentsWithGeometry: 0, error: "demo data" };
fs.mkdirSync("public/data", { recursive: true });
fs.writeFileSync("public/data/trails.json", JSON.stringify({ demo: true, report, trails }));
console.log("demo data written (NOT real trails)");
