"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import ActivityForm, { emptyDraft, type ActivityDraft } from "@/components/ActivityForm";
import { PageHeader } from "@/components/bits";
import { useProgress, useTrailData } from "@/lib/data";
import { DRAFT_KEY } from "@/lib/draft";
import { actions, useAppState } from "@/lib/store";


function NewActivity() {
  const router = useRouter();
  const sp = useSearchParams();
  const { data, loading } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const progress = useProgress(trails, activities);

  const [initial] = useState<ActivityDraft>(() => {
    const d = emptyDraft();
    const segs = sp.get("segments");
    if (segs) d.segmentIds = segs.split(",").filter(Boolean);
    if (sp.get("from") === "record" && typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (raw) {
          const r = JSON.parse(raw);
          Object.assign(d, { track: r.track, durationMin: r.durationMin, distanceKm: r.distanceKm, date: r.date, source: "gps" });
        }
      } catch {
        /* ignore */
      }
    }
    return d;
  });

  if (loading) return <p className="p-8 text-mute">טוען…</p>;

  return (
    <div className="max-w-2xl mx-auto lg:px-8 pb-24">
      <PageHeader eyebrow="היומן שלי" title={initial.source === "gps" ? "שמירת ההקלטה" : "רישום טיול"} />
      {sp.get("import") === "gpx" && <p className="px-5 lg:px-0 -mt-2 mb-5 text-mute">בחרו קובץ GPX בתחתית הטופס — המקטעים שהמסלול עובר בהם יוצעו אוטומטית.</p>}
      <div className="px-5 lg:px-0">
        <ActivityForm
          trails={trails}
          completed={progress.completedSegments}
          initial={initial}
          initialTrailId={sp.get("trail")}
          submitLabel="שמירה ביומן"
          onCancel={() => router.back()}
          onSubmit={(d) => {
            const a = actions.addActivity(d);
            sessionStorage.removeItem(DRAFT_KEY);
            router.replace(`/journal/${a.id}?new=1`);
          }}
        />
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-mute">טוען…</p>}>
      <NewActivity />
    </Suspense>
  );
}
