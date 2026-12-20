"use client";
import { useEffect, useMemo, useState } from "react";
import type { Activity, Region, Trail, TrailData } from "./types";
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

export function useTrailData() {
  const [data, setData] = useState<TrailData | null>(cache);
  const [error, setError] = useState<string | null>(null);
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
  return { data, error, loading: !data && !error };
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
      const k = segmentKm(s) ?? 0;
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
