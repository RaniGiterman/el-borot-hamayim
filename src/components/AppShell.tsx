"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAppState, useHydrated } from "@/lib/store";
import { Wordmark } from "./brand";
import Onboarding from "./Onboarding";

const NAV = [
  { href: "/", label: "המפה", match: (p: string) => p === "/" },
  { href: "/trails", label: "השבילים", match: (p: string) => p.startsWith("/trails") },
  { href: "/journal", label: "היומן שלי", match: (p: string) => p.startsWith("/journal") || p.startsWith("/record") },
  { href: "/profile", label: "הפרופיל שלי", match: (p: string) => p.startsWith("/profile") },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/";
  const hydrated = useHydrated();
  const { onboarded } = useAppState();
  const bare = path.startsWith("/share");

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  if (bare) return <>{children}</>;
  if (!hydrated) return <div className="min-h-dvh bg-paper" />;
  if (!onboarded) return <Onboarding />;

  return (
    <div className="min-h-dvh">
      {/* Desktop top bar */}
      <header className="hidden lg:flex fixed top-0 inset-x-0 z-40 h-16 items-center justify-between px-8 bg-paper/92 backdrop-blur-sm border-b hairline">
        <Link href="/" aria-label="אל בורות המים — למפה">
          <Wordmark />
        </Link>
        <nav aria-label="ניווט ראשי" className="flex items-center gap-1">
          {NAV.map((n) => {
            const active = n.match(path);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`relative px-4 py-2 text-[15px] font-bold transition-colors ${active ? "text-slate" : "text-mute hover:text-slate"}`}
              >
                {n.label}
                <span
                  className={`absolute inset-x-4 -bottom-[13px] h-[2px] bg-sienna transition-transform duration-300 origin-center ${active ? "scale-x-100" : "scale-x-0"}`}
                />
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="lg:pt-16 pb-[calc(var(--nav-h)+var(--safe-bottom))] lg:pb-0">{children}</main>

      {/* Mobile tab bar — words, not icons */}
      <nav
        aria-label="ניווט ראשי"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-paper/95 backdrop-blur-sm border-t hairline"
        style={{ paddingBottom: "var(--safe-bottom)" }}
      >
        <ul className="grid grid-cols-4 h-[var(--nav-h)]">
          {NAV.map((n) => {
            const active = n.match(path);
            return (
              <li key={n.href} className="flex">
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex-1 flex flex-col items-center justify-center gap-1.5 text-[13px] font-bold transition-colors ${active ? "text-slate" : "text-faint"}`}
                >
                  <span className={`h-[3px] rounded-full bg-sienna transition-all duration-300 ${active ? "w-5 opacity-100" : "w-0 opacity-0"}`} />
                  {n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
