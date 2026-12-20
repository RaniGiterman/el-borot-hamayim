"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import ActivityForm, { emptyDraft, type ActivityDraft } from "@/components/ActivityForm";
import { PageHeader } from "@/components/bits";
import { useProgress, useTrailData } from "@/lib/data";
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
    return d;
  });

  if (loading) return <p className="p-8 text-mute">טוען…</p>;

  return (
    <div className="max-w-2xl mx-auto lg:px-8 pb-24">
      <PageHeader title="רישום טיול" />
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
