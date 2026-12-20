"use client";
import { useEffect, useRef, useState } from "react";

type Snap = "peek" | "half" | "full";

/** Mobile glass bottom sheet with three resting heights. Sits behind the floating tab bar. */
export default function BottomSheet({ children, snap, onSnap, label, header, contentKey }: { children: React.ReactNode; snap: Snap; onSnap: (s: Snap) => void; label: string; header?: React.ReactNode; contentKey?: string }) {
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  const [vh, setVh] = useState(800);
  useEffect(() => {
    const f = () => setVh(window.innerHeight);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  const navSpace = 84; // floating tab bar + breathing room
  const heights: Record<Snap, number> = { peek: 64 + navSpace, half: Math.round(vh * 0.5), full: Math.round(vh * 0.9) };
  const h = drag ?? heights[snap];

  function onDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, h: heights[snap] };
    setDrag(heights[snap]);
  }
  function onMove(e: React.PointerEvent) {
    if (!start.current) return;
    setDrag(Math.max(heights.peek - 30, Math.min(heights.full, start.current.h + (start.current.y - e.clientY))));
  }
  function onUp() {
    if (drag == null) return;
    const moved = start.current ? Math.abs(drag - start.current.h) : 0;
    const nearest = (Object.keys(heights) as Snap[]).reduce((a, b) => (Math.abs(heights[b] - drag) < Math.abs(heights[a] - drag) ? b : a));
    start.current = null;
    setDrag(null);
    if (moved < 6) onSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "half");
    else onSnap(nearest);
  }

  return (
    <section
      aria-label={label}
      className="lg:hidden fixed inset-x-0 bottom-0 z-30 glass-sheet rounded-t-[30px] shadow-[0_-10px_40px_rgba(31,42,46,0.16)] flex flex-col"
      style={{ height: h, transition: drag == null ? "height .42s cubic-bezier(.22,1,.36,1)" : undefined }}
    >
      <div className="shrink-0 touch-none cursor-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="button" tabIndex={0} aria-label="שינוי גובה החלונית"
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") onSnap(snap === "peek" ? "half" : "full");
          if (e.key === "ArrowDown") onSnap(snap === "full" ? "half" : "peek");
        }}>
        <div className="h-6 grid place-items-center">
          <span className="h-[5px] w-10 rounded-full bg-slate/20" />
        </div>
        {header}
      </div>
      <div key={contentKey} className={`flex-1 overflow-y-auto overscroll-contain transition-opacity duration-300 ${snap === "peek" && drag == null ? "opacity-0 pointer-events-none" : ""}`} style={{ paddingBottom: navSpace }}>
        {children}
      </div>
    </section>
  );
}
