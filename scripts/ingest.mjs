#!/usr/bin/env node
/**
 * Trail ingestion pipeline.
 *
 * 1. Reads the curated official catalog (data/catalog.json).
 * 2. Pulls every hiking route relation inside Israel tagged as a national,
 *    regional or international hiking network (nwn / rwn / iwn) from the
 *    OpenStreetMap Overpass API, including child relations of superroutes.
 * 3. Matches OSM relations to catalog trails (by relation id or name),
 *    assigns geometry to official segments only when the structure is
 *    unambiguous, and imports remaining OSM routes as standalone routes.
 * 4. Writes public/data/trails.json and public/data/ingest-report.json.
 *
 * Geometry © OpenStreetMap contributors, ODbL. Nothing is invented:
 * distances shown as "computed" are measured on the imported OSM geometry.
 *
 * Adding a trail: add an entry to data/catalog.json, or tag it correctly in
 * OSM — the next build picks it up without code changes.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { createDem } from "./lib/dem.mjs";
import { DEM_SOURCE } from "./lib/elevation-core.mjs";
import { addElevation, splitAtBoundaries } from "./lib/enrich.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT_DIR = path.join(ROOT, "public", "data");
const CATALOG = JSON.parse(await fs.readFile(path.join(ROOT, "data", "catalog.json"), "utf8"));

const ENDPOINTS = (process.env.OVERPASS_URLS ||
  "https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter,https://overpass.private.coffee/api/interpreter")
  .split(",");

const STRUCTURE_QUERY = `
[out:json][timeout:180];
area["ISO3166-1"="IL"][admin_level=2]->.il;
rel(area.il)["type"~"^(route|superroute)$"]["route"~"^(hiking|foot)$"]["network"~"^(nwn|rwn|iwn)$"]->.top;
rel(r.top)->.kids;
(.top; .kids;);
out body;
`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Some Overpass mirrors answer in OSM XML even when JSON is requested; normalise to the JSON shape.
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", isArray: (n) => ["relation", "member", "nd", "tag", "way", "node"].includes(n) });
function fromXml(text) {
  if (!text.trimStart().startsWith("<")) return null;
  const doc = xml.parse(text)?.osm;
  if (!doc) return null;
  const remark = typeof doc.remark === "string" ? doc.remark : undefined;
  const elements = (doc.relation || []).map((r) => ({
    type: "relation",
    id: Number(r.id),
    tags: Object.fromEntries((r.tag || []).map((t) => [t.k, t.v])),
    members: (r.member || []).map((m) => ({
      type: m.type,
      ref: Number(m.ref),
      role: m.role ?? "",
      ...(m.nd ? { geometry: m.nd.map((n) => ({ lat: Number(n.lat), lon: Number(n.lon) })) } : {}),
    })),
  }));
  return { elements, remark };
}

async function overpass(query, { attempts = 2, timeoutMs = 200_000 } = {}) {
  let lastErr;
  for (const url of ENDPOINTS) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        const res = await fetch(url, {
          method: "POST",
          body: "data=" + encodeURIComponent(query),
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "User-Agent": "el-borot-hamayim-ingest/1.1 (github.com/ofriimor/el-borot-hamayim)", Accept: "application/json" },
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        const text = await res.text();
        if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}: ${text.replace(/\s+/g, " ").slice(0, 160)}`);
        let json;
        try {
          json = JSON.parse(text);
        } catch {
          json = fromXml(text);
          if (!json) throw new Error(`${url} -> unreadable response: ${text.replace(/\s+/g, " ").slice(0, 200)}`);
        }
        if (json.remark && /error|timed out|memory/i.test(json.remark)) throw new Error(`${url} -> ${json.remark.slice(0, 200)}`);
        if (!Array.isArray(json.elements)) throw new Error(`${url} -> no elements`);
        return { json, url };
      } catch (e) {
        lastErr = e;
        console.warn(`[ingest] ${e.message}`);
        await sleep(2000);
      }
    }
  }
  throw lastErr;
}


// ---------- fallback: OSM API + Nominatim (used when every Overpass instance is down) ----------
const UA = { "User-Agent": "el-borot-hamayim-ingest/1.2 (github.com/ofriimor/el-borot-hamayim)" };
async function getJson(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const r = await fetch(url, { headers: { ...UA, Accept: "application/json" }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** Fetch a relation (recursing into child relations) with way geometry, in the Overpass `out geom` shape. */
async function fetchRelationFull(id, out, depth = 0) {
  if (out.has(id) || (depth > 3 && depth !== 99)) return;
  const full = await getJson(`https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`);
  await sleep(300);
  const nodes = new Map(), ways = new Map();
  let rel = null;
  for (const e of full.elements) {
    if (e.type === "node") nodes.set(e.id, { lat: e.lat, lon: e.lon });
    else if (e.type === "way") ways.set(e.id, e.nodes);
    else if (e.type === "relation" && e.id === id) rel = e;
  }
  if (!rel) return;
  out.set(id, {
    type: "relation",
    id,
    tags: rel.tags || {},
    members: rel.members.map((m) =>
      m.type === "way" && ways.has(m.ref) ? { ...m, geometry: ways.get(m.ref).map((n) => nodes.get(n)).filter(Boolean) } : m,
    ),
  });
  if (depth !== 99) for (const m of rel.members) if (m.type === "relation") await fetchRelationFull(m.ref, out, depth + 1);
}

