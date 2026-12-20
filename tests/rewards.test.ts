import { describe, expect, it } from "vitest";
import { buildLedger, scoreSegment } from "../src/lib/rewards";
import { buildIndex, computeProgress } from "../src/lib/data";
import type { Activity, Trail } from "../src/lib/types";

const trail = (id: string, segs: { km: number; d?: "easy" | "moderate" | "difficult" | "very-difficult" }[], extra: Partial<Trail> = {}): Trail => ({
  id, nameHe: id, nameEn: null, kind: "long-distance", curated: true, region: "golan",
  official: { distanceKm: null }, sources: [], safety: null, osm: null, computedKm: null, bbox: null, lines: [], segmentsNote: null, verifiedAt: "2026-12-20",
  segments: segs.map((s, i) => ({ id: `${id}-${i + 1}`, n: i + 1, nameHe: `s${i + 1}`, difficulty: s.d ?? null, difficultyNote: null, officialKm: s.km, computedKm: null, lines: [], bbox: null, geometrySource: null })),
  ...extra,
});
let n = 0;
const act = (date: string, segmentIds: string[], extra: Partial<Activity> = {}): Activity => ({
  id: `a${++n}`, createdAt: n, updatedAt: n, date, title: null, segmentIds, durationMin: null, distanceKm: null, notes: "", rating: null, companions: "", photoIds: [], source: "manual", track: null, ...extra,
});

describe("scoreSegment (v1)", () => {
  it("applies the documented formula", () => {
    expect(scoreSegment(10, "easy", null).total).toBe(100);
    expect(scoreSegment(10, "moderate", null).total).toBe(130);
    expect(scoreSegment(10, "difficult", null).total).toBe(160);
    expect(scoreSegment(10, "very-difficult", null).total).toBe(200);
  });
  it("treats unknown difficulty as 1.0 and missing km as 0", () => {
    expect(scoreSegment(7.5, null, null).total).toBe(75);
    expect(scoreSegment(null, "difficult", null).total).toBe(0);
  });
  it("caps the elevation bonus", () => {
    expect(scoreSegment(10, "easy", 400).elevationBonus).toBe(20);
    expect(scoreSegment(10, "easy", 5000).elevationBonus).toBe(50);
    expect(scoreSegment(10, "easy", -100).elevationBonus).toBe(0);
  });
  it("is deterministic", () => {
    expect(scoreSegment(12.34, "moderate", 1560)).toEqual(scoreSegment(12.34, "moderate", 1560));
  });
});

describe("ledger & anti-farming", () => {
  const t = trail("g", [{ km: 10, d: "moderate" }, { km: 8 }, { km: 6, d: "easy" }]);
  const idx = buildIndex([t]);

  it("rewards each segment only on first completion", () => {
    const acts = [act("2026-01-01", ["g-1"]), act("2026-02-01", ["g-1", "g-2"]), act("2026-03-01", ["g-1"])];
    const l = buildLedger(acts, idx);
    expect(l.map((x) => x.segmentId)).toEqual(["g-1", "g-2"]);
    expect(l.reduce((s, x) => s + x.points, 0)).toBe(130 + 80);
  });
  it("dedupes a segment listed twice in one activity", () => {
    expect(buildLedger([act("2026-01-01", ["g-3", "g-3"])], idx)).toHaveLength(1);
  });
  it("moves the reward to the next activity when the first is deleted", () => {
    const a1 = act("2026-01-01", ["g-1"]);
    const a2 = act("2026-05-01", ["g-1"]);
    expect(buildLedger([a1, a2], idx)[0].activityId).toBe(a1.id);
    expect(buildLedger([a2], idx)[0].activityId).toBe(a2.id);
  });
  it("orders by date, not insertion order", () => {
    const late = act("2026-09-01", ["g-1"]);
    const early = act("2026-02-01", ["g-1"]);
    expect(buildLedger([late, early], idx)[0].activityId).toBe(early.id);
  });
  it("ignores segments missing from the catalog", () => {
    expect(buildLedger([act("2026-01-01", ["ghost-1"])], idx)).toHaveLength(0);
  });
  it("never rewards speed: same segment, different pace, same points", () => {
    const fast = buildLedger([act("2026-01-01", ["g-1"], { durationMin: 30 })], idx)[0].points;
    const slow = buildLedger([act("2026-01-01", ["g-1"], { durationMin: 600 })], idx)[0].points;
    expect(fast).toBe(slow);
  });
  it("whole-trail segment inherits official difficulty and elevation", () => {
    const y = trail("y", [{ km: 70 }], { official: { distanceKm: 70, difficulty: "moderate", elevationGainM: 1560 } });
    const l = buildLedger([act("2026-01-01", ["y-1"])], buildIndex([y]));
    expect(l[0].points).toBe(Math.round(700 * 1.3 + 50));
  });
});

describe("progress", () => {
  it("computes per-trail completion and completed trails", () => {
    const t = trail("g", [{ km: 10 }, { km: 8 }]);
    const p = computeProgress([t], [act("2026-01-01", ["g-1"]), act("2026-01-02", ["g-2"])]);
    expect(p.byTrail.get("g")).toMatchObject({ done: 2, total: 2 });
    expect(p.completedTrails).toHaveLength(1);
    expect(p.completedKm).toBe(18);
  });
});

describe("segment length fallback", () => {
  it("splits the official trail total evenly across unmeasured segments", () => {
    const t = trail("golan", Array.from({ length: 13 }, () => ({ km: 0 })), { official: { distanceKm: 120 } });
    t.segments.forEach((s) => (s.officialKm = null));
    const l = buildLedger([act("2026-01-01", ["golan-1"])], buildIndex([t]));
    expect(l[0].breakdown.km).toBeCloseTo(9.2, 1);
    expect(l[0].points).toBe(92);
  });
});
