"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Progress } from "@/lib/data";
import { toggleSegment } from "@/lib/completion";
import { formatKm } from "@/lib/geo";
import { scoreSegment, segmentDifficulty, segmentElevationGain, segmentKm } from "@/lib/rewards";
import type { Trail } from "@/lib/types";
import { difficultyText, ProgressBar, regionText, TrailDistance } from "./bits";
import { Backpack } from "./brand";

export default function SelectionPanel({
  trail,
  segmentId,
  progress,
  onSelectSegment,
  onClose,
}: {
  trail: Trail;
  segmentId: string | null;
  progress: Progress;
  onSelectSegment: (id: string | null) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const seg = segmentId ? trail.segments.find((s) => s.id === segmentId) ?? null : null;
  const b = progress.byTrail.get(trail.id)!;
  const done = seg ? progress.completedSegments.has(seg.id) : false;
  const score = seg ? scoreSegment(segmentKm(seg), segmentDifficulty(seg, trail), segmentElevationGain(seg, trail)) : null;

  function onToggle() {
    if (!seg) return;
    const r = toggleSegment(seg.id);
    if (r.kind === "in-activity") router.push(`/journal/${r.activityId}`);
  }

  return (
    <div className="px-5 pb-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow">{regionText(trail)}</div>
          <h2 className="mt-1 text-[1.65rem] leading-tight text-slate">{trail.nameHe}</h2>
          {seg && trail.segments.length > 1 && (
            <p className="mt-1 text-[15px] font-semibold text-sienna-ink">
              מקטע {seg.n} · {seg.nameHe}
            </p>
          )}
        </div>
        <button onClick={onClose} className="shrink-0 text-sm font-bold text-mute px-2 py-2" aria-label="סגירת הפרטים">
          סגירה
        </button>
      </div>

      {seg ? (
        <dl className="mt-5 grid grid-cols-3 gap-4">
          <div>
            <dt className="eyebrow">אורך</dt>
            <dd className="mt-1 text-slate">
              <span className="num text-xl">{formatKm(segmentKm(seg))}</span> ק״מ
              {seg.officialKm == null && seg.computedKm != null && <span className="block text-[11px] text-faint">מחושב מ-OSM</span>}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">קושי</dt>
            <dd className="mt-1 text-slate font-semibold">{difficultyText(segmentDifficulty(seg, trail))}</dd>
          </div>
          <div>
            <dt className="eyebrow">מוצ׳ילות</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-slate">
              <Backpack size={16} muted={!done} />
              <span className="num text-xl">{score?.total ?? 0}</span>
            </dd>
          </div>
        </dl>
      ) : (
        <div className="mt-5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-mute">
              <TrailDistance t={trail} /> · {trail.segments.length} {trail.segments.length === 1 ? "מקטע" : "מקטעים"}
            </span>
            <span className="text-slate font-bold">
              <span className="num">{b.done}</span> מתוך <span className="num">{b.total}</span>
            </span>
          </div>
          <div className="mt-2">
            <ProgressBar value={b.total ? b.done / b.total : 0} />
          </div>
        </div>
      )}

      {!seg && trail.segments.length > 1 && (
        <ul className="mt-5 divide-y hairline border-y max-h-56 overflow-y-auto">
          {trail.segments.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => onSelectSegment(s.id)}
                className="w-full flex items-center justify-between gap-3 py-3 text-start disabled:opacity-60"
                disabled={!s.lines.length}
                title={!s.lines.length ? "לא יובאה גאומטריה למקטע זה" : undefined}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={`num w-6 text-center ${progress.completedSegments.has(s.id) ? "text-olive" : "text-faint"}`}>{s.n}</span>
                  <span className="truncate text-[15px] text-ink">{s.nameHe}</span>
                </span>
                {progress.completedSegments.has(s.id) && <span className="text-xs font-bold text-olive-ink">הושלם</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap gap-2.5">
        {seg && (
          <button className={`btn ${done ? "btn-quiet" : "btn-accent"}`} onClick={onToggle}>
            {done ? "ביטול סימון" : "סימון כהושלם"}
          </button>
        )}
        {seg && (
          <Link className="btn btn-quiet" href={`/journal/new?segments=${encodeURIComponent(seg.id)}`}>
            רישום טיול מלא
          </Link>
        )}
        <Link className={`btn ${seg ? "btn-quiet" : "btn-primary"}`} href={`/trails/${trail.id}`}>
          לעמוד השביל
        </Link>
        {seg && trail.segments.length > 1 && (
          <button className="btn btn-quiet" onClick={() => onSelectSegment(null)}>
            כל השביל
          </button>
        )}
      </div>
      {seg && done && (
        <p className="mt-3 text-xs text-mute">
          הושלם ב-{progress.firstCompletion.get(seg.id)?.date.split("-").reverse().join(".")}. מוצ׳ילות ניתנות פעם אחת לכל מקטע.
        </p>
      )}
    </div>
  );
}
