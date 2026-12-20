"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import FilterBar from "@/components/FilterBar";
import { DataNotice, EmptyState, PageHeader, ProgressBar, regionText, TrailDistance } from "@/components/bits";
import { Landscape, paletteForRegion } from "@/components/brand";
import { useProgress, useTrailData } from "@/lib/data";
import { applyFilters, EMPTY_FILTERS, type Filters } from "@/lib/filters";
import { useAppState } from "@/lib/store";
import type { Region, Trail } from "@/lib/types";

const seedOf = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export default function TrailsPage() {
  const { data, error, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const [f, setF] = useState<Filters>(EMPTY_FILTERS);
  const list = useMemo(() => applyFilters(trails, f, progress), [trails, f, progress]);
  const regions = useMemo(() => [...new Set(trails.map((t) => t.region).filter(Boolean))] as Region[], [trails]);
  const featured = list.filter((t) => t.curated);
  const rest = list.filter((t) => !t.curated).sort((a, b) => a.nameHe.localeCompare(b.nameHe, "he"));

  return (
    <div>
      <DataNotice data={data} />
      <div className="max-w-5xl mx-auto lg:px-8">
        <PageHeader eyebrow={data ? `${trails.length} שבילים · ${trails.reduce((a, t) => a + t.segments.length, 0)} מקטעים` : undefined} title="השבילים" />
        <div className="px-5 lg:px-0">
          <FilterBar value={f} onChange={setF} regions={regions} resultCount={list.length} />
        </div>

        {loading && <p className="px-5 py-10 text-mute">טוען שבילים…</p>}
        {error && <p className="px-5 py-10 text-danger">טעינת השבילים נכשלה ({error}).</p>}
        {data && !list.length && <EmptyState title="לא נמצאו שבילים" body="אין שבילים שתואמים לחיפוש ולסינון. נסו מילה אחרת או נקו את הסינון." />}

        {featured.length > 0 && (
          <section className="mt-8">
            <h2 className="px-5 lg:px-0 text-xl text-slate mb-4">השבילים הארוכים</h2>
            <ul className="grid gap-px sm:grid-cols-2 sm:gap-5 sm:px-5 lg:px-0">
              {featured.map((t) => (
                <FeatureCard key={t.id} t={t} p={progress.byTrail.get(t.id)!} />
              ))}
            </ul>
          </section>
        )}

        {rest.length > 0 && (
          <section className="mt-10 pb-12">
            <h2 className="px-5 lg:px-0 text-xl text-slate">שבילים נוספים מ-OpenStreetMap</h2>
            <p className="px-5 lg:px-0 mt-1 text-sm text-mute">שבילים ארציים ואזוריים מסומנים. האורך מחושב מהגאומטריה; מידע רשמי נוסף טרם אומת.</p>
            <ul className="mt-3 px-5 lg:px-0 divide-y hairline">
              {rest.map((t) => {
                const p = progress.byTrail.get(t.id)!;
                return (
                  <li key={t.id}>
                    <Link href={`/trails/${t.id}`} className="flex items-center justify-between gap-4 py-4 group">
                      <div className="min-w-0">
                        <div className="font-display text-lg text-slate group-hover:text-sienna-ink transition-colors truncate">{t.nameHe}</div>
                        <div className="text-[13px] text-mute">
                          {regionText(t)} · {t.segments.length} {t.segments.length === 1 ? "מקטע" : "מקטעים"}
                        </div>
                      </div>
                      <div className="shrink-0 text-sm text-mute text-left">
                        <TrailDistance t={t} />
                        {p.done > 0 && (
                          <div className="text-olive-ink font-bold">
                            {p.done}/{p.total}
                          </div>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function FeatureCard({ t, p }: { t: Trail; p: { done: number; total: number } }) {
  return (
    <li className="bg-paper">
      <Link href={`/trails/${t.id}`} className="block group">
        <div className="relative aspect-[16/8] overflow-hidden sm:rounded-[22px]">
          <Landscape seed={seedOf(t.id)} palette={paletteForRegion(t.region)} className="absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-[1.03]" />
        </div>
        <div className="px-5 sm:px-1 pt-3 pb-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[1.45rem] text-slate">{t.nameHe}</h3>
            <span className="text-sm text-mute shrink-0">
              <TrailDistance t={t} />
            </span>
          </div>
          <p className="text-[13px] text-mute mt-0.5">
            {regionText(t)} · {t.segments.length} {t.segments.length === 1 ? "מקטע" : "מקטעים"}
            {!t.lines.length && " · גאומטריה טרם יובאה"}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <ProgressBar value={p.total ? p.done / p.total : 0} />
            <span className="text-xs text-mute shrink-0">
              <span className="num">{p.done}</span>/<span className="num">{p.total}</span>
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
