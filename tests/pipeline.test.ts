// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck — exercises the untyped build-time .mjs modules
import { describe, expect, it } from "vitest";
import { parseMarking, fromNames } from "../scripts/lib/marking.mjs";
import { dedupe, startPoint, NOT_WALKING, altNames } from "../scripts/lib/local.mjs";
import { gainLoss, samplePoints } from "../scripts/lib/elevation.mjs";
import { vetCommonsFile, fileFromUrl } from "../scripts/lib/photos.mjs";

const flat = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 100;

describe("trail marking parser", () => {
  it("reads multi-colour osmc:symbol (Ramon ring is white-purple-white, not red)", () => {
    const m = parseMarking({ "osmc:symbol": "purple:white:purple_stripe", colour: "red" });
    expect(m.he).toBe("לבן-סגול-לבן");
    expect(m.s).toHaveLength(3);
  });
  it("falls back to colour as white-X-white", () => {
    expect(parseMarking({ colour: "red" }).he).toBe("לבן-אדום-לבן");
  });
  it("handles INT-style two stripes", () => {
    expect(parseMarking({ "osmc:symbol": "white:white:blue_stripe:orange_stripe" }).he).toBe("לבן-כחול-כתום");
  });
  it("never returns raw values", () => {
    expect(parseMarking({ "osmc:symbol": "foo:bar:baz_qux" })).toBeNull();
    expect(parseMarking({})).toBeNull();
  });
  it("builds from curated names", () => {
    expect(fromNames(["white", "blue", "white"]).he).toBe("לבן-כחול-לבן");
  });
});

describe("walking classification", () => {
  it("excludes vehicle and bike routes", () => {
    for (const n of ["דרך בורמה (מעקף רכב)", "מסלול ג'יפים", "סינגל יער בן שמן", "MTB loop"]) expect(NOT_WALKING.test(n)).toBe(true);
    for (const n of ["נחל עמוד", "שביל הגולן", "עין כפירה"]) expect(NOT_WALKING.test(n)).toBe(false);
  });
  it("collects alternative names", () => {
    expect(altNames({ alt_name: "א;ב", "name:en": "Ein Kfira" })).toEqual(["א", "ב", "Ein Kfira"]);
  });
});

describe("start points", () => {
  const line: [number, number][] = [[0, 0], [0.01, 0], [0.02, 0]];
  it("prefers a mapped access node", () => {
    expect(startPoint({ chains: [line], firstWay: line, access: [5, 5], circular: true, dist: flat })).toEqual({ p: [5, 5], kind: "access" });
  });
  it("labels a loop's point as on-route, never as the official start", () => {
    expect(startPoint({ chains: [line], firstWay: line, access: null, circular: true, dist: flat }).kind).toBe("onroute");
  });
  it("picks the linear end nearest the first way", () => {
    const fw: [number, number][] = [[0.02, 0], [0.021, 0]];
    expect(startPoint({ chains: [line], firstWay: fw, access: null, circular: false, dist: flat })).toEqual({ p: [0.02, 0], kind: "start" });
  });
});

describe("dedupe", () => {
  it("merges the same route mapped twice", () => {
    const { keep, merged } = dedupe(
      [
        { id: 2, n: "נוף הכרמל", c: [35, 32.7], km: 5.0 },
        { id: 1, n: "נוף הכרמל", c: [35.001, 32.7], km: 5.2 },
      ],
      (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 100,
    );
    expect(keep).toHaveLength(1);
    expect(keep[0].id).toBe(1);
    expect(keep[0].dup).toEqual([2]);
    expect(merged).toHaveLength(1);
  });
  it("keeps same-name routes with different alignments", () => {
    const { keep } = dedupe(
      [
        { id: 1, n: "נוף הכרמל", c: [35, 32.7], km: 5 },
        { id: 2, n: "נוף הכרמל", c: [35.2, 32.9], km: 5 },
        { id: 3, n: "נוף הכרמל", c: [35, 32.7], km: 12 },
      ],
      (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 100,
    );
    expect(keep).toHaveLength(3);
  });
});

describe("elevation", () => {
  it("accumulates gain with hysteresis (ignores DEM noise)", () => {
    expect(gainLoss([100, 102, 110, 108, 120, 119, 90])).toEqual({ gain: 20, loss: 30 });
  });
  it("samples at most n points along a line", () => {
    const l: [number, number][] = Array.from({ length: 500 }, (_, i) => [i / 1000, 0]);
    const s = samplePoints([l], 100);
    expect(s.length).toBeLessThanOrEqual(100);
    expect(s[0]).toEqual(l[0]);
  });
});

describe("photo gate", () => {
  const meta = (o: Record<string, unknown>) => async () => ({ query: { pages: { 1: { imageinfo: [{ width: 2000, height: 1300, mime: "image/jpeg", extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "Someone" }, ...o } }] } } } });
  it("accepts a licensed landscape photo with credit", async () => {
    const p = await vetCommonsFile(meta({}), "Nahal Amud view.jpg");
    expect(p?.credit).toBe("Someone · CC BY-SA 4.0");
    expect(p?.url).toContain("Special:FilePath");
  });
  it("ignores Commons meta categories but rejects sign/map categories", async () => {
    expect(await vetCommonsFile(meta({ Categories: { value: "Media with locations|Pages with maps|Makhtesh Ramon" } }), "Ramon crater view.jpg")).not.toBeNull();
    expect(await vetCommonsFile(meta({ Categories: { value: "Trail signs in Israel" } }), "IMG_1.jpg")).toBeNull();
  });
  it("rejects signs, maps and plaques by name or description", async () => {
    expect(await vetCommonsFile(meta({}), "Trail sign Golan.jpg")).toBeNull();
    expect(await vetCommonsFile(meta({}), "Israel National Trail map.jpg")).toBeNull();
    expect(await vetCommonsFile(meta({ ImageDescription: { value: "Memorial plaque near the spring" } }), "IMG_1234.jpg")).toBeNull();
  });
  it("rejects unlicensed and tiny images", async () => {
    expect(await vetCommonsFile(meta({ LicenseShortName: { value: "All rights reserved" } }), "a.jpg")).toBeNull();
    const tiny = async () => ({ query: { pages: { 1: { imageinfo: [{ width: 300, height: 200, mime: "image/jpeg", extmetadata: { LicenseShortName: { value: "CC0" } } }] } } } });
    expect(await vetCommonsFile(tiny, "a.jpg")).toBeNull();
  });
  it("only takes Commons URLs", () => {
    expect(fileFromUrl("https://example.com/x.jpg")).toBeNull();
  });
});
