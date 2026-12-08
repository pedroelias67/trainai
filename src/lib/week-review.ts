// Putting the week back together before anyone is asked to judge it.
//
// The app matches each activity to the session it belongs to as it arrives,
// and records the pairing — `completed`, and the activity's id on the session.
// The weekly analysis then threw all of that away and handed the model two
// separate lists: planned sessions with no dates, and activities with dates,
// to be matched by guesswork.
//
// It guessed wrong. An athlete who ran his 5x600m intervals on the Wednesday
// was told the intervals had not been done, and that his "easy run" that day
// had been run a minute per kilometre too fast. Both lists were right and the
// conclusion drawn from them was not, because the one fact that reconciled
// them — these are the same run — was never passed on.
//
// So the week is reconciled here, once, and all three callers send the same
// thing: each session with its day, what was asked, and what was actually run
// in its place.

const DIAS = [
  "domingo", "segunda-feira", "terça-feira", "quarta-feira",
  "quinta-feira", "sexta-feira", "sábado",
];

export type PlannedRow = {
  id: string;
  date: Date;
  sessionType: string;
  name: string;
  sport: string;
  plannedDistance: number | null;
  plannedDuration: number | null;
  /**
   * The pace of the MAIN BLOCK, not of the session. A tempo session stored as
   * 6 km at 5:00/km is really a 3 km block at 5:00/km between a warm-up and a
   * cool-down, and the one field cannot say so — which is why the structure
   * below travels with it.
   */
  plannedPace: string | null;
  warmup: string | null;
  mainSet: string | null;
  cooldown: string | null;
  completed: boolean;
  activityId: string | null;
};

/** One kilometre of a run, as `sync-activity` stores it. */
export type Split = { km: number; pace: string | null; hr: number | null };

export type ActivityRow = {
  id: string;
  date: Date;
  name: string | null;
  sport: string;
  distance: number | null;
  duration: number | null;
  avgHR: number | null;
  avgPace: string | null;
  trainingLoad: number | null;
  /** Json on the row; whatever is not the shape we store is ignored. */
  splits?: unknown;
};

export type DoneWork = {
  distanceKm?: number;
  durationMin?: number;
  avgPace?: string;
  avgHR?: number;
  trainingLoad?: number;
  /** Kilometre by kilometre, so a block can be seen inside an average. */
  splits?: Split[];
};

/** Keeps only the splits that have the shape we store, in kilometre order. */
function lerSplits(raw: unknown): Split[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const limpos = raw
    .filter((s): s is Split =>
      !!s && typeof s === "object" && typeof (s as Split).km === "number")
    .sort((a, b) => a.km - b.km);
  return limpos.length > 0 ? limpos : undefined;
}

export type ReviewedSession = {
  /** "quarta-feira, 2026-11-18" — the day, because a plan is a calendar. */
  day: string;
  sessionType: string;
  name: string;
  sport: string;
  planned: { distanceKm?: number; durationMin?: number; pace?: string };
  /** The phases asked for, when the session has them. */
  structure: { warmup?: string; mainSet?: string; cooldown?: string } | null;
  /** What was run in its place, or null when the session was not done. */
  done: DoneWork | null;
};

export type ExtraActivity = DoneWork & { day: string; sport: string; name: string };

export type WeekReview = {
  sessions: ReviewedSession[];
  /** Training that matched no planned session. Not a failure — just unplanned. */
  extra: ExtraActivity[];
};

/**
 * A date written as the model should read it: "sábado, 2026-12-12".
 *
 * The weekday is not decoration. Handed the race date as a bare "2026-12-12",
 * the analysis wrote "sábado ou domingo — assumindo domingo dado o nome" and
 * then laid the whole race week out around the wrong day, contradicting the
 * calendar the athlete had in front of him. A date with no weekday invites a
 * guess, and the guess reaches the athlete's inbox.
 */
export const dayWithWeekday = (d: Date) => `${DIAS[d.getUTCDay()]}, ${d.toISOString().slice(0, 10)}`;

function trabalho(a: ActivityRow): DoneWork {
  return {
    ...(a.distance != null ? { distanceKm: Math.round((a.distance / 1000) * 10) / 10 } : {}),
    ...(a.duration != null ? { durationMin: Math.round(a.duration / 60) } : {}),
    ...(a.avgPace ? { avgPace: a.avgPace } : {}),
    ...(a.avgHR != null ? { avgHR: a.avgHR } : {}),
    ...(a.trainingLoad != null ? { trainingLoad: a.trainingLoad } : {}),
    ...(lerSplits(a.splits) ? { splits: lerSplits(a.splits) } : {}),
  };
}

