"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Backpack } from "./brand";

/** Shown right after a mark: the backpacks gained, optional details, share. Never blocks. */
export default function MarkedSheet({ gained, activityId, onClose }: { gained: number; activityId: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="סומן כהושלם">
      <button className="absolute inset-0 bg-slate/25" aria-label="סגירה" onClick={onClose} />
      <div className="glass-sheet relative w-full max-w-md rounded-t-[30px] lg:rounded-[30px] lg:mb-8 px-6 pt-6 pb-[calc(var(--safe-bottom)+1.25rem)] rise text-center">
        <div className="mx-auto w-fit pop">
          <Backpack size={64} />
        </div>
        <p className="mt-2 font-display text-[2rem] leading-none text-slate">
          {gained > 0 ? (
            <>
              <span className="num signed">+{gained.toLocaleString("he-IL")}</span> מוצ׳ילות
            </>
          ) : (
            "סומן ביומן"
          )}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Link href={`/journal/${activityId}?details=1`} className="btn btn-quiet bg-white min-h-[50px]">
            הוספת פרטים
          </Link>
          <Link href={`/journal/${activityId}?share=1`} className="btn btn-accent min-h-[50px]">
            שיתוף
          </Link>
        </div>
        <button onClick={onClose} className="mt-3 min-h-[44px] w-full text-[14px] font-bold text-mute">
          סגירה
        </button>
      </div>
    </div>
  );
}
