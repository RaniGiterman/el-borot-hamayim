// Marked local routes: classification, geometry, honest start points, de-duplication.
import { parseMarking } from "./marking.mjs";

export const NOT_WALKING = /(רכב|ג['׳]?יפ|4x4|אופני|רכיבה|סינגל|טרקטורון|atv|mtb|bike|cycl)/i;
const START_ROLES = /^(start|access|entrance|trailhead|parking|guidepost)$/i;
const ALT_KEYS = ["alt_name", "old_name", "loc_name", "short_name", "name:en", "alt_name:he", "official_name"];

export const normName = (s) => String(s || "").replace(/["״׳'()\-–]/g, " ").replace(/\s+/g, " ").trim();

/** From an OSM API `relation/{id}/full.json` payload → ordered way polylines + start candidates. */
export function decodeFull(full, id) {
  const nodes = new Map(),
    ways = new Map();
  let rel = null;
  for (const e of full.elements || []) {
    if (e.type === "node") nodes.set(e.id, [e.lon, e.lat]);
    else if (e.type === "way") ways.set(e.id, e.nodes);
    else if (e.type === "relation" && e.id === id) rel = e;
  }
  if (!rel) return null;
  const wayLines = rel.members
    .filter((m) => m.type === "way" && ways.has(m.ref))
    .map((m) => ways.get(m.ref).map((n) => nodes.get(n)).filter(Boolean))
    .filter((l) => l.length > 1);
  const access = rel.members.find((m) => m.type === "node" && START_ROLES.test(m.role || "") && nodes.has(m.ref));
  return { tags: rel.tags || {}, wayLines, access: access ? nodes.get(access.ref) : null };
}

/**
 * Start point policy:
 *  - a mapped access/start node on the relation → "access"
 *  - linear route → the end of the main line nearest the first mapped way → "start"
 *  - circular route without an access node → a point on the route, labelled as such → "onroute"
 */
export function startPoint({ chains, firstWay, access, circular, dist }) {
  if (access) return { p: access, kind: "access" };
  const main = chains.reduce((a, b) => (b.length > a.length ? b : a), chains[0]);
  if (circular) return { p: firstWay[0], kind: "onroute" };
  const a = main[0],
    b = main[main.length - 1];
  return { p: dist(a, firstWay[0]) <= dist(b, firstWay[0]) ? a : b, kind: "start" };
}

export function altNames(tags) {
  const out = new Set();
  for (const k of ALT_KEYS) if (tags[k]) String(tags[k]).split(";").forEach((s) => s.trim() && out.add(s.trim()));
  return [...out].slice(0, 6);
}

export function markingOf(tags) {
  return parseMarking(tags);
}

/**
 * Merge records that are the same route mapped twice: same normalised name,
 * anchors within 1.5 km and lengths within 15 %. Different routes that share a
 * name are kept apart (they are told apart by region and length in the UI).
 */
export function dedupe(list, dist) {
  const byName = new Map();
  for (const r of list) {
    const k = normName(r.n);
    byName.set(k, [...(byName.get(k) || []), r]);
  }
  const keep = [],
    merged = [];
  for (const group of byName.values()) {
    const kept = [];
    for (const r of group.sort((a, b) => a.id - b.id)) {
      const twin = kept.find((k) => dist(k.c, r.c) < 1.5 && k.km && r.km && Math.abs(k.km - r.km) / Math.max(k.km, r.km) < 0.15);
      if (twin) {
        twin.dup = [...(twin.dup || []), r.id];
        merged.push({ kept: twin.id, dropped: r.id, name: r.n });
      } else kept.push(r);
    }
    keep.push(...kept);
  }
  return { keep, merged };
}
