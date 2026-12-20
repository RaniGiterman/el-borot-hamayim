import type { Trail } from "./types";

export type Status = "done" | "progress" | "todo";

export const STATUS_COLOUR: Record<Status, string> = {
  todo: "#DA525D", // Eugenia Red
  progress: "#C9A672", // Desert Sand, deepened for contrast on the map
  done: "#788D65", // Galilee Green
};
export const SELECTED_COLOUR = "#293E43"; // Deep Water

export function trailStatus(t: Trail, completed: Set<string>): Status {
  const n = t.segments.filter((s) => completed.has(s.id)).length;
  if (!n) return "todo";
  return n === t.segments.length ? "done" : "progress";
}

/** Line features: per-segment when every segment has geometry, else the whole trail, else its light outline. */
export function lineFeatures(trails: Trail[], completed: Set<string>, onlyMine: boolean) {
  const features: GeoJSON.Feature[] = [];
  for (const t of trails) {
    const status = trailStatus(t, completed);
    if (onlyMine && status === "todo") continue;
    const segsWithGeo = t.segments.filter((s) => s.lines.length);
    if (segsWithGeo.length && segsWithGeo.length === t.segments.length && t.segments.length > 1) {
      for (const s of segsWithGeo) {
        const done = completed.has(s.id);
        if (onlyMine && !done) continue;
        features.push({ type: "Feature", properties: { trailId: t.id, segId: s.id, status: done ? "done" : "todo", outline: 0 }, geometry: { type: "MultiLineString", coordinates: s.lines } });
      }
    } else if (t.lines.length) {
      features.push({ type: "Feature", properties: { trailId: t.id, segId: "", status, outline: 0 }, geometry: { type: "MultiLineString", coordinates: t.lines } });
    } else if (t.shape?.length) {
      features.push({ type: "Feature", properties: { trailId: t.id, segId: "", status, outline: 1 }, geometry: { type: "MultiLineString", coordinates: t.shape } });
    }
  }
  return { type: "FeatureCollection" as const, features };
}

export function pointFeatures(trails: Trail[], completed: Set<string>, onlyMine: boolean) {
  const features: GeoJSON.Feature[] = [];
  for (const t of trails) {
    const p = t.start ?? t.center;
    if (!p) continue;
    const status = trailStatus(t, completed);
    if (onlyMine && status === "todo") continue;
    features.push({ type: "Feature", properties: { trailId: t.id, status, major: t.kind === "local" ? 0 : 1 }, geometry: { type: "Point", coordinates: p } });
  }
  return { type: "FeatureCollection" as const, features };
}

/** MapLibre v6 renders with WebGL2 only. */
export function hasWebGL2(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}
