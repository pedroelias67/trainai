type Split = { km: number; pace: string; hr: number };

/**
 * Os parciais por quilómetro.
 *
 * Partilhado entre a página da atividade e a da sessão, pela mesma razão que
 * o mapa: é informação sobre a corrida e não sobre o sítio onde se clicou.
 */
export function ActivitySplits({ splits }: { splits: Split[] | null }) {
  if (!splits || splits.length === 0) return null;

  return (
    <div className="card">
      <h2 className="font-semibold text-[var(--text-primary)] mb-4">Splits por Km</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[var(--text-faint)] uppercase tracking-wide border-b border-[var(--border)]">
              <th className="pb-3">Km</th>
              <th className="pb-3">Pace</th>
              <th className="pb-3">FC Média</th>
            </tr>
          </thead>
          <tbody>
            {splits.map(split => (
              <tr key={split.km} className="border-b border-[var(--border)] hover:bg-[var(--bg-subtle)] transition-colors">
                <td className="py-2.5 font-medium text-[var(--text-primary)]">{split.km}</td>
                <td className="py-2.5 text-[var(--text-secondary)]">{split.pace}</td>
                <td className="py-2.5 text-[var(--text-secondary)]">{split.hr ? `${split.hr} bpm` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
