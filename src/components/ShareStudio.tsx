"use client";
import { useEffect, useRef, useState } from "react";
import { getPhoto } from "@/lib/photos";
import { canvasToBlob, compactRoute, encodeSummary, renderCard, type CardData, type CardOptions, type CardTemplate, type PublicSummary } from "@/lib/shareCard";
import type { Photo } from "@/lib/types";
import { trimEnds } from "@/lib/geo";
import { Backpack } from "./brand";
import PhotoThumb from "./PhotoThumb";

/** Licensed trail photos are fetched as blobs (Wikimedia serves CORS), so the canvas stays exportable. */
async function fetchBlob(url: string): Promise<Blob | null> {
  try {
    const r = await fetch(url, { mode: "cors" });
    return r.ok ? await r.blob() : null;
  } catch {
    return null;
  }
}

const TEMPLATES: { v: CardTemplate; l: string }[] = [
  { v: "landscape", l: "נוף" },
  { v: "route", l: "מסלול" },
  { v: "passport", l: "דרכון" },
];

export default function ShareStudio({ data, photoIds, fileBase, trailPhoto }: { data: CardData; photoIds: string[]; fileBase: string; trailPhoto?: Photo | null }) {
  const canLandscape = photoIds.length > 0 || !!trailPhoto;
  const [o, setO] = useState<Omit<CardOptions, "photo">>({
    template: canLandscape ? "landscape" : "route",
    format: "story",
    showDistance: true,
    showDuration: true,
    showElevation: true,
    showPoints: true,
    showRoute: true,
    hideEndpoints: true,
  });
  const [photoId, setPhotoId] = useState<string | null>(() => photoIds[0] ?? (trailPhoto ? "trail" : null));
  const [upload, setUpload] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const packRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<Blob | null>(null);

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    (async () => {
      setBusy(true);
      try {
        let credit: string | null = null;
        let photo: Blob | null = null;
        if (o.template === "landscape") {
          if (upload) photo = upload;
          else if (photoId === "trail" && trailPhoto) {
            photo = await fetchBlob(trailPhoto.url);
            credit = trailPhoto.credit;
            if (!photo && alive) setMsg("תמונת המסלול לא נטענה — הכרטיס נוצר בלעדיה.");
          } else if (photoId) photo = (await getPhoto(photoId)) ?? null;
        }
        const svg = packRef.current?.innerHTML ?? "";
        const svgFull = svg.includes("xmlns") ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
        const c = await renderCard(data, { ...o, photo, photoCredit: credit }, svgFull);
        const blob = await canvasToBlob(c);
        if (!alive) return;
        blobRef.current = blob;
        url = URL.createObjectURL(blob);
        setPreview(url);
      } catch {
        if (alive) setMsg("יצירת הכרטיס נכשלה");
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, o, photoId, upload, trailPhoto]);

  const fname = `${fileBase}-${o.format === "story" ? "1080x1920" : "1080x1080"}.png`;

  function download() {
    if (!blobRef.current) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blobRef.current);
    a.download = fname;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function share() {
    if (!blobRef.current) return;
    const file = new File([blobRef.current], fname, { type: "image/png" });
    const payload = { files: [file], title: data.trailName };
    if (navigator.canShare?.(payload)) {
      try {
        await navigator.share(payload);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setMsg("השיתוף בוטל או נכשל");
      }
    } else {
      setMsg("הדפדפן לא תומך בשיתוף קבצים — הורידו את התמונה ושתפו ממנה.");
    }
  }

  async function makeLink() {
    const s: PublicSummary = { n: data.trailName, d: data.date };
    if (data.segmentsLine) s.s = data.segmentsLine;
    if (o.showDistance && data.distanceKm != null) s.km = +data.distanceKm.toFixed(1);
    if (o.showDuration && data.durationMin != null) s.min = data.durationMin;
    if (o.showElevation && data.elevationM != null) s.el = data.elevationM;
    if (o.showPoints && data.points != null) s.p = data.points;
    if (o.showRoute && data.route.length) s.r = compactRoute(o.hideEndpoints && data.routeIsTrack ? data.route.map((l) => trimEnds(l, 0.1)) : data.route);
    const url = `${location.origin}/share#${encodeSummary(s)}`;
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setMsg("הקישור הועתק. הוא מכיל רק את מה שבחרתם להציג.");
    } catch {
      setMsg("הקישור נוצר — העתיקו אותו מהשדה.");
    }
  }

  const Toggle = ({ k, label }: { k: keyof typeof o; label: string }) => (
    <button type="button" className="chip" aria-pressed={!!o[k]} onClick={() => setO((x) => ({ ...x, [k]: !x[k] }))}>
      {label}
    </button>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_1fr] lg:items-start">
      <div ref={packRef} className="hidden" aria-hidden="true">
        <Backpack size={100} />
      </div>
      <div className={`mx-auto w-full ${o.format === "story" ? "max-w-[300px]" : "max-w-[340px]"}`}>
        <div className={`relative overflow-hidden rounded-[20px] bg-sand shadow-[0_10px_40px_rgba(31,42,46,0.14)] ${o.format === "story" ? "aspect-[9/16]" : "aspect-square"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img src={preview} alt={`כרטיס שיתוף: ${data.trailName}`} className={`h-full w-full transition-opacity ${busy ? "opacity-60" : ""}`} />}
        </div>
      </div>
      <div className="grid gap-5">
        <div className="flex gap-2" role="radiogroup" aria-label="תבנית">
          {TEMPLATES.map((t) => (
            <button key={t.v} type="button" role="radio" className="chip min-h-[44px] px-5" aria-checked={o.template === t.v} onClick={() => setO((x) => ({ ...x, template: t.v }))}>
              {t.l}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" className="chip" aria-pressed={o.format === "story"} onClick={() => setO((x) => ({ ...x, format: "story" }))}>
            סטורי 1080×1920
          </button>
          <button type="button" className="chip" aria-pressed={o.format === "square"} onClick={() => setO((x) => ({ ...x, format: "square" }))}>
            ריבוע 1080×1080
          </button>
        </div>
        <fieldset>
          <legend className="eyebrow mb-2">מה להציג</legend>
          <div className="flex flex-wrap gap-2">
            <Toggle k="showDistance" label="מרחק" />
            {data.durationMin != null && <Toggle k="showDuration" label="משך" />}
            {data.elevationM != null && <Toggle k="showElevation" label="עלייה" />}
            <Toggle k="showPoints" label="מוצ׳ילות" />
            <Toggle k="showRoute" label="קו המסלול" />
            {data.routeIsTrack && <Toggle k="hideEndpoints" label="הסתרת נקודות התחלה וסיום" />}
          </div>
        </fieldset>
        {o.template === "landscape" && (
        <fieldset>
          <legend className="eyebrow mb-2">תמונה</legend>
          <div className="flex flex-wrap gap-2 items-center">
            {trailPhoto && (
              <button type="button" onClick={() => (setUpload(null), setPhotoId("trail"))} aria-pressed={photoId === "trail" && !upload} className={`rounded-xl overflow-hidden ring-2 ${photoId === "trail" && !upload ? "ring-red" : "ring-transparent"}`} aria-label="תמונת המסלול">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={trailPhoto.small ?? trailPhoto.url} alt="" className="h-11 w-11 object-cover" />
              </button>
            )}
            {photoIds.map((id) => (
              <button key={id} type="button" onClick={() => (setUpload(null), setPhotoId(id))} aria-pressed={photoId === id} className={`rounded-xl overflow-hidden ring-2 ${photoId === id ? "ring-red" : "ring-transparent"}`} aria-label="שימוש בתמונה כרקע">
                <PhotoThumb id={id} className="h-11 w-11 object-cover" />
              </button>
            ))}
            <label className="chip cursor-pointer">
              העלאת תמונה
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && (setPhotoId(null), setUpload(e.target.files[0]))} />
            </label>
          </div>
        </fieldset>
        )}
        <div className="flex flex-wrap gap-2.5">
          <button className="btn btn-primary" onClick={download} disabled={busy || !preview}>
            הורדת PNG
          </button>
          <button className="btn btn-quiet" onClick={share} disabled={busy || !preview}>
            שיתוף
          </button>
          <button className="btn btn-quiet" onClick={makeLink}>
            קישור ציבורי
          </button>
        </div>
        {link && <input readOnly className="field text-sm" dir="ltr" value={link} onFocus={(e) => e.target.select()} aria-label="קישור ציבורי" />}
        {msg && (
          <p className="text-sm text-mute" role="status">
            {msg}
          </p>
        )}
        <p className="text-xs text-faint leading-relaxed">הטיולים פרטיים כברירת מחדל. דבר אינו מתפרסם עד שתורידו, תשתפו או תיצרו קישור — והקישור כולל רק את השדות שבחרתם.</p>
      </div>
    </div>
  );
}
