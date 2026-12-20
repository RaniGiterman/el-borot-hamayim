"use client";
import { useState } from "react";
import { REGION_LABEL } from "@/lib/data";
import { activeFilterCount, EMPTY_FILTERS, type Filters } from "@/lib/filters";
import { DIFFICULTY_LABEL } from "@/lib/rewards";
import type { Region } from "@/lib/types";

type Opt<T> = { v: T; l: string };

function Group<T extends string>({ title, value, opts, onChange }: { title: string; value: T | ""; opts: Opt<T>[]; onChange: (v: T | "") => void }) {
  return (
    <fieldset>
      <legend className="eyebrow mb-2">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {opts.map((o) => (
          <button key={o.v} type="button" className="chip" aria-pressed={value === o.v} onClick={() => onChange(value === o.v ? "" : o.v)}>
            {o.l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function FilterBar({
  value,
  onChange,
  regions,
  resultCount,
  compact = false,
}: {
  value: Filters;
  onChange: (f: Filters) => void;
  regions: Region[];
  resultCount: number;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const n = activeFilterCount(value);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...value, [k]: v });

  return (
    <div>
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={compact ? "q-map" : "q-list"}>
          חיפוש שביל
        </label>
        <input
          id={compact ? "q-map" : "q-list"}
          type="search"
          className="field flex-1"
          placeholder="חיפוש שביל או מקטע"
          value={value.q}
          onChange={(e) => set("q", e.target.value)}
          enterKeyHint="search"
        />
        <button type="button" className="btn btn-quiet shrink-0 px-4" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          סינון{n ? ` · ${n}` : ""}
        </button>
      </div>

      {open && (
        <div className="mt-4 grid gap-5 rise">
          <Group
            title="אזור"
            value={value.region}
            onChange={(v) => set("region", v as Region | "")}
            opts={regions.map((r) => ({ v: r, l: REGION_LABEL[r] }))}
          />
          <Group
            title="דרגת קושי (רשמית)"
            value={value.difficulty}
            onChange={(v) => set("difficulty", v as Filters["difficulty"])}
            opts={(Object.keys(DIFFICULTY_LABEL) as (keyof typeof DIFFICULTY_LABEL)[]).map((d) => ({ v: d, l: DIFFICULTY_LABEL[d] }))}
          />
          <Group
            title="אורך"
            value={value.dist}
            onChange={(v) => set("dist", v as Filters["dist"])}
            opts={[
              { v: "short", l: "עד 15 ק״מ" },
              { v: "mid", l: "15–60 ק״מ" },
              { v: "long", l: "מעל 60 ק״מ" },
            ]}
          />
          <Group
            title="עונה מומלצת"
            value={value.season}
            onChange={(v) => set("season", v as Filters["season"])}
            opts={(["סתיו", "חורף", "אביב", "קיץ"] as const).map((s) => ({ v: s, l: s }))}
          />
          <Group
            title="ההתקדמות שלי"
            value={value.status}
            onChange={(v) => set("status", v as Filters["status"])}
            opts={[
              { v: "todo", l: "טרם התחלתי" },
              { v: "progress", l: "בתהליך" },
              { v: "done", l: "הושלמו" },
            ]}
          />
          <p className="text-xs text-faint leading-relaxed">
            סינון לפי קושי ועונה כולל רק שבילים שבהם המידע פורסם במקור רשמי. סוג שטח אינו זמין עדיין כמידע מאומת ולכן אינו מוצע כסינון.
          </p>
          <div className="flex items-center justify-between">
            <span className="text-sm text-mute">
              <span className="num">{resultCount}</span> שבילים
            </span>
            {n > 0 && (
              <button type="button" className="link text-sm font-bold" onClick={() => onChange({ ...EMPTY_FILTERS, q: value.q })}>
                ניקוי סינון
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
