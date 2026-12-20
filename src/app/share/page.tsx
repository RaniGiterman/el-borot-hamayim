"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Backpack, LogoMark } from "@/components/brand";
import { decodeSummary, heDate, type PublicSummary } from "@/lib/shareCard";

function RouteSvg({ r }: { r: [number, number][][] }) {
  const all = r.flat();
  const k = Math.cos(((all.reduce((a, p) => a + p[1], 0) / all.length) * Math.PI) / 180);
  const xs = all.map((p) => p[0] * k),
    ys = all.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = 400,
    H = 300;
  const s = Math.min((W - 40) / (maxX - minX || 1e-6), (H - 40) / (maxY - minY || 1e-6));
  const ox = (W - (maxX - minX) * s) / 2,
    oy = (H - (maxY - minY) * s) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="קו המסלול">
      {r.map((l, i) => (
        <polyline key={i} fill="none" stroke="#DA525D" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" points={l.map(([x, y]) => `${ox + (x * k - minX) * s},${oy + (maxY - y) * s}`).join(" ")} />
      ))}
    </svg>
  );
}

export default function SharePage() {
  const [s, setS] = useState<PublicSummary | null | undefined>(undefined);
  useEffect(() => setS(decodeSummary(location.hash.slice(1))), []);

  if (s === undefined) return <div className="min-h-dvh bg-paper" />;
  return (
    <main className="min-h-dvh bg-paper flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2.5">
          <LogoMark size={34} />
          <span className="font-display text-xl text-slate">אל בורות המים</span>
        </div>
        {s ? (
          <article className="mt-8">
            <div className="eyebrow">{heDate(s.d)}</div>
            <h1 className="mt-1 text-[2.4rem] leading-tight text-slate">{s.n}</h1>
            {s.s && <p className="mt-1 font-bold text-sienna-ink">{s.s}</p>}
            {s.r && s.r.length > 0 && (
              <div className="mt-6 rounded-[22px] bg-sand p-4">
                <RouteSvg r={s.r} />
              </div>
            )}
            <dl className="mt-6 grid grid-cols-2 gap-5">
              {s.km != null && <St k="מרחק" v={`${s.km}`} u="ק״מ" />}
              {s.min != null && <St k="משך" v={`${Math.floor(s.min / 60)}:${String(s.min % 60).padStart(2, "0")}`} u="שעות" />}
              {s.el != null && <St k="עלייה" v={`${s.el}`} u="מ׳" />}
              {s.p != null && (
                <div>
                  <dt className="eyebrow">מוצ׳ילות</dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <Backpack size={22} />
                    <span className="num text-3xl text-slate">{s.p}</span>
                  </dd>
                </div>
              )}
            </dl>
          </article>
        ) : (
          <p className="mt-10 text-mute">הקישור אינו תקין או שפג תוקפו.</p>
        )}
        <Link href="/" className="btn btn-primary mt-10 w-full">
          לגלות את השבילים
        </Link>
      </div>
    </main>
  );
}

function St({ k, v, u }: { k: string; v: string; u: string }) {
  return (
    <div>
      <dt className="eyebrow">{k}</dt>
      <dd className="mt-1">
        <span className="num text-3xl text-slate">{v}</span> <span className="text-sm text-mute">{u}</span>
      </dd>
    </div>
  );
}
