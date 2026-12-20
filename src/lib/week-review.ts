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

import { describeClimb, describeSteepestKm, hasConcentratedClimb, paceIsMeaningful } from "./terrain";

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
  /** "TRAIL" when the plan asked for off-road. Decides whether pace is a fair measure. */
  terrain?: string | null;
  /** Metres of climbing asked of this session, where that is the target that means something. */
  plannedElevation?: number | null;
  /**
   * What the athlete wrote about this session.
   *
   * The app has had this field since the training journal, and the analysis
   * never saw it: the athlete recorded that they had eaten too much at lunch
   * and the coach read only a slow first five kilometres. Numbers say what
   * happened; this is the only place that says why.
   */
  athleteNote?: string | null;
  completed: boolean;
  activityId: string | null;
};

/** One kilometre of a run, as `sync-activity` stores it. */
export type Split = {
  km: number;
  pace: string | null;
  hr: number | null;
  /** Metres gained in this kilometre; null when Strava sent nothing. */
  elevation?: number | null;
};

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
  /** Metres. */
  elevationGain?: number | null;
  /** What the watch called it. The least trustworthy of the three signals — see lib/terrain.ts. */
  terrain?: string | null;
  /** Json on the row; whatever is not the shape we store is ignored. */
  splits?: unknown;
};

export type DoneWork = {
  distanceKm?: number;
  durationMin?: number;
  avgPace?: string;
  avgHR?: number;
  trainingLoad?: number;
  /** "D+ 1240 m (41 m/km)", when there was any climbing worth the words. */
  climb?: string;
  /** "o km 4 subiu 62 m", when one kilometre carries a climb an average hides. */
  steepestKm?: string;
  /**
   * False when the ground makes the clock the wrong instrument. Absent when
   * there is no activity to judge — a session the athlete simply ticked off.
   */
  paceMeaningful?: boolean;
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
  planned: { distanceKm?: number; durationMin?: number; pace?: string; elevationM?: number };
  /** The ground the plan asked for. */
  terrain: "ROAD" | "TRAIL";
  /** The athlete's own account of the session, when they wrote one. */
  note?: string | null;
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

function trabalho(a: ActivityRow, plannedTerrain?: string | null): DoneWork {
  const subida = describeClimb(a);
  const splits = lerSplits(a.splits);
  // A climb inside one kilometre, which the average over the whole run cannot
  // show. Only stated when it is steep enough to break the pace.
  const rampa = hasConcentratedClimb(splits) ? describeSteepestKm(splits) : null;
  return {
    ...(a.distance != null ? { distanceKm: Math.round((a.distance / 1000) * 10) / 10 } : {}),
    ...(a.duration != null ? { durationMin: Math.round(a.duration / 60) } : {}),
    ...(a.avgPace ? { avgPace: a.avgPace } : {}),
    ...(a.avgHR != null ? { avgHR: a.avgHR } : {}),
    ...(a.trainingLoad != null ? { trainingLoad: a.trainingLoad } : {}),
    ...(subida ? { climb: subida } : {}),
    ...(rampa ? { steepestKm: rampa } : {}),
    // Read from the ground and from the plan, not from the label the watch
    // sent: an athlete on a trail plan who starts their usual road profile
    // would otherwise have a mountain judged against a target set on the flat.
    paceMeaningful: paceIsMeaningful(a, plannedTerrain),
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
          ...(s.plannedElevation != null ? { elevationM: s.plannedElevation } : {}),
        },
        terrain: (s.terrain === "TRAIL" ? "TRAIL" : "ROAD") as "ROAD" | "TRAIL",
        ...(s.athleteNote?.trim() ? { note: s.athleteNote.trim() } : {}),
        structure: s.warmup || s.mainSet || s.cooldown
          ? {
              ...(s.warmup ? { warmup: s.warmup } : {}),
              ...(s.mainSet ? { mainSet: s.mainSet } : {}),
              ...(s.cooldown ? { cooldown: s.cooldown } : {}),
            }
          : null,
        // Completed without a linked activity still counts as done: the athlete
        // ticked it off, and calling it undone would contradict them.
        done: feita ? trabalho(feita, s.terrain) : s.completed ? {} : null,
      };
    });

  const extra = activities
    .filter(a => !usadas.has(a.id))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map(a => ({ day: dayWithWeekday(a.date), sport: a.sport, name: a.name ?? a.sport, ...trabalho(a) }));

  return { sessions: revistas, extra };
}

/**
 * One reconciled session, written for the model.
 *
 * Shared by the weekly analysis and by the note written on a single session as
 * it arrives from Strava. Two readings of the same facts must not disagree, and
 * they would the moment one of them grew its own formatter: the rules below —
 * the main block, the climb, the athlete's own words — were each added here
 * after the analysis got a session wrong without them.
 */
