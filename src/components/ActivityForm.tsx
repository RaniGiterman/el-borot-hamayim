"use client";
import { useState } from "react";
import { deletePhoto, savePhoto } from "@/lib/photos";
import { today } from "@/lib/store";
import type { Activity, Trail } from "@/lib/types";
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
  const set = <K extends keyof ActivityDraft>(k: K, v: ActivityDraft[K]) => setD((x) => ({ ...x, [k]: v }));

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

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return setErr("יש לבחור תאריך");
    if (d.date > today()) return setErr("תאריך הטיול לא יכול להיות בעתיד");
    if (!d.segmentIds.length) return setErr("בחרו לפחות שביל אחד");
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
        <span className="label">איפה הלכת?</span>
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
        
      </div>

      {err && (
        <p className="text-danger font-semibold" role="alert">
          {err}
        </p>
      )}
      <div className="flex gap-3 sticky bottom-[calc(var(--nav-h)+var(--safe-bottom)+0.5rem)] lg:bottom-4 bg-paper/95 py-3">
        <button type="submit" className="btn btn-accent flex-1 sm:flex-none sm:min-w-44" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          ביטול
        </button>
      </div>
    </form>
  );
}

