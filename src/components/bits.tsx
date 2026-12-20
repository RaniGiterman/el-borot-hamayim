"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Backpack } from "./brand";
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
        נתוני הדגמה — לא מסלולים אמיתיים
      </div>
    );
  if (!data.report.ok && data.trails.every((t) => !t.lines.length))
    return (
      <div className="bg-sand text-slate text-[13px] px-4 py-2 text-center" role="note">
        קווי השבילים יתעדכנו בקרוב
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
    <header className="px-5 lg:px-0 pt-[calc(var(--safe-top)+1.75rem)] lg:pt-28 pb-5">
      {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[2.4rem] leading-none text-slate">{title}</h1>
        {children}
      </div>
    </header>
  );
}

const BLAZE: Record<string, string> = {
  red: "#DA525D",
  blue: "#3E7CB1",
  green: "#4E8A3E",
  black: "#2A2F31",
  orange: "#E08A2B",
  purple: "#8B5CB8",
  yellow: "#E6B422",
  brown: "#8A5A2B",
};

export function blazeColour(t: Trail): string {
  const c = (t.colour || "").toLowerCase();
  if (BLAZE[c]) return BLAZE[c];
  if (/^#[0-9a-f]{3,6}$/.test(c)) return c;
  if (t.id === "israel-national-trail") return "#3E7CB1";
  if (t.id === "sovev-kinneret" || t.id === "yam-le-yam") return "#8B5CB8";
  if (t.id === "golan-trail") return "#4E8A3E";
  return BLAZE.red;
}

/**
 * Real photograph when one exists (Wikipedia / Wikimedia Commons, credited),
 * otherwise the trail's own blaze — white · colour · white — as its emblem.
 */
export function TrailArt({ t, className = "", credit = false, rounded = "" }: { t: Trail; className?: string; credit?: boolean; rounded?: string }) {
  const [broken, setBroken] = useState(false);
  const pos = /\babsolute\b/.test(className) ? "" : "relative";
  if (t.photo && !broken)
    return (
      <div className={`${pos} overflow-hidden bg-dune ${rounded} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.photo.url} alt={t.nameHe} loading="lazy" decoding="async" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />
        {credit && <span className="absolute bottom-1.5 left-2 max-w-[70%] truncate text-[9px] text-white/75 drop-shadow">© {t.photo.credit}</span>}
      </div>
    );
  return (
    <div className={`${pos} overflow-hidden bg-sand grid place-items-center ${rounded} ${className}`} aria-hidden="true">
      <span className="blaze block h-[42%] max-h-24 aspect-[3/2] rounded-[22%] shadow-[0_4px_14px_rgba(31,42,46,.18)]" style={{ ["--blaze" as string]: blazeColour(t) }} />
    </div>
  );
}

export function BackpackCount({ points, className = "" }: { points: number; className?: string }) {
  return (
    <Link href="/profile" className={`glass inline-flex items-center gap-2 rounded-full ps-2.5 pe-4 py-1.5 ${className}`} aria-label={`${points} מוצ׳ילות`}>
      <Backpack size={24} />
      <span className="num text-[1.15rem] leading-none text-slate">{points.toLocaleString("he-IL")}</span>
      <span className="text-[12px] font-bold text-mute">מוצ׳ילות</span>
    </Link>
  );
}
