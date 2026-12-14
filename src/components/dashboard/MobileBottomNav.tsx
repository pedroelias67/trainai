"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, type ReactElement } from "react";
import { PRINCIPAIS, SECUNDARIOS, PERFIL, estaActivo } from "@/lib/nav";

const svg = (d: string) => (active: boolean) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill={active ? "currentColor" : "none"}
       stroke="currentColor" strokeWidth={active ? 0 : 1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

/** One per entry in PRINCIPAIS, so the bar cannot show a destination the app does not have. */
const ICONES: Record<string, (active: boolean) => ReactElement> = {
  "/dashboard": svg("M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"),
  "/dashboard/plan": svg("M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"),
  "/dashboard/calendar": svg("M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"),
  "/dashboard/activities": svg("M13 10V3L4 14h7v7l9-11h-7z"),
};

/**
 * Three lines, always stroked.
 *
 * The shared helper fills the path and drops the stroke to zero when active,
 * which suits the solid-bodied icons and erases this one completely: a path of
 * three straight lines encloses no area to fill.
 */
const MAIS = (active: boolean) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor"
       strokeWidth={active ? 2.6 : 1.8}>
    <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

/**
 * The bar at the bottom of a phone.
 *
 * It used to carry five fixed destinations and nothing else, which left
 * Calendário, Fitness, Chat, Sapatilhas and Zonas with no route at all on a
 * phone — in an app built to be installed as a PWA. Zonas was the worst of
 * them: the page that says what heart rate to run at, unreachable from the
 * device the athlete carries.
 *
 * Four by habit, and everything else one tap away behind "Mais". The list is
 * the same one the desktop header reads.
 */
export default function MobileBottomNav() {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);

  useEffect(() => setAberto(false), [pathname]);

  // The sheet is the page while it is open; letting the page behind it scroll
  // is how a phone menu feels broken.
  useEffect(() => {
    document.body.style.overflow = aberto ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [aberto]);

  const outros = [...SECUNDARIOS, PERFIL];
  const emMais = outros.some(d => estaActivo(d.href, pathname));

  return (
    <>
      {aberto && (
        // Above the bar itself and above the floating feedback button, both of
        // which are z-50: an open sheet whose last item is hidden behind the bar
        // is a sheet that loses Perfil. Tapping where the bar is closes it.
        <div className="md:hidden fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm" onClick={() => setAberto(false)}>
          <div
            className="absolute bottom-0 left-0 right-0 rounded-t-3xl border-t border-[var(--border)] bg-[var(--bg-card)] p-4 pb-8 animate-page-in"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-hover)] mx-auto mb-4" />
            <div className="space-y-1">
              {outros.map(d => (
                <Link key={d.href} href={d.href}
                      className={`block px-4 py-3 rounded-xl transition-colors ${
                        estaActivo(d.href, pathname) ? "bg-[var(--border-hover)]" : "active:bg-[var(--bg-hover)]"
                      }`}>
                  <span className="block text-sm font-medium text-[var(--text-primary)]">{d.label}</span>
                  {d.nota && <span className="block text-xs text-[var(--text-muted)] mt-0.5">{d.nota}</span>}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--border)] bg-[var(--bg-card)]/95 backdrop-blur-xl">
        <div className="flex items-stretch h-16 safe-area-bottom">
          {PRINCIPAIS.map(d => {
            const active = estaActivo(d.href, pathname);
            return (
              <Link key={d.href} href={d.href} aria-current={active ? "page" : undefined}
                    className={`flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                      active ? "text-[var(--accent)]" : "text-[var(--text-faint)] hover:text-[var(--text-muted)]"
                    }`}>
                {ICONES[d.href]?.(active)}
                <span className="text-[10px] font-medium leading-none">{d.label}</span>
              </Link>
            );
          })}
          <button onClick={() => setAberto(v => !v)} aria-expanded={aberto}
                  className={`flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                    aberto || emMais ? "text-[var(--accent)]" : "text-[var(--text-faint)]"
                  }`}>
            {MAIS(aberto || emMais)}
            <span className="text-[10px] font-medium leading-none">Mais</span>
          </button>
        </div>
      </nav>
    </>
  );
}
