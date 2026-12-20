"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { difficultyText, EmptyState, ProgressBar, regionText, TrailArt, TrailMap } from "@/components/bits";
import { Backpack } from "@/components/brand";
import ElevationProfile from "@/components/ElevationProfile";
import type { MapSelection } from "@/components/TrailMap";
import { toggleSegment } from "@/lib/completion";
import { useProgress, useTrailData } from "@/lib/data";
import { trailDifficulties, trailKm } from "@/lib/filters";
import { formatKm } from "@/lib/geo";
import { loadGeometry } from "@/lib/geometry";
import { DIFFICULTY_LABEL, scoreSegment, segmentDifficulty, segmentElevationGain, segmentKm } from "@/lib/rewards";
import { useAppState } from "@/lib/store";

export default function TrailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const trail = trails.find((t) => t.id === id);
  const [sel, setSel] = useState<MapSelection>({ trailId: null, segmentId: null });
  const [lineState, setLineState] = useState<"idle" | "loading" | "failed">("idle");

  useEffect(() => {
    if (!trail?.lazy || trail.lines.length || !trail.osm) return;
    setLineState("loading");
    loadGeometry(trail.osm.id).then((g) => setLineState(g ? "idle" : "failed"));
  }, [trail?.id, trail?.lazy, trail?.lines.length, trail?.osm]);

  if (loading) return <div className="h-dvh bg-sand animate-pulse" />;
  if (!trail)
    return (
      <EmptyState title="השביל לא נמצא" body="ייתכן שהקישור שגוי.">
        <Link className="btn btn-accent" href="/trails">
          לכל השבילים
        </Link>
      </EmptyState>
    );

  const b = progress.byTrail.get(trail.id)!;
  const km = trailKm(trail);
  const o = trail.official;
  const diff = o.difficulty ? DIFFICULTY_LABEL[o.difficulty] : trailDifficulties(trail).map((d) => DIFFICULTY_LABEL[d])[0] ?? null;
  const earned = trail.segments.reduce((a, s) => a + (progress.firstCompletion.get(s.id)?.points ?? 0), 0);
  const single = trail.segments.length === 1;
  const singleDone = single && progress.completedSegments.has(trail.segments[0].id);
  const selSeg = !single ? trail.segments.find((s) => s.id === sel.segmentId && s.elevation?.profile) : undefined;
  const elev = selSeg?.elevation ?? trail.elevation ?? null;
  const approxSegments = trail.segments.some((s) => s.geometrySource === "split-at-boundaries");

  function toggle(segId: string) {
    const r = toggleSegment(segId);
    if (r.kind === "in-activity") router.push(`/journal/${r.activityId}`);
  }

  return (
    <article className="pb-10">
      <div className="relative h-[52vh] min-h-[320px] max-h-[560px]">
        <TrailArt t={trail} className="absolute inset-0" credit />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(20,26,29,.35) 0%, rgba(20,26,29,0) 28%, rgba(20,26,29,0) 50%, rgba(20,26,29,.75) 100%)" }} />
        <button
          onClick={() => (history.length > 1 ? router.back() : router.push("/trails"))}
          className="glass-dark absolute top-[calc(var(--safe-top)+0.85rem)] lg:top-24 right-4 rounded-full px-4 py-2 text-[14px] font-bold"
        >
          חזרה
        </button>
        <div className="absolute inset-x-0 bottom-0 max-w-4xl mx-auto px-5 lg:px-8 pb-14">
          <div className="text-[14px] font-bold text-white/85">{regionText(trail)}</div>
          <h1 className="mt-1 text-[2.7rem] leading-[1.02] text-white drop-shadow-sm">{trail.nameHe}</h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 lg:px-8 -mt-9 relative">
        <div className="glass rounded-[26px] p-5 grid grid-cols-3 gap-4">
          <Stat label="אורך" value={km != null ? formatKm(km, km < 20 ? 1 : 0) : "—"} unit={km != null ? "ק״מ" : undefined} />
          <Stat label={single ? "קושי" : "מקטעים"} value={single ? diff ?? "—" : String(trail.segments.length)} small={single} />
          <Stat label="מוצ׳ילות" value={String(earned)} icon />
          {!single && (
            <div className="col-span-3 flex items-center gap-3">
              <ProgressBar value={b.total ? b.done / b.total : 0} />
              <span className="shrink-0 text-sm font-bold text-slate">
                <span className="num">{b.done}</span>/<span className="num">{b.total}</span>
              </span>
            </div>
          )}
        </div>

        {single && (
          <button className={`btn w-full mt-4 min-h-[54px] text-[1.05rem] ${singleDone ? "bg-olive text-white" : "btn-accent"}`} onClick={() => toggle(trail.segments[0].id)}>
            {singleDone ? "הושלם ✓" : "סימון כהושלם"}
          </button>
        )}

        <section className="mt-6">
          <div className="relative h-[46vh] max-h-[440px] rounded-[26px] overflow-hidden bg-sand shadow-[0_10px_30px_rgba(31,42,46,.1)]">
            {trail.lines.length ? (
              <TrailMap className="absolute inset-0" trails={[trail]} completed={progress.completedSegments} selection={sel} onSelect={setSel} focus={trail.bbox} showPoints={false} showControls={false} />
            ) : (
              <div className="absolute inset-0 grid place-items-center text-mute">{lineState === "loading" ? "טוען את המסלול…" : "קו המסלול לא זמין כרגע"}</div>
            )}
          </div>
        </section>

        {elev?.profile && (
          <section className="mt-8" aria-labelledby="elev-h">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <h2 id="elev-h" className="text-[1.6rem] text-slate">
                פרופיל גובה
                {selSeg && <span className="text-[1.05rem] text-mute"> · מקטע {selSeg.n}</span>}
              </h2>
              {selSeg && (
                <button className="chip" onClick={() => setSel({ trailId: null, segmentId: null })}>
                  כל השביל
                </button>
              )}
            </div>
            <div className="mt-3 glass rounded-[26px] p-5">
              <div className="grid grid-cols-3 gap-4">
                <Stat label="עלייה מצטברת" value={metres(elev.gainM)} unit="מ׳" />
                <Stat label="ירידה מצטברת" value={metres(elev.lossM)} unit="מ׳" />
                <Stat label="נמוך – גבוה" value={<span dir="ltr" className="whitespace-nowrap">{`${metres(elev.minM)} – ${metres(elev.maxM)}`}</span>} unit="מ׳" small />
              </div>
              <div className="mt-4">
                <ElevationProfile profile={elev.profile} label={`פרופיל גובה${selSeg ? ` של מקטע ${selSeg.n}` : ""}: מ-${elev.minM} עד ${elev.maxM} מטר`} />
              </div>
              <p className="mt-3 text-[12px] text-faint">
                מחושב ממודל גובה (SRTM). העלייה והירידה נמדדו בכיוון קו השביל; בהליכה בכיוון ההפוך הן מתחלפות.
                {o.elevationGainM != null && ` לפי המקור הרשמי: עלייה של ${metres(o.elevationGainM)} מ׳.`}
              </p>
            </div>
          </section>
        )}

        {!single && (
          <section className="mt-8">
            <h2 className="text-[1.6rem] text-slate">המקטעים</h2>
            <ol className="mt-3 glass rounded-[26px] divide-y divide-rule/60 overflow-hidden">
              {trail.segments.map((s) => {
                const done = progress.completedSegments.has(s.id);
                const sk = segmentKm(s, trail);
                const sc = scoreSegment(sk, segmentDifficulty(s, trail), segmentElevationGain(s, trail)).total;
                return (
                  <li key={s.id} className={`flex items-center gap-3 px-4 py-3.5 ${sel.segmentId === s.id ? "bg-white/60" : ""}`}>
                    <span className={`num grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] ${done ? "bg-olive text-white" : "bg-sand text-slate"}`}>{s.n}</span>
                    <button className="min-w-0 flex-1 text-start" onClick={() => s.lines.length && setSel({ trailId: trail.id, segmentId: s.id })}>
                      <div className="truncate text-[15.5px] font-semibold text-ink">{s.nameHe}</div>
                      <div className="mt-0.5 text-[13px] text-mute">
                        {[
                          sk != null ? `${formatKm(sk)} ק״מ` : null,
                          s.elevation ? `↑${metres(s.elevation.gainM)} ↓${metres(s.elevation.lossM)} מ׳` : null,
                          segmentDifficulty(s, trail) ? difficultyText(segmentDifficulty(s, trail)) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </button>
                    {sc > 0 && (
                      <span className="hidden sm:flex items-center gap-1 text-sm text-mute">
                        <Backpack size={14} muted={!done} />
                        <span className="num">{sc}</span>
                      </span>
                    )}
                    <button
                      onClick={() => toggle(s.id)}
                      aria-pressed={done}
                      aria-label={`${done ? "ביטול סימון" : "סימון כהושלם"}: ${s.nameHe}`}
                      className={`shrink-0 rounded-full px-4 min-h-[38px] text-[13px] font-bold transition-colors ${done ? "bg-olive text-white" : "bg-red text-white"}`}
                    >
                      {done ? "✓" : "סימון"}
                    </button>
                  </li>
                );
              })}
            </ol>
            {approxSegments && (
              <p className="mt-3 text-[12px] text-faint">קווי המקטעים ומספרי הגובה שלהם משוערים: קו השביל נחתך בנקודה הקרובה לסוף כל מקטע לפי הרשימה הרשמית.</p>
            )}
          </section>
        )}

        {(o.marking || o.seasons?.length) && (
          <div className="mt-6 flex flex-wrap gap-2">
            {o.marking && <Pill>סימון: {o.marking}</Pill>}
            {o.seasons?.length ? <Pill>עונה: {o.seasons.join(", ")}</Pill> : null}
            {o.durationNote && <Pill>{o.durationNote}</Pill>}
          </div>
        )}
      </div>
    </article>
  );
}

/** Whole metres with thousands separators; plain minus, no bidi marks (he-IL adds an RLM to negatives). */
const metres = (v: number) => Math.round(v).toLocaleString("en-US");

function Stat({ label, value, unit, icon, small }: { label: string; value: React.ReactNode; unit?: string; icon?: boolean; small?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] font-bold text-mute">{label}</div>
      <div className="mt-1 flex items-center gap-1.5">
        {icon && <Backpack size={20} />}
        <span className={`num leading-none text-slate ${small ? "text-[1.15rem]" : "text-[1.7rem]"}`}>{value}</span>
        {unit && <span className="text-[13px] text-mute">{unit}</span>}
      </div>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="glass rounded-full px-3.5 py-1.5 text-[13px] font-bold text-slate">{children}</span>;
}
