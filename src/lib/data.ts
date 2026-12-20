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

export function localToTrail(l: LocalRoute): Trail {
  const g = getGeo(l.id);
  const km = g?.km ?? getKnownKm(l.id) ?? l.km;
  return {
    id: `osm-${l.id}`,
    nameHe: l.n,
    nameEn: l.en,
    kind: "local",
    curated: false,
    region: regionOfPoint(l.c),
    official: { distanceKm: null, circular: l.rt ? true : null },
    sources: [],
    safety: null,
    osm: { id: l.id, name: l.n, network: "lwn" },
    computedKm: km,
    bbox: g?.bbox ?? null,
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
        bbox: g?.bbox ?? null,
        geometrySource: g ? "osm-relation" : null,
      },
    ],
    verifiedAt: "",
    start: g?.lines[0]?.[0] ?? null,
    center: l.c,
    photo: l.img ? { url: l.img, credit: "Wikimedia Commons" } : null,
    lazy: true,
    colour: l.col,
  };
}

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
    return { ...data, trails: [...main, ...(data.local ?? []).map(localToTrail)] };
    // geoVersion re-merges when a route's line finishes loading
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, geoVersion]);
  return { data: merged, error, loading: !data && !error };
}

export function buildIndex(trails: Trail[]): Map<string, SegmentIndexEntry> {
  const m = new Map<string, SegmentIndexEntry>();
  for (const t of trails) for (const s of t.segments) m.set(s.id, { seg: s, trail: t });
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
