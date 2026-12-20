"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import ActivityForm from "@/components/ActivityForm";
import { EmptyState, Stat, TrailMap } from "@/components/bits";
import { Backpack } from "@/components/brand";
import PhotoThumb from "@/components/PhotoThumb";
import ShareStudio from "@/components/ShareStudio";
import { buildIndex, useProgress, useTrailData } from "@/lib/data";
import { bboxOf, formatDuration, formatKm, trackDistanceKm } from "@/lib/geo";
import { deletePhoto } from "@/lib/photos";
import { segmentElevationGain, segmentKm } from "@/lib/rewards";
import { heDate, type CardData } from "@/lib/shareCard";
import { actions, useAppState } from "@/lib/store";
import { deleteRemoteActivity } from "@/lib/supabase";
import type { BBox } from "@/lib/types";

function ActivityView() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const { data } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const index = useMemo(() => buildIndex(trails), [trails]);
  const a = activities.find((x) => x.id === id);
  const [mode, setMode] = useState<"view" | "edit">(() => (sp.get("details") === "1" ? "edit" : "view"));
  const wantsShare = sp.get("share") === "1";
  useEffect(() => {
    if (wantsShare && a) document.getElementById("share")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [wantsShare, a]);
  const [confirmDel, setConfirmDel] = useState(false);
  const isNew = sp.get("new") === "1";

  const segs = useMemo(() => (a ? a.segmentIds.map((s) => index.get(s)).filter((x): x is NonNullable<typeof x> => !!x) : []), [a, index]);
  const tx = progress.ledger.filter((t) => t.activityId === id);
  const points = tx.reduce((s, t) => s + t.points, 0);
  const repeated = a ? a.segmentIds.filter((s) => !tx.some((t) => t.segmentId === s) && index.has(s)) : [];

  const trackLL = useMemo(() => (a?.track ? a.track.map((p) => [p[0], p[1]] as [number, number]) : null), [a]);
  const segLines = useMemo(() => segs.flatMap((s) => (s.seg.lines.length ? s.seg.lines : s.trail.segments.length === 1 ? s.trail.lines : [])), [segs]);
  const mapTrails = useMemo(() => {
    const ids = new Set(segs.map((s) => s.trail.id));
    return trails
      .filter((t) => ids.has(t.id))
      .map((t) => ({ ...t, segments: t.segments.filter((s) => a?.segmentIds.includes(s.id)) }));
  }, [segs, trails, a]);
  const focus: BBox | null = useMemo(() => bboxOf(trackLL ? [trackLL] : segLines) as BBox | null, [trackLL, segLines]);

  const segKm = segs.reduce((s, x) => s + (segmentKm(x.seg, x.trail) ?? 0), 0);
  const distance = a?.distanceKm ?? (a?.track ? +trackDistanceKm(a.track).toFixed(2) : segKm || null);
  const elev = segs.length === 1 ? segmentElevationGain(segs[0].seg, segs[0].trail) : null;

  const card: CardData | null = useMemo(() => {
    if (!a) return null;
    const trailNames = [...new Set(segs.map((s) => s.trail.nameHe))];
    const multi = segs.filter((s) => s.trail.segments.length > 1);
    const nums = multi.map((s) => s.seg.n).sort((x, y) => x - y);
    return {
      trailName: a.title || trailNames.join(" · ") || "טיול",
      segmentsLine: multi.length === 1 ? `מקטע ${multi[0].seg.n} · ${multi[0].seg.nameHe}` : multi.length > 1 ? `מקטעים ${nums.join(", ")}` : null,
      date: a.date,
      distanceKm: distance,
      durationMin: a.durationMin,
      elevationM: elev,
      points: points || null,
      route: trackLL ? [trackLL] : segLines,
      routeIsTrack: !!trackLL,
      totalPoints: progress.totalPoints,
      trailsDone: progress.completedTrails.length,
    };
  }, [a, segs, distance, elev, points, trackLL, segLines, progress.totalPoints, progress.completedTrails.length]);

  if (!a)
    return (
      <EmptyState title="הטיול לא נמצא" body="ייתכן שהטיול נמחק.">
        <Link className="btn btn-primary" href="/journal">
          ליומן
        </Link>
      </EmptyState>
    );

  if (mode === "edit")
    return (
      <div className="max-w-2xl mx-auto px-5 lg:px-8 pb-24">
        <h1 className="pt-[calc(var(--safe-top)+1.5rem)] lg:pt-10 pb-6 text-[2rem] text-slate">עריכת טיול</h1>
        <ActivityForm
          trails={trails}
          completed={progress.completedSegments}
          initial={a}
          submitLabel="שמירת שינויים"
          onCancel={() => setMode("view")}
          onSubmit={(d) => {
            a.photoIds.filter((p) => !d.photoIds.includes(p)).forEach((p) => deletePhoto(p));
            actions.updateActivity(a.id, d);
            setMode("view");
          }}
        />
      </div>
    );

  return (
    <article className="max-w-4xl mx-auto lg:px-8 pb-20">
      <header className="px-5 lg:px-0 pt-[calc(var(--safe-top)+1.25rem)] lg:pt-10">
        <Link href="/journal" className="text-sm font-bold text-mute">
          היומן שלי
        </Link>
        <div className="mt-3 eyebrow">{heDate(a.date)}</div>
        <h1 className="mt-1 text-[2.2rem] leading-tight text-slate">{card!.trailName}</h1>
        {isNew && points > 0 && (
          <div className="mt-5 flex items-center gap-4 rounded-[22px] bg-sand px-5 py-4 rise">
            <Backpack size={44} />
            <div>
              <div className="font-display text-xl text-slate">
                <span className="num">{points}</span> מוצ׳ילות חדשות
              </div>
              <div className="text-sm text-mute">על {tx.length === 1 ? "מקטע ראשון" : `${tx.length} מקטעים ראשונים`}. כרטיס השיתוף מוכן למטה.</div>
            </div>
          </div>
        )}
      </header>

      <div className="px-5 lg:px-0 mt-7 grid grid-cols-2 sm:grid-cols-4 gap-5">
        <Stat label="מרחק" value={formatKm(distance)} unit="ק״מ" hint={a.distanceKm == null && distance != null ? (a.track ? "מההקלטה" : "סכום המקטעים") : undefined} />
        <Stat label="משך" value={<span className="text-xl">{formatDuration(a.durationMin)}</span>} />
        <Stat label="מוצ׳ילות" value={points} hint={repeated.length ? `${repeated.length} מקטעים כבר הושלמו בעבר` : undefined} />
        <Stat label="דירוג" value={a.rating ?? "—"} unit={a.rating ? "/ 5" : undefined} />
      </div>

      {(trackLL || segLines.length > 0) && (
        <div className="mt-8 sm:px-5 lg:px-0">
          <div className="relative h-72 sm:rounded-[22px] overflow-hidden bg-sand">
            <TrailMap className="absolute inset-0" trails={mapTrails} completed={new Set(a.segmentIds)} track={trackLL} focus={focus} showControls={false} />
          </div>
        </div>
      )}

      <section className="px-5 lg:px-0 mt-8 grid gap-6 sm:grid-cols-2">
        <div>
          <h2 className="text-xl text-slate">מקטעים</h2>
          {segs.length ? (
            <ul className="mt-2 divide-y hairline">
              {segs.map(({ seg, trail }) => {
                const t = tx.find((x) => x.segmentId === seg.id);
                return (
                  <li key={seg.id} className="py-2.5 flex justify-between gap-3">
                    <Link href={`/trails/${trail.id}`} className="min-w-0 text-[15px] text-ink hover:text-sienna-ink">
                      {trail.nameHe}
                      {trail.segments.length > 1 && <span className="text-mute"> · {seg.n}. {seg.nameHe}</span>}
                    </Link>
                    <span className="shrink-0 text-sm text-mute">{t ? <span className="num signed text-olive-ink">+{t.points}</span> : "חזרה"}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-mute text-sm">לא שויכו מקטעים לטיול זה.</p>
          )}
        </div>
        <div className="grid gap-4 content-start">
          {a.companions && (
            <div>
              <h3 className="eyebrow">שותפים לדרך</h3>
              <p className="mt-1">{a.companions}</p>
            </div>
          )}
          {a.notes && (
            <div>
              <h3 className="eyebrow">הערות</h3>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed">{a.notes}</p>
            </div>
          )}
        </div>
      </section>

      {a.photoIds.length > 0 && (
        <section className="mt-8 px-5 lg:px-0">
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {a.photoIds.map((p) => (
              <PhotoThumb key={p} id={p} className="aspect-square w-full rounded-xl object-cover" />
            ))}
          </div>
        </section>
      )}

      {card && (segs.length > 0 || trackLL) && (
        <section id="share" className="mt-12 px-5 lg:px-0 scroll-mt-6">
          <h2 className="text-2xl text-slate mb-5">כרטיס שיתוף</h2>
          <ShareStudio data={card} photoIds={a.photoIds} trailPhoto={segs.find((x) => x.trail.photo)?.trail.photo ?? null} fileBase={`el-borot-hamayim-${a.date}`} />
        </section>
      )}

      <div className="mt-12 px-5 lg:px-0 flex flex-wrap gap-2.5 border-t hairline pt-6">
        <button className="btn btn-quiet" onClick={() => setMode("edit")}>
          עריכה
        </button>
        {!confirmDel ? (
          <button className="btn btn-quiet text-danger" onClick={() => setConfirmDel(true)}>
            מחיקה
          </button>
        ) : (
          <div className="flex items-center gap-2.5 rounded-full bg-sand ps-4" role="alertdialog" aria-label="אישור מחיקה">
            <span className="text-sm text-slate">למחוק את הטיול? המוצ׳ילות יחושבו מחדש.</span>
            <button
              className="btn bg-danger text-white"
              onClick={() => {
                a.photoIds.forEach((p) => deletePhoto(p));
                actions.deleteActivity(a.id);
                deleteRemoteActivity(a.id).catch(() => {});
                router.replace("/journal");
              }}
            >
              מחיקה
            </button>
            <button className="btn" onClick={() => setConfirmDel(false)}>
              ביטול
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-mute">טוען…</p>}>
      <ActivityView />
    </Suspense>
  );
}
