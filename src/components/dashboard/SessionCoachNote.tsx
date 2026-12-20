/**
 * What the coach said about this one session, once it has been run.
 *
 * Sits directly under the numbers it is about. The comparison between what was
 * asked and what was run was already on this page — three figures with the plan
 * in small print beneath them — and said nothing out loud; this is the sentence
 * that reads them.
 *
 * Called "Análise do treino" and not "Nota do treinador", which this page
 * already uses, further down, for the tip written before the run. Two different
 * things under one name on one screen is how an athlete stops trusting either.
 */
export function SessionCoachNote({
  note,
  writtenAt,
}: {
  note: string | null;
  /** When it was written, so a note about an old run does not read as fresh. */
  writtenAt: Date | null;
}) {
  if (!note?.trim()) return null;

  const quando = writtenAt
    ? new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
        .format(writtenAt)
    : null;

  return (
    <div className="card border-[var(--accent)]/25 bg-[var(--accent)]/5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-semibold text-[var(--text-primary)]">Análise do treino</h2>
        {quando && <span className="text-[var(--text-faint)] text-xs">{quando}</span>}
      </div>
      {/* Paragraphs, because the model writes prose and a single block of text
          four sentences long is harder to read than it needs to be. */}
      <div className="space-y-3">
        {note.trim().split(/\n{2,}/).map((p, i) => (
          <p key={i} className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
            {p.trim()}
          </p>
        ))}
      </div>
    </div>
  );
}
