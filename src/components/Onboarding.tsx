"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { actions } from "@/lib/store";
import { supabaseConfigured } from "@/lib/supabase";
import { Backpack, Landscape, LogoMark } from "./brand";

const STEPS = [
  {
    title: "ארץ שלמה מחכה לך.",
    body: "שבילים ארוכים, מקטעים ומסלולים מכל רחבי הארץ — על מפה אחת, עם הגאומטריה האמיתית שלהם.",
  },
  {
    title: "כל שביל הוא סיפור.",
    body: "סמנו מקטעים שהשלמתם, ביום אחד או לאורך שנים. היומן שומר כל טיול — תאריך, זמן, מלווים ותמונות.",
  },
  {
    title: "כל צעד הוא חלק מהדרך.",
    body: "על כל מקטע ראשון מקבלים מוצ׳ילות, לפי המרחק והקושי הרשמי. לא לפי מהירות — אף פעם.",
  },
];

export default function Onboarding() {
  const [phase, setPhase] = useState<"splash" | "intro">("splash");
  const [i, setI] = useState(0);
  const [name, setName] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setPhase("intro"), 2600);
    return () => clearTimeout(t);
  }, []);

  if (phase === "splash") {
    return (
      <button
        type="button"
        onClick={() => setPhase("intro")}
        className="fixed inset-0 bg-paper overflow-hidden text-start"
        aria-label="המשך"
      >
        <Landscape seed={11} palette="dusk" animated className="absolute inset-x-0 bottom-0 h-[58%] w-full" />
        <div className="absolute inset-x-0 top-[18%] flex flex-col items-center gap-5 px-8 text-center">
          <LogoMark size={88} animated />
          <h1 className="text-5xl sm:text-6xl text-slate rise" style={{ animationDelay: "0.9s" }}>
            אל בורות <span className="text-sienna">המים</span>
          </h1>
          <p className="text-mute text-lg rise" style={{ animationDelay: "1.3s" }}>
            דרכון הטיולים של ישראל
          </p>
        </div>
      </button>
    );
  }

  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="fixed inset-0 bg-paper flex flex-col" style={{ paddingTop: "var(--safe-top)", paddingBottom: "var(--safe-bottom)" }}>
      <div className="relative h-[42%] shrink-0 overflow-hidden">
        <Landscape seed={3 + i * 17} palette={i === 0 ? "north" : i === 1 ? "center" : "desert"} animated className="absolute inset-0 h-full w-full" />
        {last && (
          <div className="absolute inset-0 flex items-end justify-center pb-6">
            <Backpack size={96} className="drop-shadow-sm rise" />
          </div>
        )}
      </div>
      <div className="flex-1 flex flex-col px-7 pt-8 max-w-lg w-full mx-auto">
        <div className="flex gap-1.5 mb-8" aria-hidden="true">
          {STEPS.map((_, k) => (
            <span key={k} className={`h-[3px] rounded-full transition-all duration-500 ${k === i ? "w-8 bg-sienna" : "w-3 bg-dune"}`} />
          ))}
        </div>
        <h2 key={step.title} className="text-[2.1rem] leading-tight text-slate rise">
          {step.title}
        </h2>
        <p key={step.body} className="mt-4 text-[1.08rem] leading-relaxed text-mute rise" style={{ animationDelay: ".08s" }}>
          {step.body}
        </p>

        {last && (
          <div className="mt-7 rise" style={{ animationDelay: ".15s" }}>
            <label className="label" htmlFor="ob-name">
              איך לקרוא לך? (לא חובה)
            </label>
            <input id="ob-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="given-name" />
          </div>
        )}

        <div className="mt-auto pb-6 flex flex-col gap-3">
          {last ? (
            <>
              <button className="btn btn-primary w-full" onClick={() => actions.completeOnboarding(name)}>
                יוצאים לדרך
              </button>
              {supabaseConfigured ? (
                <Link className="btn btn-quiet w-full" href="/profile/account" onClick={() => actions.completeOnboarding(name)}>
                  התחברות או יצירת חשבון
                </Link>
              ) : (
                <p className="text-center text-sm text-faint">הנתונים נשמרים במכשיר. אפשר לחבר חשבון בהמשך.</p>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between">
              <button className="text-mute font-bold px-2 py-3" onClick={() => actions.completeOnboarding()}>
                דילוג
              </button>
              <button className="btn btn-primary min-w-32" onClick={() => setI(i + 1)}>
                המשך
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
