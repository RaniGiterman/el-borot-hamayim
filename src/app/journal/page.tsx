"use client";
import Link from "next/link";
import { useMemo } from "react";
import { EmptyState, PageHeader, TrailArt } from "@/components/bits";
import PhotoThumb from "@/components/PhotoThumb";
import { Backpack } from "@/components/brand";
import { buildIndex, useProgress, useTrailData } from "@/lib/data";
import { formatDuration, formatKm } from "@/lib/geo";
import { segmentKm, sortActivities } from "@/lib/rewards";
import { heDate } from "@/lib/shareCard";
import { useAppState } from "@/lib/store";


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
      <PageHeader title="היומן" />
      <div className="px-5 lg:px-0 flex flex-wrap gap-2.5">
        <Link href="/journal/new" className="btn btn-accent">
          רישום טיול
        </Link>
      </div>

      {!activities.length && (
        <EmptyState title="היומן עדיין ריק" body="סמנו שביל שעשיתם — מהמפה או מעמוד השביל.">
          <Link href="/" className="btn btn-quiet bg-white/60">
            למפה
          </Link>
        </EmptyState>
      )}

      {groups.map(([month, items]) => (
        <section key={month} className="mt-9 px-5 lg:px-0">
          <h2 className="eyebrow">{new Date(`${month}-01T12:00:00`).toLocaleDateString("he-IL", { month: "long", year: "numeric" })}</h2>
          <ul className="mt-3 glass rounded-[24px] px-4 divide-y divide-rule/60">
            {items.map((a) => {
              const segs = a.segmentIds.map((id) => index.get(id)).filter(Boolean);
              const trailNames = [...new Set(segs.map((s) => s!.trail.nameHe))];
              const km = a.distanceKm ?? (segs.reduce((x, s) => x + (segmentKm(s!.seg, s!.trail) ?? 0), 0) || null);
              const thumbTrail = segs[0]?.trail;
              const pts = progress.ledger.filter((t) => t.activityId === a.id).reduce((x, t) => x + t.points, 0);
              return (
                <li key={a.id}>
                  <Link href={`/journal/${a.id}`} className="flex items-center gap-3.5 py-3 min-h-[72px] group">
                    {a.photoIds[0] ? (
                      <PhotoThumb id={a.photoIds[0]} className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
                    ) : thumbTrail ? (
                      <TrailArt t={thumbTrail} className="h-14 w-14 shrink-0" rounded="rounded-2xl" sizes="56px" />
                    ) : (
                      <span className="h-14 w-14 shrink-0 rounded-2xl bg-sand" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-[1.2rem] text-slate group-hover:text-red-ink transition-colors truncate">
                        {a.title || trailNames.join(" · ") || "טיול ללא מקטע"}
                      </div>
                      <div className="mt-0.5 text-[13px] text-mute">
                        {heDate(a.date)}
                        {segs.length > 1 && ` · ${segs.length} מקטעים`}
                        {km != null && ` · ${formatKm(km)} ק״מ`}
                        {a.durationMin != null && ` · ${formatDuration(a.durationMin)}`}
                      </div>
                    </div>
                    {progress.ledger.some((t) => t.activityId === a.id) ? (
                      <span className="shrink-0 flex items-center gap-1.5 text-slate">
                        <Backpack size={16} />
                        <span className="num">{pts}</span>
                      </span>
                    ) : (
                      a.segmentIds.length > 0 && <span className="shrink-0 text-xs text-faint">חזרה</span>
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
