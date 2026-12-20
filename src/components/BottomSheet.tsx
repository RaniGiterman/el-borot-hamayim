"use client";
import { useEffect, useRef, useState } from "react";

type Snap = "peek" | "half" | "full";

/**
 * Mobile bottom sheet with three resting heights and a drag handle.
 * Heights are measured from the bottom, above the tab bar.
 */
export default function BottomSheet({
  children,
  snap,
  onSnap,
  label,
}: {
  children: React.ReactNode;
  snap: Snap;
  onSnap: (s: Snap) => void;
  label: string;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  const [vh, setVh] = useState(800);
  useEffect(() => {
    const f = () => setVh(window.innerHeight);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  const heights: Record<Snap, number> = { peek: 132, half: Math.round(vh * 0.48), full: Math.round(vh * 0.86) };
  const h = drag ?? heights[snap];

  function onDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, h: heights[snap] };
    setDrag(heights[snap]);
  }
  function onMove(e: React.PointerEvent) {
    if (!start.current) return;
    setDrag(Math.max(96, Math.min(heights.full, start.current.h + (start.current.y - e.clientY))));
  }
  function onUp() {
    if (drag == null) return;
    const nearest = (Object.keys(heights) as Snap[]).reduce((a, b) => (Math.abs(heights[b] - drag) < Math.abs(heights[a] - drag) ? b : a));
    start.current = null;
    setDrag(null);
    onSnap(nearest);
  }

  return (
    <section
      aria-label={label}
      className="lg:hidden fixed inset-x-0 z-30 bg-paper rounded-t-[26px] shadow-[0_-8px_30px_rgba(31,42,46,0.10)] flex flex-col"
      style={{
        bottom: "calc(var(--nav-h) + var(--safe-bottom))",
        height: h,
        transition: drag == null ? "height .38s cubic-bezier(.22,1,.36,1)" : undefined,
      }}
    >
      <div
        className="shrink-0 h-7 grid place-items-center cursor-grab touch-none"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={() => drag == null && onSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "half")}
        role="button"
        aria-label="שינוי גובה החלונית"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") onSnap(snap === "peek" ? "half" : "full");
          if (e.key === "ArrowDown") onSnap(snap === "full" ? "half" : "peek");
        }}
      >
        <span className="h-[5px] w-10 rounded-full bg-dune" />
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </section>
  );
}