const isTrailRel = (t = {}) => /^(hiking|foot)$/.test(t.route || "") && /^(nwn|rwn|iwn)$/.test(t.network || "");

/**
 * Seeds from catalog relation ids, then discovers other national/regional trails by asking the
 * OSM API which route relations share ways with already-imported trails (trails in Israel overlap a lot).
 */
async function osmApiFallback(catalog) {
  const out = new Map();
  const seeds = catalog.trails.flatMap((c) => c.osmMatch.relationIds || []);
  for (const id of seeds) {
    try {
      await fetchRelationFull(id, out);
    } catch (e) {
      console.warn(`[ingest] osm api ${id}: ${e.message}`);
    }
  }
  const askedWays = new Set();
  let calls = 0;
  const MAX_CALLS = 450;
  for (let round = 0; round < 3 && calls < MAX_CALLS; round++) {
    const found = new Set();
    const rels = [...out.values()];
    for (const r of rels) {
      const ways = r.members.filter((m) => m.type === "way").map((m) => m.ref).filter((w) => !askedWays.has(w));
      const step = Math.max(1, Math.floor(ways.length / 60));
      for (let i = 0; i < ways.length && calls < MAX_CALLS; i += step) {
        askedWays.add(ways[i]);
        calls++;
        try {
          const res = await getJson(`https://api.openstreetmap.org/api/0.6/way/${ways[i]}/relations.json`);
          for (const e of res.elements || []) if (e.type === "relation" && isTrailRel(e.tags) && !out.has(e.id)) found.add(e.id);
        } catch (e) {
          console.warn(`[ingest] way relations: ${e.message}`);
        }
        await sleep(150);
      }
    }
    if (!found.size) break;
    console.log(`[ingest] discovery round ${round + 1}: ${found.size} new trail relations`);
    for (const id of found) {
      try {
        await fetchRelationFull(id, out);
      } catch (e) {
        console.warn(`[ingest] osm api ${id}: ${e.message}`);
      }
    }
  }
  console.log(`[ingest] fallback fetched ${out.size} relations with ${calls} discovery calls`);
  return [...out.values()];
}

