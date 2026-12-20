import { trailKm } from "./filters";
import type { Trail } from "./types";

export type Quality = "official" | "geometry" | "estimate";

export const QUALITY_LABEL: Record<Quality, string> = {
  official: "רשמי",
  geometry: "נמדד על קו המסלול",
  estimate: "אומדן",
};

export function distanceFact(t: Trail): { km: number; q: Quality } | null {
  if (t.official.distanceKm != null) return { km: t.official.distanceKm, q: "official" };
  if (t.computedKm != null) return { km: t.computedKm, q: "geometry" };
  return null;
}

export function gainFact(t: Trail): { m: number; q: Quality } | null {
  if (t.official.elevationGainM != null) return { m: t.official.elevationGainM, q: "official" };
  if (t.gainEstimate != null) return { m: t.gainEstimate, q: "estimate" };
  return null;
}

/**
 * Walking-time estimate (always labelled as one): 4 km/h on the flat plus
 * 10 minutes per 100 m of climb when the climb is known. Null without a distance.
 */
export function walkingMinutes(km: number | null, gainM: number | null): number | null {
  if (km == null || km <= 0) return null;
  return Math.round((km / 4) * 60 + (gainM ? (gainM / 100) * 10 : 0));
}

export function durationText(t: Trail): string | null {
  if (t.official.durationNote) return t.official.durationNote;
  const km = trailKm(t);
  if (km == null) return null;
  if (t.multiDay || km > 30) return `כ־${Math.max(2, Math.round(km / 18))} ימי הליכה`;
  const min = walkingMinutes(km, gainFact(t)?.m ?? null);
  if (min == null) return null;
  const h = Math.floor(min / 60),
    m = Math.round((min % 60) / 15) * 15;
  if (!h) return `כ־${Math.max(15, m)} דק׳`;
  return m ? `כ־${h}:${String(m).padStart(2, "0")} שעות` : `כ־${h} ${h === 1 ? "שעה" : "שעות"}`;
}

export function startLabel(t: Trail): string | null {
  if (t.startKind === "access") return "נקודת גישה ממופה";
  if (t.startKind === "start") return "תחילת המסלול";
  if (t.startKind === "onroute") return "מסלול מעגלי · נקודה על המסלול";
  return null;
}
