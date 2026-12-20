"use client";
import { useMemo } from "react";
import { useTrailData } from "@/lib/data";
import { actions } from "@/lib/store";
import { Backpack } from "./brand";

/** One screen, first launch only. */
export default function Onboarding() {
  const { data } = useTrailData();
  const photo = useMemo(() => data?.trails.find((t) => t.id === "golan-trail" && t.photo)?.photo ?? data?.trails.find((t) => t.photo)?.photo ?? null, [data]);

  return (
    <div className="fixed inset-0 bg-slate overflow-hidden">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.url} alt="" className="absolute inset-0 h-full w-full object-cover rise" style={{ animationDuration: "1.2s" }} />
      )}
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(36,50,56,.15) 0%, rgba(36,50,56,.1) 40%, rgba(24,32,36,.82) 100%)" }} />
      <div className="absolute inset-x-0 bottom-0 px-6 pb-[calc(var(--safe-bottom)+1.75rem)] max-w-lg mx-auto">
        <div className="flex items-center gap-2 rise">
          <Backpack size={30} />
          <span className="text-ivory font-bold">אל בורות המים</span>
        </div>
        <h1 className="mt-4 text-[2.9rem] leading-[1.02] text-white rise" style={{ animationDelay: ".1s" }}>
          ארץ שלמה
          <br />
          מחכה לך.
        </h1>
        <p className="mt-3 text-[1.1rem] text-white/85 rise" style={{ animationDelay: ".2s" }}>
          כל שביל הוא סיפור. כל צעד הוא חלק מהדרך.
        </p>
        <button className="btn btn-accent w-full mt-8 min-h-[54px] text-[1.05rem] rise" style={{ animationDelay: ".3s" }} onClick={() => actions.completeOnboarding()}>
          יוצאים לדרך
        </button>
        {photo && <p className="mt-3 text-center text-[10px] text-white/45">צילום: {photo.credit}</p>}
      </div>
    </div>
  );
}
