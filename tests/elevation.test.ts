import { describe, expect, it } from "vitest";
import { decodeTerrarium, densify, downsample, elevationSummary, gainLoss, smooth, tilePixel } from "../scripts/lib/elevation-core.mjs";
import { cutLine, project, splitAtBoundaries } from "../scripts/lib/enrich.mjs";

type LL = [number, number];

/** A fake terrarium tile source where elevation is a function of lon/lat. */
function fakeTiles(f: (lon: number, lat: number) => number) {
  const cache = new Map<string, Uint8Array>();
  return (tx: number, ty: number) => {
    const key = `${tx}/${ty}`;
    if (!cache.has(key)) {
      const n = 2 ** 12;
      const data = new Uint8Array(256 * 256 * 4);
      for (let py = 0; py < 256; py++)
        for (let px = 0; px < 256; px++) {
          const lon = ((tx + (px + 0.5) / 256) / n) * 360 - 180;
          const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + (py + 0.5) / 256)) / n))) * 180) / Math.PI;
          const v = f(lon, lat) + 32768;
          const i = (py * 256 + px) * 4;
          data[i] = Math.floor(v / 256);
          data[i + 1] = Math.floor(v) % 256;
          data[i + 2] = Math.round((v % 1) * 256);
          data[i + 3] = 255;
        }
      cache.set(key, data);
    }
    return cache.get(key)!;
  };
}

describe("elevation core", () => {
  it("decodes terrarium RGB", () => {
    expect(decodeTerrarium(128, 0, 0)).toBe(0);
    expect(decodeTerrarium(127, 255, 128)).toBe(-0.5);
    expect(decodeTerrarium(131, 232, 0)).toBe(1000);
  });

  it("finds the tile of a known point", () => {
    // Jerusalem at z12.
    const { tx, ty } = tilePixel(35.2137, 31.7683, 12);
    expect([tx, ty]).toEqual([2448, 1666]);
  });

  it("densifies every 30 m and ends on the last point", () => {
    const pts = densify([
      [35, 32],
      [35, 32.01],
    ]);
    expect(pts.length).toBe(39); // 1.11 km / 30 m ≈ 37 steps + start + end
    expect(pts[pts.length - 1].km).toBeCloseTo(1.112, 2);
  });

  it("ignores noise below the threshold but counts real climbs", () => {
    const noisy = [100, 102, 99, 101, 100, 103, 100];
    expect(gainLoss(noisy, 5)).toEqual({ gain: 0, loss: 0 });
    expect(gainLoss([100, 110, 120, 115, 100], 5)).toEqual({ gain: 20, loss: 20 });
  });

  it("smooths with a centred moving average", () => {
    expect(smooth([0, 0, 10, 0, 0], 3)).toEqual([0, 10 / 3, 10 / 3, 10 / 3, 0]);
  });

  it("downsamples keeping both ends", () => {
    const pts = Array.from({ length: 1000 }, (_, i) => i);
    const d = downsample(pts, 120);
    expect(d.length).toBe(120);
    expect(d[0]).toBe(0);
    expect(d[119]).toBe(999);
  });

  it("measures a steady climb on a synthetic slope", () => {
    // Rises 100 m per 0.01° of latitude (~1.1 km): a 0.05° walk north climbs 500 m.
    const getTile = fakeTiles((_lon, lat) => (lat - 32) * 10_000);
    const e = elevationSummary([[[35, 32], [35, 32.05]]], getTile);
    expect(e).not.toBeNull();
    expect(e!.gainM).toBeGreaterThan(480);
    expect(e!.gainM).toBeLessThan(520);
    expect(e!.lossM).toBe(0);
    expect(e!.profile[0][0]).toBe(0);
    expect(e!.profile[e!.profile.length - 1][0]).toBeCloseTo(5.56, 1);
  });

  it("returns null when a tile is missing", () => {
    expect(elevationSummary([[[35, 32], [35, 32.01]]], () => null)).toBeNull();
  });
});

describe("segment splitting", () => {
  const line: LL[] = Array.from({ length: 101 }, (_, i) => [35, 32 + i * 0.001]); // ~11.1 km north

  it("projects a point beside the line", () => {
    const p = project(line, [35.002, 32.05]);
    expect(p.off).toBeCloseTo(0.189, 2);
    expect(p.along).toBeCloseTo(5.56, 1);
  });

  it("cuts a line into contiguous pieces", () => {
    const pieces = cutLine(line, [3, 7]);
    expect(pieces.length).toBe(3);
    expect(pieces[0][pieces[0].length - 1]).toEqual(pieces[1][0]);
    expect(pieces[1][pieces[1].length - 1]).toEqual(pieces[2][0]);
  });

  const trail = () => ({
    lines: [line],
    segments: [1, 2, 3].map((n) => ({ id: `t-${n}`, n, lines: [] as LL[][], computedKm: null as number | null, bbox: null, geometrySource: null as string | null })),
  });
  const pts = (a: LL, b: LL) => ({ points: [{ after: 1, lonLat: a, label: "A" }, { after: 2, lonLat: b, label: "B" }] });

  it("splits at boundary points in order", () => {
    const t = trail();
    expect(splitAtBoundaries(t, pts([35.001, 32.03], [35.001, 32.07]))).toBe("split into 3 segments");
    expect(t.segments.map((s) => Math.round(s.computedKm!))).toEqual([3, 4, 3]);
    expect(t.segments.every((s) => s.geometrySource === "split-at-boundaries")).toBe(true);
  });

  it("reverses the line when the points run the other way", () => {
    const t = trail();
    expect(splitAtBoundaries(t, pts([35, 32.08], [35, 32.02]))).toMatch(/reversed/);
    expect(t.segments[0].lines[0][0]).toEqual(line[line.length - 1]);
  });

  it("refuses points far off the line, and multi-piece lines", () => {
    expect(splitAtBoundaries(trail(), pts([35.05, 32.03], [35, 32.07]))).toMatch(/off the line/);
    const t = trail();
    t.lines = [line, line];
    expect(splitAtBoundaries(t, pts([35, 32.03], [35, 32.07]))).toMatch(/pieces/);
  });
});
