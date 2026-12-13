// Suspending a plan, and picking it up again.
//
// An athlete gets injured, or travels, and the plan carries on without them:
// the Monday job advances the week, the Sunday job writes an analysis of a week
// in which nothing was run, and the watch keeps receiving sessions nobody will
// do. The only exit was to archive the plan, which says "I abandoned this" —
// the wrong thing to record about someone who is recovering and coming back.
//
// PlanStatus has carried PAUSED since the schema was first written and nothing
// ever read it. This is what reads it.

import { prisma } from "@/lib/prisma";
import { removePlanFromWatch } from "@/lib/watch-sync";
import { utcMidnight } from "@/lib/plan-calendar";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Weeks of training that must still fit before the race, for resuming to be
 * honest rather than a countdown to a start line the athlete cannot reach.
 */
export const MINIMO_SEMANAS_UTEIS = 2;

export type PauseResult = { status: "paused"; removedFromWatch: number };

export async function pausePlan(planId: string, reason?: string | null): Promise<PauseResult> {
  const plan = await prisma.trainingPlan.findUniqueOrThrow({
    where: { id: planId },
    select: { id: true, athleteId: true, status: true },
  });
  if (plan.status !== "ACTIVE") throw new Error("Só um plano activo pode ser suspenso.");

  // Off the watch first. A pause that leaves next week's sessions sitting in
  // the calendar has paused nothing the athlete can see.
  const removidas = await removePlanFromWatch(plan.athleteId, plan.id);

  await prisma.trainingPlan.update({
    where: { id: planId },
    data: { status: "PAUSED", pausedAt: new Date(), pausedReason: reason?.trim() || null },
  });

  return { status: "paused", removedFromWatch: removidas };
}

/** The Monday on or after a date, which is where a resumed week starts. */
export function proximaSegunda(from: Date): Date {
  const d = utcMidnight(from);
  const dow = d.getUTCDay(); // 0=domingo
  const faltam = dow === 1 ? 0 : (8 - dow) % 7;
  return new Date(d.getTime() + faltam * DAY_MS);
}

export type ResumePlan = {
  /** Weeks not yet run when the plan was paused. */
  remaining: number;
  daysPaused: number;
  resumesOn: Date;
  /** Where the race falls once the remaining weeks are laid out from resumesOn. */
  newEndDate: Date;
  raceDate: Date;
  /** Weeks that actually fit before the race. Fewer than `remaining` means a squeeze. */
  weeksBeforeRace: number;
  /** Resuming would run past the race, or leave too little to be worth it. */
  blocked: boolean;
  reason: string | null;
};

/**
 * What resuming would do, without doing it.
 *
 * The caller needs this before offering the button: two months of recovery
 * usually means the remaining weeks no longer fit before the race, and
 * shifting them anyway would quietly produce a plan that ends after the start
 * line it was written for.
 */
export async function planResume(planId: string): Promise<ResumePlan> {
  const plan = await prisma.trainingPlan.findUniqueOrThrow({
    where: { id: planId },
    include: { event: { select: { date: true } } },
  });
  if (plan.status !== "PAUSED") throw new Error("Esse plano não está suspenso.");

  const hoje = utcMidnight(new Date());
  const resumesOn = proximaSegunda(hoje);
  const remaining = Math.max(plan.totalWeeks - plan.currentWeek + 1, 0);
  const daysPaused = plan.pausedAt
    ? Math.round((hoje.getTime() - utcMidnight(plan.pausedAt).getTime()) / DAY_MS)
    : 0;

  const raceDate = utcMidnight(plan.event.date);
  const newEndDate = new Date(resumesOn.getTime() + remaining * 7 * DAY_MS - DAY_MS);
  const weeksBeforeRace = Math.max(
    Math.floor((raceDate.getTime() - resumesOn.getTime()) / (7 * DAY_MS)),
    0
  );

  const reason =
    raceDate < hoje
      ? "A prova deste plano já passou. Em vez de retomar, cria a próxima prova e gera um plano novo."
      : weeksBeforeRace < MINIMO_SEMANAS_UTEIS
        ? `Faltam menos de ${MINIMO_SEMANAS_UTEIS} semanas até à prova. Não há bloco para retomar.`
        : weeksBeforeRace < remaining
          ? `Sobravam ${remaining} semanas e só cabem ${weeksBeforeRace} até à prova. Retomar corta as primeiras; gerar de novo escreve um bloco para o tempo que resta, e depois de ${daysPaused} dias parado é provavelmente o mais honesto.`
          : null;

  return {
    remaining, daysPaused, resumesOn, newEndDate, raceDate, weeksBeforeRace,
    blocked: raceDate < hoje || weeksBeforeRace < MINIMO_SEMANAS_UTEIS,
    reason,
  };
}

export type ResumeResult = { status: "resumed"; shiftedWeeks: number; resumesOn: Date; endDate: Date };

/**
 * Picks the plan up from the coming Monday.
 *
 * Every week still to run is moved forward by the same number of days, so the
 * shape of the block survives — the recovery week stays where it was relative
 * to the load weeks around it. Weeks already run keep their dates, because
 * they happened on those dates.
 */
export async function resumePlan(planId: string): Promise<ResumeResult> {
  const previsao = await planResume(planId);
  if (previsao.blocked) throw new Error(previsao.reason ?? "Não é possível retomar este plano.");

  const plan = await prisma.trainingPlan.findUniqueOrThrow({
    where: { id: planId },
    include: { weeks: { where: { weekNumber: { gte: 0 } }, orderBy: { weekNumber: "asc" } } },
  });

  const porCorrer = plan.weeks.filter(w => w.weekNumber >= plan.currentWeek);
  if (porCorrer.length === 0) throw new Error("Não há semanas por correr neste plano.");

  const deslocamento = previsao.resumesOn.getTime() - utcMidnight(porCorrer[0].startDate).getTime();
  const mover = (d: Date) => new Date(d.getTime() + deslocamento);

  await prisma.$transaction(async tx => {
    for (const w of porCorrer) {
      await tx.trainingWeek.update({
        where: { id: w.id },
        data: { startDate: mover(w.startDate), endDate: mover(w.endDate) },
      });
      const sessoes = await tx.trainingSession.findMany({
        where: { weekId: w.id }, select: { id: true, date: true },
      });
      for (const s of sessoes) {
        await tx.trainingSession.update({ where: { id: s.id }, data: { date: mover(s.date) } });
      }
    }
    await tx.trainingPlan.update({
      where: { id: planId },
      data: {
        status: "ACTIVE",
        pausedAt: null,
        pausedReason: null,
        endDate: mover(plan.endDate),
      },
    });
  }, { timeout: 60_000 });

  return {
    status: "resumed",
    shiftedWeeks: porCorrer.length,
    resumesOn: previsao.resumesOn,
    endDate: mover(plan.endDate),
  };
}
