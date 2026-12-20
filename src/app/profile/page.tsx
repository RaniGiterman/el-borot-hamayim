"use client";
import Link from "next/link";
import { useMemo } from "react";
import { PageHeader, ProgressBar, TrailMap } from "@/components/bits";
import { ACH_TONE } from "@/components/AchievementToast";
import { Backpack, LogoMark } from "@/components/brand";
import { computeAchievements } from "@/lib/achievements";
import { REGION_LABEL, useProgress, useTrailData } from "@/lib/data";
import { formatKm, trackDistanceKm } from "@/lib/geo";
import { heDate } from "@/lib/shareCard";
import { segmentKm } from "@/lib/rewards";
import { useAppState } from "@/lib/store";
import type { Activity, Region } from "@/lib/types";

function activityKm(a: Activity, segKm: (id: string) => number) {
  if (a.distanceKm != null) return a.distanceKm;
  if (a.track) return trackDistanceKm(a.track);
  return a.segmentIds.reduce((s, id) => s + segKm(id), 0);
}

export default function ProfilePage() {
  const { data } = useTrailData();
  const { activities } = useAppState();
  const trails = useMemo(() => data?.trails ?? [], [data]);
  const p = useProgress(trails, activities);
  const achievements = useMemo(() => computeAchievements(trails, activities, p), [trails, activities, p]);

  const segKmMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of trails) for (const s of t.segments) m.set(s.id, segmentKm(s, t) ?? 0);
    return m;
  }, [trails]);
  const segKm = (id: string) => segKmMap.get(id) ?? 0;

  const totals = useMemo(() => {
    const km = activities.reduce((s, a) => s + activityKm(a, segKm), 0);
    const min = activities.reduce((s, a) => s + (a.durationMin ?? 0), 0);
    return { km, min };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities, segKmMap]);

  const years = useMemo(() => {
    const m = new Map<string, { km: number; hikes: number; min: number }>();
    for (const a of activities) {
      const y = a.date.slice(0, 4);
      const v = m.get(y) ?? { km: 0, hikes: 0, min: 0 };
      v.km += activityKm(a, segKm);
      v.hikes += 1;
      v.min += a.durationMin ?? 0;
      m.set(y, v);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities, segKmMap]);

  const months = useMemo(() => {
    const now = new Date();
    const list: { key: string; label: string; km: number; n: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      list.push({ key, label: d.toLocaleDateString("he-IL", { month: "short" }), km: 0, n: 0 });
    }
    for (const a of activities) {
      const m = list.find((x) => x.key === a.date.slice(0, 7));
      if (m) {
        m.km += activityKm(a, segKm);
        m.n++;
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities, segKmMap]);
  const maxMonth = Math.max(1, ...months.map((m) => m.km));

  const inProgress = trails
    .map((t) => ({ t, b: p.byTrail.get(t.id)! }))
    .filter((x) => x.b.done > 0)
    .sort((a, b) => b.b.done / b.b.total - a.b.done / a.b.total);

  const byRegion = useMemo(() => {
    const m = new Map<Region, { done: number; total: number }>();
    for (const t of trails) {
      if (!t.region) continue;
      const b = p.byTrail.get(t.id)!;
      const v = m.get(t.region) ?? { done: 0, total: 0 };
      v.done += b.done;
      v.total += b.total;
      m.set(t.region, v);
    }
    return [...m.entries()].sort((a, b) => b[1].done - a[1].done);
  }, [trails, p]);

  const doneTrails = useMemo(() => trails.filter((t) => t.segments.some((s) => p.completedSegments.has(s.id))), [trails, p]);
  const earned = achievements.filter((a) => a.earned).length;
  const catalogPct = trails.length ? ((p.completedTrails.length / trails.length) * 100).toFixed(p.completedTrails.length && p.completedTrails.length / trails.length < 0.1 ? 1 : 0) : "0";

  return (
    <div className="max-w-5xl mx-auto lg:px-8 pb-20">
      <PageHeader title="הדרכון שלי" />

      {/* Passport header */}
      <section className="mx-4 lg:mx-0 rounded-[30px] text-paper px-6 py-7 sm:px-9 sm:py-9 relative overflow-hidden shadow-[0_18px_40px_rgba(52,69,76,.28)]" style={{ background: "radial-gradient(140% 120% at 100% 0%, #3a565c 0%, #293E43 45%, #1f3034 100%)" }}>
        <div className="absolute -left-10 -top-10 opacity-[0.12]">
          <LogoMark size={260} />
        </div>
        <div className="relative flex items-center gap-5">
          <Backpack size={64} />
          <div>
            <div className="text-ivory/80 text-sm font-bold">מוצ׳ילות</div>
            <div className="num text-[3.4rem] leading-none">{p.totalPoints.toLocaleString("he-IL")}</div>
          </div>
        </div>
        <div className="relative mt-6">
          <div className="flex items-baseline justify-between text-[13px] font-bold text-ivory/85">
            <span>מהמסלולים באפליקציה</span>
            <span>
              <span className="num">{p.completedTrails.length.toLocaleString("he-IL")}</span> מתוך <span className="num">{trails.length.toLocaleString("he-IL")}</span> ·{" "}
              <span className="num signed">{catalogPct}%</span>
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full rounded-full bg-spring" style={{ width: `${Math.max(p.completedTrails.length ? 1.5 : 0, (p.completedTrails.length / Math.max(1, trails.length)) * 100)}%` }} />
          </div>
        </div>
        <dl className="relative mt-7 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-6">
          <PStat label="ק״מ ייחודיים במפה" value={formatKm(p.completedKm)} />
          <PStat label="ק״מ בכל הטיולים" value={formatKm(totals.km)} />
          <PStat label="שעות בשטח" value={totals.min ? (totals.min / 60).toFixed(totals.min >= 600 ? 0 : 1) : "—"} />
          <PStat label="מסלולים שהושלמו" value={String(p.completedTrails.length)} />
          <PStat label="מקטעים שהושלמו" value={String(p.completedSegments.size)} />
          <PStat label="טיולים ביומן" value={String(activities.length)} />
        </dl>
      </section>

      {/* Achievements */}
      <section className="mt-12 px-5 lg:px-0">
        <div className="flex items-baseline justify-between">
          <h2 className="text-2xl text-slate">הישגים</h2>
          <span className="text-sm text-mute">
            <span className="num">{earned}</span> מתוך <span className="num">{achievements.length}</span>
          </span>
        </div>
        <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-8">
          {achievements.map((a) => (
            <li key={a.id} className="text-center">
              <div className={`mx-auto grid place-items-center h-24 w-24 rounded-full ${a.earned ? "bg-ivory/60" : "bg-sand"}`}>
                <Backpack size={52} muted={!a.earned} tone={ACH_TONE[a.id] ?? "red"} title={a.title} />
              </div>
              <div className={`mt-3 font-display text-[1.02rem] leading-tight ${a.earned ? "text-slate" : "text-faint"}`}>{a.title}</div>
              <div className="mt-1 text-xs text-mute leading-snug">{a.earned ? (a.date ? `הושג ב-${heDate(a.date)}` : "הושג") : a.description}</div>
              {!a.earned && a.progress > 0 && (
                <div className="mt-2 mx-auto w-20">
                  <ProgressBar value={a.progress} tone="sienna" />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Personal map */}
      <section className="mt-14 sm:px-5 lg:px-0">
        <h2 className="px-5 sm:px-0 text-2xl text-slate">המפה שלי</h2>
        <div className="mt-4 relative h-[420px] sm:rounded-[22px] overflow-hidden bg-sand">
          {doneTrails.length ? (
            <TrailMap className="absolute inset-0" trails={doneTrails} completed={p.completedSegments} onlyCompleted showControls={false} />
          ) : (
            <div className="absolute inset-0 grid place-items-center text-center p-8 text-mute">
              מסלולים שתסמנו יופיעו כאן.
              <Link href="/" className="link mt-2 block">
                למפה
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Progress by trail & region */}
      <section className="mt-14 px-5 lg:px-0 grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl text-slate">התקדמות לפי שביל</h2>
          {inProgress.length ? (
            <ul className="mt-4 grid gap-5">
              {inProgress.map(({ t, b }) => (
                <li key={t.id}>
                  <Link href={`/trails/${t.id}`} className="block group">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-display text-lg text-slate group-hover:text-red-ink">{t.nameHe}</span>
                      <span className="text-sm text-mute">
                        {b.total > 1 ? (
                          <>
                            <span className="num">{b.done}</span> מתוך <span className="num">{b.total}</span> מקטעים
                          </>
                        ) : (
                          "הושלם"
                        )}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <ProgressBar value={b.done / b.total} />
                      <span className="num text-sm text-mute w-12 text-left">{Math.round((b.done / b.total) * 100)}%</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-mute">עוד לא הושלמו מקטעים.</p>
          )}
        </div>
        <div>
          <h2 className="text-2xl text-slate">לפי אזור</h2>
          <p className="mt-1 text-[13px] text-mute">מקטעים שהושלמו מתוך כל המקטעים באזור</p>
          <ul className="mt-4 grid gap-4">
            {byRegion.map(([r, v]) => (
              <li key={r}>
                <div className="flex justify-between text-[15px]">
                  <span className="text-ink">{REGION_LABEL[r]}</span>
                  <span className="text-mute">
                    <span className="num">{v.done}</span>/<span className="num">{v.total}</span>
                  </span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar value={v.total ? v.done / v.total : 0} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Stats */}
      <section className="mt-14 px-5 lg:px-0 grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl text-slate">12 החודשים האחרונים</h2>
          <div className="mt-5 flex items-end gap-1.5 h-36" role="img" aria-label="קילומטרים לפי חודש">
            {months.map((m) => (
              <div key={m.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div
                  className={`w-full rounded-t-md ${m.km ? "bg-olive" : "bg-dune"}`}
                  style={{ height: `${m.km ? Math.max(6, (m.km / maxMonth) * 100) : 3}%` }}
                  title={`${m.label}: ${formatKm(m.km)} ק״מ, ${m.n} טיולים`}
                />
                <span className="text-[10px] text-faint">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="text-2xl text-slate">לפי שנה</h2>
          {years.length ? (
            <table className="mt-4 w-full text-[15px]">
              <thead>
                <tr className="text-mute text-xs">
                  <th className="text-start font-bold pb-2">שנה</th>
                  <th className="text-start font-bold pb-2">טיולים</th>
                  <th className="text-start font-bold pb-2">ק״מ</th>
                  <th className="text-start font-bold pb-2">שעות</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {years.map(([y, v]) => (
                  <tr key={y}>
                    <td className="py-2.5 num text-slate">{y}</td>
                    <td className="py-2.5 num">{v.hikes}</td>
                    <td className="py-2.5 num">{formatKm(v.km)}</td>
                    <td className="py-2.5 num">{(v.min / 60).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-mute">הסטטיסטיקה תתמלא עם הטיול הראשון ביומן.</p>
          )}
        </div>
      </section>

    </div>
  );
}

function PStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ivory/75 text-xs font-bold">{label}</dt>
      <dd className="mt-1 num text-[1.9rem] leading-none">{value}</dd>
    </div>
  );
}
