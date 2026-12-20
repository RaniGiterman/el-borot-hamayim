import type { Difficulty, Region, Trail } from "./types";
import type { Progress } from "./data";

export interface Filters {
  q: string;
  region: Region | "";
  difficulty: Difficulty | "";
  dist: "" | "short" | "mid" | "long";
  season: "" | "סתיו" | "חורף" | "אביב" | "קיץ";
  status: "" | "done" | "progress" | "todo";
}

export const EMPTY_FILTERS: Filters = { q: "", region: "", difficulty: "", dist: "", season: "", status: "" };

export function trailKm(t: Trail): number | null {
  return t.official.distanceKm ?? t.computedKm ?? null;
}

export function trailDifficulties(t: Trail): Difficulty[] {
  const s = new Set<Difficulty>();
  if (t.official.difficulty) s.add(t.official.difficulty);
  for (const seg of t.segments) if (seg.difficulty) s.add(seg.difficulty);
  return [...s];
}

const norm = (s: string) => s.replace(/["״׳'\-–]/g, "").toLowerCase().trim();

export function applyFilters(trails: Trail[], f: Filters, p: Progress): Trail[] {
  const q = norm(f.q);
  return trails.filter((t) => {
    if (q && !norm(`${t.nameHe} ${t.nameEn ?? ""} ${t.segments.map((s) => s.nameHe).join(" ")}`).includes(q)) return false;
    if (f.region && t.region !== f.region) return false;
    if (f.difficulty && !trailDifficulties(t).includes(f.difficulty)) return false;
    if (f.dist) {
      const km = trailKm(t);
      if (km == null) return false;
      if (f.dist === "short" && km >= 15) return false;
      if (f.dist === "mid" && (km < 15 || km > 60)) return false;
      if (f.dist === "long" && km <= 60) return false;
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
  return (["region", "difficulty", "dist", "season", "status"] as const).filter((k) => f[k]).length;
}
