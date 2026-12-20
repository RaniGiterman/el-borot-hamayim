# אל בורות המים

דרכון טיולים דיגיטלי לשבילי ישראל: מפה של השבילים והמקטעים האמיתיים ושל מאות מסלולים מסומנים מקומיים, סימון מקטעים שהושלמו, יומן טיולים עם תמונות, מוצ׳ילות והישגים, וכרטיסי שיתוף.

## Stack
Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · MapLibre GL JS 6 (OpenFreeMap tiles) · Vercel · PWA. Supabase (Postgres + PostGIS + Auth) schema is included but not connected to the UI — see below.

## Data — what is real and what is not
* **Geometry** comes from OpenStreetMap (© OpenStreetMap contributors, ODbL). `scripts/ingest.mjs` runs before every build (`prebuild`): it asks Overpass for every hiking relation in Israel tagged `network=nwn|rwn|iwn` (plus child relations), downloads their geometry from the OSM API, merges ways, simplifies, measures length and writes `public/data/trails.json` + `ingest-report.json`. If every Overpass server is down it falls back to the OSM API alone, starting from the catalog's relation ids.
* **Marked local routes**: every other named hiking route relation in Israel is imported as a point with metadata only. The app fetches a route's line from OSM when it is opened and caches it on the device.
* **Official facts** (length, segments, marking, seasons, safety, sources) live in `data/catalog.json`. Every value has a source URL; anything unverified is `null` and is shown as "לא זמין". Lengths measured on OSM geometry are labelled "מחושב".
* Official segments get their own geometry when the OSM relation has exactly the same number of child relations. Otherwise, if the catalog lists `segmentBoundaries` (an OSM feature at the end of each segment), the ingest cuts the trail line at the point nearest each one — only if every point is within 1 km of the line and they fall in segment order. Segment lines made this way are labelled approximate in the app; שביל הגולן's 13 segments are done this way. Without either, segments are tracked without per-segment geometry.
* **Elevation** — climb, descent, low/high point and a profile for every imported trail and segment — is computed at import time from a terrain model (AWS Terrain Tiles: SRTM and others, ~30 m) by `scripts/lib/`. Samples every 30 m, smoothed, with a 5 m threshold; on שביל ים אל ים this comes within 6% of the published 1,560 m climb. Climb and descent are measured in the direction of the OSM line and swap when walking the other way. Tiles are cached in `.cache/dem` (git-ignored). Marked local routes, whose lines load on demand, have no elevation.
* **Photos** are real, licensed photos from Wikipedia / Wikimedia Commons, credited in the app. The ingest takes the article's lead image, or its first photo that isn't a map, from the titles in a catalog entry's `wikipedia` list, `extraPhotos`, or the OSM relation's `wikipedia`/`image`/`wikimedia_commons` tags. Users can add their own photos to journal entries; those stay on the device (IndexedDB).
* Add a trail by adding an entry to `data/catalog.json` (or by tagging it correctly in OSM) — no code changes.
* `npm run demo-data` writes **synthetic** demo geometry. It is flagged `demo: true`, shown with a banner, never committed (`/public/data` is git-ignored) and is overwritten by the real ingest at build. Prefer `npm run ingest`, which works offline too (see Snapshot).

## Scoring — מוצ׳ילות v1
`round(km × 10 × difficulty multiplier + min(50, gain/100 × 5))`, with multipliers easy 1.0 / moderate 1.3 / difficult 1.6 / very-difficult 2.0 (unknown → 1.0). Gain counts only where an official source publishes it — the computed elevation is shown but does not affect points. Rewards are granted once per segment, on its first completion in date order, by replaying the journal (`src/lib/rewards.ts`). Speed, pace and weather never affect points.

## Run
Node 22 (`engines` in `package.json`).

```bash
npm install
npm run ingest   # writes public/data/trails.json — needed before the first `npm run dev`
npm run dev      # http://localhost:3000
```

`npm run dev` does not create the trail data; without `public/data/trails.json` the app has no trails. If Overpass is busy or there is no network, `ingest` serves the committed snapshot instead.

Checks — the same ones CI runs (`.github/workflows/ci.yml`, on every push to `main` and every pull request):

```bash
npm run lint
npm test
npm run typecheck
```

CI builds with `next build` directly rather than `npm run build`, so it doesn't depend on the public Overpass servers; a production `npm run build` still runs the full import first.

## Where data is kept
The app is local-first: the journal and profile are in `localStorage`, journal photos in IndexedDB, loaded route lines in `localStorage`. Clearing site data removes them; there is currently no backup export/import in the UI.

## Supabase (not wired up)
`supabase/migrations/` holds a schema (PostGIS, trails, segments, activities, GPS tracks, achievements, reward transactions, RLS), `scripts/push-catalog.mjs` loads the catalog into it, and `src/lib/supabase.ts` has a journal sync function. The sign-in page was removed in the redesign, and nothing in the UI calls the sync, so setting the Supabase variables has no visible effect today. To use it again:
1. Create a project and run `supabase/migrations/*.sql`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Load the catalog: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run catalog:push`.
4. Add a sign-in screen (magic link) and call `syncActivities` from the app; add the deployment URL to the Auth redirect allow-list.

## Known limitations
* No GPS recording or GPX import: they were removed in the redesign. Hikes are logged by marking segments or with a journal entry.
* Computed elevation covers the imported trails, not the marked local routes, and is not part of scoring.
* Terrain type is not available as verified data, so there is no terrain filter.
* Map tiles come from OpenFreeMap over the network and are not cached for offline use; the service worker caches the app shell and trail data only.

### Snapshot
`data/snapshot/trails.json` is the last verified import (OSM data, ODbL), and `data/snapshot/local.json` the last list of marked local routes. When a fresh import has fewer routes — usually because public Overpass servers are busy — the ingest serves the snapshot instead, re-applying the current official catalog and photos. Refresh them by copying a good `public/data/trails.json` (and `public/data/local-fresh.json` → `local.json`) over them.
