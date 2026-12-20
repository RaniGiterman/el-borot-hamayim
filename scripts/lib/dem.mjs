/**
 * Terrain tile loader for the ingest: fetches terrarium PNG tiles, decodes them to RGBA,
 * keeps them in memory and on disk (.cache/dem, git-ignored) so re-runs don't download again.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { PNG } from "pngjs";
import { DEM_TILE_URL, DEM_ZOOM, elevationSummary, tilesFor } from "./elevation-core.mjs";

const UA = { "User-Agent": "el-borot-hamayim-ingest/1.3 (terrain sampling)" };

export function createDem({ cacheDir = null, concurrency = 6 } = {}) {
  const mem = new Map();
  let failures = 0;

  async function fetchTile(key) {
    const [x, y] = key.split("/");
    const file = cacheDir ? path.join(cacheDir, `${DEM_ZOOM}-${x}-${y}.png`) : null;
    let buf = file ? await fs.readFile(file).catch(() => null) : null;
    if (!buf) {
      const url = DEM_TILE_URL.replace("{z}", String(DEM_ZOOM)).replace("{x}", x).replace("{y}", y);
      for (let attempt = 0; attempt < 3 && !buf; attempt++) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 30_000);
          const r = await fetch(url, { headers: UA, signal: ctrl.signal });
          clearTimeout(t);
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          buf = Buffer.from(await r.arrayBuffer());
        } catch {
          await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
        }
      }
      if (!buf) {
        failures++;
        return null;
      }
      if (file) {
        await fs.mkdir(cacheDir, { recursive: true });
        await fs.writeFile(file, buf).catch(() => {});
      }
    }
    try {
      const png = PNG.sync.read(buf);
      return png.width === 256 && png.height === 256 ? png.data : null;
    } catch {
      failures++;
      return null;
    }
  }

  async function ensure(keys) {
    const missing = keys.filter((k) => !mem.has(k));
    let i = 0;
    const worker = async () => {
      while (i < missing.length) {
        const k = missing[i++];
        mem.set(k, await fetchTile(k));
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, worker));
  }

  const getTile = (tx, ty) => mem.get(`${tx}/${ty}`) ?? null;

  /** Elevation summary for lines, loading the tiles they need first. */
  async function summarize(lines) {
    const usable = (lines || []).filter((l) => Array.isArray(l) && l.length > 1);
    if (!usable.length) return null;
    await ensure(tilesFor(usable));
    return elevationSummary(usable, getTile);
  }

  return { summarize, tiles: () => mem.size, failures: () => failures };
}
