"use client";
import Link from "next/link";
import { useMemo } from "react";
import { EmptyState, PageHeader } from "@/components/bits";
import { Backpack } from "@/components/brand";
import { buildIndex, useProgress, useTrailData } from "@/lib/data";
import { formatDuration, formatKm } from "@/lib/geo";
import { sortActivities } from "@/lib/rewards";
import { heDate } from "@/lib/shareCard";
import { useAppState } from "@/lib/store";

const SOURCE_LABEL = { manual: "רישום ידני", quick: "סימון מהיר", gps: "הקלטת GPS", gpx: "ייבוא GPX" } as const;

export default function JournalPage() {
  const { data } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const index = useMemo(() => buildIndex(trails), [trails]);
  const sorted = useMemo(() => sortActivities(activities).reverse(), [activities]);

  const groups = useMemo(() => {
    const m = new Map<string, typeof sorted>();
    for (const a of sorted) {
      const k = a.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return [...m.entries()];
  }, [sorted]);

  return (
    <div className="max-w-3xl mx-auto lg:px-8 pb-16">
      <PageHeader eyebrow={activities.length ? `${activities.length} רשומות` : undefined} title="היומן שלי" />
      <div className="px-5 lg:px-0 flex flex-wrap gap-2.5">
        <Link href="/journal/new" className="btn btn-primary">
          רישום טיול
        </Link>
        <Link href="/record" className="btn btn-quiet">
          הקלטת GPS
        </Link>
        <Link href="/journal/new?import=gpx" className="btn btn-quiet">
          ייבוא GPX
        </Link>
      </div>

      {!activities.length && (
        <EmptyState title="היומן עדיין ריק" body="רשמו טיול שעשיתם, הקליטו טיול חדש, או סמנו מקטעים שהשלמתם ישירות מעמוד השביל.">
          <Link href="/trails" className="btn btn-quiet">
            לבחירת שביל
          </Link>
        </EmptyState>
      )}

      {groups.map(([month, items]) => (
        <section key={month} className="mt-9 px-5 lg:px-0">
          <h2 className="eyebrow">{new Date(`${month}-01T12:00:00`).toLocaleDateString("he-IL", { month: "long", year: "numeric" })}</h2>
          <ul className="mt-2 divide-y hairline">
            {items.map((a) => {
              const segs = a.segmentIds.map((id) => index.get(id)).filter(Boolean);
              const trailNames = [...new Set(segs.map((s) => s!.trail.nameHe))];
              const pts = progress.ledger.filter((t) => t.activityId === a.id).reduce((x, t) => x + t.points, 0);
              return (
                <li key={a.id}>
                  <Link href={`/journal/${a.id}`} className="flex items-start justify-between gap-4 py-4 group">
                    <div className="min-w-0">
                      <div className="font-display text-[1.2rem] text-slate group-hover:text-sienna-ink transition-colors truncate">
                        {a.title || trailNames.join(" · ") || "טיול ללא מקטע"}
                      </div>
                      <div className="mt-0.5 text-[13px] text-mute">
                        {heDate(a.date)} · {SOURCE_LABEL[a.source]}
                        {segs.length > 0 && ` · ${segs.length} ${segs.length === 1 ? "מקטע" : "מקטעים"}`}
                        {a.distanceKm != null && ` · ${formatKm(a.distanceKm)} ק״מ`}
                        {a.durationMin != null && ` · ${formatDuration(a.durationMin)}`}
                      </div>
                    </div>
                    {pts > 0 ? (
                      <span className="shrink-0 flex items-center gap-1.5 text-slate">
                        <Backpack size={16} />
                        <span className="num">{pts}</span>
                      </span>
                    ) : (
                      a.segmentIds.length > 0 && <span className="shrink-0 text-xs text-faint mt-1">חזרה על מקטע</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
