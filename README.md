# אל בורות המים

דרכון טיולים דיגיטלי לשבילי ישראל: מפה של השבילים והמקטעים האמיתיים, השלמת מקטעים לאורך זמן, יומן טיולים, הקלטת GPS וייבוא GPX, מוצ׳ילות והישגים, וכרטיסי שיתוף.

## Stack
Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · MapLibre GL JS 6 · Supabase (Postgres + PostGIS + Auth, optional) · Vercel · PWA.

## Data — what is real and what is not
* **Geometry** comes from OpenStreetMap (© OpenStreetMap contributors, ODbL). `scripts/ingest.mjs` runs before every build (`prebuild`), pulls every hiking relation in Israel tagged `network=nwn|rwn|iwn` (plus child relations) from Overpass, merges ways, simplifies, measures length and writes `public/data/trails.json` + `ingest-report.json`.
* **Official facts** (length, segments, marking, seasons, safety, sources) live in `data/catalog.json`. Every value has a source URL; anything unverified is `null` and is shown as "לא זמין". Lengths measured on OSM geometry are labelled "מחושב".
* Official segments get their own geometry only when the OSM relation has exactly the same number of child relations. Otherwise the trail line is shown and segments are tracked without per-segment geometry.
* The ingestion and catalog report counts in-app at `/about`. Add a trail by adding an entry to `data/catalog.json` (or by tagging it correctly in OSM) — no code changes.
* `npm run demo-data` writes **synthetic** demo geometry for offline development only. It is flagged `demo: true`, shown with a banner, never committed (`/public/data` is git-ignored) and is overwritten by the real ingest at build.

## Scoring — מוצ׳ילות v1
`round(km × 10 × difficulty multiplier + min(50, gain/100 × 5))`, with multipliers easy 1.0 / moderate 1.3 / difficult 1.6 / very-difficult 2.0 (unknown → 1.0). Rewards are granted once per segment, on its first completion in date order, by replaying the journal (`src/lib/rewards.ts`). Speed, pace and weather never affect points. The DB enforces `unique(user_id, segment_id)` on `reward_transactions`.

## Run
```bash
npm install
npm run demo-data   # offline dev only, or `npm run ingest` with network access
npm run dev
npm test && npm run typecheck && npm run lint
```

## Supabase (optional)
1. Create a free project, run `supabase/migrations/*.sql` (enables PostGIS, tables, RLS).
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel.
3. Load the catalog: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run catalog:push`.
4. In Supabase Auth, add the deployment URL to the redirect allow-list (magic-link sign-in).

Without these variables the app is fully usable in local mode; data stays on the device (export/import backup in the profile).

## Known limitations
* Browsers (especially iOS Safari) stop geolocation when the screen locks; GPS recording is continuous only while the page is open. GPX import and manual logging are the reliable alternatives.
* Elevation gain is shown only where an official source publishes it — there is no DEM processing yet.
* Terrain type is not available as verified data, so there is no terrain filter.
* Landscape art is original vector illustration; no photography was included because licences could not be verified. Users can add their own photos.

### Snapshot
`data/snapshot/trails.json` is the last verified import (OSM data, ODbL). When a build's fresh import has fewer routes — usually because public Overpass servers are busy — the build serves the snapshot instead, re-applying the current official catalog. Refresh it by copying a good `public/data/trails.json` over it.
