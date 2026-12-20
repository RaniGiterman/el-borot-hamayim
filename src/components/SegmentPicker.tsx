"use client";
import { useMemo, useState } from "react";
import { formatKm } from "@/lib/geo";
import { segmentKm } from "@/lib/rewards";
import type { Trail } from "@/lib/types";

export default function SegmentPicker({
  trails,
  value,
  onChange,
  initialTrailId,
  completed,
}: {
  trails: Trail[];
  value: string[];
  onChange: (ids: string[]) => void;
  initialTrailId?: string | null;
  completed: Set<string>;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(initialTrailId ?? null);
  const selected = new Set(value);

  const byId = useMemo(() => {
    const m = new Map<string, { trail: Trail; name: string }>();
    for (const t of trails) for (const s of t.segments) m.set(s.id, { trail: t, name: t.segments.length > 1 ? `${t.nameHe} · ${s.n}. ${s.nameHe}` : t.nameHe });
    return m;
  }, [trails]);

  const shown = useMemo(() => {
    const n = q.trim();
    const base = n ? trails.filter((t) => t.nameHe.includes(n) || t.segments.some((s) => s.nameHe.includes(n))) : trails.filter((t) => t.curated || t.id === open);
    return base.slice(0, 40);
  }, [q, trails, open]);

  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-2" aria-label="מקטעים שנבחרו">
          {value.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => toggle(id)} className="chip" aria-pressed="true" aria-label={`הסרת ${byId.get(id)?.name ?? id}`}>
                {byId.get(id)?.name ?? "מקטע שאינו בקטלוג"} <span className="ms-2 opacity-70">הסרה</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input type="search" className="field" placeholder="חיפוש שביל או מקטע" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש שביל להוספה" />
      <ul className="mt-2 divide-y hairline rounded-2xl bg-white shadow-[inset_0_0_0_1px_var(--color-rule)] max-h-80 overflow-y-auto">
        {shown.map((t) => {
          const isOpen = open === t.id || !!q.trim();
          return (
            <li key={t.id}>
              {t.segments.length === 1 ? (
                <Row label={t.nameHe} sub={`${formatKm(segmentKm(t.segments[0]))} ק״מ`} on={selected.has(t.segments[0].id)} done={completed.has(t.segments[0].id)} onClick={() => toggle(t.segments[0].id)} />
              ) : (
                <>
                  <button type="button" className="w-full flex justify-between items-center px-4 py-3 text-start font-display text-slate" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={isOpen}>
                    {t.nameHe}
                    <span className="text-xs font-sans font-bold text-mute">{isOpen ? "סגירה" : `${t.segments.length} מקטעים`}</span>
                  </button>
                  {isOpen && (
                    <ul className="pb-2">
                      {t.segments.map((s) => (
                        <li key={s.id}>
                          <Row
                            indent
                            label={`${s.n}. ${s.nameHe}`}
                            sub={segmentKm(s) != null ? `${formatKm(segmentKm(s))} ק״מ` : "אורך לא פורסם"}
                            on={selected.has(s.id)}
                            done={completed.has(s.id)}
                            onClick={() => toggle(s.id)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          );
        })}
        {!shown.length && <li className="px-4 py-6 text-center text-sm text-mute">לא נמצאו שבילים</li>}
      </ul>
    </div>
  );
}

function Row({ label, sub, on, done, onClick, indent }: { label: string; sub: string; on: boolean; done: boolean; onClick: () => void; indent?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onClick} className={`w-full flex items-center justify-between gap-3 py-2.5 text-start ${indent ? "pe-4 ps-8" : "px-4"} hover:bg-sand/50`}>
      <span className="min-w-0">
        <span className="block text-[15px] text-ink truncate">{label}</span>
        <span className="block text-xs text-mute">
          {sub}
          {done && " · הושלם בעבר"}
        </span>
      </span>
      <span className={`shrink-0 h-6 min-w-6 px-2 rounded-full text-[11px] font-bold grid place-items-center transition-colors ${on ? "bg-sienna text-white" : "bg-sand text-faint"}`}>{on ? "נבחר" : "בחירה"}</span>
    </button>
  );
}