// ---------- geometry helpers ----------
const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;
function hav(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const lineKm = (l) => l.reduce((acc, p, i) => (i ? acc + hav(l[i - 1], p) : 0), 0);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Join way polylines that share endpoints into longer chains. */
function chain(ways) {
  const pool = ways.filter((w) => w.length > 1).map((w) => w.slice());
  const out = [];
  while (pool.length) {
    let cur = pool.shift();
    let grown = true;
    while (grown) {
      grown = false;
      for (let i = 0; i < pool.length; i++) {
        const w = pool[i];
        const h = cur[0], t = cur[cur.length - 1];
        if (same(t, w[0])) cur = cur.concat(w.slice(1));
        else if (same(t, w[w.length - 1])) cur = cur.concat(w.slice(0, -1).reverse());
        else if (same(h, w[w.length - 1])) cur = w.concat(cur.slice(1));
        else if (same(h, w[0])) cur = w.slice().reverse().concat(cur.slice(1));
        else continue;
        pool.splice(i, 1);
        grown = true;
        break;
      }
    }
    out.push(cur);
  }
  return out;
}

/** Douglas–Peucker on lon/lat with a metric-ish tolerance. */
function simplify(pts, tolDeg) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  const k = Math.cos(rad(31.5));
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0, idx = -1;
    const [x1, y1] = [pts[s][0] * k, pts[s][1]];
    const [x2, y2] = [pts[e][0] * k, pts[e][1]];
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1e-18;
    for (let i = s + 1; i < e; i++) {
      const px = pts[i][0] * k, py = pts[i][1];
      let t = ((px - x1) * dx + (py - y1) * dy) / L;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
      if (d > max) { max = d; idx = i; }
    }
    if (max > tolDeg && idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((_, i) => keep[i]).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
}

function bbox(lines) {
  let b = [180, 90, -180, -90];
  for (const l of lines) for (const [x, y] of l) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b.map((v) => +v.toFixed(5));
}

function regionOf(b) {
  const lat = (b[1] + b[3]) / 2, lon = (b[0] + b[2]) / 2;
  if (b[3] - b[1] > 2.2) return "national";
  if (lat > 32.7 && lon > 35.62) return "golan";
  if (lat > 32.75) return "galilee";
  if (lat > 32.3 && lon >= 35.05) return "valleys";
  if (lat > 31.85 && lon < 35.05) return "coast";
  if (lat > 31.6 && lon >= 35.0) return "jerusalem";
  if (lat > 31.15) return "shfela";
  if (lat > 30.0) return "negev";
  return "arava";
}

// ---------- processing ----------
let GEOM = new Map();
function relLines(rel) {
  const g = GEOM.get(rel.id) || rel;
  const ways = (g.members || [])
    .filter((m) => m.type === "way" && Array.isArray(m.geometry))
    .map((m) => m.geometry.map((g) => [g.lon, g.lat]));
  return chain(ways);
}

function pack(lines) {
  const km = lines.reduce((a, l) => a + lineKm(l), 0);
  const simple = lines.map((l) => simplify(l, 0.00012)).filter((l) => l.length > 1);
  return { computedKm: +km.toFixed(2), lines: simple, bbox: simple.length ? bbox(simple) : null };
}

const norm = (s) => (s || "").replace(/["״׳'\-–]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const LOCAL_QUERY = `[out:json][timeout:180];
area["ISO3166-1"="IL"][admin_level=2]->.il;
rel(area.il)["type"="route"]["route"~"^(hiking|foot)$"]["name"];
out tags center;`;

const PHOTO_KEYS = ["wikipedia", "wikidata", "image", "wikimedia_commons"];
function photoTags(t = {}) {
  const o = {};
  for (const k of PHOTO_KEYS) if (t[k]) o[k] = t[k];
  return Object.keys(o).length ? o : undefined;
}

/** Scaled image via Special:FilePath — never upscales, so it can't break on small originals. */
function commonsThumb(url, width = 1280) {
  const m = url.match(/^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/);
  if (!m) return null;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${m[1]}?width=${width}`;
}

function photoFromTags(t = {}) {
  if (t.image && /^https?:\/\/upload\.wikimedia\.org\//.test(t.image)) {
    const url = commonsThumb(t.image, 800);
    if (url) return { url, credit: "Wikimedia Commons" };
  }
  if (t.wikimedia_commons && /^File:/i.test(t.wikimedia_commons))
    return { url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(t.wikimedia_commons.slice(5))}?width=800`, credit: "Wikimedia Commons" };
  return null;
}

const strip = (h) => String(h || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
/** File name from an upload URL — handles /thumb/ paths, "NNNpx-" prefixes and query strings. */
function fileFromUrl(u) {
  if (!u) return null;
  try {
    const parts = new URL(u).pathname.split("/").filter(Boolean);
    const i = parts.indexOf("thumb");
    const raw = i >= 0 ? parts[i + 3] : parts[parts.length - 1];
    return raw ? decodeURIComponent(raw).replace(/^\d+px-/, "") : null;
  } catch {
    return null;
  }
}

const looksLikeMap = (f) => /\.(svg|png|gif)$/i.test(f) || /(map|מפה|locator|location|logo|סמל|marker|sign|diagram|plan)/i.test(f);

async function creditFor(file) {
  try {
    const meta = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=extmetadata&titles=${encodeURIComponent("File:" + file)}`);
    const page = Object.values(meta.query?.pages ?? {})[0];
    const md = page?.imageinfo?.[0]?.extmetadata;
    const artist = strip(md?.Artist?.value);
    const lic = strip(md?.LicenseShortName?.value);
    if (artist || lic) return [artist, lic].filter(Boolean).join(" · ").slice(0, 120);
  } catch {
    /* generic credit */
  }
  return "Wikimedia Commons";
}

