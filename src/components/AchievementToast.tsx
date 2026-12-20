"use client";
import { useEffect, useMemo, useState } from "react";
import { computeAchievements } from "@/lib/achievements";
import { useProgress, useTrailData } from "@/lib/data";
import { useAppState } from "@/lib/store";
import { Backpack, type BackpackTone } from "./brand";

const KEY = "ebh:ach-seen:v1";
export const ACH_TONE: Record<string, BackpackTone> = { first: "red", km50: "sand", km100: "water", km500: "deep", seg10: "green", golan: "green", int: "deep", regions: "water", trails5: "sand" };

/** A short celebration when a new achievement is earned. The first run records what is already earned silently. */
export default function AchievementToast() {
  const { data } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const p = useProgress(trails, activities);
  const earned = useMemo(() => (trails.length ? computeAchievements(trails, activities, p).filter((a) => a.earned) : null), [trails, activities, p]);
  const [show, setShow] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    if (!earned) return;
    let seen: string[] | null = null;
    try {
      seen = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {}
    const ids = earned.map((a) => a.id);
    if (seen) {
      const fresh = earned.find((a) => !seen!.includes(a.id));
      if (fresh) setShow({ id: fresh.id, title: fresh.title });
    }
    try {
      localStorage.setItem(KEY, JSON.stringify([...new Set([...(seen ?? []), ...ids])]));
    } catch {}
  }, [earned]);

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(null), 4200);
    return () => clearTimeout(t);
  }, [show]);

  if (!show) return null;
  return (
    <div className="fixed inset-x-0 top-[calc(var(--safe-top)+0.75rem)] z-[70] flex justify-center px-4 pointer-events-none" role="status" aria-live="polite">
      <button onClick={() => setShow(null)} className="pointer-events-auto glass rounded-[22px] ps-3 pe-5 py-2.5 flex items-center gap-3 toast-in shadow-[0_12px_30px_rgba(41,62,67,.18)]">
        <span className="pop">
          <Backpack size={40} tone={ACH_TONE[show.id] ?? "red"} />
        </span>
        <span className="text-start leading-tight">
          <span className="block text-[12px] font-bold text-mute">הישג חדש</span>
          <span className="block font-display text-[1.1rem] text-slate">{show.title}</span>
        </span>
      </button>
    </div>
  );
}
