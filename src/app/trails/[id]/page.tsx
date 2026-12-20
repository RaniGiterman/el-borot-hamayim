"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { difficultyText, EmptyState, ProgressBar, regionText, Stat, TrailMap } from "@/components/bits";
import { Backpack, Landscape, paletteForRegion } from "@/components/brand";
import type { MapSelection } from "@/components/TrailMap";
import { toggleSegment } from "@/lib/completion";
import { useProgress, useTrailData } from "@/lib/data";
import { trailDifficulties, trailKm } from "@/lib/filters";
import { formatKm } from "@/lib/geo";
import { DIFFICULTY_LABEL, scoreSegment, segmentDifficulty, segmentElevationGain, segmentKm } from "@/lib/rewards";
import { useAppState } from "@/lib/store";

const seedOf = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export default function TrailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);
  const trail = trails.find((t) => t.id === id);
  const [sel, setSel] = useState<MapSelection>({ trailId: null, segmentId: null });
  const [msg, setMsg] = useState<string | null>(null);

  if (loading) return <p className="p-8 text-mute">טוען…</p>;
  if (!trail)
    return (
      <EmptyState title="השביל לא נמצא" body="ייתכן שהשביל הוסר מהקטלוג או שהקישור שגוי.">
        <Link className="btn btn-primary" href="/trails">
          לכל השבילים
        </Link>
      </EmptyState>
    );

  const b = progress.byTrail.get(trail.id)!;
  const pct = b.total ? Math.round((b.done / b.total) * 100) : 0;
  const km = trailKm(trail);
  const diffs = trailDifficulties(trail);
  const segWithGeo = trail.segments.filter((s) => s.lines.length).length;
  const o = trail.official;
  const earned = trail.segments.reduce((a, s) => a + (progress.firstCompletion.get(s.id)?.points ?? 0), 0);

  function toggle(segId: string) {
    const r = toggleSegment(segId);
    if (r.kind === "in-activity") {
      setMsg("המקטע הושלם כחלק מטיול ביומן. כדי לבטל, ערכו את הטיול.");
      router.push(`/journal/${r.activityId}`);
    } else setMsg(null);
  }

  return (
    <article className="pb-16">
      <div className="relative h-[34vh] min-h-[220px] max-h-[380px] overflow-hidden">
        <Landscape seed={seedOf(trail.id)} palette={paletteForRegion(trail.region)} className="absolute inset-0 h-full w-full" />
        <button
          onClick={() => (history.length > 1 ? router.back() : router.push("/trails"))}
          className="absolute top-[calc(var(--safe-top)+0.75rem)] right-4 rounded-full bg-paper/90 px-4 py-2 text-[13px] font-bold text-slate shadow-sm"
        >
          חזרה
        </button>
      </div>

      <div className="max-w-4xl mx-auto px-5 lg:px-8">
        <header className="-mt-10 relative bg-paper rounded-t-[26px] pt-6">
          <div className="eyebrow">{regionText(trail)}</div>
          <h1 className="mt-1 text-[2.4rem] leading-[1.05] text-slate">{trail.nameHe}</h1>
          {trail.nameEn && <p className="mt-1 text-mute" dir="ltr" style={{ textAlign: "right" }}>{trail.nameEn}</p>}

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5">
            <Stat label="אורך" value={formatKm(km, 0)} unit="ק״מ" hint={o.distanceKm == null ? (km != null ? "מחושב מגאומטריית OSM" : "לא זמין") : "לפי המקור הרשמי"} />
            <Stat label="מקטעים" value={trail.segments.length} hint={segWithGeo < trail.segments.length ? `${segWithGeo} עם גאומטריה` : undefined} />
            <Stat label="קושי" value={<span className="text-lg">{o.difficulty ? DIFFICULTY_LABEL[o.difficulty] : diffs.length ? diffs.map((d) => DIFFICULTY_LABEL[d]).join(" · ") : "לא צוין"}</span>} />
            <Stat
              label="עלייה מצטברת"
              value={o.elevationGainM != null ? o.elevationGainM.toLocaleString("he-IL") : "—"}
              unit={o.elevationGainM != null ? "מ׳" : undefined}
              hint={o.elevationGainM != null ? o.elevationNote ?? undefined : "לא זמין במקור מאומת"}
            />
            <Stat label="משך משוער" value={<span className="text-lg">{o.durationNote ?? "—"}</span>} />
            <Stat label="ההתקדמות שלי" value={pct} unit="%" hint={`${b.done} מתוך ${b.total} מקטעים`} />
            <Stat label="מוצ׳ילות שנצברו" value={earned} />
            <Stat label="מסלול" value={<span className="text-lg">{o.circular == null ? "—" : o.circular ? "מעגלי" : "קווי"}</span>} />
          </div>
          <div className="mt-5">
            <ProgressBar value={b.total ? b.done / b.total : 0} />
          </div>
        </header>

        <section className="mt-8">
          <div className="relative h-[52vh] max-h-[460px] rounded-[22px] overflow-hidden bg-sand">
            {trail.lines.length ? (
              <TrailMap className="absolute inset-0" trails={[trail]} completed={progress.completedSegments} selection={sel} onSelect={setSel} focus={trail.bbox} />
            ) : (
              <div className="absolute inset-0 grid place-items-center p-8 text-center text-mute">לא יובאה גאומטריה לשביל זה. המידע הרשמי מוצג למטה.</div>
            )}
          </div>
          <p className="mt-2 text-xs text-faint leading-relaxed">
            הקו על המפה מבוסס על OpenStreetMap (© OpenStreetMap contributors, ODbL) ועשוי להיות לא מעודכן. אין להשתמש בו כמסלול ניווט — נווטו לפי הסימון בשטח ומפות סימון שבילים עדכניות.
          </p>
        </section>

        <section className="mt-10">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl text-slate">{trail.segments.length > 1 ? "המקטעים" : "השלמת המסלול"}</h2>
            <Link href={`/journal/new?trail=${trail.id}`} className="link text-sm font-bold">
              רישום טיול
            </Link>
          </div>
          {trail.segmentsNote && <p className="mt-2 text-sm text-mute leading-relaxed">{trail.segmentsNote}</p>}
          {msg && <p className="mt-2 text-sm text-sienna-ink" role="status">{msg}</p>}
          <ol className="mt-4 divide-y hairline border-y">
            {trail.segments.map((s) => {
              const done = progress.completedSegments.has(s.id);
              const sc = scoreSegment(segmentKm(s), segmentDifficulty(s, trail), segmentElevationGain(s, trail));
              const isSel = sel.segmentId === s.id;
              return (
                <li key={s.id} className={`py-4 flex items-center gap-4 transition-colors ${isSel ? "bg-sand/60 -mx-3 px-3 rounded-xl" : ""}`}>
                  <span className={`num w-8 text-center text-xl ${done ? "text-olive" : "text-faint"}`}>{s.n}</span>
                  <button
                    className="flex-1 min-w-0 text-start"
                    onClick={() => s.lines.length && setSel({ trailId: trail.id, segmentId: s.id })}
                    disabled={!s.lines.length}
                  >
                    <div className="text-[15.5px] font-semibold text-ink">{s.nameHe}</div>
                    <div className="mt-0.5 text-[13px] text-mute">
                      {segmentKm(s) != null ? `${formatKm(segmentKm(s))} ק״מ${s.officialKm == null ? " (מחושב)" : ""}` : "אורך לא פורסם"} ·{" "}
                      {difficultyText(segmentDifficulty(s, trail))}
                      {s.difficultyNote ? ` (${s.difficultyNote})` : ""}
                      {!s.lines.length && " · ללא גאומטריה"}
                    </div>
                    {done && (
                      <div className="mt-1 text-[12px] font-bold text-olive-ink">
                        הושלם {progress.firstCompletion.get(s.id)?.date.split("-").reverse().join(".")}
                      </div>
                    )}
                  </button>
                  <span className="hidden sm:flex items-center gap-1 text-sm text-mute" title="מוצ׳ילות להשלמה ראשונה">
                    <Backpack size={14} muted={!done} />
                    <span className="num">{sc.total}</span>
                  </span>
                  <button
                    onClick={() => toggle(s.id)}
                    aria-pressed={done}
                    aria-label={`${done ? "ביטול סימון" : "סימון כהושלם"}: ${s.nameHe}`}
                    className={`shrink-0 rounded-full px-4 min-h-[40px] text-[13px] font-bold transition-colors ${done ? "bg-olive text-paper" : "bg-sand text-slate hover:bg-dune"}`}
                  >
                    {done ? "הושלם" : "סימון"}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="mt-10 grid gap-8 sm:grid-cols-2">
          <div>
            <h2 className="text-xl text-slate">פרטים רשמיים</h2>
            <dl className="mt-3 text-[15px] leading-relaxed space-y-2">
              {o.distanceNote && <Row k="אורך" v={o.distanceNote} />}
              <Row k="נקודת התחלה" v={o.start ?? "לא פורסם"} />
              <Row k="נקודת סיום" v={o.end ?? "לא פורסם"} />
              <Row k="סימון" v={o.marking ?? "לא פורסם"} />
              <Row k="עונות מומלצות" v={o.seasons?.join(", ") ?? "לא פורסם"} />
            </dl>
          </div>
          <div>
            <h2 className="text-xl text-slate">בטיחות ומקורות</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink">
              {trail.safety ?? "לפני היציאה בדקו התראות ואזורי אש, הצטיידו במים ובמפת סימון שבילים עדכנית, ועדכנו מישהו במסלול."}
            </p>
            <p className="mt-2 text-sm text-mute">במקרה חירום: מד״א 101, משטרה 100.</p>
            <ul className="mt-4 space-y-1.5">
              {trail.sources.map((s) => (
                <li key={s.url}>
                  <a className="link text-sm" href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-faint">
              אומת לאחרונה: {trail.verifiedAt.split("-").reverse().join(".")}
              {trail.osm && (
                <>
                  {" · "}
                  <a className="link" href={`https://www.openstreetmap.org/relation/${trail.osm.id}`} target="_blank" rel="noopener noreferrer">
                    OSM {trail.osm.id}
                  </a>
                </>
              )}
            </p>
          </div>
        </section>
      </div>
    </article>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-mute">{k}</dt>
      <dd className="text-ink">{v}</dd>
    </div>
  );
}
