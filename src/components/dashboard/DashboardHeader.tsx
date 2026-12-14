"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { LogoFull } from "@/components/ui/Logo";
import { PRINCIPAIS, SECUNDARIOS, PERFIL, estaActivo } from "@/lib/nav";

/**
 * The one header, for every page under /dashboard.
 *
 * `back` is for the pages you arrive at from somewhere — a session, an
 * activity, a past plan. They had no navigation at all: the only way out was
 * the browser's own button, which does not exist in a PWA opened from the home
 * screen.
 */
export function DashboardHeader({
  admin = false,
  firstName,
  back,
}: {
  admin?: boolean;
  firstName?: string | null;
  back?: { href: string; label: string };
}) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  // A menu that stays open after you click away is a menu you have to fight.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  useEffect(() => setAberto(false), [pathname]);

  const item = (href: string, label: string) => {
    const activo = estaActivo(href, pathname);
    return (
      <Link
        key={href}
        href={href}
        aria-current={activo ? "page" : undefined}
        className={`px-3.5 py-2 rounded-lg text-sm transition-all ${
          activo
            ? "text-[var(--text-primary)] bg-[var(--border-hover)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        {label}
      </Link>
    );
  };

  const emMais = [...SECUNDARIOS, PERFIL].some(d => estaActivo(d.href, pathname));

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-xl bg-[var(--bg-base)]/80 px-6 py-3">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <LogoFull size={30} href="/dashboard" />
          {back && (
            <Link
              href={back.href}
              className="md:hidden text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] truncate"
            >
              ← {back.label}
            </Link>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-1">
          {PRINCIPAIS.map(d => item(d.href, d.label))}

          <div className="relative" ref={caixa}>
            <button
              onClick={() => setAberto(v => !v)}
              aria-expanded={aberto}
              aria-haspopup="menu"
              className={`px-3.5 py-2 rounded-lg text-sm transition-all flex items-center gap-1 ${
                emMais
                  ? "text-[var(--text-primary)] bg-[var(--border-hover)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              Mais
              <svg viewBox="0 0 24 24" className={`w-3.5 h-3.5 transition-transform ${aberto ? "rotate-180" : ""}`}
                   fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {aberto && (
              <div role="menu"
                   className="absolute right-0 mt-2 w-64 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] shadow-xl p-1.5 z-50">
                {SECUNDARIOS.map(d => (
                  <Link key={d.href} href={d.href} role="menuitem"
                        className={`block px-3 py-2 rounded-lg transition-colors ${
                          estaActivo(d.href, pathname)
                            ? "bg-[var(--border-hover)]"
                            : "hover:bg-[var(--bg-hover)]"
                        }`}>
                    <span className="block text-sm text-[var(--text-primary)]">{d.label}</span>
                    {d.nota && <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">{d.nota}</span>}
                  </Link>
                ))}
                <div className="h-px bg-[var(--border)] my-1.5" />
                <Link href={PERFIL.href} role="menuitem"
                      className="block px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] transition-colors">
                  <span className="block text-sm text-[var(--text-primary)]">{PERFIL.label}</span>
                  <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">{PERFIL.nota}</span>
                </Link>
                {admin && (
                  <Link href="/admin/users" role="menuitem"
                        className="block px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] transition-colors text-sm text-[var(--text-muted)]">
                    Admin
                  </Link>
                )}
              </div>
            )}
          </div>
        </nav>

        <div className="hidden md:flex items-center text-sm text-[var(--text-muted)] shrink-0">
          {firstName && (
            <Link href={PERFIL.href} className="hover:text-[var(--text-secondary)] transition-colors">
              Olá, <span className="text-[var(--text-primary)] font-medium">{firstName}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
