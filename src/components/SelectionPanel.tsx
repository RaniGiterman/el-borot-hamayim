"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MarkedSheet from "./MarkedSheet";
import type { Progress } from "@/lib/data";
import { toggleSegment } from "@/lib/completion";
import { trailKm } from "@/lib/filters";
import { formatKm } from "@/lib/geo";
import { potentialPoints, scoreFor, segmentDifficulty, segmentKm } from "@/lib/rewards";
import type { Trail } from "@/lib/types";
import { difficultyText, ProgressBar, regionText, TrailArt } from "./bits";
import { Backpack } from "./brand";

export default function SelectionPanel({
  trail,
  segmentId,
  progress,
  loadingLine,
  onSelectSegment,
  onClose,
}: {
  trail: Trail;
  segmentId: string | null;
  progress: Progress;
  loadingLine?: boolean;
  onSelectSegment: (id: string | null) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const single = trail.segments.length === 1;
  const seg = segmentId ? trail.segments.find((s) => s.id === segmentId) ?? null : single ? trail.segments[0] : null;
  const b = progress.byTrail.get(trail.id) ?? { done: 0, total: trail.segments.length };
  const done = seg ? progress.completedSegments.has(seg.id) : false;
  const score = seg ? scoreFor(seg, trail).total : potentialPoints(trail, progress.completedSegments);
  const [marked, setMarked] = useState<{ gained: number; activityId: string } | null>(null);
  const estimate = seg?.kmQuality === "estimate";
  const km = seg && !single ? segmentKm(seg, trail) : trailKm(trail);

  function onToggle() {
    if (!seg) return;
    const gained = done ? 0 : scoreFor(seg, trail).total;
    const r = toggleSegment(seg.id);
    if (r.kind === "in-activity") router.push(`/journal/${r.activityId}`);
    else if (r.kind === "added") setMarked({ gained, activityId: r.activityId });
  }

  return (
    <div className="px-4 pb-5">
      <div className="relative">
        <TrailArt t={trail} className="h-40 w-full" rounded="rounded-[22px]" credit />
        <button onClick={onClose} className="glass absolute top-2.5 right-2.5 rounded-full px-3.5 min-h-[40px] text-[13px] font-bold text-slate" aria-label="סגירה">
          סגירה
        </button>
      </div>

      <h2 className="mt-4 text-[1.7rem] leading-tight text-slate">{trail.nameHe}</h2>
      {seg && !single && (
        <p className="mt-0.5 text-[15px] font-bold text-red-ink">
          מקטע {seg.n} · {seg.nameHe}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {km != null && (
          <Chip strong>
            {estimate && "~"}
            {formatKm(km, km < 20 ? 1 : 0)} ק״מ{estimate && " · אומדן"}
          </Chip>
        )}
        <Chip>{regionText(trail)}</Chip>
        {seg && segmentDifficulty(seg, trail) && <Chip>{difficultyText(segmentDifficulty(seg, trail))}</Chip>}
        {score > 0 && !done && (
          <Chip>
            <span className="num signed">+{score.toLocaleString("he-IL")}</span>
            <Backpack size={15} />
          </Chip>
        )}
        {loadingLine && <Chip>טוען קו…</Chip>}
      </div>

      {!single && !seg && (
        <>
          <div className="mt-4 flex items-center gap-3">
            <ProgressBar value={b.total ? b.done / b.total : 0} />
            <span className="shrink-0 text-sm font-bold text-slate">
              <span className="num">{b.done}</span>/<span className="num">{b.total}</span>
            </span>
          </div>
          <ul className="mt-3 max-h-60 overflow-y-auto rounded-2xl bg-white/55 divide-y divide-rule/70">
            {trail.segments.map((s) => {
              const sd = progress.completedSegments.has(s.id);
              return (
                <li key={s.id}>
                  <button onClick={() => onSelectSegment(s.id)} className="w-full flex items-center gap-3 px-3.5 py-3 text-start">
                    <span className={`num grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] ${sd ? "bg-olive text-white" : "bg-sand text-slate"}`}>{s.n}</span>
                    <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{s.nameHe}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="mt-5 flex gap-2.5">
        {seg && (
          <button className={`btn flex-1 min-h-[50px] ${done ? "bg-olive text-white" : "btn-accent"}`} onClick={onToggle} aria-pressed={done}>
            {done ? "עשיתי ✓" : "סימון שעשיתי"}
          </button>
        )}
        <Link className={`btn ${seg ? "btn-quiet bg-white/60" : "btn-accent flex-1"}`} href={`/trails/${trail.id}`}>
          {seg ? "פרטים" : "לעמוד המסלול"}
        </Link>
        {seg && !single && (
          <button className="btn btn-quiet bg-white/60" onClick={() => onSelectSegment(null)}>
            כל השביל
          </button>
        )}
      </div>
      {marked && <MarkedSheet gained={marked.gained} activityId={marked.activityId} onClose={() => setMarked(null)} />}
    </div>
  );
}

function Chip({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold ${strong ? "bg-slate text-white" : "bg-white/70 text-slate"}`}>{children}</span>;
}