/** The week as it actually went, session by session, with the pairing kept. */
export function reviewWeek(sessions: PlannedRow[], activities: ActivityRow[]): WeekReview {
  const porId = new Map(activities.map(a => [a.id, a]));
  const usadas = new Set<string>();

  const revistas = [...sessions]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map(s => {
      const feita = s.activityId ? porId.get(s.activityId) : undefined;
      if (feita) usadas.add(feita.id);
      return {
        day: dayWithWeekday(s.date),
        sessionType: s.sessionType,
        name: s.name,
        sport: s.sport,
        planned: {
          ...(s.plannedDistance != null ? { distanceKm: s.plannedDistance } : {}),
          ...(s.plannedDuration != null ? { durationMin: s.plannedDuration } : {}),
          ...(s.plannedPace ? { pace: s.plannedPace } : {}),
        },
        structure: s.warmup || s.mainSet || s.cooldown
          ? {
              ...(s.warmup ? { warmup: s.warmup } : {}),
              ...(s.mainSet ? { mainSet: s.mainSet } : {}),
              ...(s.cooldown ? { cooldown: s.cooldown } : {}),
            }
          : null,
        // Completed without a linked activity still counts as done: the athlete
        // ticked it off, and calling it undone would contradict them.
        done: feita ? trabalho(feita) : s.completed ? {} : null,
      };
    });

  const extra = activities
    .filter(a => !usadas.has(a.id))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map(a => ({ day: dayWithWeekday(a.date), sport: a.sport, name: a.name ?? a.sport, ...trabalho(a) }));

  return { sessions: revistas, extra };
}

/** The reconciled week, written for the model. */
export function formatWeekReview(review: WeekReview): string {
  const feitas = review.sessions.filter(s => s.done !== null).length;

  const linhas = review.sessions.map(s => {
    const pedido = [
      s.planned.distanceKm != null ? `${s.planned.distanceKm} km` : null,
      s.planned.durationMin != null ? `${s.planned.durationMin} min` : null,
      s.planned.pace ?? null,
    ].filter(Boolean).join(", ");

    if (s.done === null) return `- ${s.day} — ${s.sessionType} "${s.name}": pedido ${pedido}. NÃO FEITO.`;

    const feito = [
      s.done.distanceKm != null ? `${s.done.distanceKm} km` : null,
      s.done.durationMin != null ? `${s.done.durationMin} min` : null,
      s.done.avgPace ? `média ${s.done.avgPace}` : null,
      s.done.avgHR != null ? `FC ${s.done.avgHR}` : null,
    ].filter(Boolean).join(", ");

    const linhas = [`- ${s.day} — ${s.sessionType} "${s.name}": pedido ${pedido}. FEITO${feito ? `: ${feito}` : ""}.`];

    // The structure says what the target pace was actually for. Without it a
    // "3 km block at 5:00/km" looks like "6 km at 5:00/km", and a run whose
    // block was nailed gets written up as a miss.
    if (s.structure) {
      if (s.structure.warmup) linhas.push(`    aquecimento pedido: ${s.structure.warmup}`);
      if (s.structure.mainSet) linhas.push(`    BLOCO PRINCIPAL pedido: ${s.structure.mainSet}`);
      if (s.structure.cooldown) linhas.push(`    arrefecimento pedido: ${s.structure.cooldown}`);
    }

    // And the splits are how the block can be found inside the average.
    if (s.done.splits) {
      const km = s.done.splits
        .map(sp => `km${sp.km} ${sp.pace ?? "?"}${sp.hr != null ? ` FC${sp.hr}` : ""}`)
        .join(" · ");
      linhas.push(`    ritmo km a km: ${km}`);
    }

    return linhas.join("\n");
  });

  const extras = review.extra.map(
    e => `- ${e.day} — ${e.name}: ${[
      e.distanceKm != null ? `${e.distanceKm} km` : null,
      e.avgPace ?? null,
      e.avgHR != null ? `FC ${e.avgHR}` : null,
    ].filter(Boolean).join(", ")}`
  );

  return [
    `A SEMANA, SESSÃO A SESSÃO (${feitas} de ${review.sessions.length} realizadas):`,
    ...linhas,
    "",
    "O emparelhamento entre o que foi pedido e o que foi corrido já está feito pela app, a partir",
    "do dia e da modalidade. Toma-o como certo: uma sessão marcada FEITO foi realizada, seja qual",
    "for o nome que o relógio deu à corrida. Não voltes a emparelhar pelas datas nem concluas que",
    "uma sessão não foi feita por o nome não coincidir.",
    "",
    "O ritmo-alvo de uma sessão é o ritmo do BLOCO PRINCIPAL, não do treino todo. Um treino com",
    "aquecimento e arrefecimento tem sempre uma média mais lenta do que o seu bloco, e comparar",
    "essa média com o alvo dá sempre incumprimento, mesmo quando o bloco foi cumprido. Quando a",
    "sessão tem BLOCO PRINCIPAL, avalia o cumprimento pelos quilómetros do bloco na lista de",
    "ritmos km a km — e nunca pela média. O mesmo vale ao contrário: um bloco corrido muito acima",
    "do alvo é excesso de intensidade, ainda que a média do treino pareça certa.",
    extras.length > 0
      ? `\nTREINO FORA DO PLANO (não é incumprimento, é treino a mais):\n${extras.join("\n")}`
      : "",
  ].filter(Boolean).join("\n");
}
