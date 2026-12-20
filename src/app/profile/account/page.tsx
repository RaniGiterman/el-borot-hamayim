"use client";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/bits";
import { actions, getState } from "@/lib/store";
import { supabase, supabaseConfigured, syncActivities, useUser } from "@/lib/supabase";

export default function AccountPage() {
  const user = useUser();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!supabaseConfigured)
    return (
      <div className="max-w-xl mx-auto px-5 lg:px-8 pb-16">
        <PageHeader title="חשבון" />
        <p className="text-mute leading-relaxed">
          החיבור לחשבון עדיין לא הוגדר בשרת הזה, ולכן האפליקציה פועלת במצב מקומי: כל הנתונים נשמרים במכשיר. אפשר לגבות ולשחזר אותם מעמוד הפרופיל.
        </p>
        <Link href="/profile" className="btn btn-quiet mt-6">
          חזרה לפרופיל
        </Link>
      </div>
    );

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setMsg("כתובת הדוא״ל אינה תקינה");
    setBusy(true);
    const { error } = await supabase()!.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/profile/account` } });
    setBusy(false);
    setMsg(error ? "שליחת הקישור נכשלה. נסו שוב." : "שלחנו קישור התחברות לדוא״ל.");
  }

  async function sync() {
    setBusy(true);
    setMsg(null);
    try {
      const merged = await syncActivities(getState().activities);
      actions.replaceActivities(merged);
      setMsg(`הסנכרון הושלם · ${merged.length} רשומות`);
    } catch {
      setMsg("הסנכרון נכשל. נסו שוב מאוחר יותר.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-5 lg:px-8 pb-16">
      <PageHeader title="חשבון" />
      {user ? (
        <div className="grid gap-4">
          <p className="text-ink">
            מחובר/ת כ-<span dir="ltr">{user.email}</span>
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button className="btn btn-primary" onClick={sync} disabled={busy}>
              {busy ? "מסנכרן…" : "סנכרון היומן"}
            </button>
            <button className="btn btn-quiet" onClick={() => supabase()!.auth.signOut()}>
              התנתקות
            </button>
          </div>
          <p className="text-xs text-faint">תמונות נשמרות במכשיר בלבד ואינן עולות לשרת.</p>
        </div>
      ) : (
        <form onSubmit={sendLink} className="grid gap-4">
          <p className="text-mute">החשבון אינו חובה. הוא שומר גיבוי של היומן ומאפשר להמשיך ממכשיר אחר.</p>
          <div>
            <label className="label" htmlFor="email">
              דוא״ל
            </label>
            <input id="email" type="email" dir="ltr" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <button className="btn btn-primary" disabled={busy}>
            שליחת קישור התחברות
          </button>
        </form>
      )}
      {msg && (
        <p className="mt-4 text-sm text-mute" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
