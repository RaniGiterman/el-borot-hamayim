// Upserts the imported catalog into Supabase (service role only — never ship this key to the browser).
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run catalog:push
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) { console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
const { demo, trails } = JSON.parse(fs.readFileSync("public/data/trails.json", "utf8"));
if (demo) { console.error("Refusing to push demo data."); process.exit(1); }
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const wkt = (lines) => lines.length ? `SRID=4326;MULTILINESTRING(${lines.map((l) => `(${l.map((p) => p.join(" ")).join(",")})`).join(",")})` : null;
for (const t of trails) {
  const { error } = await sb.from("trails").upsert({ id: t.id, name_he: t.nameHe, name_en: t.nameEn, kind: t.kind, curated: t.curated, region: t.region, official: t.official, sources: t.sources, safety: t.safety, osm_relation: t.osm?.id ?? null, computed_km: t.computedKm, geom: wkt(t.lines), verified_at: t.verifiedAt });
  if (error) throw error;
  const rows = t.segments.map((s) => ({ id: s.id, trail_id: t.id, n: s.n, name_he: s.nameHe, difficulty: s.difficulty, official_km: s.officialKm, computed_km: s.computedKm, geometry_source: s.geometrySource, geom: wkt(s.lines) }));
  const { error: e2 } = await sb.from("trail_segments").upsert(rows);
  if (e2) throw e2;
}
console.log(`pushed ${trails.length} trails`);
