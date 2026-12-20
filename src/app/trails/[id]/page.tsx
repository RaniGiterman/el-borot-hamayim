"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Blaze, difficultyText, EmptyState, ProgressBar, regionText, TrailArt, TrailMap } from "@/components/bits";
import { Backpack } from "@/components/brand";
import MarkedSheet from "@/components/MarkedSheet";
import type { MapSelection } from "@/components/TrailMap";
import { markTogether, toggleSegment } from "@/lib/completion";
import { useProgress, useTrailData } from "@/lib/data";
import { trailDifficulties } from "@/lib/filters";
import { formatKm } from "@/lib/geo";
import { loadGeometry } from "@/lib/geometry";
import { DIFFICULTY_LABEL, potentialPoints, scoreFor, segmentDifficulty, segmentKm, trailValue } from "@/lib/rewards";
import { useAppState } from "@/lib/store";
import { distanceFact, durationText, gainFact, QUALITY_LABEL, startLabel } from "@/lib/trailFacts";
import type { Segment } from "@/lib/types";

export default function TrailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const trail = trails.find((t) => t.id === id || t.aliases?.includes(id));
  const [sel, setSel] = useState<MapSelection>({ trailId: null, segmentId: null });
  const [lineState, setLineState] = useState<"idle" | "loading" | "failed">("idle");
  const [picking, setPicking] = useState<Set<string> | null>(null);
  const [marked, setMarked] = useState<{ gained: number; activityId: string } | null>(null);

  useEffect(() => {
    if (!trail?.lazy || trail.lines.length || !trail.osm) return;
    setLineState("loading");
    loadGeometry(trail.osm.id).then((g) => setLineState(g ? "idle" : "failed"));
  }, [trail?.id, trail?.lazy, trail?.lines.length, trail?.osm]);

  if (loading)
    return (
      <div className="pb-10">
        <div className="h-[42vh] skeleton" />
        <div className="max-w-4xl mx-auto px-4 mt-4 grid gap-3">
          <div className="skeleton h-28 rounded-[26px]" />
          <div className="skeleton h-14 rounded-full" />
        </div>
      </div>
    );
  if (!trail)
    return (
      <EmptyState title="המסלול לא נמצא" body="ייתכן שהקישור שגוי.">
        <Link className="btn btn-accent" href="/trails">
          לכל המסלולים
        </Link>
      </EmptyState>
    );

  const completed = progress.completedSegments;
  const b = progress.byTrail.get(trail.id) ?? { done: 0, total: trail.segments.length };
  const dist = distanceFact(trail);
  const gain = gainFact(trail);
  const duration = durationText(trail);
  const o = trail.official;
  const diffs = o.difficulty ? [o.difficulty] : trailDifficulties(trail);
  const diff = diffs.length ? diffs.map((d) => DIFFICULTY_LABEL[d]).join("–") : null;
  const earned = trail.segments.reduce((a, s) => a + (progress.firstCompletion.get(s.id)?.points ?? 0), 0);
  const potential = potentialPoints(trail, completed);
  const single = trail.segments.length === 1;
  const singleDone = single && completed.has(trail.segments[0].id);
  const anyEstimate = trail.segments.some((s) => kmQ(s) === "estimate");
  const valueHasNoData = trailValue(trail) === 0;

  function kmQ(s: Segment) {
    if (s.kmQuality) return s.kmQuality;
    if (s.officialKm != null) return "official";
    if (s.computedKm != null) return "geometry";
    return segmentKm(s, trail) != null ? "estimate" : null;
  }

  function toggle(segId: string) {
    const gained = completed.has(segId) ? 0 : scoreFor(trail!.segments.find((s) => s.id === segId)!, trail!).total;
    const r = toggleSegment(segId);
    if (r.kind === "in-activity") router.push(`/journal/${r.activityId}`);
    else if (r.kind === "added") setMarked({ gained, activityId: r.activityId });
  }

  function saveTogether() {
    if (!picking?.size) return;
    const ids = trail!.segments.filter((s) => picking.has(s.id)).map((s) => s.id);
    const gained = ids.filter((i) => !completed.has(i)).reduce((a, i) => a + scoreFor(trail!.segments.find((s) => s.id === i)!, trail!).total, 0);
    const activityId = markTogether(ids);
    setPicking(null);
    setMarked({ gained, activityId });
  }

  const hasPhoto = !!trail.photo;

  return (
    <article className="pb-[calc(var(--safe-bottom)+7rem)] lg:pb-12">
      <div className={`relative ${hasPhoto ? "h-[50vh] min-h-[320px] max-h-[560px]" : "h-[34vh] min-h-[240px] max-h-[360px]"}`}>
        <TrailArt t={trail} className="absolute inset-0" credit blaze={false} />
        <div
          className="absolute inset-0"
          style={{
            background: hasPhoto
              ? "linear-gradient(180deg, rgba(20,26,29,.35) 0%, rgba(20,26,29,0) 28%, rgba(20,26,29,0) 50%, rgba(20,26,29,.75) 100%)"
              : "linear-gradient(180deg, rgba(241,236,227,0) 40%, rgba(241,236,227,.95) 100%)",
          }}
        />
        <button
          onClick={() => (history.length > 1 ? router.back() : router.push("/trails"))}
          className={`${hasPhoto ? "glass-dark" : "glass"} absolute top-[calc(var(--safe-top)+0.85rem)] lg:top-24 right-4 rounded-full px-4 min-h-[44px] text-[14px] font-bold`}
        >
          חזרה
        </button>
        <div className="absolute inset-x-0 bottom-0 max-w-4xl mx-auto px-5 lg:px-8 pb-12">
          <div className={`flex items-center gap-2 text-[14px] font-bold ${hasPhoto ? "text-white/85" : "text-mute"}`}>
            <span>{regionText(trail)}</span>
            {trail.multiDay && <span className={`rounded-full px-2 py-0.5 text-[12px] ${hasPhoto ? "bg-white/20" : "bg-white/70"}`}>מסלול רב־יומי</span>}
          </div>
          <h1 className={`mt-1 text-[2.5rem] leading-[1.04] ${hasPhoto ? "text-white drop-shadow-sm" : "text-slate"}`}>{trail.nameHe}</h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 lg:px-8 -mt-7 relative">
        <div className="glass rounded-[26px] p-5">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-4">
            <Fact label="אורך" value={dist ? formatKm(dist.km, dist.km < 20 ? 1 : 0) : "לא זמין"} unit={dist ? "ק״מ" : undefined} note={dist ? QUALITY_LABEL[dist.q] : undefined} />
            <Fact label="קושי" value={diff ?? "לא זמין"} small />
            <Fact label="זמן הליכה" value={duration ?? "לא זמין"} small note={duration && !o.durationNote ? "אומדן" : undefined} />
            <Fact label="עלייה מצטברת" value={gain ? gain.m.toLocaleString("he-IL") : "לא זמין"} unit={gain ? "מ׳" : undefined} note={gain ? QUALITY_LABEL[gain.q] : undefined} />
          </dl>
          <div className="mt-4 pt-4 border-t border-rule/60 flex items-center gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <Backpack size={34} />
              <div className="leading-tight">
                <div className="text-[12px] font-bold text-mute">{potential > 0 ? "צפוי בסימון" : "נאספו כאן"}</div>
                <div className="num signed text-[1.5rem] text-slate">{potential > 0 ? `+${potential.toLocaleString("he-IL")}` : earned.toLocaleString("he-IL")}</div>
              </div>
            </div>
            {potential > 0 && earned > 0 && (
              <div className="leading-tight">
                <div className="text-[12px] font-bold text-mute">נאספו</div>
                <div className="num text-[1.5rem] text-olive-ink">{earned.toLocaleString("he-IL")}</div>
              </div>
            )}
            {!single && (
              <div className="ms-auto flex items-center gap-2 min-w-[96px]">
                <ProgressBar value={b.total ? b.done / b.total : 0} />
                <span className="num shrink-0 text-sm font-bold text-slate">
                  {b.done}/{b.total}
                </span>
              </div>
            )}
          </div>
          {(anyEstimate || valueHasNoData) && (
            <p className="mt-3 text-[12px] text-mute">{valueHasNoData ? "אין עדיין אורך למסלול, ולכן אין ניקוד." : "אורכי חלק מהמקטעים הם אומדן — חלוקה של האורך הכולל."}</p>
          )}
        </div>

        {single && (
          <button
            className={`btn w-full mt-4 min-h-[56px] text-[1.08rem] ${singleDone ? "bg-olive text-white" : "btn-accent"}`}
            onClick={() => toggle(trail.segments[0].id)}
            aria-pressed={singleDone}
          >
            {singleDone ? "עשיתי ✓  ·  ביטול" : "סימון שעשיתי"}
          </button>
        )}

        <section className="mt-6" aria-label="מפת המסלול">
          <div className="relative h-[44vh] max-h-[420px] rounded-[26px] overflow-hidden bg-sand">
            {trail.lines.length ? (
              <TrailMap
                className="absolute inset-0"
                trails={[trail]}
                completed={completed}
                selection={sel}
                onSelect={setSel}
                focus={sel.segmentId ? trail.segments.find((s) => s.id === sel.segmentId)?.bbox ?? trail.bbox : trail.bbox}
                showPoints={false}
                showControls={false}
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center text-mute">{lineState === "loading" ? <span className="skeleton absolute inset-0" /> : "קו המסלול לא זמין כרגע"}</div>
            )}
          </div>
          {(trail.marking || startLabel(trail)) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] font-bold text-slate">
              {trail.marking && (
                <span className="glass flex items-center gap-2 rounded-full ps-2 pe-3.5 min-h-[36px]">
                  <Blaze t={trail} className="h-4 w-6" />
                  סימון {trail.marking.he}
                </span>
              )}
              {startLabel(trail) && <span className="glass rounded-full px-3.5 min-h-[36px] inline-flex items-center">{startLabel(trail)}</span>}
              {o.seasons?.length ? <span className="glass rounded-full px-3.5 min-h-[36px] inline-flex items-center">עונה: {o.seasons.join(", ")}</span> : null}
            </div>
          )}
        </section>

        {!single && (
          <section className="mt-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[1.6rem] text-slate">המקטעים</h2>
              {picking ? (
                <button className="min-h-[44px] px-3 text-[14px] font-bold text-mute" onClick={() => setPicking(null)}>
                  ביטול
                </button>
              ) : (
                <button className="min-h-[44px] px-3 text-[14px] font-bold text-red" onClick={() => setPicking(new Set())}>
                  כמה מקטעים בטיול אחד
                </button>
              )}
            </div>
            <ol className="mt-2 glass rounded-[26px] divide-y divide-rule/60 overflow-hidden">
              {trail.segments.map((s) => {
                const done = completed.has(s.id);
                const sk = segmentKm(s, trail);
                const q = kmQ(s);
                const sc = scoreFor(s, trail).total;
                const d = segmentDifficulty(s, trail);
                const picked = picking?.has(s.id);
                return (
                  <li key={s.id} className={`flex items-center gap-3 px-4 py-3 ${sel.segmentId === s.id ? "bg-white/70" : ""}`}>
                    <span className={`num grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] ${done ? "bg-olive text-white" : "bg-sand text-slate"}`}>{s.n}</span>
                    <button
                      className="min-w-0 flex-1 text-start min-h-[44px]"
                      onClick={() => setSel(s.lines.length ? { trailId: trail.id, segmentId: s.id } : { trailId: null, segmentId: null })}
                      aria-label={`${s.nameHe}${s.lines.length ? " — הצגה במפה" : ""}`}
                    >
                      <div className="truncate text-[15.5px] font-semibold text-ink">{s.nameHe}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-mute">
                        {sk != null && (
                          <span>
                            {q === "estimate" && "~"}
                            <span className="num">{formatKm(sk)}</span> ק״מ{q === "estimate" && " (אומדן)"}
                          </span>
                        )}
                        {d && <span>· {difficultyText(d)}</span>}
                        {!done && sc > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            · <span className="num signed">+{sc}</span>
                            <Backpack size={14} />
                          </span>
                        )}
                      </div>
                    </button>
                    {picking ? (
                      <button
                        onClick={() => setPicking((p) => { const n = new Set(p); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}
                        aria-pressed={picked}
                        aria-label={`בחירה: ${s.nameHe}`}
                        className={`shrink-0 grid h-11 w-11 place-items-center rounded-full border-2 text-[15px] font-bold ${picked ? "bg-slate border-slate text-white" : "border-slate/25 text-transparent"}`}
                      >
                        ✓
                      </button>
                    ) : (
                      <button
                        onClick={() => toggle(s.id)}
                        aria-pressed={done}
                        aria-label={`${done ? "ביטול סימון" : "סימון שעשיתי"}: ${s.nameHe}`}
                        className={`shrink-0 rounded-full px-4 min-h-[44px] min-w-[64px] text-[13px] font-bold transition-colors ${done ? "bg-olive text-white" : "bg-red text-white"}`}
                      >
                        {done ? "✓" : "עשיתי"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
            {picking && (
              <button className="btn btn-accent w-full mt-3 min-h-[54px]" disabled={!picking.size} onClick={saveTogether}>
                {picking.size ? `סימון ${picking.size} מקטעים כטיול אחד` : "בחרו מקטעים"}
              </button>
            )}
          </section>
        )}
      </div>
      {marked && <MarkedSheet gained={marked.gained} activityId={marked.activityId} onClose={() => setMarked(null)} />}
    </article>
  );
}

function Fact({ label, value, unit, note, small }: { label: string; value: string; unit?: string; note?: string; small?: boolean }) {
  const na = value === "לא זמין";
  return (
    <div className="min-w-0">
      <dt className="text-[12px] font-bold text-mute">{label}</dt>
      <dd className="mt-1">
        <span className={`leading-none ${na ? "text-[1rem] text-mute" : small ? "text-[1.1rem] font-bold text-slate" : "num text-[1.6rem] text-slate"}`}>{value}</span>
        {unit && <span className="ms-1 text-[13px] text-mute">{unit}</span>}
        {note && <div className="mt-0.5 text-[11px] font-semibold text-mute/90">{note}</div>}
      </dd>
    </div>
  );
}
