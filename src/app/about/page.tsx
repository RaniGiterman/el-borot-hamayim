"use client";
import { PageHeader } from "@/components/bits";
import { Backpack } from "@/components/brand";
import { useTrailData } from "@/lib/data";
import { DIFFICULTY_LABEL, DIFFICULTY_MULTIPLIER, ELEVATION_CAP, ELEVATION_POINTS_PER_100M, SCORING_VERSION } from "@/lib/rewards";

export default function AboutPage() {
  const { data } = useTrailData();
  const r = data?.report;
  return (
    <div className="max-w-3xl mx-auto px-5 lg:px-8 pb-20">
      <PageHeader eyebrow="שקיפות" title="נתונים וניקוד" />

      <section>
        <h2 className="text-2xl text-slate">מאיפה מגיעים השבילים</h2>
        <p className="mt-3 leading-relaxed">
          הגאומטריה של השבילים מיובאת מ-OpenStreetMap: כל מסלולי ההליכה הארציים והאזוריים המסומנים בישראל. המידע הרשמי — אורך, מקטעים, סימון, עונות ובטיחות — נאסף ממקורות רשמיים ומוצג עם קישור למקור. מידע שלא נמצא במקור מאומת מסומן ״לא זמין״, ואורך שחושב מהגאומטריה מסומן ״מחושב״.
        </p>
        {data?.demo && <p className="mt-3 font-bold text-sienna-ink">בהתקנה זו מוצגים נתוני הדגמה, לא מסלולים אמיתיים.</p>}
        {r && (
          <dl className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-5">
            <Item k="מסלולים עם גאומטריה" v={r.routes} />
            <Item k="מקטעים" v={r.segments} />
            <Item k="מקטעים עם גאומטריה" v={r.segmentsWithGeometry} />
            <Item k="שבילים רשמיים שאותרו ב-OSM" v={`${r.catalogMatched.length}/${r.catalogMatched.length + r.catalogUnmatched.length}`} />
          </dl>
        )}
        {r && (
          <p className="mt-4 text-sm text-mute">
            ייבוא אחרון: {new Date(r.generatedAt).toLocaleString("he-IL")} · {r.ok ? "הצליח" : `נכשל (${r.error ?? "שגיאה"})`} · {r.license}
          </p>
        )}
        {r && r.notImported.length > 0 && (
          <>
            <h3 className="mt-6 font-display text-lg text-slate">לא יובא</h3>
            <ul className="mt-2 space-y-2 text-[15px]">
              {r.notImported.map((n) => (
                <li key={n.nameHe}>
                  <span className="font-semibold">{n.nameHe}</span> — <span className="text-mute">{n.reason}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-6 text-sm text-mute leading-relaxed">
          רקע המפה: OpenFreeMap ו-OpenMapTiles, על בסיס OpenStreetMap. תבליט: OpenTopoMap (CC-BY-SA). הקווים על המפה אינם תחליף לסימון בשטח ולמפות סימון שבילים — אין לנווט לפיהם.
        </p>
      </section>

      <section className="mt-14">
        <div className="flex items-center gap-4">
          <Backpack size={52} />
          <h2 className="text-2xl text-slate">איך מחושבות מוצ׳ילות</h2>
        </div>
        <p className="mt-4 leading-relaxed">כל מקטע מעניק מוצ׳ילות פעם אחת — בהשלמה הראשונה שלו. חזרה על מקטע נשמרת ביומן בלי ניקוד נוסף. מחיקה או עריכה של טיול מחשבת הכול מחדש לפי סדר התאריכים.</p>
        <div className="mt-6 rounded-[22px] bg-sand p-6 font-display text-lg text-slate leading-loose">
          ק״מ × 10 × מקדם קושי + בונוס עלייה
        </div>
        <ul className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {(Object.keys(DIFFICULTY_MULTIPLIER) as (keyof typeof DIFFICULTY_MULTIPLIER)[]).map((d) => (
            <li key={d}>
              <div className="eyebrow">{DIFFICULTY_LABEL[d]}</div>
              <div className="num text-2xl text-slate">×{DIFFICULTY_MULTIPLIER[d].toFixed(1)}</div>
            </li>
          ))}
        </ul>
        <ul className="mt-6 space-y-2 text-[15px] leading-relaxed list-disc ps-5">
          <li>הקושי נלקח רק מהמקור הרשמי. כשלא פורסם — המקדם הוא 1.0.</li>
          <li>
            בונוס עלייה: {ELEVATION_POINTS_PER_100M} לכל 100 מ׳ עלייה מצטברת רשמית, עד {ELEVATION_CAP}. כשאין נתון מאומת — אין בונוס.
          </li>
          <li>המרחק הוא האורך הרשמי של המקטע, ואם לא פורסם — האורך שנמדד על הגאומטריה המיובאת.</li>
          <li>אין ניקוד על מהירות, קצב או תנאי מזג אוויר — כדי לא לתגמל התנהגות מסוכנת.</li>
        </ul>
        <p className="mt-4 text-xs text-faint">גרסת שיטת הניקוד: {SCORING_VERSION}</p>
      </section>
    </div>
  );
}

function Item({ k, v }: { k: string; v: number | string }) {
  return (
    <div>
      <dt className="eyebrow">{k}</dt>
      <dd className="mt-1 num text-3xl text-slate">{v}</dd>
    </div>
  );
}
