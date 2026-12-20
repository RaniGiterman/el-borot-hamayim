"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import FilterBar from "@/components/FilterBar";
import SelectionPanel from "@/components/SelectionPanel";
import { DataNotice, ProgressBar, regionText, TrailDistance, TrailMap } from "@/components/bits";
import type { MapSelection } from "@/components/TrailMap";
import { useProgress, useTrailData } from "@/lib/data";
import { applyFilters, EMPTY_FILTERS, type Filters } from "@/lib/filters";
import { bboxIntersects } from "@/lib/geo";
import { useAppState } from "@/lib/store";
import type { BBox, Region, Trail } from "@/lib/types";

export default function MapPage() {
  const { data, error } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sel, setSel] = useState<MapSelection>({ trailId: null, segmentId: null });
  const [view, setView] = useState<BBox | null>(null);
  const [focus, setFocus] = useState<BBox | null>(null);
  const [snap, setSnap] = useState<"peek" | "half" | "full">("peek");

  const filtered = useMemo(() => applyFilters(trails, filters, progress), [trails, filters, progress]);
  const inView = useMemo(
    () => filtered.filter((t) => !t.bbox || !view || bboxIntersects(t.bbox, view)).sort((a, b) => (b.computedKm ?? 0) - (a.computedKm ?? 0)),
    [filtered, view],
  );
  const regions = useMemo(() => [...new Set(trails.map((t) => t.region).filter(Boolean))] as Region[], [trails]);
  const selTrail = sel.trailId ? trails.find((t) => t.id === sel.trailId) ?? null : null;

  function select(s: MapSelection, fly = false) {
    setSel(s);
    if (s.trailId) {
      setSnap("half");
      if (fly) {
        const t = trails.find((x) => x.id === s.trailId);
        const seg = s.segmentId ? t?.segments.find((x) => x.id === s.segmentId) : null;
        const bb = seg?.bbox ?? t?.bbox;
        if (bb) setFocus([...bb] as BBox);
      }
    } else setSnap("peek");
  }

  const list = (
    <div className="px-5 pb-6">
      <div className="flex items-baseline justify-between pt-1 pb-3">
        <h2 className="text-xl text-slate">באזור המפה</h2>
        <span className="text-sm text-mute">
          <span className="num">{inView.length}</span> שבילים
        </span>
      </div>
      <FilterBar value={filters} onChange={setFilters} regions={regions} resultCount={filtered.length} compact />
      {error && <p className="mt-6 text-danger text-sm">טעינת נתוני השבילים נכשלה ({error}).</p>}
      {data && inView.length === 0 && (
        <p className="mt-8 text-center text-mute">אין שבילים שתואמים לסינון בתצוגה הנוכחית. נסו להתרחק במפה או לנקות את הסינון.</p>
      )}
      <ul className="mt-3 divide-y hairline">
        {inView.slice(0, 80).map((t) => (
          <TrailRow key={t.id} t={t} p={progress.byTrail.get(t.id)!} onClick={() => select({ trailId: t.id, segmentId: null }, true)} />
        ))}
      </ul>
      {inView.length > 80 && <p className="py-3 text-center text-sm text-mute">מוצגים 80 הראשונים — התקרבו במפה לצמצום.</p>}
    </div>
  );

  const panel = selTrail ? (
    <SelectionPanel
      trail={selTrail}
      segmentId={sel.segmentId}
      progress={progress}
      onSelectSegment={(id) => select({ trailId: selTrail.id, segmentId: id }, true)}
      onClose={() => select({ trailId: null, segmentId: null })}
    />
  ) : (
    list
  );

  return (
    <div className="relative h-[calc(100dvh-var(--nav-h)-var(--safe-bottom))] lg:h-[calc(100dvh-4rem)] flex flex-col">
      <DataNotice data={data} />
      <div className="relative flex-1 lg:flex lg:flex-row">
        <aside className="hidden lg:block w-[420px] shrink-0 border-l hairline overflow-y-auto bg-paper pt-5" aria-label="רשימת שבילים">
          {panel}
        </aside>
        <div className="absolute inset-0 lg:relative lg:inset-auto lg:flex-1">
          <TrailMap
            className="absolute inset-0"
            trails={filtered}
            completed={progress.completedSegments}
            selection={sel}
            onSelect={(s) => select(s)}
            onViewChange={setView}
            focus={focus}
          />
          <div className="lg:hidden absolute top-0 inset-x-0 pt-[calc(var(--safe-top)+0.75rem)] px-4 pointer-events-none flex justify-start">
            <Link href="/record" className="pointer-events-auto rounded-full bg-slate text-paper px-4 py-2.5 text-[13px] font-bold shadow-sm">
              הקלטת טיול
            </Link>
          </div>
        </div>
      </div>
      <BottomSheet snap={snap} onSnap={setSnap} label={selTrail ? `פרטי ${selTrail.nameHe}` : "רשימת שבילים"}>
        {panel}
      </BottomSheet>
    </div>
  );
}

function TrailRow({ t, p, onClick }: { t: Trail; p: { done: number; total: number }; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="w-full py-3.5 text-start group">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-display text-[1.15rem] text-slate group-hover:text-sienna-ink transition-colors">{t.nameHe}</span>
          <span className="shrink-0 text-sm text-mute">
            <TrailDistance t={t} />
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-3 text-[13px] text-mute">
          <span>
            {regionText(t)} · {t.segments.length} {t.segments.length === 1 ? "מקטע" : "מקטעים"}
            {!t.lines.length && " · ללא גאומטריה"}
          </span>
          {p.done > 0 && (
            <span className="font-bold text-olive-ink">
              {p.done}/{p.total}
            </span>
          )}
        </div>
        {p.done > 0 && (
          <div className="mt-2">
            <ProgressBar value={p.done / p.total} />
          </div>
        )}
      </button>
    </li>
  );
}
