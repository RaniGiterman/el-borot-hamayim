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
import { STATUS_COLOUR } from "@/lib/mapFeatures";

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
  const [mine, setMine] = useState(false);
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const fitPadding = desktop ? { top: 120, bottom: 60, left: 60, right: 460 } : { top: 150, bottom: Math.round((typeof innerHeight === "number" ? innerHeight : 800) * 0.5), left: 30, right: 30 };

  const filtered = useMemo(() => {
    const f = applyFilters(trails, filters, progress);
    return mine ? f.filter((t) => (progress.byTrail.get(t.id)?.done ?? 0) > 0) : f;
  }, [trails, filters, progress, mine]);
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
      {error && <p className="mt-6 text-danger text-sm">טעינת השבילים נכשלה.</p>}
      {data && inView.length === 0 && <p className="mt-8 text-center text-mute">{mine ? "עוד לא סימנתם כאן מסלולים." : "אין כאן מסלולים. נסו להתרחק במפה."}</p>}
      <ul className="mt-2">
        {inView.slice(0, 60).map((t) => (
          <TrailRow key={t.id} t={t} p={progress.byTrail.get(t.id)} completed={progress.completedSegments} onClick={() => select({ trailId: t.id, segmentId: null }, true)} />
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
      <h2 className="text-[1.35rem] text-slate">מסלולים באזור</h2>
      <span className="num text-sm text-mute">{inView.length.toLocaleString("he-IL")}</span>
    </div>
  );

  return (
    <div className="relative h-dvh overflow-hidden [--map-controls-top:calc(var(--safe-top)+7.75rem)] lg:[--map-controls-top:11rem]">
      <TrailMap className="absolute inset-0" trails={filtered} completed={progress.completedSegments} selection={sel} onSelect={(s) => select(s)} onViewChange={setView} focus={focus} onlyCompleted={mine} fitPadding={fitPadding} />

      {/* Floating top bar: search (mobile), backpacks, my-progress toggle + legend */}
      <div className="absolute inset-x-0 top-0 z-20 pointer-events-none pt-[calc(var(--safe-top)+0.75rem)] px-3 lg:pt-24 lg:pe-[440px] lg:ps-6">
        <DataNotice data={data} />
        <h1 className="sr-only">מפת השבילים</h1>
        <div className="flex items-start gap-2">
          <div className="pointer-events-auto flex-1 min-w-0 lg:hidden glass rounded-[24px] p-1.5">
            <FilterBar value={filters} onChange={setFilters} regions={regions} resultCount={filtered.length} compact />
          </div>
          <span className="hidden lg:block flex-1" />
          <BackpackCount points={progress.totalPoints} className="pointer-events-auto shrink-0" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            className={`pointer-events-auto rounded-full px-3.5 min-h-[36px] text-[13px] font-bold ${mine ? "bg-slate text-white" : "glass text-slate"}`}
            aria-pressed={mine}
            onClick={() => setMine((m) => !m)}
          >
            רק ההתקדמות שלי
          </button>
          <div className="pointer-events-auto glass rounded-full px-3 min-h-[36px] flex items-center gap-2.5 text-[12px] font-bold text-slate" aria-label="מקרא">
            {([["todo", "טרם"], ["progress", "בתהליך"], ["done", "הושלם"]] as const).map(([k, l]) => (
              <span key={k} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: STATUS_COLOUR[k] }} />
                {l}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop floating panel */}
      <aside className="hidden lg:flex flex-col absolute z-20 right-6 top-24 bottom-6 w-[400px] glass rounded-[28px] overflow-hidden" aria-label="שבילים">
        {!selTrail && (
          <div className="px-5 pt-5 pb-2">
            <div className="flex items-baseline justify-between pb-3">
              <h2 className="text-[1.5rem] text-slate">מסלולים באזור</h2>
              <span className="num text-mute">{inView.length.toLocaleString("he-IL")}</span>
            </div>
            <FilterBar value={filters} onChange={setFilters} regions={regions} resultCount={filtered.length} />
          </div>
        )}
        <div className={`flex-1 overflow-y-auto ${selTrail ? "pt-4" : ""}`}>{panel}</div>
      </aside>

      <BottomSheet snap={snap} onSnap={setSnap} label={selTrail ? selTrail.nameHe : "מסלולים באזור"} header={sheetHeader} contentKey={sel.trailId ?? "list"}>
        {panel}
      </BottomSheet>
    </div>
  );
}
