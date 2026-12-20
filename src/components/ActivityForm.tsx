"use client";
import { useEffect, useMemo, useState } from "react";
import { coverage, parseGpx, trackDistanceKm } from "@/lib/geo";
import { deletePhoto, savePhoto } from "@/lib/photos";
import { today } from "@/lib/store";
import type { Activity, Trail, TrackPoint } from "@/lib/types";
import { TrailMap } from "./bits";
import PhotoThumb from "./PhotoThumb";
import SegmentPicker from "./SegmentPicker";

export type ActivityDraft = Omit<Activity, "id" | "createdAt" | "updatedAt">;

export function emptyDraft(): ActivityDraft {
  return { date: today(), title: null, segmentIds: [], durationMin: null, distanceKm: null, notes: "", rating: null, companions: "", photoIds: [], source: "manual", track: null };
}

export default function ActivityForm({
  trails,
  completed,
  initial,
  initialTrailId,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  trails: Trail[];
  completed: Set<string>;
  initial: ActivityDraft;
  initialTrailId?: string | null;
  submitLabel: string;
  onSubmit: (d: ActivityDraft) => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState<ActivityDraft>(initial);
  const [hours, setHours] = useState(initial.durationMin != null ? String(Math.floor(initial.durationMin / 60)) : "");
  const [mins, setMins] = useState(initial.durationMin != null ? String(Math.round(initial.durationMin % 60)) : "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggested, setSuggested] = useState<string[]>([]);
  const set = <K extends keyof ActivityDraft>(k: K, v: ActivityDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  const trackLL = useMemo(() => (d.track ? d.track.map((p) => [p[0], p[1]] as [number, number]) : null), [d.track]);

  // Suggest segments the recorded track actually covers.
  useEffect(() => {
    if (!trackLL || trackLL.length < 2) return setSuggested([]);
    const lons = trackLL.map((p) => p[0]),
      lats = trackLL.map((p) => p[1]);
    const tb = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
    const out: string[] = [];
    for (const t of trails)
      for (const s of t.segments) {
        if (!s.bbox || s.bbox[0] > tb[2] || s.bbox[2] < tb[0] || s.bbox[1] > tb[3] || s.bbox[3] < tb[1]) continue;
        if (coverage(s.lines, trackLL) >= 0.6) out.push(s.id);
      }
    setSuggested(out);
  }, [trackLL, trails]);

  async function onPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setErr(null);
    try {
      const ids: string[] = [];
      for (const f of Array.from(files).slice(0, 12)) ids.push(await savePhoto(f));
      set("photoIds", [...d.photoIds, ...ids]);
    } catch (e) {
      setErr((e as Error).message || "העלאת התמונה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  async function onGpx(file: File | undefined) {
    if (!file) return;
    setErr(null);
    try {
      const pts: TrackPoint[] = parseGpx(await file.text());
      const km = trackDistanceKm(pts);
      const ms = pts[pts.length - 1][2] - pts[0][2];
      setD((x) => ({
        ...x,
        track: pts,
        source: x.source === "gps" ? "gps" : "gpx",
        distanceKm: x.distanceKm ?? +km.toFixed(2),
        date: pts[0][2] > 1e11 ? new Date(pts[0][2]).toISOString().slice(0, 10) : x.date,
      }));
      if (ms > 60_000 && !hours && !mins) {
        const total = Math.round(ms / 60000);
        setHours(String(Math.floor(total / 60)));
        setMins(String(total % 60));
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return setErr("יש לבחור תאריך");
    if (d.date > today()) return setErr("תאריך הטיול לא יכול להיות בעתיד");
    if (!d.segmentIds.length && !d.track) return setErr("בחרו לפחות מקטע אחד, או ייבאו מסלול GPX");
    const h = hours ? parseInt(hours, 10) : 0,
      m = mins ? parseInt(mins, 10) : 0;
    if ((hours && (isNaN(h) || h < 0 || h > 720)) || (mins && (isNaN(m) || m < 0 || m > 59))) return setErr("משך הטיול אינו תקין");
    const durationMin = hours || mins ? h * 60 + m : null;
    if (d.distanceKm != null && (isNaN(d.distanceKm) || d.distanceKm < 0 || d.distanceKm > 3000)) return setErr("המרחק אינו תקין");
    onSubmit({ ...d, durationMin, notes: d.notes.slice(0, 5000), companions: d.companions.slice(0, 300), title: d.title?.trim() ? d.title.trim().slice(0, 120) : null });
  }

  return (
    <form onSubmit={submit} className="grid gap-7" noValidate>
      <div>
        <span className="label">מקטעים</span>
        {suggested.filter((s) => !d.segmentIds.includes(s)).length > 0 && (
          <div className="mb-3 rounded-2xl bg-sand p-4">
            <p className="text-sm text-slate font-semibold">המסלול שהקלטתם עובר על {suggested.length} מקטעים מוכרים.</p>
            <button type="button" className="mt-2 link text-sm font-bold" onClick={() => set("segmentIds", [...new Set([...d.segmentIds, ...suggested])])}>
              הוספת המקטעים המוצעים
            </button>
          </div>
        )}
        <SegmentPicker trails={trails} value={d.segmentIds} onChange={(v) => set("segmentIds", v)} initialTrailId={initialTrailId} completed={completed} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="f-date">
            תאריך
          </label>
          <input id="f-date" type="date" className="field" value={d.date} max={today()} onChange={(e) => set("date", e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="f-title">
            כותרת (לא חובה)
          </label>
          <input id="f-title" className="field" value={d.title ?? ""} maxLength={120} onChange={(e) => set("title", e.target.value)} placeholder="למשל: בוקר ערפילי בגולן" />
        </div>
        <div>
          <span className="label">משך בפועל</span>
          <div className="flex gap-2">
            <input aria-label="שעות" inputMode="numeric" className="field" placeholder="שעות" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} />
            <input aria-label="דקות" inputMode="numeric" className="field" placeholder="דקות" value={mins} onChange={(e) => setMins(e.target.value.replace(/\D/g, ""))} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="f-dist">
            מרחק בפועל בק״מ (אם ידוע)
          </label>
          <input
            id="f-dist"
            inputMode="decimal"
            className="field"
            value={d.distanceKm ?? ""}
            onChange={(e) => {
              const v = e.target.value.replace(",", ".");
              set("distanceKm", v === "" ? null : (parseFloat(v) as number));
            }}
          />
        </div>
      </div>

      <div>
        <span className="label" id="rating-l">
          דירוג אישי
        </span>
        <div className="flex gap-2" role="radiogroup" aria-labelledby="rating-l">
          {[1, 2, 3, 4, 5].map((r) => (
            <button key={r} type="button" role="radio" aria-checked={d.rating === r} className={`chip num w-11 justify-center ${d.rating === r ? "!bg-slate !text-paper" : ""}`} onClick={() => set("rating", d.rating === r ? null : r)}>
              {r}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="f-comp">
          שותפים לדרך (לא חובה)
        </label>
        <input id="f-comp" className="field" value={d.companions} maxLength={300} onChange={(e) => set("companions", e.target.value)} />
      </div>

      <div>
        <label className="label" htmlFor="f-notes">
          הערות
        </label>
        <textarea id="f-notes" className="field min-h-28" value={d.notes} maxLength={5000} onChange={(e) => set("notes", e.target.value)} />
      </div>

      <div>
        <span className="label">תמונות</span>
        <div className="flex flex-wrap gap-2">
          {d.photoIds.map((id) => (
            <div key={id} className="relative">
              <PhotoThumb id={id} className="h-20 w-20 rounded-xl object-cover" />
              <button
                type="button"
                className="absolute -top-2 -left-2 rounded-full bg-slate text-paper text-[11px] font-bold px-2 py-1"
                onClick={() => {
                  set("photoIds", d.photoIds.filter((x) => x !== id));
                  if (!initial.photoIds.includes(id)) deletePhoto(id);
                }}
              >
                הסרה
              </button>
            </div>
          ))}
          <label className="h-20 px-4 rounded-xl bg-sand grid place-items-center text-sm font-bold text-slate cursor-pointer hover:bg-dune">
            {busy ? "שומר…" : "הוספת תמונות"}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => onPhotos(e.target.files)} />
          </label>
        </div>
        <p className="mt-1.5 text-xs text-faint">התמונות נשמרות במכשיר בלבד.</p>
      </div>

      <div>
        <span className="label">מסלול מוקלט</span>
        {trackLL ? (
          <>
            <div className="relative h-56 rounded-2xl overflow-hidden bg-sand">
              <TrailMap className="absolute inset-0" trails={[]} completed={new Set()} track={trackLL} focus={bboxOfTrack(trackLL)} showControls={false} />
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-mute">
                {d.track!.length} נקודות · {trackDistanceKm(d.track!).toFixed(2)} ק״מ
              </span>
              <button type="button" className="link font-bold" onClick={() => setD((x) => ({ ...x, track: null, source: x.source === "gpx" ? "manual" : x.source }))}>
                הסרת המסלול
              </button>
            </div>
          </>
        ) : (
          <label className="btn btn-quiet cursor-pointer">
            ייבוא קובץ GPX
            <input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" className="sr-only" onChange={(e) => onGpx(e.target.files?.[0])} />
          </label>
        )}
      </div>

      {err && (
        <p className="text-danger font-semibold" role="alert">
          {err}
        </p>
      )}
      <div className="flex gap-3 sticky bottom-[calc(var(--nav-h)+var(--safe-bottom)+0.5rem)] lg:bottom-4 bg-paper/95 py-3">
        <button type="submit" className="btn btn-primary flex-1 sm:flex-none sm:min-w-44" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          ביטול
        </button>
      </div>
    </form>
  );
}

function bboxOfTrack(t: [number, number][]): [number, number, number, number] {
  const xs = t.map((p) => p[0]),
    ys = t.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
