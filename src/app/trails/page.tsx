"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import FilterBar from "@/components/FilterBar";
import TrailRow from "@/components/TrailRow";
import { BackpackCount, EmptyState, ProgressBar, regionText, TrailArt } from "@/components/bits";
import { useProgress, useTrailData } from "@/lib/data";
import { applyFilters, EMPTY_FILTERS, trailKm, type Filters } from "@/lib/filters";
import { formatKm } from "@/lib/geo";
import { useAppState } from "@/lib/store";
import type { Region, Trail } from "@/lib/types";

const PAGE = 40;

export default function TrailsPage() {
  const { data, error, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const [f, setF] = useState<Filters>(EMPTY_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const list = useMemo(() => applyFilters(trails, f, progress), [trails, f, progress]);
  const regions = useMemo(() => [...new Set(trails.map((t) => t.region).filter(Boolean))] as Region[], [trails]);
  const big = list.filter((t) => t.kind !== "local").sort((a, b) => Number(!!b.photo) - Number(!!a.photo) || (trailKm(b) ?? 0) - (trailKm(a) ?? 0));
  const local = useMemo(() => list.filter((t) => t.kind === "local").sort((a, b) => Number(!!b.photo) - Number(!!a.photo) || a.nameHe.localeCompare(b.nameHe, "he")), [list]);

  return (
    <div className="max-w-6xl mx-auto lg:px-8">
      <header className="px-5 lg:px-0 pt-[calc(var(--safe-top)+1.5rem)] lg:pt-28 pb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[2.6rem] leading-none text-slate">השבילים</h1>
          {data && <p className="mt-2 text-mute font-semibold">{trails.length.toLocaleString("he-IL")} מסלולים מסומנים</p>}
        </div>
        <BackpackCount points={progress.totalPoints} />
      </header>
      <div className="px-5 lg:px-0">
        <FilterBar value={f} onChange={(v) => (setF(v), setShown(PAGE))} regions={regions} resultCount={list.length} />
      </div>

      {loading && <p className="px-5 py-10 text-mute">טוען…</p>}
      {error && <p className="px-5 py-10 text-danger">טעינת השבילים נכשלה.</p>}
      {data && !list.length && <EmptyState title="לא נמצאו שבילים" body="נסו מילה אחרת או נקו את הסינון." />}

      {big.length > 0 && (
        <section className="mt-8">
          <h2 className="px-5 lg:px-0 text-[1.5rem] text-slate mb-4">שבילים ארוכים</h2>
          <ul className="flex gap-4 overflow-x-auto scroll-x px-5 lg:px-0 pb-2 snap-x snap-mandatory lg:grid lg:grid-cols-3 lg:overflow-visible">
            {big.map((t) => (
              <BigCard key={t.id} t={t} p={progress.byTrail.get(t.id)!} />
            ))}
          </ul>
        </section>
      )}

      {local.length > 0 && (
        <section className="mt-10 pb-10 px-5 lg:px-0">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[1.5rem] text-slate">מסלולי יום</h2>
            <span className="num text-mute">{local.length.toLocaleString("he-IL")}</span>
          </div>
          <ul className="mt-3 grid lg:grid-cols-2 lg:gap-x-8">
            {local.slice(0, shown).map((t) => (
              <TrailRow key={t.id} t={t} p={progress.byTrail.get(t.id)} href={`/trails/${t.id}`} />
            ))}
          </ul>
          {shown < local.length && (
            <button className="btn btn-quiet bg-white/60 w-full mt-4" onClick={() => setShown((n) => n + PAGE * 2)}>
              עוד מסלולים
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function BigCard({ t, p }: { t: Trail; p: { done: number; total: number } }) {
  const km = trailKm(t);
  return (
    <li className="snap-start shrink-0 w-[78vw] max-w-[340px] lg:w-auto lg:max-w-none">
      <Link href={`/trails/${t.id}`} className="group block relative h-[300px] rounded-[26px] overflow-hidden shadow-[0_12px_30px_rgba(31,42,46,.16)]">
        <TrailArt t={t} className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.04]" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 38%, rgba(20,26,29,.78) 100%)" }} />
        <div className="absolute inset-x-0 bottom-0 p-4">
          <h3 className="text-[1.6rem] leading-tight text-white">{t.nameHe}</h3>
          <div className="mt-1 flex items-center gap-2 text-[13px] font-bold text-white/85">
            {km != null && <span>{formatKm(km, 0)} ק״מ</span>}
            <span className="opacity-60">·</span>
            <span className="truncate">{regionText(t)}</span>
          </div>
          {p.done > 0 && (
            <div className="mt-3 flex items-center gap-2">
              <ProgressBar value={p.done / p.total} />
              <span className="num text-xs text-white">
                {p.done}/{p.total}
              </span>
            </div>
          )}
        </div>
      </Link>
    </li>
  );
}
