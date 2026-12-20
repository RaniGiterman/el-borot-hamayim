import type { Activity, Difficulty, Segment, Trail } from "./types";

/**
 * מוצ׳ילות — scoring system, version 2.
 *
 * Deterministic and transparent:
 *   base       = segment km × 10
 *   multiplier = by official difficulty (unknown → 1.0)
 *   elevation  = +5 per 100 m gain, capped at +50 — official gain, else the SRTM
 *                estimate computed at build time (0 when neither exists)
 *   total      = round(base × multiplier + elevation)
 *
 * Distance uses the official segment length when published, otherwise the
 * length measured on the imported OSM geometry. Rewards are granted once per
 * segment — on its first completion — and never depend on speed, pace or
 * conditions, so nothing about how fast or in what weather you walked can
 * earn more. Re-hiking a segment is recorded in the journal without reward.
 */
export const SCORING_VERSION = 2;

export const DIFFICULTY_MULTIPLIER: Record<Difficulty, number> = {
  easy: 1.0,
  moderate: 1.3,
  difficult: 1.6,
  "very-difficult": 2.0,
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "קל",
  moderate: "בינוני",
  difficult: "קשה",
  "very-difficult": "קשה מאוד",
};

export const ELEVATION_POINTS_PER_100M = 5;
export const ELEVATION_CAP = 50;

/**
 * Segment length: official, else measured on its geometry, else (when only the
 * trail total is published) an even share of what remains of the trail total.
 */
export function segmentKm(seg: Segment, trail?: Trail): number | null {
  const own = seg.officialKm ?? seg.computedKm ?? null;
  if (own != null || !trail) return own;
  const total = trail.official.distanceKm ?? trail.computedKm ?? null;
  if (total == null) return null;
  const known = trail.segments.reduce((a, s) => a + (s.officialKm ?? s.computedKm ?? 0), 0);
  const unknown = trail.segments.filter((s) => (s.officialKm ?? s.computedKm) == null).length;
  return unknown ? Math.max(0, +((total - known) / unknown).toFixed(1)) : null;
}

export function segmentDifficulty(seg: Segment, trail?: Trail): Difficulty | null {
  if (seg.difficulty) return seg.difficulty;
  // A whole-trail segment inherits the trail's official difficulty.
  if (trail && trail.segments.length === 1) return trail.official.difficulty ?? null;
  return null;
}

export function segmentElevationGain(seg: Segment, trail?: Trail): number | null {
  if (trail && trail.segments.length === 1) return trail.official.elevationGainM ?? trail.gainEstimate ?? null;
  return null;
}

export function scoreFor(seg: Segment, trail: Trail): RewardBreakdown {
  return scoreSegment(segmentKm(seg, trail), segmentDifficulty(seg, trail), segmentElevationGain(seg, trail));
}

/** Backpacks still available on a trail (segments not yet completed). */
export function potentialPoints(trail: Trail, completed: Set<string>): number {
  return trail.segments.filter((s) => !completed.has(s.id)).reduce((a, s) => a + scoreFor(s, trail).total, 0);
}

/** Full value of a trail if every segment is completed. */
export function trailValue(trail: Trail): number {
  return trail.segments.reduce((a, s) => a + scoreFor(s, trail).total, 0);
}

export interface RewardBreakdown {
  km: number;
  base: number;
  multiplier: number;
  elevationBonus: number;
  total: number;
}

export function scoreSegment(km: number | null, difficulty: Difficulty | null, gainM: number | null): RewardBreakdown {
  const k = Math.max(0, km ?? 0);
  const base = k * 10;
  const multiplier = difficulty ? DIFFICULTY_MULTIPLIER[difficulty] : 1.0;
  const elevationBonus = gainM && gainM > 0 ? Math.min(ELEVATION_CAP, (gainM / 100) * ELEVATION_POINTS_PER_100M) : 0;
  return { km: k, base, multiplier, elevationBonus, total: Math.round(base * multiplier + elevationBonus) };
}

export interface RewardTx {
  segmentId: string;
  trailId: string;
  activityId: string;
  date: string;
  points: number;
  breakdown: RewardBreakdown;
  version: number;
}

export interface SegmentIndexEntry {
  seg: Segment;
  trail: Trail;
}

export function sortActivities(acts: Activity[]): Activity[] {
  return [...acts].sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1));
}

/**
 * Replays the journal chronologically and grants a reward only for the first
 * completion of each segment. Editing or deleting an activity simply changes
 * the replay, so the ledger is always consistent and can never double-count.
 */
export function buildLedger(acts: Activity[], index: Map<string, SegmentIndexEntry>): RewardTx[] {
  const seen = new Set<string>();
  const ledger: RewardTx[] = [];
  for (const a of sortActivities(acts)) {
    for (const raw of a.segmentIds) {
      const entry = index.get(raw);
      if (!entry) continue; // segment no longer in catalog — kept in journal, no reward
      const sid = entry.seg.id; // merged duplicates resolve to one canonical segment
      if (seen.has(sid)) continue;
      seen.add(sid);
      const br = scoreSegment(
        segmentKm(entry.seg, entry.trail),
        segmentDifficulty(entry.seg, entry.trail),
        segmentElevationGain(entry.seg, entry.trail),
      );
      ledger.push({
        segmentId: sid,
        trailId: entry.trail.id,
        activityId: a.id,
        date: a.date,
        points: br.total,
        breakdown: br,
        version: SCORING_VERSION,
      });
    }
  }
  return ledger;
}
