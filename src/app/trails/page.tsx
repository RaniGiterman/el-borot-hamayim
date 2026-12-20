"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import FilterBar from "@/components/FilterBar";
import TrailRow, { kmText } from "@/components/TrailRow";
import { BackpackCount, EmptyState, regionText, TrailArt } from "@/components/bits";
import { useProgress, useTrailData } from "@/lib/data";
import { applyFilters, EMPTY_FILTERS, isDayRoute, TABS, tabFilter, trailKm, type Filters, type Tab } from "@/lib/filters";
import { useAppState } from "@/lib/store";
import type { Region, Trail } from "@/lib/types";

const PAGE = 40;

export default function TrailsPage() {
  const { data, error, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const [f, setF] = useState<Filters>(EMPTY_FILTERS);
  const [tab, setTab] = useState<Tab>("all");
  const [shown, setShown] = useState(PAGE);
  const regions = useMemo(() => [...new Set(trails.map((t) => t.region).filter(Boolean))] as Region[], [trails]);

  const list = useMemo(() => {
    const l = tabFilter(applyFilters(trails, f, progress), tab, progress);
    // Day routes first; within each group photos first, then by name.
    return l.sort(
      (a, b) =>
        Number(isDayRoute(b)) - Number(isDayRoute(a)) ||
        Number(!!b.photo) - Number(!!a.photo) ||
        Number(trailKm(b) != null) - Number(trailKm(a) != null) ||
        a.nameHe.localeCompare(b.nameHe, "he"),
    );
  }, [trails, f, tab, progress]);
  const featured = useMemo(() => (tab === "all" && !f.q ? list.filter((t) => t.photo).slice(0, 8) : []), [list, tab, f.q]);

  return (
    <div className="max-w-6xl mx-auto lg:px-8">
      <header className="px-5 lg:px-0 pt-[calc(var(--safe-top)+1.25rem)] lg:pt-28 pb-4 flex items-end justify-between gap-3">
        <h1 className="text-[2.6rem] leading-none text-slate">השבילים</h1>
        <BackpackCount points={progress.totalPoints} />
      </header>

      <div className="px-5 lg:px-0">
        <FilterBar value={f} onChange={(v) => (setF(v), setShown(PAGE))} regions={regions} resultCount={list.length} />
      </div>
      <div role="tablist" aria-label="סוג תצוגה" className="mt-3 flex gap-2 overflow-x-auto scroll-x px-5 lg:px-0 pb-1">
        {TABS.map((t) => (
          <button key={t.v} role="tab" aria-selected={tab === t.v} className="chip shrink-0 min-h-[40px]" onClick={() => (setTab(t.v), setShown(PAGE))}>
            {t.l}
          </button>
        ))}
      </div>

      {loading && (
        <ul className="px-5 lg:px-0 mt-6 grid gap-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="skeleton h-[72px] rounded-2xl" />
          ))}
        </ul>
      )}
      {error && <p className="px-5 py-10 text-danger">טעינת השבילים נכשלה.</p>}

      {featured.length > 0 && (
        <section className="mt-6" aria-label="מומלצים">
          <ul className="flex gap-3 overflow-x-auto scroll-x px-5 lg:px-0 pb-2 snap-x snap-mandatory">
            {featured.map((t) => (
              <PhotoCard key={t.id} t={t} p={progress.byTrail.get(t.id)} />
            ))}
          </ul>
        </section>
      )}

      {data && (
        <section className="mt-5 pb-10 px-5 lg:px-0">
          <p className="text-[13px] font-bold text-mute" aria-live="polite">
            <span className="num">{list.length.toLocaleString("he-IL")}</span> מסלולים
          </p>
          {!list.length ? (
            <EmptyState title="לא נמצאו מסלולים" body="נסו מילה אחרת או נקו את הסינון." />
          ) : (
            <ul className="mt-2 grid lg:grid-cols-2 lg:gap-x-8">
              {list.slice(0, shown).map((t) => (
                <TrailRow key={t.id} t={t} p={progress.byTrail.get(t.id)} completed={progress.completedSegments} href={`/trails/${t.id}`} />
              ))}
            </ul>
          )}
          {shown < list.length && (
            <button className="btn btn-quiet bg-white/60 w-full mt-4 min-h-[48px]" onClick={() => setShown((n) => n + PAGE * 2)}>
              עוד מסלולים
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function PhotoCard({ t, p }: { t: Trail; p?: { done: number; total: number } }) {
  const km = kmText(t);
  return (
    <li className="snap-start shrink-0 w-[62vw] max-w-[260px]">
      <Link href={`/trails/${t.id}`} className="group block relative aspect-[4/5] rounded-[24px] overflow-hidden">
        <TrailArt t={t} className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.04]" sizes="260px" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(20,26,29,.75) 100%)" }} />
        <div className="absolute inset-x-0 bottom-0 p-3.5">
          <h3 className="text-[1.25rem] leading-tight text-white line-clamp-2">{t.nameHe}</h3>
          <div className="mt-1 flex items-center gap-1.5 text-[12px] font-bold text-white/85">
            {km && <span className="num">{km} ק״מ</span>}
            {km && <span className="opacity-60">·</span>}
            <span className="truncate">{regionText(t)}</span>
          </div>
          {p && p.done > 0 && (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/30">
              <div className="h-full rounded-full bg-white" style={{ width: `${(p.done / p.total) * 100}%` }} />
            </div>
          )}
        </div>
      </Link>
    </li>
  );
}