export function formatReviewedSession(s: ReviewedSession): string {
  const pedido = [
    s.planned.distanceKm != null ? `${s.planned.distanceKm} km` : null,
    s.planned.durationMin != null ? `${s.planned.durationMin} min` : null,
    s.planned.pace ?? null,
    s.planned.elevationM != null ? `${s.planned.elevationM} m D+` : null,
  ].filter(Boolean).join(", ");

  if (s.done === null) return `- ${s.day} — ${s.sessionType} "${s.name}": pedido ${pedido}. NÃO FEITO.`;

  const feito = [
    s.done.distanceKm != null ? `${s.done.distanceKm} km` : null,
    s.done.durationMin != null ? `${s.done.durationMin} min` : null,
    s.done.avgPace ? `média ${s.done.avgPace}` : null,
    s.done.climb ?? null,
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

  // Said on the session rather than only in the rules at the bottom: the
  // model is reading one line at a time, and this is the line where the
  // temptation to compare a climb against a flat target arises.
  if (s.done.paceMeaningful === false) {
    linhas.push(
      "    TERRENO: a subir. O ritmo desta sessão NÃO mede o esforço e não serve para avaliar" +
      " cumprimento — usa a FC, o RPE e o desnível."
    );
  }

  // Said next to the pace it explains. A race has no main block, so the rule
  // about judging by the block does not reach it, and without this the only
  // thing left to compare is an average against a flat target.
  if (s.done.steepestKm) {
    linhas.push(
      `    SUBIDA CONCENTRADA: ${s.done.steepestKm}. O ritmo desse quilómetro e dos seguintes` +
      " não se compara com o alvo nem com os restantes — a rampa explica-o."
    );
  }

  // Before the splits, because it explains them. A note is first-hand and
  // the numbers are not: a heavy stomach and a cautious start look identical
  // in a pace column, and only one of them is a training problem.
  if (s.note) linhas.push(`    O ATLETA ESCREVEU: "${s.note}"`);

  // And the splits are how the block can be found inside the average.
  if (s.done.splits) {
    const km = s.done.splits
      .map(sp => `km${sp.km} ${sp.pace ?? "?"}${sp.hr != null ? ` FC${sp.hr}` : ""}${
        sp.elevation != null && sp.elevation !== 0 ? ` ${sp.elevation > 0 ? "+" : ""}${sp.elevation}m` : ""}`)
      .join(" · ");
    linhas.push(`    ritmo km a km: ${km}`);
  }

  return linhas.join("\n");
}

/**
 * Why the average is the wrong number to judge a structured session by.
 *
 * Travels with the session rather than living only in the weekly prompt: the
 * per-session note reads one session and would otherwise compare a whole run's
 * average against a target meant for its main block.
 */
export const REGRA_BLOCO_PRINCIPAL = [
  "O ritmo-alvo de uma sessão é o ritmo do BLOCO PRINCIPAL, não do treino todo. Um treino com",
  "aquecimento e arrefecimento tem sempre uma média mais lenta do que o seu bloco, e comparar",
  "essa média com o alvo dá sempre incumprimento, mesmo quando o bloco foi cumprido. Quando a",
  "sessão tem BLOCO PRINCIPAL, avalia o cumprimento pelos quilómetros do bloco na lista de",
  "ritmos km a km — e nunca pela média. O mesmo vale ao contrário: um bloco corrido muito acima",
  "do alvo é excesso de intensidade, ainda que a média do treino pareça certa.",
];

/** First-hand account beats inference from the numbers. */
export const REGRA_NOTA_DO_ATLETA = [
  "O QUE O ATLETA ESCREVEU. Onde aparece O ATLETA ESCREVEU, essa é a explicação em",
  "primeira mão do que se passou na sessão, e tem precedência sobre o que inferirias dos",
  "números. Um estômago pesado, uma noite mal dormida, uma partida travada pela multidão",
  "ou uma dor são coisas que o ritmo não distingue de falta de forma — e tratar uma pela",
  "outra leva a mudar o treino quando não era o treino que estava errado. Usa a nota para",
  "explicar o desvio e diz ao atleta o que fazer com essa causa; não a trates como desculpa",
  "nem a ignores.",
];

/** On a slope the clock stops measuring effort. */
export const REGRA_TERRENO = [
  "TRAIL E TERRENO. Em piso inclinado o ritmo deixa de medir o esforço: o mesmo atleta que",
  "faz 4:50/km no plano faz 9:00/km a subir 15% e está a trabalhar MAIS, não menos. Nas",
  "sessões marcadas TERRENO acima, não compares ritmos com alvos nem entre sessões, não",
  "escrevas que o atleta esteve lento, e avalia pela frequência cardíaca, pelo RPE, pelo",
  "desnível acumulado e pelo tempo em pé. O D+ semanal é a carga que progride num plano de",
  "trail, como os quilómetros são na estrada.",
];

/** The reconciled week, written for the model. */
export function formatWeekReview(review: WeekReview): string {
  const feitas = review.sessions.filter(s => s.done !== null).length;

  const linhas = review.sessions.map(formatReviewedSession);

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
    ...REGRA_BLOCO_PRINCIPAL,
    ...(review.sessions.some(s => s.note) ? ["", ...REGRA_NOTA_DO_ATLETA] : []),
    ...(review.sessions.some(s => s.done?.paceMeaningful === false) || review.sessions.some(s => s.terrain === "TRAIL")
      ? ["", ...REGRA_TERRENO]
      : []),
    extras.length > 0
      ? `\nTREINO FORA DO PLANO (não é incumprimento, é treino a mais):\n${extras.join("\n")}`
      : "",
  ].filter(Boolean).join("\n");
}
