"use client";
import { formatKm } from "@/lib/geo";
import { trailKm } from "@/lib/filters";
import type { Trail } from "@/lib/types";
import { regionText, TrailArt } from "./bits";

export default function TrailRow({ t, p, onClick, href }: { t: Trail; p?: { done: number; total: number }; onClick?: () => void; href?: string }) {
  const km = trailKm(t);
  const inner = (
    <>
      <TrailArt t={t} className="h-14 w-14 shrink-0" rounded="rounded-2xl" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-[1.08rem] leading-tight text-slate">{t.nameHe}</div>
        <div className="mt-1 truncate text-[13px] text-mute">
          {regionText(t)}
          {t.segments.length > 1 && ` · ${t.segments.length} מקטעים`}
        </div>
      </div>
      <div className="shrink-0 text-left leading-tight">
        {km != null && (
          <div className="text-slate">
            <span className="num text-[1.05rem]">{formatKm(km, km < 20 ? 1 : 0)}</span> <span className="text-[12px] text-mute">ק״מ</span>
          </div>
        )}
        {p && p.done > 0 && (
          <div className="mt-0.5 text-[12px] font-bold text-olive-ink">
            {p.total > 1 ? `${p.done}/${p.total}` : "הושלם"}
          </div>
        )}
      </div>
    </>
  );
  const cls = "w-full flex items-center gap-3.5 py-2.5 text-start rounded-2xl transition-colors hover:bg-white/50 active:bg-white/70 px-2 -mx-2";
  return (
    <li>
      {href ? (
        <a href={href} className={cls}>
          {inner}
        </a>
      ) : (
        <button onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  );
}
