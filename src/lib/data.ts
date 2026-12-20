"use client";
import { useEffect, useMemo, useState } from "react";
import { getGeo, getKnownKm, useGeoVersion } from "./geometry";
import type { Activity, LocalRoute, Region, Trail, TrailData } from "./types";
import { buildLedger, type RewardTx, type SegmentIndexEntry, segmentKm } from "./rewards";

let cache: TrailData | null = null;
let inflight: Promise<TrailData> | null = null;

export function loadTrails(): Promise<TrailData> {
  if (cache) return Promise.resolve(cache);
  if (!inflight) {
    inflight = fetch("/data/trails.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<TrailData>;
      })
      .then((d) => (cache = d))
      .finally(() => (inflight = null));
  }
  return inflight;
}

export function regionOfPoint([lon, lat]: [number, number]): Region {
  if (lat > 32.7 && lon > 35.62) return "golan";
  if (lat > 32.75) return "galilee";
  if (lat > 32.3 && lon >= 35.05) return "valleys";
  if (lat > 31.85 && lon < 35.05) return "coast";
  if (lat > 31.6 && lon >= 35.0) return "jerusalem";
  if (lat > 31.15) return "shfela";
  if (lat > 30.0) return "negev";
  return "arava";
}

const LEGACY_COL: Record<string, string> = { red: "#DA525D", blue: "#3E7CB1", green: "#4E8A3E", black: "#2A2F31", orange: "#E08A2B", purple: "#8B5CB8", yellow: "#E6B422" };
const LEGACY_HE: Record<string, string> = { red: "אדום", blue: "כחול", green: "ירוק", black: "שחור", orange: "כתום", purple: "סגול", yellow: "צהוב" };

export function localToTrail(l: LocalRoute): Trail {
  const g = getGeo(l.id);
  const km = g?.km ?? l.km ?? getKnownKm(l.id) ?? null;
  const marking = l.mk ?? (l.col && LEGACY_COL[l.col] ? { s: ["#FFFFFF", LEGACY_COL[l.col], "#FFFFFF"], he: `לבן-${LEGACY_HE[l.col]}-לבן` } : null);
  const multiDay = (km ?? 0) > 30;
  return {
    id: `osm-${l.id}`,
    nameHe: l.n,
    nameEn: l.en ?? null,
    kind: multiDay ? "regional" : "local",
    curated: false,
    region: l.reg ?? regionOfPoint(l.c),
    official: { distanceKm: null, circular: l.rt ? true : null },
    sources: [],
    safety: null,
    osm: { id: l.id, name: l.n, network: "lwn" },
    computedKm: km,
    bbox: g?.bbox ?? l.bbox ?? null,
    lines: g?.lines ?? [],
    segmentsNote: null,
    segments: [
      {
        id: `osm-${l.id}-1`,
        n: 1,
        nameHe: "המסלול כולו",
        difficulty: null,
        difficultyNote: null,
        officialKm: null,
        computedKm: km,
        lines: g?.lines ?? [],
        bbox: g?.bbox ?? l.bbox ?? null,
        geometrySource: g ? "osm-relation" : null,
        kmQuality: km != null ? "geometry" : undefined,
      },
    ],
    verifiedAt: "",
    start: l.sk ? l.c : null,
    startKind: l.sk ?? null,
    center: l.c,
    // Legacy (v1) images carried no licence or author and were not vetted — not shown.
    photo: l.photo ?? null,
    lazy: true,
    marking,
    multiDay,
    alt: l.alt ?? [],
    gainEstimate: l.gain ?? null,
    shape: l.shape ?? null,
    aliases: (l.dup ?? []).map((d) => `osm-${d}-1`),
  };
}

/** Same rule as the build pipeline: vehicle, jeep and bike routes are not walking routes. */
export const NOT_WALKING = /(רכב|ג['׳]?יפ|4x4|אופני|רכיבה|סינגל|טרקטורון|atv|mtb|bike|cycl)/i;

/** All trails: long-distance/regional with full geometry, plus every marked local route. */
export function useTrailData() {
  const [data, setData] = useState<TrailData | null>(cache);
  const [error, setError] = useState<string | null>(null);
  const geoVersion = useGeoVersion();
  useEffect(() => {
    if (cache) return;
    let alive = true;
    loadTrails()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(String(e?.message || e)));
    return () => {
      alive = false;
    };
  }, []);
  const merged = useMemo<TrailData | null>(() => {
    if (!data) return null;
    const main = data.trails.map((t) => ({ ...t, start: t.start ?? t.lines[0]?.[0] ?? null }));
    return { ...data, trails: [...main, ...(data.local ?? []).filter((l) => !NOT_WALKING.test(l.n)).map(localToTrail)] };
    // geoVersion re-merges when a route's line finishes loading
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, geoVersion]);
  return { data: merged, error, loading: !data && !error };
}

export function buildIndex(trails: Trail[]): Map<string, SegmentIndexEntry> {
  const m = new Map<string, SegmentIndexEntry>();
  for (const t of trails) {
    for (const s of t.segments) m.set(s.id, { seg: s, trail: t });
    // merged duplicate records keep pointing at the surviving route
    if (t.segments.length === 1) for (const a of t.aliases ?? []) if (!m.has(a)) m.set(a, { seg: t.segments[0], trail: t });
  }
  return m;
}

export const REGION_LABEL: Record<Region, string> = {
  golan: "רמת הגולן והחרמון",
  galilee: "הגליל והכרמל",
  valleys: "העמקים",
  coast: "החוף והשרון",
  jerusalem: "ירושלים והרי יהודה",
  shfela: "השפלה וצפון הנגב",
  negev: "הנגב",
  arava: "הערבה ואילת",
  national: "לאורך הארץ",
};

export interface Progress {
  ledger: RewardTx[];
  totalPoints: number;
  completedSegments: Set<string>;
  firstCompletion: Map<string, RewardTx>;
  byTrail: Map<string, { done: number; total: number; km: number; totalKm: number }>;
  completedTrails: Trail[];
  completedKm: number;
  regionsVisited: Set<Region>;
}

export function computeProgress(trails: Trail[], activities: Activity[]): Progress {
  const index = buildIndex(trails);
  const ledger = buildLedger(activities, index);
  const completedSegments = new Set(ledger.map((t) => t.segmentId));
  const firstCompletion = new Map(ledger.map((t) => [t.segmentId, t]));
  const byTrail = new Map<string, { done: number; total: number; km: number; totalKm: number }>();
  const regionsVisited = new Set<Region>();
  let completedKm = 0;
  for (const t of trails) {
    let done = 0,
      km = 0,
      totalKm = 0;
    for (const s of t.segments) {
      const k = segmentKm(s, t) ?? 0;
      totalKm += k;
      if (completedSegments.has(s.id)) {
        done++;
        km += k;
      }
    }
    if (done && t.region) regionsVisited.add(t.region);
    completedKm += km;
    byTrail.set(t.id, { done, total: t.segments.length, km, totalKm });
  }
  const completedTrails = trails.filter((t) => {
    const p = byTrail.get(t.id)!;
    return p.total > 0 && p.done === p.total;
  });
  return {
    ledger,
    totalPoints: ledger.reduce((a, t) => a + t.points, 0),
    completedSegments,
    firstCompletion,
    byTrail,
    completedTrails,
    completedKm,
    regionsVisited,
  };
}

export function useProgress(trails: Trail[] | undefined, activities: Activity[]) {
  return useMemo(() => computeProgress(trails ?? [], activities), [trails, activities]);
}
