import type { Activity, Region, Trail } from "./types";
import type { Progress } from "./data";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  progress: number; // 0..1
  /** Present only when it can be determined from the data. */
  date?: string;
}

const pct = (v: number, of: number) => (of <= 0 ? 0 : Math.max(0, Math.min(1, v / of)));

function kmMilestone(p: Progress, km: number) {
  let acc = 0;
  for (const tx of p.ledger) {
    acc += tx.breakdown.km;
    if (acc >= km) return tx.date;
  }
  return undefined;
}

export function computeAchievements(trails: Trail[], acts: Activity[], p: Progress): Achievement[] {
  const golan = trails.find((t) => t.id === "golan-trail");
  const inta = trails.find((t) => t.id === "israel-national-trail");
  const regionsInData = new Set(trails.map((t) => t.region).filter((r): r is Region => !!r && r !== "national"));
  const visited = [...p.regionsVisited].filter((r) => r !== "national");
  const trailDone = (t?: Trail) => {
    if (!t) return { earned: false, progress: 0 };
    const b = p.byTrail.get(t.id)!;
    return { earned: b.total > 0 && b.done === b.total, progress: pct(b.done, b.total) };
  };
  const lastDate = (t?: Trail) =>
    t ? t.segments.map((s) => p.firstCompletion.get(s.id)?.date).filter(Boolean).sort().pop() : undefined;

  const list: Achievement[] = [
    {
      id: "first",
      title: "המוצ׳ילה הראשונה",
      description: "השלמת המקטע הראשון בשביל",
      earned: p.ledger.length > 0,
      progress: pct(p.ledger.length, 1),
      date: p.ledger[0]?.date,
    },
    {
      id: "km50",
      title: "50 ק״מ על השביל",
      description: "חמישים קילומטרים של מקטעים שהושלמו",
      earned: p.completedKm >= 50,
      progress: pct(p.completedKm, 50),
      date: kmMilestone(p, 50),
    },
    {
      id: "km100",
      title: "100 ק״מ על השביל",
      description: "מאה קילומטרים של מקטעים שהושלמו",
      earned: p.completedKm >= 100,
      progress: pct(p.completedKm, 100),
      date: kmMilestone(p, 100),
    },
    {
      id: "km500",
      title: "חצי אלף",
      description: "חמש מאות קילומטרים על שבילי הארץ",
      earned: p.completedKm >= 500,
      progress: pct(p.completedKm, 500),
      date: kmMilestone(p, 500),
    },
    {
      id: "seg10",
      title: "עשרה מקטעים",
      description: "עשרה מקטעים שונים שהושלמו",
      earned: p.ledger.length >= 10,
      progress: pct(p.ledger.length, 10),
      date: p.ledger[9]?.date,
    },
    {
      id: "golan",
      title: "השלמת שביל הגולן",
      description: golan ? `כל ${golan.segments.length} המקטעים של שביל הגולן` : "השביל טרם יובא",
      ...trailDone(golan),
      date: trailDone(golan).earned ? lastDate(golan) : undefined,
    },
    {
      id: "int",
      title: "השלמת שביל ישראל",
      description: "כל מקטעי שביל ישראל, מהחרמון ועד אילת",
      ...trailDone(inta),
      date: trailDone(inta).earned ? lastDate(inta) : undefined,
    },
    {
      id: "regions",
      title: "בכל אזורי הארץ",
      description: `מקטע לפחות בכל אחד מ-${regionsInData.size || "—"} האזורים`,
      earned: regionsInData.size > 0 && visited.length >= regionsInData.size,
      progress: pct(visited.length, regionsInData.size),
    },
    {
      id: "gps",
      title: "צעד אחר צעד",
      description: "טיול ראשון שתועד בהקלטת GPS או בייבוא GPX",
      earned: acts.some((a) => a.source === "gps" || a.source === "gpx"),
      progress: acts.some((a) => a.source === "gps" || a.source === "gpx") ? 1 : 0,
    },
  ];
  return list;
}
