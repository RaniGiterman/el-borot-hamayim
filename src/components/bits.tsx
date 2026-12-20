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

export function blazeStripes(t: Trail): string[] {
  if (t.marking?.s?.length) return t.marking.s;
  return ["#FFFFFF", "#DA525D", "#FFFFFF"];
}

export function Blaze({ t, className = "" }: { t: Trail; className?: string }) {
  const s = blazeStripes(t);
  return (
    <span
      className={`blaze inline-block rounded-[22%] ${className}`}
      style={{ ["--b1" as string]: s[0], ["--b2" as string]: s[1], ["--b3" as string]: s[2] ?? s[0] }}
      aria-label={t.marking?.he ? `סימון ${t.marking.he}` : undefined}
      role={t.marking?.he ? "img" : undefined}
    />
  );
}

/** The real route outline, drawn from its geometry. */
export function RouteGlyph({ lines, stroke = "#DA525D", className = "" }: { lines: [number, number][][]; stroke?: string; className?: string }) {
  const all = lines.flat();
  if (all.length < 2) return null;
  const k = Math.cos(((all.reduce((a, p) => a + p[1], 0) / all.length) * Math.PI) / 180);
  const xs = all.map((p) => p[0] * k),
    ys = all.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = 100,
    H = 100,
    pad = 12;
  const sc = Math.min((W - 2 * pad) / (maxX - minX || 1e-6), (H - 2 * pad) / (maxY - minY || 1e-6));
  const ox = (W - (maxX - minX) * sc) / 2,
    oy = (H - (maxY - minY) * sc) / 2;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      {lines.map((l, i) => (
        <polyline key={i} fill="none" stroke={stroke} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={l.map(([x, y]) => `${(ox + (x * k - minX) * sc).toFixed(1)},${(oy + (maxY - y) * sc).toFixed(1)}`).join(" ")} />
      ))}
    </svg>
  );
}

/**
 * A vetted real photograph (credited). Without one: the route's real outline and
 * its trail blaze — never a stand-in photo of somewhere else.
 */
export function TrailArt({ t, className = "", credit = false, rounded = "", sizes = "100vw", blaze = true }: { t: Trail; className?: string; credit?: boolean; rounded?: string; sizes?: string; blaze?: boolean }) {
  const [broken, setBroken] = useState(false);
  const pos = /\babsolute\b/.test(className) ? "" : "relative";
  if (t.photo && !broken)
    return (
      <div className={`${pos} overflow-hidden bg-dune ${rounded} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={t.photo.small ?? t.photo.url}
          srcSet={t.photo.small ? `${t.photo.small} 480w, ${t.photo.url} 1280w` : undefined}
          sizes={sizes}
          alt={t.nameHe}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {credit && <span className="absolute bottom-1.5 left-2 max-w-[70%] truncate text-[9px] text-white/80 drop-shadow">© {t.photo.credit}</span>}
      </div>
    );
  const outline = t.lines.length ? t.lines : t.shape ?? [];
  return (
    <div className={`${pos} overflow-hidden bg-sand ${rounded} ${className}`} aria-hidden="true">
      {outline.length ? (
        <>
          <RouteGlyph lines={outline} className="absolute inset-0 h-full w-full" />
          {blaze && <Blaze t={t} className="absolute bottom-[10%] right-[8%] h-[14%] max-h-6 min-h-3 aspect-[3/2]" />}
        </>
      ) : (
        <div className="absolute inset-0 grid place-items-center">
          <Blaze t={t} className="h-[30%] max-h-12 aspect-[3/2]" />
        </div>
      )}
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
