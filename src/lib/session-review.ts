// The coach's note on one session, written as the run lands.
//
// The comparison between plan and done already existed, session by session, in
// week-review.ts — and was only ever read once a week. A long run asked for at
// 6:45/km and run at 6:07 was looked at eleven hours later, bundled with four
// other sessions; the Monday session waited six days. The numbers were on the
// screen the whole time and nobody read them aloud.
//
// So this does the same reconciliation for a single session and asks for a
// short note, written to the athlete, when the activity arrives from Strava.
// It reuses formatReviewedSession and the three rules the weekly analysis
// learned the hard way, rather than growing a second opinion of the same facts.

import { prisma } from "@/lib/prisma";
import { claude, CLAUDE_MODEL } from "@/lib/claude";
import { calculateHRZones } from "@/lib/training-zones";
import {
  formatReviewedSession,
  reviewWeek,
  REGRA_BLOCO_PRINCIPAL,
  REGRA_NOTA_DO_ATLETA,
  REGRA_TERRENO,
  type ActivityRow,
  type PlannedRow,
  type ReviewedSession,
} from "@/lib/week-review";

/**
 * The athlete's own zones, written out for the model.
 *
 * Deliberately NOT the hrZones stored on the activity. Those buckets come from
 * Strava and are drawn against whatever maximum the athlete set up there, while
 * the plan is written against the zones this app computes by Karvonen from
 * maxHR and restingHR. The two disagree: a run averaging 143 bpm is filed by
 * Strava as 70% in Z4 and is, by this app's own zones, Z3 throughout. Judging a
 * session asked for in one set of zones against the numbers of another is how
 * an athlete gets told off for a run he did not run.
 */
export function zonesForPrompt(maxHR: number | null, restingHR: number | null): string | null {
  if (!maxHR) return null;
  const zonas = calculateHRZones(maxHR, restingHR ?? undefined);
  return zonas.map(z => `${z.name}: ${z.low}–${z.high} bpm`).join(" · ");
}

export function sessionAnalysisPrompt(params: {
  athleteName: string;
  fitnessLevel: string;
  weekNumber: number;
  totalWeeks: number;
  eventName: string;
  session: ReviewedSession;
  zones: string | null;
  avgHR: number | null;
  maxHR: number | null;
}): string {
  const { session: s } = params;
  const regras = [
    ...REGRA_BLOCO_PRINCIPAL,
    ...(s.note ? ["", ...REGRA_NOTA_DO_ATLETA] : []),
    ...(s.done?.paceMeaningful === false || s.terrain === "TRAIL" ? ["", ...REGRA_TERRENO] : []),
  ];

  return [
    "És o treinador deste atleta. Ele acabou de fazer este treino e tu estás a escrever-lhe",
    "uma nota curta sobre ESTE treino, agora, enquanto ainda interessa.",
    "",
    `ATLETA: ${params.athleteName} (nível: ${params.fitnessLevel})`,
    `PLANO: semana ${params.weekNumber} de ${params.totalWeeks}, a preparar ${params.eventName}`,
    "",
    "O TREINO:",
    formatReviewedSession(s),
    "",
    ...(params.zones
      ? [
          "AS ZONAS DE FC DESTE ATLETA (as do plano, calculadas por Karvonen a partir da máxima e",
          "da FC de repouso dele):",
          `  ${params.zones}`,
          params.avgHR != null || params.maxHR != null
            ? `  Nesta sessão: ${[
                params.avgHR != null ? `média ${params.avgHR} bpm` : null,
                params.maxHR != null ? `máxima ${params.maxHR} bpm` : null,
              ].filter(Boolean).join(", ")}`
            : "",
          "Usa ESTAS zonas. São as do plano. Não uses outra definição de zonas nem inventes limites.",
          "",
        ].filter(Boolean)
      : []),
    ...regras,
    "",
    "ESCREVE A NOTA:",
    "- Fala com ele por tu, em português de Portugal.",
    "- Dois a quatro períodos. É uma nota, não um relatório — o relatório é ao domingo.",
    "- Diz o que a sessão pedia, o que ele fez, e se bateu certo. Sê concreto com os números.",
    "- Se houve desvio que importe, diz porque é que importa e o que fazer no próximo treino.",
    "- Se ele cumpriu, diz isso com clareza e sem floreados. Não inventes um problema para ter",
    "  o que dizer, e não encha a nota de elogios.",
    "- Nada de títulos, listas ou markdown. Texto corrido.",
    "- Começa pela conclusão, não por repetir o nome da sessão.",
    "",
    "Responde APENAS com a nota.",
  ].join("\n");
}

