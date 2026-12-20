"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { TrailMap } from "@/components/bits";
import { useProgress, useTrailData } from "@/lib/data";
import { DRAFT_KEY } from "@/lib/draft";
import { bboxOf, cleanTrack, formatElapsed, formatPace, paceMinPerKm, trackDistanceKm } from "@/lib/geo";
import { today, useAppState } from "@/lib/store";
import type { BBox, TrackPoint } from "@/lib/types";

type Phase = "idle" | "recording" | "paused" | "finished";

export default function RecordPage() {
  const router = useRouter();
  const { data } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);

  const [phase, setPhase] = useState<Phase>("idle");
  const [raw, setRaw] = useState<TrackPoint[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [supported, setSupported] = useState(true);
  const watch = useRef<number | null>(null);
  const tick = useRef<number | null>(null);
  const runStart = useRef<number>(0);
  const banked = useRef<number>(0);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => setSupported(typeof navigator !== "undefined" && "geolocation" in navigator), []);

  const track = useMemo(() => cleanTrack(raw), [raw]);
  const km = useMemo(() => trackDistanceKm(track), [track]);
  const ll = useMemo(() => track.map((p) => [p[0], p[1]] as [number, number]), [track]);
  const [focus, setFocus] = useState<BBox | null>(null);

  useEffect(() => {
    if (ll.length === 1 || (ll.length > 1 && ll.length % 15 === 0)) {
      const b = bboxOf([ll]);
      if (b) setFocus([b[0] - 0.004, b[1] - 0.004, b[2] + 0.004, b[3] + 0.004]);
    }
  }, [ll]);

  async function lockScreen() {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
      wake.current = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      /* not critical */
    }
  }

  function startWatch() {
    watch.current = navigator.geolocation.watchPosition(
      (pos) => {
        setErr(null);
        setAccuracy(pos.coords.accuracy);
        setRaw((r) => [...r, [pos.coords.longitude, pos.coords.latitude, pos.timestamp, pos.coords.accuracy]]);
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          setErr("הגישה למיקום נחסמה. אשרו גישה למיקום בהגדרות הדפדפן, או רשמו את הטיול ידנית.");
          pause();
        } else setErr("אות ה-GPS חלש כרגע. ההקלטה ממשיכה ותתעדכן כשהאות יחזור.");
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    runStart.current = Date.now();
    tick.current = window.setInterval(() => setElapsed(banked.current + (Date.now() - runStart.current)), 1000);
    lockScreen();
  }

  function stopWatch() {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    if (tick.current != null) clearInterval(tick.current);
    watch.current = tick.current = null;
    wake.current?.release().catch(() => {});
    wake.current = null;
  }

  function start() {
    setRaw([]);
    banked.current = 0;
    setElapsed(0);
    setPhase("recording");
    startWatch();
  }
  function pause() {
    banked.current += Date.now() - runStart.current;
    setElapsed(banked.current);
    stopWatch();
    setPhase("paused");
  }
  function resume() {
    setPhase("recording");
    startWatch();
  }
  function finish() {
    if (phase === "recording") pause();
    setPhase("finished");
  }
  function save() {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        track,
        durationMin: Math.round(banked.current / 60000),
        distanceKm: +km.toFixed(2),
        date: track[0] ? new Date(track[0][2]).toISOString().slice(0, 10) : today(),
      }),
    );
    router.push("/journal/new?from=record");
  }
  function discard() {
    setRaw([]);
    banked.current = 0;
    setElapsed(0);
    setPhase("idle");
  }

  useEffect(() => () => stopWatch(), []);

  // Keep the elapsed clock honest if the page was hidden (iOS suspends timers).
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && phase === "recording") setElapsed(banked.current + (Date.now() - runStart.current));
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [phase]);

  const pace = paceMinPerKm(elapsed, km);

  return (
    <div className="relative h-[calc(100dvh-var(--nav-h)-var(--safe-bottom))] lg:h-[calc(100dvh-4rem)] flex flex-col">
      <div className="relative flex-1 min-h-[40%]">
        <TrailMap className="absolute inset-0" trails={trails} completed={progress.completedSegments} track={ll} focus={focus} />
      </div>
      <section className="bg-paper border-t hairline px-5 pt-5 pb-6 lg:px-10" aria-live="polite">
        <div className="max-w-3xl mx-auto">
          <div className="grid grid-cols-3 gap-5">
            <Big label="זמן" value={formatElapsed(elapsed)} />
            <Big label="מרחק" value={km.toFixed(2)} unit="ק״מ" />
            <Big label="קצב ממוצע" value={formatPace(pace)} unit="דק׳/ק״מ" />
          </div>
          {accuracy != null && phase === "recording" && <p className="mt-2 text-xs text-faint">דיוק אחרון: ±{Math.round(accuracy)} מ׳{accuracy > 50 ? " — נקודה זו לא נספרה" : ""}</p>}
          {err && (
            <p className="mt-3 text-sm text-danger" role="alert">
              {err}
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-2.5">
            {!supported && <p className="text-mute">הדפדפן לא תומך באיתור מיקום. אפשר לרשום טיול ידנית או לייבא GPX.</p>}
            {supported && phase === "idle" && (
              <button className="btn btn-accent flex-1 sm:flex-none sm:min-w-48" onClick={start}>
                התחלת הקלטה
              </button>
            )}
            {phase === "recording" && (
              <>
                <button className="btn btn-primary flex-1 sm:flex-none" onClick={pause}>
                  השהיה
                </button>
                <button className="btn btn-quiet" onClick={finish}>
                  סיום
                </button>
              </>
            )}
            {phase === "paused" && (
              <>
                <button className="btn btn-accent flex-1 sm:flex-none" onClick={resume}>
                  המשך
                </button>
                <button className="btn btn-quiet" onClick={finish}>
                  סיום
                </button>
              </>
            )}
            {phase === "finished" && (
              <>
                <button className="btn btn-primary flex-1 sm:flex-none" onClick={save} disabled={track.length < 2}>
                  שמירה ביומן
                </button>
                <button className="btn btn-quiet" onClick={discard}>
                  מחיקת ההקלטה
                </button>
              </>
            )}
          </div>
          {phase === "finished" && track.length < 2 && <p className="mt-2 text-sm text-mute">לא נאספו מספיק נקודות מיקום כדי לשמור מסלול.</p>}

          <details className="mt-5 text-sm text-mute">
            <summary className="cursor-pointer font-bold text-slate">על ההקלטה בדפדפן</summary>
            <p className="mt-2 leading-relaxed">
              דפדפנים, ובמיוחד Safari באייפון, עוצרים את איתור המיקום כשהמסך נכבה או כשעוברים לאפליקציה אחרת. לכן ההקלטה רציפה רק כשהעמוד פתוח והמסך דולק (ננסה למנוע כיבוי מסך היכן שנתמך). לתיעוד אמין של טיול ארוך עדיף להקליט באפליקציית ניווט ולייבא קובץ GPX, או לרשום את הטיול ידנית.
            </p>
            <p className="mt-2">
              <Link className="link" href="/journal/new?import=gpx">
                ייבוא GPX
              </Link>{" "}
              ·{" "}
              <Link className="link" href="/journal/new">
                רישום ידני
              </Link>
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}

function Big({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className="mt-1 num text-[1.6rem] sm:text-[2rem] leading-none text-slate tabular-nums" dir="ltr" style={{ textAlign: "right" }}>{value}</div>
      {unit && <div className="mt-1 text-xs text-mute">{unit}</div>}
    </div>
  );
}
