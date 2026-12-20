"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAppState, useHydrated } from "@/lib/store";
import { LogoMark } from "./brand";
import AchievementToast from "./AchievementToast";
import Onboarding from "./Onboarding";
import Splash from "./Splash";

const NAV = [
  { href: "/", label: "המפה", match: (p: string) => p === "/" },
  { href: "/trails", label: "השבילים", match: (p: string) => p.startsWith("/trails") },
  { href: "/journal", label: "היומן", match: (p: string) => p.startsWith("/journal") },
  { href: "/profile", label: "הדרכון", match: (p: string) => p.startsWith("/profile") },
];

const SPLASH_KEY = "ebh:splash-seen";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/";
  const hydrated = useHydrated();
  const { onboarded } = useAppState();
  const bare = path.startsWith("/share");
  const [splash, setSplash] = useState<boolean | null>(null);

  useEffect(() => {
    // Plays every time the app is opened (once per session), not on in-app navigation.
    try {
      setSplash(!sessionStorage.getItem(SPLASH_KEY));
    } catch {
      setSplash(true);
    }
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const endSplash = useCallback(() => {
    try {
      sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      /* ignore */
    }
    setSplash(false);
  }, []);

  if (bare) return <>{children}</>;
  if (!hydrated || splash === null) return <div className="min-h-dvh bg-slate" />;

  return (
    <>
      {!onboarded ? (
        <Onboarding />
      ) : (
        <div className="min-h-dvh">
          {/* Desktop: floating glass bar */}
          <header className="hidden lg:flex fixed top-4 inset-x-0 z-40 justify-center pointer-events-none">
            <div className="glass pointer-events-auto flex items-center gap-2 rounded-full ps-3 pe-2 py-2">
              <Link href="/" aria-label="אל בורות המים" className="flex items-center gap-2 pe-3">
                <LogoMark size={30} />
                <span className="font-display text-lg text-slate">
                  אל בורות <span className="text-red">המים</span>
                </span>
              </Link>
              <NavPills path={path} />
            </div>
          </header>

          <main className="pb-[calc(var(--nav-h)+var(--safe-bottom)+1rem)] lg:pb-0">{children}</main>

          {/* Mobile: floating glass tab bar, words not icons */}
          <nav aria-label="ניווט ראשי" className="lg:hidden fixed inset-x-0 z-40 flex justify-center pointer-events-none" style={{ bottom: "calc(var(--safe-bottom) + 10px)" }}>
            <div className="glass pointer-events-auto rounded-full p-1.5">
              <NavPills path={path} />
            </div>
          </nav>
          <AchievementToast />
        </div>
      )}
      {splash && <Splash onDone={endSplash} />}
    </>
  );
}

function NavPills({ path }: { path: string }) {
  return (
    <ul className="flex items-center">
      {NAV.map((n) => {
        const active = n.match(path);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`block rounded-full px-4 py-2.5 text-[14px] font-bold transition-all duration-300 ${active ? "bg-white text-red shadow-[0_2px_10px_rgba(31,42,46,.12)]" : "text-slate/70 hover:text-slate"}`}
            >
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
