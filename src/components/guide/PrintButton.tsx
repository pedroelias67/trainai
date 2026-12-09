"use client";

/**
 * Saves the guide as a PDF through the browser's own print dialog.
 *
 * Deliberately not a file on the server. A PDF built once and left in public/
 * starts drifting from the page the day either changes, and the athlete most
 * likely to be reading it is the one who cannot afford out-of-date
 * instructions. The print stylesheet does the work; every browser, phones
 * included, offers "Guardar em PDF" from here.
 */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden inline-flex items-center gap-2 rounded-xl border border-[var(--border-hover)] bg-[var(--bg-card)] px-4 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v12" />
        <path d="m7 11 5 5 5-5" />
        <path d="M5 21h14" />
      </svg>
      Descarregar em PDF
    </button>
  );
}