/** A real landscape photo from the article: its lead image, or the first photo in it that isn't a map. */
async function photoFromWikipedia(titles) {
  for (const raw of titles) {
    const [lang, ...rest] = raw.includes(":") ? raw.split(":") : ["he", raw];
    const title = encodeURIComponent(rest.join(":").replace(/ /g, "_"));
    let file = null;
    try {
      const sum = await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${title}`);
      const src = sum.originalimage?.source;
      const f = fileFromUrl(src);
      if (f && !looksLikeMap(f)) {
        // Local (non-Commons) uploads can't go through Commons' FilePath: use the article's own copy.
        if (src && !/\/wikipedia\/commons\//.test(src)) {
          const local = (sum.thumbnail?.source || src).split("?")[0];
          return { url: local.replace(/\/(\d+)px-/, "/1280px-"), credit: "Wikipedia" };
        }
        file = f;
      }
      if (!file) {
        const media = await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${title}`);
        const item = (media.items || []).find((i) => i.type === "image" && /\.(jpe?g)$/i.test(i.title || "") && !looksLikeMap(i.title));
        if (item) file = item.title.replace(/^(File|קובץ):/i, "");
      }
    } catch {
      /* next title */
    }
    if (!file) continue;
    const name = file.replace(/ /g, "_");
    return { url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=1280`, credit: await creditFor(name) };
  }
  return null;
}

function localEntry(e) {
  const t = e.tags || {};
  const name = t["name:he"] || t.name;
  const c = e.center;
  if (!name || !c) return null;
  if (c.lat < 29.3 || c.lat > 33.5 || c.lon < 34.1 || c.lon > 36) return null;
  const km = parseFloat(String(t.distance || "").replace(",", "."));
  const col = t.colour || String(t["osmc:symbol"] || "").split(":")[0] || null;
  return {
    id: e.id,
    n: name.slice(0, 80),
    en: t["name:en"] ? t["name:en"].slice(0, 80) : null,
    c: [+c.lon.toFixed(5), +c.lat.toFixed(5)],
    km: Number.isFinite(km) && km > 0 && km < 400 ? +km.toFixed(1) : null,
    col: col && /^[a-z]+$|^#[0-9a-f]{3,6}$/i.test(col) ? col.toLowerCase() : null,
    rt: t.roundtrip === "yes" ? 1 : 0,
    img: photoFromTags(t)?.url ?? null,
  };
}

async function main() {
  const started = Date.now();
  const report = {
    generatedAt: new Date().toISOString(),
    source: "OpenStreetMap via Overpass API",
    license: "© OpenStreetMap contributors, ODbL 1.0",
    ok: false,
    endpoint: null,
    osmRelations: 0,
    catalogMatched: [],
    catalogUnmatched: [],
    notImported: CATALOG.notImported,
    routes: 0,
    segments: 0,
    segmentsWithGeometry: 0,
    error: null,
  };

  let elements = [];
  const geomById = new Map();
  const deadline = Date.now() + 20 * 60_000; // keep builds bounded
  try {
    // 1) Light structure query: which trail relations exist and how they nest.
    const { json, url } = await overpass(STRUCTURE_QUERY, { attempts: 2 });
    elements = json.elements.filter((e) => e.type === "relation");
    report.endpoint = url;
    // 2) Geometry from the OSM API, one leaf relation at a time (reliable and light).
    const needGeom = elements.filter((e) => (e.members || []).some((m) => m.type === "way"));
    let failed = 0;
    for (const e of needGeom) {
      if (Date.now() > deadline) {
        failed += needGeom.length - geomById.size - failed;
        report.partial = true;
        break;
      }
      try {
        const tmp = new Map();
        await fetchRelationFull(e.id, tmp, 99); // depth 99: no recursion, leaf only
        const rel = tmp.get(e.id);
        if (rel) geomById.set(e.id, rel);
        else failed++;
      } catch (err) {
        failed++;
        console.warn(`[ingest] osm api ${e.id}: ${err.message}`);
      }
    }
    report.geometryFailures = failed;
    report.geometrySource = "https://api.openstreetmap.org/api/0.6";
    report.ok = geomById.size > 0;
    if (!report.ok) report.error = "structure fetched but no geometry could be downloaded";
  } catch (e) {
    report.error = String(e?.message || e);
  }
  if (!report.ok) {
    console.warn("[ingest] Overpass unavailable — falling back to the OSM API (catalog seeds + discovery).");
    try {
      const rels = await osmApiFallback(CATALOG);
      if (rels.length) {
        elements = rels;
        for (const r of rels) geomById.set(r.id, r);
        report.ok = true;
        report.endpoint = "https://api.openstreetmap.org (fallback)";
        report.fallback = true;
        report.overpassError = report.error;
        report.error = null;
      }
    } catch (e) {
      report.error = `${report.error}; fallback: ${e?.message || e}`;
    }
  }
  report.osmRelations = elements.length;
  GEOM = geomById;

  const byId = new Map(elements.map((e) => [e.id, e]));
  const childIds = new Set();
  for (const e of elements) for (const m of e.members || []) if (m.type === "relation") childIds.add(m.ref);
  const tops = elements.filter((e) => !childIds.has(e.id));
  const used = new Set();

  const childRels = (rel) =>
    (rel.members || []).filter((m) => m.type === "relation" && byId.has(m.ref)).map((m) => byId.get(m.ref));

  function linesDeep(rel, depth = 0) {
    const own = relLines(rel);
    if (depth > 3) return own;
    return own.concat(...childRels(rel).map((c) => linesDeep(c, depth + 1)));
  }

  const trails = [];

  // 1) Catalog trails
  for (const c of CATALOG.trails) {
    const ids = c.osmMatch.relationIds || [];
    const names = c.osmMatch.names.map(norm);
    let rel = ids.map((id) => byId.get(id)).find(Boolean);
    if (!rel) {
      rel = tops.find((e) => {
        const t = e.tags || {};
        return [t.name, t["name:he"], t["name:en"]].some((n) => n && names.some((x) => norm(n).includes(x)));
      });
    }
    const osm = rel ? { id: rel.id, name: rel.tags?.name ?? null, network: rel.tags?.network ?? null, tags: photoTags(rel.tags) } : null;
    if (rel) { used.add(rel.id); childRels(rel).forEach((k) => used.add(k.id)); }

    const geo = rel ? pack(linesDeep(rel)) : { computedKm: null, lines: [], bbox: null };
    const kids = rel ? childRels(rel) : [];
    const off = c.official.segments;
    let segments;
    if (off) {
      const aligned = kids.length === off.length;
      segments = off.map((s, i) => {
        const g = aligned ? pack(linesDeep(kids[i])) : null;
        return {
          id: `${c.id}-${s.n}`,
          n: s.n,
          nameHe: s.nameHe,
          difficulty: s.difficulty ?? null,
          difficultyNote: s.difficultyNote ?? null,
          officialKm: s.km ?? null,
          computedKm: g?.computedKm ?? null,
          lines: g?.lines ?? [],
          bbox: g?.bbox ?? null,
          geometrySource: g ? "osm-child-relation" : null,
        };
      });
    } else if (kids.length > 1) {
      segments = kids.map((k, i) => {
        const g = pack(linesDeep(k));
        return {
          id: `${c.id}-${i + 1}`, n: i + 1,
          nameHe: k.tags?.["name:he"] || k.tags?.name || `מקטע ${i + 1}`,
          difficulty: null, difficultyNote: null, officialKm: null,
          computedKm: g.computedKm, lines: g.lines, bbox: g.bbox, geometrySource: "osm-child-relation",
        };
      });
    } else {
      segments = [{
        id: `${c.id}-1`, n: 1, nameHe: "המסלול כולו",
        difficulty: c.official.difficulty ?? null, difficultyNote: null,
        officialKm: c.official.distanceKm ?? null,
        computedKm: geo.computedKm, lines: geo.lines, bbox: geo.bbox,
        geometrySource: rel ? "osm-relation" : null,
      }];
    }

    (rel ? report.catalogMatched : report.catalogUnmatched).push({ id: c.id, osm });
    trails.push({
      id: c.id, nameHe: c.nameHe, nameEn: c.nameEn, kind: c.kind, curated: true,
      region: geo.bbox ? regionOf(geo.bbox) : null,
      official: { ...c.official, segments: undefined, segmentBoundaries: undefined },
      sources: c.sources, safety: c.safety ?? null,
      osm, computedKm: geo.computedKm, bbox: geo.bbox, lines: geo.lines,
      segmentsNote: c.official.segmentsNote ?? null,
      segments,
      verifiedAt: CATALOG.verifiedAt,
      wikipedia: c.wikipedia ?? [],
    });
  }

  // 2) Remaining OSM long-distance / regional routes
  for (const rel of tops) {
    if (used.has(rel.id)) continue;
    const t = rel.tags || {};
    const nameHe = t["name:he"] || t.name;
    if (!nameHe) continue;
    const geo = pack(linesDeep(rel));
    if (!geo.lines.length || geo.computedKm < 1) continue;
    const kids = childRels(rel);
    const segments = (kids.length > 1 ? kids : [rel]).map((k, i) => {
      const g = kids.length > 1 ? pack(linesDeep(k)) : geo;
      return {
        id: `osm-${rel.id}-${i + 1}`, n: i + 1,
        nameHe: kids.length > 1 ? k.tags?.["name:he"] || k.tags?.name || `מקטע ${i + 1}` : "המסלול כולו",
        difficulty: null, difficultyNote: null, officialKm: null,
        computedKm: g.computedKm, lines: g.lines, bbox: g.bbox,
        geometrySource: kids.length > 1 ? "osm-child-relation" : "osm-relation",
      };
    });
    trails.push({
      id: `osm-${rel.id}`, nameHe, nameEn: t["name:en"] || null,
      kind: t.network === "nwn" || t.network === "iwn" ? "long-distance" : "regional",
      curated: false, region: regionOf(geo.bbox),
      official: { distanceKm: null, difficulty: null, seasons: null, circular: t.roundtrip === "yes" ? true : null,
        start: t.from || null, end: t.to || null, marking: t["osmc:symbol"] || null, durationNote: null },
      sources: [{ label: `OpenStreetMap relation ${rel.id}`, url: `https://www.openstreetmap.org/relation/${rel.id}` }],
      safety: null,
      osm: { id: rel.id, name: t.name ?? null, network: t.network ?? null, tags: photoTags(t) },
      computedKm: geo.computedKm, bbox: geo.bbox, lines: geo.lines, segmentsNote: null, segments,
      verifiedAt: report.generatedAt.slice(0, 10),
    });
  }

  report.routes = trails.filter((t) => t.lines.length).length;
  report.segments = trails.reduce((a, t) => a + t.segments.length, 0);
  report.segmentsWithGeometry = trails.reduce((a, t) => a + t.segments.filter((s) => s.lines.length).length, 0);

  await fs.mkdir(OUT_DIR, { recursive: true });
  // Last verified import, committed to the repo. Used when a fresh import is worse (public servers down or busy).
  const snapDir = path.join(ROOT, "data", "snapshot");
  const snapshot = await fs.readFile(path.join(snapDir, "trails.json"), "utf8").then(JSON.parse).catch(() => null);
  let finalTrails = trails;
  let finalReport = report;
  if (snapshot && !snapshot.demo && snapshot.report?.ok && (!report.ok || report.routes < snapshot.report.routes)) {
    console.warn(`[ingest] fresh import (${report.routes} routes) is weaker than the snapshot (${snapshot.report.routes}) — using the snapshot.`);
    const fresh = new Map(trails.map((t) => [t.id, t]));
    finalTrails = snapshot.trails.map((t) => {
      const f = fresh.get(t.id);
      t = { ...t, region: t.bbox ? regionOf(t.bbox) : t.region, osm: t.osm ? { ...t.osm, tags: f?.osm?.tags ?? t.osm.tags } : t.osm };
      return f && f.curated ? { ...t, official: f.official, sources: f.sources, safety: f.safety, segmentsNote: f.segmentsNote, verifiedAt: f.verifiedAt, wikipedia: f.wikipedia } : t;
    });
    finalReport = { ...snapshot.report, servedFromSnapshot: true, lastAttempt: { at: report.generatedAt, error: report.error, routes: report.routes } };
  }
  for (const t of finalTrails) t.start = t.lines?.[0]?.[0] ?? null;

  // Official segments without their own geometry: cut the trail line at catalogued boundary points.
  finalReport.segmentSplits = {};
  for (const c of CATALOG.trails) {
    const t = finalTrails.find((x) => x.id === c.id);
    const note = t && splitAtBoundaries(t, c.official.segmentBoundaries);
    if (note) {
      finalReport.segmentSplits[c.id] = note;
      console.log(`[ingest] ${c.id}: ${note}`);
    }
  }
  finalReport.segmentsWithGeometry = finalTrails.reduce((a, t) => a + t.segments.filter((s) => s.lines.length).length, 0);

  // Climb, descent and profile from a terrain model (labelled "computed" in the app).
  try {
    const dem = createDem({ cacheDir: path.join(ROOT, ".cache", "dem") });
    const counts = await addElevation(finalTrails, dem, (m) => console.warn(`[ingest] ${m}`));
    finalReport.elevation = { source: DEM_SOURCE, ...counts, tiles: dem.tiles(), tileFailures: dem.failures() };
    console.log(`[ingest] elevation: ${counts.trails} trails, ${counts.segments} segments, ${dem.tiles()} tiles`);
  } catch (e) {
    finalReport.elevation = { source: DEM_SOURCE, error: String(e?.message || e) };
    console.warn(`[ingest] elevation skipped: ${e?.message || e}`);
  }

  // 3) Every other named, marked hiking route in Israel — point + metadata; geometry loads on demand in the app.
  const mainOsmIds = new Set();
  for (const t of finalTrails) if (t.osm?.id) mainOsmIds.add(t.osm.id);
  for (const e of elements) mainOsmIds.add(e.id);
  let local = null;
  try {
    const { json } = await overpass(LOCAL_QUERY, { attempts: 2 });
    local = json.elements.map(localEntry).filter((x) => x && !mainOsmIds.has(x.id));
    if (local.length < 50) local = null; // implausibly small: a broken mirror
  } catch (e) {
    console.warn(`[ingest] local routes: ${e.message}`);
  }
  if (local) await fs.writeFile(path.join(OUT_DIR, "local-fresh.json"), JSON.stringify(local));
  else {
    local = await fs.readFile(path.join(snapDir, "local.json"), "utf8").then(JSON.parse).catch(() => []);
    finalReport.localFromSnapshot = true;
  }
  finalReport.localRoutes = local.length;

  // 4) Real photos: Wikipedia / Wikimedia Commons only (licensed, credited).
  for (const t of finalTrails) {
    const titles = [...(t.wikipedia ?? []), ...(CATALOG.extraPhotos?.[String(t.osm?.id)] ?? [])];
    if (t.osm?.tags?.wikipedia) titles.unshift(t.osm.tags.wikipedia);
    t.photo = (await photoFromWikipedia(titles)) || photoFromTags(t.osm?.tags);
  }
  finalReport.photos = finalTrails.filter((t) => t.photo).length;
  finalReport.durationMs = Date.now() - started;

  await fs.writeFile(path.join(OUT_DIR, "trails.json"), JSON.stringify({ demo: false, report: finalReport, trails: finalTrails, local }));
  await fs.writeFile(path.join(OUT_DIR, "ingest-report.json"), JSON.stringify(finalReport, null, 2));
  console.log(`[ingest] routes=${finalReport.routes} local=${local.length} photos=${finalReport.photos} snapshot=${!!finalReport.servedFromSnapshot}`);
}

await main();
