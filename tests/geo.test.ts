import { describe, expect, it } from "vitest";
import { cleanTrack, coverage, formatPace, haversineKm, paceMinPerKm, trackDistanceKm, trimEnds } from "../src/lib/geo";
import { compactRoute, decodeSummary, encodeSummary } from "../src/lib/shareCard";
import { migrate } from "../src/lib/store";
import type { TrackPoint } from "../src/lib/types";

describe("geo", () => {
  it("haversine ≈ 111 km per degree latitude", () => {
    expect(haversineKm([35, 32], [35, 33])).toBeCloseTo(111.2, 0);
  });
  it("rejects inaccurate fixes and implausible jumps", () => {
    const t0 = 1_700_000_000_000;
    const pts: TrackPoint[] = [
      [35.0, 32.0, t0, 5],
      [35.0, 32.0009, t0 + 60_000, 5], // ~100 m in 1 min: ok
      [35.0, 32.0018, t0 + 120_000, 80], // poor accuracy: drop
      [35.5, 32.5, t0 + 130_000, 5], // teleport: drop
      [35.0, 32.0018, t0 + 180_000, 5],
    ];
    const c = cleanTrack(pts);
    expect(c).toHaveLength(3);
    expect(trackDistanceKm(c)).toBeCloseTo(0.2, 1);
  });
  it("pace", () => {
    expect(formatPace(paceMinPerKm(3_600_000, 4))).toBe("15:00");
    expect(paceMinPerKm(1000, 0)).toBeNull();
  });
  it("trimEnds removes both ends of a line", () => {
    const line = Array.from({ length: 101 }, (_, i) => [35, 32 + i * 0.001] as [number, number]);
    const t = trimEnds(line, 0.1);
    expect(t[0][1]).toBeGreaterThan(32.009);
    expect(t[t.length - 1][1]).toBeLessThan(32.091);
  });
  it("coverage detects a track along a segment", () => {
    const seg = [Array.from({ length: 20 }, (_, i) => [35, 32 + i * 0.001] as [number, number])];
    expect(coverage(seg, seg[0])).toBe(1);
    expect(coverage(seg, [[35.2, 32], [35.2, 32.02]])).toBe(0);
  });
});

describe("public summary link", () => {
  it("round-trips Hebrew text", () => {
    const s = { n: "שביל הגולן", s: "מקטע 3", d: "2026-11-02", km: 12.4, p: 161 };
    expect(decodeSummary(encodeSummary(s))).toEqual(s);
  });
  it("rejects garbage", () => {
    expect(decodeSummary("!!!")).toBeNull();
    expect(decodeSummary(encodeSummary({ n: 1 } as never))).toBeNull();
  });
  it("compacts long routes", () => {
    const l = Array.from({ length: 5000 }, (_, i) => [35 + i * 1e-5, 32] as [number, number]);
    expect(compactRoute([l], 400)[0].length).toBeLessThanOrEqual(401);
  });
});

describe("state migration", () => {
  it("drops invalid activities and keeps valid ones", () => {
    const s = migrate({ onboarded: true, activities: [{ id: "x", date: "2026-01-01", segmentIds: [] }, { id: 3 }, { id: "y", date: "bad", segmentIds: [] }] });
    expect(s.activities.map((a) => a.id)).toEqual(["x"]);
    expect(s.onboarded).toBe(true);
  });
  it("survives null", () => {
    expect(migrate(null).activities).toEqual([]);
  });
});
