import EnrichedMap from "./EnrichedMap";

type Ponto = { lat: number; lng: number; ele?: number; hr?: number; pace?: number };

/**
 * O percurso de uma atividade, com o título por cima.
 *
 * Partilhado entre a página da atividade e a da sessão: estavam as duas a
 * falar da mesma corrida e só uma é que mostrava o mapa, o que obrigava a um
 * segundo clique para o ver.
 */
export function ActivityRoute({
  gpsTrack, elevationGain, avisaSemGps = false,
}: {
  gpsTrack: Ponto[] | null;
  elevationGain?: number | null;
  /**
   * Dizer "sem dados GPS" faz sentido em quem foi ver a atividade à espera do
   * mapa. Numa sessão de força ou de natação é ruído, por isso ali cala-se.
   */
  avisaSemGps?: boolean;
}) {
  if (!gpsTrack || gpsTrack.length === 0) {
    if (!avisaSemGps) return null;
    return (
      <div className="text-center py-10 rounded-2xl border border-dashed border-[var(--border-hover)]">
        <p className="text-[var(--text-faint)] text-sm">Sem dados GPS para esta atividade</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)]">
      <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--bg-card)]">
        <h2 className="font-semibold text-[var(--text-primary)] text-sm">Percurso</h2>
      </div>
      <EnrichedMap gpsTrack={gpsTrack} elevationGain={elevationGain} />
    </div>
  );
}
