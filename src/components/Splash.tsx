"use client";
import { useEffect, useState } from "react";

/**
 * Opening sequence: a drop falls into the cistern, ripples spread like contour
 * lines, a trail draws itself out of the water and the name rises.
 */
export default function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setLeaving(true), reduce ? 300 : 1900);
    const t2 = setTimeout(onDone, reduce ? 450 : 2300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);

  return (
    <button
      type="button"
      aria-label="כניסה לאפליקציה"
      onClick={() => {
        setLeaving(true);
        setTimeout(onDone, 350);
      }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden"
      style={{
        background: "radial-gradient(120% 80% at 50% 38%, #3a545a 0%, #293E43 45%, #1d2d31 100%)",
        animation: leaving ? "splash-out .5s cubic-bezier(.4,0,.2,1) forwards" : undefined,
      }}
    >
      <div className="relative h-[180px] w-[180px]">
        {/* ripples */}
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="absolute inset-0 rounded-full border-2"
            style={{ borderColor: i === 1 ? "#DA525D" : "#DBC39D", opacity: 0, animation: `ripple 1.3s ${0.5 + i * 0.18}s cubic-bezier(.2,.7,.3,1) both` }}
          />
        ))}
        <svg viewBox="0 0 180 180" className="absolute inset-0" aria-hidden="true">
          {/* the cistern mouth */}
          <circle cx="90" cy="90" r="58" fill="none" stroke="#DBC39D" strokeOpacity=".28" strokeWidth="2" />
          <circle cx="90" cy="90" r="42" fill="none" stroke="#DBC39D" strokeOpacity=".5" strokeWidth="2" style={{ strokeDasharray: 270, strokeDashoffset: 270, animation: "draw .9s .45s cubic-bezier(.22,1,.36,1) forwards" }} />
          <circle cx="90" cy="90" r="26" fill="none" stroke="#DBC39D" strokeOpacity=".8" strokeWidth="2" style={{ strokeDasharray: 170, strokeDashoffset: 170, animation: "draw .8s .55s cubic-bezier(.22,1,.36,1) forwards" }} />
          {/* the water */}
          <circle cx="90" cy="90" r="12" fill="#DBC39D" style={{ transformOrigin: "90px 90px", transform: "scale(0)", animation: "ripple-in .45s .48s cubic-bezier(.3,1.6,.5,1) forwards" }} />
          {/* the trail, climbing out of the water */}
          <path
            d="M34 172 C 52 150, 50 132, 72 122 C 86 115, 86 104, 90 92"
            fill="none"
            stroke="#DA525D"
            strokeWidth="7"
            strokeLinecap="round"
            style={{ strokeDasharray: 170, strokeDashoffset: 170, animation: "draw .75s .8s cubic-bezier(.65,0,.35,1) forwards" }}
          />
        </svg>
        {/* the drop */}
        <svg viewBox="0 0 24 32" className="absolute left-1/2 top-1/2 -ml-[9px] -mt-[14px] h-6 w-[18px]" aria-hidden="true" style={{ animation: "drop .45s cubic-bezier(.55,0,.9,.45) both, fade .12s .45s forwards" }}>
          <path d="M12 0C12 0 0 14 0 21a12 12 0 0 0 24 0C24 14 12 0 12 0Z" fill="#9BD5D4" />
        </svg>
      </div>
      <h1 className="mt-10 text-[2.6rem] leading-none text-paper" style={{ animation: "word-in .55s .95s cubic-bezier(.22,1,.36,1) both" }}>
        אל בורות <span className="text-red">המים</span>
      </h1>
      <p className="mt-3 text-[15px] font-bold tracking-wide text-ivory/80" style={{ animation: "word-in .55s 1.1s cubic-bezier(.22,1,.36,1) both" }}>
        דרכון הטיולים של ישראל
      </p>
      <style>{`@keyframes ripple-in{to{transform:scale(1)}}@keyframes fade{to{opacity:0}}`}</style>
    </button>
  );
}