/** What a run needs before it is worth a note. */
type Resultado = { written: boolean; reason?: string };

/**
 * Writes the coach's note for one session, if it has not been written.
 *
 * Idempotent on purpose: the manual sync re-imports the last 28 days every time
 * the button is pressed, and without this each press would pay for the same
 * twenty notes again.
 */
export async function analyseSession(sessionId: string): Promise<Resultado> {
  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    include: {
      activity: true,
      week: { include: { plan: { include: { event: true, athlete: { include: { user: true } } } } } },
    },
  });

  if (!session) return { written: false, reason: "sessão não existe" };
  if (session.coachAnalysis) return { written: false, reason: "já analisada" };
  if (!session.activity) return { written: false, reason: "sem atividade ligada" };

  const atividade = session.activity;
  const atleta = session.week.plan.athlete;

  const planned: PlannedRow = {
    id: session.id,
    date: session.date,
    sessionType: session.sessionType,
    name: session.name,
    sport: session.sport,
    plannedDistance: session.plannedDistance,
    plannedDuration: session.plannedDuration,
    plannedPace: session.plannedPace,
    warmup: session.warmup,
    mainSet: session.mainSet,
    cooldown: session.cooldown,
    terrain: session.terrain,
    plannedElevation: session.plannedElevation,
    athleteNote: session.athleteNote,
    completed: session.completed,
    activityId: session.activityId,
  };

  const done: ActivityRow = {
    id: atividade.id,
    date: atividade.date,
    name: atividade.name,
    sport: atividade.sport,
    distance: atividade.distance,
    duration: atividade.duration,
    avgHR: atividade.avgHR,
    avgPace: atividade.avgPace,
    trainingLoad: atividade.trainingLoad,
    elevationGain: atividade.elevationGain,
    terrain: atividade.terrain,
    splits: atividade.splits,
  };

  const review = reviewWeek([planned], [done]);
  const revista = review.sessions[0];
  if (!revista?.done) return { written: false, reason: "nada feito para comparar" };

  const prompt = sessionAnalysisPrompt({
    athleteName: atleta.user.name ?? "Atleta",
    fitnessLevel: atleta.fitnessLevel,
    weekNumber: session.week.weekNumber,
    totalWeeks: session.week.plan.totalWeeks,
    eventName: session.week.plan.event.name,
    session: revista,
    zones: zonesForPrompt(atleta.maxHR, atleta.restingHR),
    avgHR: atividade.avgHR,
    maxHR: atividade.maxHR,
  });

  const message = await claude.messages.create({
    model: CLAUDE_MODEL,
    // A note, not a report. Four sentences of Portuguese fit well inside this,
    // and the cap is what keeps it a note when the model feels expansive.
    max_tokens: 600,
    messages: [{ role: "user", content: prompt }],
  });

  const content = message.content[0];
  if (content.type !== "text") return { written: false, reason: "resposta inesperada" };
  const nota = content.text.trim();
  if (!nota) return { written: false, reason: "resposta vazia" };

  await prisma.trainingSession.update({
    where: { id: session.id },
    data: { coachAnalysis: nota, analysedAt: new Date() },
  });

  return { written: true };
}
