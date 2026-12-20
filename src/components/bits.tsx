"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { REGION_LABEL } from "@/lib/data";
import { trailKm } from "@/lib/filters";
import { formatKm } from "@/lib/geo";
import { DIFFICULTY_LABEL } from "@/lib/rewards";
import type { Difficulty, Trail, TrailData } from "@/lib/types";

export const TrailMap = dynamic(() => import("./TrailMap"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-sand animate-pulse" />,
});

export function Stat({ label, value, unit, hint }: { label: string; value: React.ReactNode; unit?: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="num text-2xl text-slate leading-none">{value}</span>
        {unit && <span className="text-sm text-mute">{unit}</span>}
      </div>
      {hint && <div className="mt-1 text-[11px] leading-snug text-faint">{hint}</div>}
    </div>
  );
}

export function difficultyText(d: Difficulty | null | undefined) {
  return d ? DIFFICULTY_LABEL[d] : "לא צוין";
}

export function TrailDistance({ t }: { t: Trail }) {
  const km = trailKm(t);
  return (
    <>
      <span className="num">{formatKm(km, 0)}</span> ק״מ
      {t.official.distanceKm == null && km != null && <span className="text-faint"> (מחושב)</span>}
    </>
  );
}

export function regionText(t: Trail) {
  return t.region ? REGION_LABEL[t.region] : "אזור לא ידוע";
}

export function ProgressBar({ value, tone = "olive" }: { value: number; tone?: "olive" | "sienna" }) {
  return (
    <div className="h-[5px] w-full rounded-full bg-dune overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className={`h-full rounded-full transition-[width] duration-700 ${tone === "olive" ? "bg-olive" : "bg-sienna"}`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function DataNotice({ data }: { data: TrailData | null }) {
  if (!data) return null;
  if (data.demo)
    return (
      <div className="bg-sienna text-white text-[13px] font-bold px-4 py-2 text-center" role="note">
        נתוני הדגמה בלבד — המסלולים על המפה אינם אמיתיים. בבנייה לייצור הם מוחלפים בנתונים מאומתים.
      </div>
    );
  if (!data.report.ok && data.trails.every((t) => !t.lines.length))
    return (
      <div className="bg-sand text-slate text-[13px] px-4 py-2 text-center" role="note">
        ייבוא הגאומטריה מ-OpenStreetMap לא הושלם בבנייה האחרונה. פרטי השבילים הרשמיים זמינים; הקווים על המפה יופיעו בבנייה הבאה.{" "}
        <Link href="/about" className="link">
          פרטים
        </Link>
      </div>
    );
  return null;
}

export function EmptyState({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="py-14 text-center max-w-sm mx-auto">
      <h3 className="text-2xl text-slate">{title}</h3>
      <p className="mt-2 text-mute leading-relaxed">{body}</p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="px-5 lg:px-0 pt-[calc(var(--safe-top)+1.5rem)] lg:pt-10 pb-5">
      {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[2.1rem] leading-none text-slate">{title}</h1>
        {children}
      </div>
    </header>
  );
}
