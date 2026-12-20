import type { Difficulty, Region, Trail } from "./types";
import { REGION_LABEL, type Progress } from "./data";

export type Tab = "all" | "day" | "long" | "todo" | "done";
export const TABS: { v: Tab; l: string }[] = [
  { v: "all", l: "הכל" },
  { v: "day", l: "מסלולי יום" },
  { v: "long", l: "שבילים ארוכים" },
  { v: "todo", l: "טרם השלמתי" },
  { v: "done", l: "הושלמו" },
];

/** A day route: a single-day local walk. Long/regional trails and multi-day loops are "long". */
export const isDayRoute = (t: Trail) => t.kind === "local" && !t.multiDay;

export interface Filters {
  q: string;
  region: Region | "";
  difficulty: Difficulty | "";
  dist: "" | "xs" | "short" | "mid" | "long";
  type: "" | "loop" | "linear";
  season: "" | "סתיו" | "חורף" | "אביב" | "קיץ";
  status: "" | "done" | "progress" | "todo";
}

export const EMPTY_FILTERS: Filters = { q: "", region: "", difficulty: "", dist: "", type: "", season: "", status: "" };

export function trailKm(t: Trail): number | null {
  return t.official.distanceKm ?? t.computedKm ?? null;
}

export function trailDifficulties(t: Trail): Difficulty[] {
  const s = new Set<Difficulty>();
  if (t.official.difficulty) s.add(t.official.difficulty);
  for (const seg of t.segments) if (seg.difficulty) s.add(seg.difficulty);
  return [...s];
}

export const norm = (s: string) => s.replace(/["״׳'\-–]/g, "").replace(/\s+/g, " ").toLowerCase().trim();

export function searchText(t: Trail) {
  return norm([t.nameHe, t.nameEn ?? "", ...(t.alt ?? []), ...t.segments.map((s) => s.nameHe), t.region ? REGION_LABEL[t.region] : ""].join(" "));
}

export function isLoop(t: Trail): boolean | null {
  if (t.startKind === "onroute") return true;
  if (t.startKind === "start") return false;
  return null;
}

export function tabFilter(trails: Trail[], tab: Tab, p: Progress): Trail[] {
  return trails.filter((t) => {
    const b = p.byTrail.get(t.id);
    const done = b ? b.done : 0,
      total = b ? b.total : 0;
    if (tab === "day") return isDayRoute(t);
    if (tab === "long") return !isDayRoute(t);
    if (tab === "todo") return !(total && done === total);
    if (tab === "done") return !!total && done === total;
    return true;
  });
}

export function applyFilters(trails: Trail[], f: Filters, p: Progress): Trail[] {
  const q = norm(f.q);
  return trails.filter((t) => {
    if (q && !q.split(" ").every((w) => searchText(t).includes(w))) return false;
    if (f.region && t.region !== f.region) return false;
    if (f.difficulty && !trailDifficulties(t).includes(f.difficulty)) return false;
    if (f.dist) {
      const km = trailKm(t);
      if (km == null) return false;
      if (f.dist === "xs" && km >= 5) return false;
      if (f.dist === "short" && (km < 5 || km >= 15)) return false;
      if (f.dist === "mid" && (km < 15 || km > 60)) return false;
      if (f.dist === "long" && km <= 60) return false;
    }
    if (f.type) {
      const loop = isLoop(t);
      if (loop == null || loop !== (f.type === "loop")) return false;
    }
    if (f.season) {
      const s = t.official.seasons;
      if (!s || !(s.includes(f.season) || s.includes("כל השנה"))) return false;
    }
    if (f.status) {
      const b = p.byTrail.get(t.id);
      const done = b ? b.done : 0,
        total = b ? b.total : 0;
      if (f.status === "done" && !(total && done === total)) return false;
      if (f.status === "progress" && !(done > 0 && done < total)) return false;
      if (f.status === "todo" && done > 0) return false;
    }
    return true;
  });
}

export function activeFilterCount(f: Filters) {
  return (["region", "difficulty", "dist", "type", "season", "status"] as const).filter((k) => f[k]).length;
}
