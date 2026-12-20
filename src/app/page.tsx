"use client";
import { useEffect, useMemo, useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import FilterBar from "@/components/FilterBar";
import SelectionPanel from "@/components/SelectionPanel";
import TrailRow from "@/components/TrailRow";
import { BackpackCount, DataNotice, TrailMap } from "@/components/bits";
import type { MapSelection } from "@/components/TrailMap";
import { useProgress, useTrailData } from "@/lib/data";
import { applyFilters, EMPTY_FILTERS, type Filters } from "@/lib/filters";
import { bboxIntersects } from "@/lib/geo";
import { loadGeometry } from "@/lib/geometry";
import { useAppState } from "@/lib/store";
import type { BBox, Region, Trail } from "@/lib/types";

function anchor(t: Trail): [number, number] | null {
  return t.start ?? t.center ?? null;
}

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
  const [loadingLine, setLoadingLine] = useState(false);

  const filtered = useMemo(() => applyFilters(trails, filters, progress), [trails, filters, progress]);
  const inView = useMemo(() => {
    if (!view) return filtered;
    const cx = (view[0] + view[2]) / 2,
      cy = (view[1] + view[3]) / 2;
    return filtered
      .filter((t) => {
        if (t.bbox) return bboxIntersects(t.bbox, view);
        const a = anchor(t);
        return !a || (a[0] >= view[0] && a[0] <= view[2] && a[1] >= view[1] && a[1] <= view[3]);
      })
      .map((t) => {
        const a = anchor(t);
        return { t, d: (t.kind === "local" ? 1 : 0) * 10 + (a ? Math.hypot(a[0] - cx, a[1] - cy) : 5) };
      })
      .sort((a, b) => a.d - b.d)
      .map((x) => x.t);
  }, [filtered, view]);
  const regions = useMemo(() => [...new Set(trails.map((t) => t.region).filter(Boolean))] as Region[], [trails]);
  const selTrail = sel.trailId ? trails.find((t) => t.id === sel.trailId) ?? null : null;

  function select(s: MapSelection, fly = false) {
    setSel(s);
    if (!s.trailId) return setSnap("peek");
    setSnap("half");
    const t = trails.find((x) => x.id === s.trailId);
    if (!t) return;
    const seg = s.segmentId ? t.segments.find((x) => x.id === s.segmentId) : null;
    const bb = seg?.bbox ?? t.bbox;
    if (bb && fly) setFocus([...bb] as BBox);
    if (t.lazy && !t.lines.length && t.osm) {
      const a = anchor(t);
      if (a) setFocus([a[0], a[1], a[0], a[1]]);
      setLoadingLine(true);
      loadGeometry(t.osm.id)
        .then((g) => g && setFocus([...g.bbox] as BBox))
        .finally(() => setLoadingLine(false));
    }
  }

  // Typing a search opens the sheet so results are visible.
  useEffect(() => {
    if (filters.q && snap === "peek") setSnap("half");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.q]);

  const list = (
    <div className="px-4 pb-4">
      <div className="lg:hidden">
        <FilterBar value={filters} onChange={setFilters} regions={regions} resultCount={filtered.length} compact />
      </div>
      {error && <p className="mt-6 text-danger text-sm">טעינת השבילים נכשלה.</p>}
      {data && inView.length === 0 && <p className="mt-8 text-center text-mute">אין כאן שבילים. נסו להתרחק במפה.</p>}
      <ul className="mt-2">
        {inView.slice(0, 60).map((t) => (
          <TrailRow key={t.id} t={t} p={progress.byTrail.get(t.id)} onClick={() => select({ trailId: t.id, segmentId: null }, true)} />
        ))}
      </ul>
    </div>
  );

  const panel = selTrail ? (
    <SelectionPanel
      trail={selTrail}
      segmentId={sel.segmentId}
      progress={progress}
      loadingLine={loadingLine}
      onSelectSegment={(id) => select({ trailId: selTrail.id, segmentId: id }, true)}
      onClose={() => select({ trailId: null, segmentId: null })}
    />
  ) : (
    list
  );

  const sheetHeader = !selTrail && (
    <div className="flex items-baseline justify-between px-5 pb-2">
      <h2 className="text-[1.35rem] text-slate">שבילים באזור</h2>
      <span className="num text-sm text-mute">{inView.length.toLocaleString("he-IL")}</span>
    </div>
  );

  return (
    <div className="relative h-dvh overflow-hidden [--map-controls-top:calc(var(--safe-top)+5.25rem)] lg:[--map-controls-top:10rem]">
      <TrailMap className="absolute inset-0" trails={filtered} completed={progress.completedSegments} selection={sel} onSelect={(s) => select(s)} onViewChange={setView} focus={focus} fitPadding={{ top: 110, bottom: 300, left: 40, right: 40 }} />

      {/* Floating top bar */}
      <div className="absolute inset-x-0 top-0 z-20 pointer-events-none pt-[calc(var(--safe-top)+0.75rem)] px-3 lg:pt-24 lg:px-6">
        <DataNotice data={data} />
        <div className="flex items-center justify-between gap-2">
          <h1 className="pointer-events-auto glass rounded-full px-4 py-2 font-display text-[1.05rem] text-slate lg:hidden">
            אל בורות <span className="text-red">המים</span>
          </h1>
          <span className="hidden lg:block" />
          <BackpackCount points={progress.totalPoints} className="pointer-events-auto" />
        </div>
      </div>

      {/* Desktop floating panel */}
      <aside className="hidden lg:flex flex-col absolute z-20 right-6 top-24 bottom-6 w-[400px] glass rounded-[28px] overflow-hidden" aria-label="שבילים">
        {!selTrail && (
          <div className="px-5 pt-5 pb-2">
            <div className="flex items-baseline justify-between pb-3">
              <h2 className="text-[1.5rem] text-slate">שבילים באזור</h2>
              <span className="num text-mute">{inView.length.toLocaleString("he-IL")}</span>
            </div>
            <FilterBar value={filters} onChange={setFilters} regions={regions} resultCount={filtered.length} />
          </div>
        )}
        <div className={`flex-1 overflow-y-auto ${selTrail ? "pt-4" : ""}`}>{panel}</div>
      </aside>

      <BottomSheet snap={snap} onSnap={setSnap} label={selTrail ? selTrail.nameHe : "שבילים באזור"} header={sheetHeader} contentKey={sel.trailId ?? "list"}>
        {panel}
      </BottomSheet>
    </div>
  );
}
