"use client";
import Link from "next/link";
import { formatKm } from "@/lib/geo";
import { trailKm } from "@/lib/filters";
import { potentialPoints, trailValue } from "@/lib/rewards";
import type { Trail } from "@/lib/types";
import { Backpack } from "./brand";
import { regionText, TrailArt } from "./bits";

export function kmText(t: Trail) {
  const km = trailKm(t);
  return km == null ? null : formatKm(km, km < 20 ? 1 : 0);
}

export default function TrailRow({ t, p, completed, onClick, href }: { t: Trail; p?: { done: number; total: number }; completed?: Set<string>; onClick?: () => void; href?: string }) {
  const km = kmText(t);
  const done = !!p && p.total > 0 && p.done === p.total;
  const value = completed ? potentialPoints(t, completed) : trailValue(t);
  const inner = (
    <>
      <TrailArt t={t} className="h-16 w-16 shrink-0" rounded="rounded-2xl" sizes="64px" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-[1.08rem] leading-tight text-slate">{t.nameHe}</div>
        <div className="mt-1 flex items-center gap-1.5 text-[13px] text-mute">
          <span className="truncate">{regionText(t)}</span>
          {km && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">
                <span className="num">{km}</span> ק״מ
              </span>
            </>
          )}
          {t.segments.length > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{t.segments.length} מקטעים</span>
            </>
          )}
        </div>
        {p && p.done > 0 && !done && (
          <div className="mt-1.5 h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-slate/10">
            <div className="h-full rounded-full bg-[#C9A672]" style={{ width: `${(p.done / p.total) * 100}%` }} />
          </div>
        )}
      </div>
      <div className="shrink-0 flex flex-col items-end gap-0.5 leading-tight">
        {done ? (
          <span className="rounded-full bg-olive/15 px-2.5 py-1 text-[12px] font-bold text-olive-ink">הושלם</span>
        ) : value > 0 ? (
          <span className="flex items-center gap-1 text-[13px] font-bold text-slate" aria-label={`${value} מוצ׳ילות אפשריות`}>
            <span className="num signed">+{value.toLocaleString("he-IL")}</span>
            <Backpack size={20} />
          </span>
        ) : null}
      </div>
    </>
  );
  const cls = "w-full flex items-center gap-3.5 min-h-[72px] py-2 text-start rounded-2xl transition-colors hover:bg-white/50 active:bg-white/70 px-2 -mx-2";
  return (
    <li>
      {href ? (
        <Link href={href} className={cls}>
          {inner}
        </Link>
      ) : (
        <button onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  );
}
