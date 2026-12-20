"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatKm } from "@/lib/geo";

const H = 168;
const PAD = { top: 12, right: 12, bottom: 26, left: 44 };
const LINE = "var(--color-sienna)";

/** A "nice" tick step (1, 2 or 5 × 10ⁿ) giving about `target` ticks over `span`. */
function niceStep(span: number, target: number) {
  const raw = span / Math.max(1, target);
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const m = raw / p;
  return (m >= 5 ? 10 : m >= 2 ? 5 : m >= 1 ? 2 : 1) * p;
}

function ticks(lo: number, hi: number, target: number) {
  const step = niceStep(hi - lo, target);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return { out, step };
}

const fmt = (v: number) => Math.round(v).toLocaleString("en-US"); // he-IL adds an RLM before negatives
const m = (v: number) => `${fmt(v)} מ׳`;
/** Metres for display: the number is its own LTR run, so a minus stays on its left inside RTL text. */
const M = ({ v }: { v: number }) => (
  <>
    <span dir="ltr" className="num">
      {fmt(v)}
    </span>{" "}
    מ׳
  </>
);

/**
 * Elevation along a route: one series, so no legend. Hover, touch or arrow keys move a
 * crosshair that snaps to the nearest sample; the table below gives the same numbers.
 * The x axis always runs left → right from the start of the line, as on a map profile.
 */
export default function ElevationProfile({ profile, label }: { profile: [number, number][]; label: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [idx, setIdx] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Profile changes (another segment selected): drop the old crosshair.
  useEffect(() => setIdx(null), [profile]);

  const geom = useMemo(() => {
    if (!w || profile.length < 2) return null;
    const totalKm = profile[profile.length - 1][0];
    const els = profile.map((p) => p[1]);
    let lo = Math.min(...els);
    let hi = Math.max(...els);
    if (hi - lo < 40) {
      const mid = (hi + lo) / 2;
      lo = mid - 20;
      hi = mid + 20;
    }
    const pad = (hi - lo) * 0.08;
    const yLo = lo - pad;
    const yHi = hi + pad;
    const iw = w - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (km: number) => PAD.left + (totalKm ? (km / totalKm) * iw : 0);
    const y = (e: number) => PAD.top + ih - ((e - yLo) / (yHi - yLo || 1)) * ih;
    const line = profile.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
    const area = `${line}L${x(totalKm).toFixed(1)},${PAD.top + ih}L${PAD.left},${PAD.top + ih}Z`;
    return {
      totalKm,
      x,
      y,
      line,
      area,
      yTicks: ticks(yLo, yHi, 4).out,
      xTicks: ticks(0, totalKm, Math.max(2, Math.floor(iw / 90))).out,
      base: PAD.top + ih,
    };
  }, [w, profile]);

  function nearest(clientX: number) {
    if (!geom || !wrap.current) return;
    const px = clientX - wrap.current.getBoundingClientRect().left;
    const km = ((px - PAD.left) / (w - PAD.left - PAD.right)) * geom.totalKm;
    let best = 0;
    for (let i = 1; i < profile.length; i++) if (Math.abs(profile[i][0] - km) < Math.abs(profile[best][0] - km)) best = i;
    setIdx(best);
  }

  function onKey(e: React.KeyboardEvent) {
    const last = profile.length - 1;
    const step = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowRight") setIdx((i) => Math.min(last, (i ?? -1) + step));
    else if (e.key === "ArrowLeft") setIdx((i) => Math.max(0, (i ?? last + 1) - step));
    else if (e.key === "Home") setIdx(0);
    else if (e.key === "End") setIdx(last);
    else if (e.key === "Escape") setIdx(null);
    else return;
    e.preventDefault();
  }

  const pt = idx != null ? profile[idx] : null;
  const tableRows = useMemo(() => {
    const every = Math.max(1, Math.ceil(profile.length / 24));
    return profile.filter((_, i) => i % every === 0 || i === profile.length - 1);
  }, [profile]);

  return (
    <figure className="m-0">
      <div
        ref={wrap}
        dir="ltr"
        className="relative touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-sienna rounded-xl"
        style={{ height: H }}
        tabIndex={0}
        role="img"
        aria-label={`${label}. ${pt ? `ק״מ ${formatKm(pt[0])}: ${m(pt[1])}` : "חיצים להזזה לאורך המסלול"}`}
        onPointerMove={(e) => nearest(e.clientX)}
        onPointerDown={(e) => nearest(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setIdx(null)}
        onKeyDown={onKey}
        onBlur={() => setIdx(null)}
      >
        {geom && (
          <svg width={w} height={H} className="block overflow-visible" aria-hidden>
            <defs>
              <linearGradient id={`ep-${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={LINE} stopOpacity={0.28} />
                <stop offset="100%" stopColor={LINE} stopOpacity={0.04} />
              </linearGradient>
            </defs>
            {geom.yTicks.map((v) => (
              <g key={`y${v}`}>
                <line x1={PAD.left} x2={w - PAD.right} y1={geom.y(v)} y2={geom.y(v)} stroke="var(--color-rule)" strokeWidth={1} />
                <text x={PAD.left - 6} y={geom.y(v)} dy="0.32em" textAnchor="end" className="num fill-mute text-[11px]">
                  {fmt(v)}
                </text>
              </g>
            ))}
            {geom.xTicks.map((v) => (
              <text key={`x${v}`} x={geom.x(v)} y={H - 8} textAnchor="middle" className="num fill-mute text-[11px]">
                {formatKm(v, v % 1 ? 1 : 0)}
              </text>
            ))}
            <path d={geom.area} fill={`url(#ep-${gid})`} />
            <path d={geom.line} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {pt && (
              <g>
                <line x1={geom.x(pt[0])} x2={geom.x(pt[0])} y1={PAD.top} y2={geom.base} stroke="var(--color-slate)" strokeOpacity={0.45} strokeWidth={1} />
                <circle cx={geom.x(pt[0])} cy={geom.y(pt[1])} r={5} fill={LINE} stroke="var(--color-paper)" strokeWidth={2} />
              </g>
            )}
          </svg>
        )}
        {geom && pt && (
          <div
            dir="rtl"
            className="pointer-events-none absolute top-0 rounded-lg bg-ink/90 px-2.5 py-1.5 text-[12px] leading-tight text-white shadow"
            style={{
              left: Math.min(Math.max(geom.x(pt[0]) - 56, 0), w - 112),
              width: 112,
            }}
          >
            <div className="text-[15px] font-bold">
              <M v={pt[1]} />
            </div>
            <div className="text-white/75">
              ק״מ <span className="num">{formatKm(pt[0])}</span>
            </div>
          </div>
        )}
        <span className="absolute bottom-0 right-1 text-[10.5px] text-faint" dir="rtl">
          ק״מ
        </span>
      </div>
      <details className="mt-2 text-[13px] text-mute">
        <summary className="cursor-pointer font-bold">הצגת הנתונים כטבלה</summary>
        <table className="mt-2 w-full max-w-xs text-start">
          <thead>
            <tr className="text-faint">
              <th className="py-1 text-start font-bold">ק״מ</th>
              <th className="py-1 text-start font-bold">גובה</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map(([k, e]) => (
              <tr key={k} className="border-t border-rule/60">
                <td className="num py-1">{formatKm(k)}</td>
                <td className="py-1">
                  <M v={e} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
