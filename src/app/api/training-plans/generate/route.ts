export const dynamic = "force-dynamic";
// Generating a plan takes the model ~3-4 minutes. 300s is the Hobby ceiling;
// the 60s written here previously was well under it and cut generation short.
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentOrNextWeekId, removePlanFromWatch, sendWeekToWatch } from "@/lib/watch-sync";
import { generatePlanSkeleton, detailSessions } from "@/lib/claude";
import * as Sentry from "@sentry/nextjs";
import { capLongRun } from "@/lib/race-distances";
import { capFirstWeek } from "@/lib/week-volume";
import { linkTrainedSessions } from "@/lib/link-activities";
import { summariseRecentTraining } from "@/lib/recent-training";
import { estimateThresholdPace } from "@/lib/threshold-pace";
import { otherRacesInPlan, placeRaces, placeTargetRace } from "@/lib/secondary-races";
import { weekVolume } from "@/lib/week-volume";
import {
  planStartFrom, sessionDateFor, startsNextWeek, todayDayOfWeek, utcMidnight,
  weekEndFor, weekStartFor,
} from "@/lib/plan-calendar";
import { HORIZON_WEEKS } from "@/lib/plan-horizon";
import { getSessionUserId } from "@/lib/session";

export async function POST(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

    const body = await req.json();
    const { eventId } = body;

    const athlete = await prisma.athlete.findUnique({
      where: { userId },
      include: { user: true },
    });
    if (!athlete) return NextResponse.json({ error: "Atleta não encontrado" }, { status: 404 });

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.athleteId !== athlete.id) {
      return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
    }

    const today = new Date();
    // Counted in days and rounded up: differenceInWeeks truncates, so an event
    // thirteen days away came out as one week and lost half the preparation.
    const diasAteEvento = Math.ceil((event.date.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));

    if (diasAteEvento < 3) {
      return NextResponse.json(
        { error: "O evento é demasiado próximo para preparar um plano. São precisos pelo menos 3 dias." },
        { status: 400 }
      );
    }

    const weeksUntilEvent = Math.max(1, Math.ceil(diasAteEvento / 7));

    const user = athlete.user;
    const age = athlete.dateOfBirth
      ? new Date().getFullYear() - athlete.dateOfBirth.getFullYear()
      : 30;

    const athleteContext = {
      name: user.name ?? "Atleta",
      age,
      gender: athlete.gender ?? "MALE",
      fitnessLevel: athlete.fitnessLevel,
      weeklyHours: athlete.weeklyHours ?? 8,
      maxHR: athlete.maxHR ?? undefined,
      // Vai junto com a máxima, sempre: sem ela as zonas que o plano escreve
      // saem de uma percentagem simples da máxima e ficam quase uma zona abaixo
      // das que o atleta vê na página das Zonas.
      restingHR: athlete.restingHR ?? undefined,
      ltPace: athlete.ltPace ?? undefined,
    };
    const eventContext = {
      name: event.name,
      sport: event.sport,
      distance: event.distance,
      date: event.date.toISOString().split("T")[0],
      goalType: event.goalType,
      goalTime: event.goalTime ?? undefined,
    };

    // A plan generated mid-block should continue from the volume the athlete has
    // built, not restart at whatever their declared level implies.
    const recentActivities = await prisma.activity.findMany({
      where: { athleteId: athlete.id, date: { gte: new Date(Date.now() - 28 * 24 * 60 * 60 * 1000) } },
      select: { date: true, distance: true, sport: true },
    });
    const recentTraining = summariseRecentTraining(recentActivities);

    // The paces of the whole plan hang off this. Without it the model invented
    // them, and invented them slow: an athlete racing 10 km at 4:55 was given
    // easy runs at 7:00. Measured, derived from his races, or — for somebody
    // with nothing on record yet — estimated from level and age, and said to be
    // an estimate.
    const marcas = await prisma.personalRecord.findMany({
      where: { athleteId: athlete.id },
      select: { distance: true, timeSeconds: true, date: true },
    });
    const limiar = estimateThresholdPace({
      declared: athlete.ltPace,
      records: marcas,
      fitnessLevel: athlete.fitnessLevel,
      age,
      gender: athlete.gender,
    });

    // The races along the way — a 10K next month, a club half in six weeks. The
    // model is told about them, and placeRaces below holds it to what it was told.
    const outrasProvas = await otherRacesInPlan(athlete.id, event.id, utcMidnight(today), event.date);

    // Structure first — seconds rather than minutes — so the athlete gets a
    // browsable plan straight away. The prose follows, one week at a time.
    const planJson = await generatePlanSkeleton({
      athlete: {
        name: user.name ?? "Atleta",
        age,
        gender: athlete.gender ?? "MALE",
        fitnessLevel: athlete.fitnessLevel,
        weeklyHours: athlete.weeklyHours ?? 8,
        trainingDaysPerWeek: athlete.trainingDaysPerWeek ?? undefined,
        longRunDay: athlete.longRunDay ?? undefined,
        preferredDays: athlete.preferredDays.length > 0 ? athlete.preferredDays : undefined,
        restingHR: athlete.restingHR ?? undefined,
        maxHR: athlete.maxHR ?? undefined,
        ltPace: athlete.ltPace ?? undefined,
        ftp: athlete.ftp ?? undefined,
      },
      event: {
        name: event.name,
        sport: event.sport,
        distance: event.distance,
        terrain: event.terrain,
        distanceKm: event.distanceKm,
        elevationGainM: event.elevationGainM,
        date: event.date.toISOString().split("T")[0],
        goalType: event.goalType,
        goalTime: event.goalTime ?? undefined,
      },
      currentDate: today.toISOString().split("T")[0],
      weeksUntilEvent,
      recentTraining,
      secondaryRaces: outrasProvas,
      threshold: limiar,
      // Only the horizon is written now; the Monday job tops it up each week, so
      // a plan for an event months away costs the same to create as a short one.
      weeksToGenerate: Math.min(weeksUntilEvent, HORIZON_WEEKS),
    });

    const planData = JSON.parse(planJson);

    // The prompt states the long-run ceiling for this race; this is what holds
    // the model to it. A plan is written once and trained for weeks.
    for (const week of planData.weeks ?? []) {
      week.sessions = (week.sessions ?? []).map((s: any) => capLongRun(s, event));
    }

    // And the same for where the block starts. The prompt gives the model the
    // athlete's highest recent week and asks it to open near that; a block
    // written in September opened at 48 km for someone whose best week in the
    // previous month had been 40.3, then progressed correctly from a starting
    // point that was already too high. Only the first week, only downwards —
    // what follows is the model's progression and is left alone.
    const inicio = capFirstWeek(planData.weeks ?? [], recentTraining?.peakKmPerWeek);
    planData.weeks = inicio.weeks;
    if (inicio.capped) {
      Sentry.captureMessage("Plan: first week brought down to recent peak", {
        level: "info",
        tags: { stage: "generate" },
        extra: { athleteId: athlete.id, ...inicio.capped },
      });
    }

    // Enforce max sessions per week — priority: LONG > INTERVALS > TEMPO > STRENGTH > EASY > RECOVERY
    const sessionPriority: Record<string, number> = {
      LONG: 6, INTERVALS: 5, TEMPO: 4, STRENGTH: 3, BRICK: 3, SWIM: 3, EASY: 2, RECOVERY: 1, RACE: 7,
    };
    const maxDays = athlete.trainingDaysPerWeek ?? null;
    const preferredDaysSet = athlete.preferredDays.length > 0 ? new Set(athlete.preferredDays) : null;

    for (const week of planData.weeks) {
      // Move sessions that fall outside preferred days to the nearest available day
      if (preferredDaysSet && preferredDaysSet.size > 0) {
        const preferredArr = [...preferredDaysSet].sort((a, b) => a - b);
        for (const session of week.sessions) {
          if (!preferredDaysSet.has(session.dayOfWeek)) {
            // Find closest preferred day
            const closest = preferredArr.reduce((prev: number, curr: number) =>
              Math.abs(curr - session.dayOfWeek) < Math.abs(prev - session.dayOfWeek) ? curr : prev
            );
            session.dayOfWeek = closest;
          }
        }
        // Deduplicate: if two sessions land on the same day, keep the higher-priority one
        const byDay = new Map<number, any>();
        for (const session of week.sessions) {
          const existing = byDay.get(session.dayOfWeek);
          if (!existing || (sessionPriority[session.sessionType] ?? 0) > (sessionPriority[existing.sessionType] ?? 0)) {
            byDay.set(session.dayOfWeek, session);
          }
        }
        week.sessions = [...byDay.values()].sort((a: any, b: any) => a.dayOfWeek - b.dayOfWeek);
      }

      if (maxDays && week.sessions.length > maxDays) {
        week.sessions.sort((a: any, b: any) =>
          (sessionPriority[b.sessionType] ?? 0) - (sessionPriority[a.sessionType] ?? 0)
        );
        week.sessions = week.sessions.slice(0, maxDays);
        week.sessions.sort((a: any, b: any) => a.dayOfWeek - b.dayOfWeek);
      }
    }

    // Normalizar valores do enum gerados pela IA
    const sessionTypeMap: Record<string, string> = {
      LONG_RUN: "LONG", LONG_RIDE: "LONG", LONG_SWIM: "LONG",
      INTERVAL: "INTERVALS", SPEED: "INTERVALS", FARTLEK: "INTERVALS",
      THRESHOLD: "TEMPO", AEROBIC: "EASY", BASE: "EASY",
    };
    const sportMap: Record<string, string> = {
      RUN: "RUNNING", BIKE: "CYCLING", CYCLE: "CYCLING", SWIM: "SWIMMING",
    };

    // The week grid is always anchored to Monday, at UTC midnight — see
    // plan-calendar.ts for why the timezone is pinned rather than inherited.
    const planStart = planStartFrom(today);

    // Week 1 starts today, not last Monday — drop the sessions already in the past
    // and recompute the week totals so the summary matches what's left to train.
    if (!startsNextWeek(today)) {
      const todayDow = todayDayOfWeek(today);
      const firstWeek = planData.weeks.find((w: any) => w.weekNumber === 1);
      if (firstWeek) {
        firstWeek.sessions = firstWeek.sessions.filter((s: any) => s.dayOfWeek >= todayDow);
        firstWeek.totalDistanceKm = firstWeek.sessions.reduce(
          (sum: number, s: any) => sum + (s.plannedDistanceKm ?? 0), 0
        );
        firstWeek.totalDurationMin = firstWeek.sessions.reduce(
          (sum: number, s: any) => sum + (s.plannedDurationMin ?? 0), 0
        );
      }
    }

    // Each race the athlete has entered goes on its own date, and the days
    // around it give way to it.
    //
    // After the calendar shuffle and the session-count trim above, deliberately:
    // neither may move a race or drop it, so a week can end up with one session
    // more than trainingDaysPerWeek. A race is not an optional session.
    const colocadas = placeRaces(planData.weeks, outrasProvas, planStart);
    planData.weeks = colocadas.weeks;

    // And the race the block exists for. Pinned last, so nothing above can
    // move it: the model had been putting a Saturday race on the Sunday,
    // leaving a warm-up jog on race morning and a 10K the day after.
    const alvo = placeTargetRace(
      planData.weeks,
      {
        name: event.name, date: event.date, distance: event.distance, sport: event.sport,
        goalTime: event.goalType === "TIME" ? event.goalTime : null,
      },
      planStart
    );
    planData.weeks = alvo.weeks;

    // One plan is in force at a time: the dashboard and the plan page each take
    // "the" active plan, and a second one would make that an arbitrary choice.
    const superseded = await prisma.trainingPlan.findMany({
      where: { athleteId: athlete.id, status: "ACTIVE" },
      select: { id: true, endDate: true },
    });
    if (superseded.length > 0) {
      // A plan replaced halfway is archived; a plan whose last week has already
      // passed is finished, and generating the next block is not what ended it.
      // Lumping the two together was what made "arquivado" meaningless, and
      // doing it here would undo the distinction the moment the athlete starts
      // training for their next race — which is exactly when they do it.
      const agora = new Date();
      const terminados = superseded.filter(p => new Date(p.endDate) < agora).map(p => p.id);
      const interrompidos = superseded.filter(p => new Date(p.endDate) >= agora).map(p => p.id);

      if (terminados.length > 0) {
        await prisma.trainingPlan.updateMany({
          where: { id: { in: terminados } },
          data: { status: "COMPLETED" },
        });
      }
      if (interrompidos.length > 0) {
        await prisma.trainingPlan.updateMany({
          where: { id: { in: interrompidos } },
          data: { status: "ARCHIVED" },
        });
      }
      // And their workouts come off the watch, or the athlete gets two a day.
      for (const old of superseded) await removePlanFromWatch(athlete.id, old.id);
    }

    const plan = await prisma.trainingPlan.create({
      data: {
        athleteId: athlete.id,
        eventId: event.id,
        name: planData.planName,
        startDate: planStart,
        endDate: event.date,
        totalWeeks: weeksUntilEvent,
        periodization: planData.periodization,
        coachNotes: planData.coachNotes,
        aiPromptContext: planData.periodization,
        weeks: {
          create: planData.weeks.map((week: any) => {
            const weekStart = weekStartFor(planStart, week.weekNumber);
            const weekEnd = weekEndFor(weekStart);
            return {
            weekNumber: week.weekNumber,
            startDate: weekStart,
            endDate: weekEnd,
            focus: week.focus,
            coachMessage: week.coachMessage,
            // Summed, not taken from the model: see week-volume.ts.
            totalDistance: weekVolume(week.sessions).km,
            totalDuration: weekVolume(week.sessions).minutes,
            sessions: {
              create: week.sessions.map((session: any) => {
                // dayOfWeek: 1=Mon, 2=Tue, ..., 7=Sun
                const sessionDate = sessionDateFor(weekStart, session.dayOfWeek);
                return {
                  dayOfWeek: session.dayOfWeek,
                  date: sessionDate,
                  sport: sportMap[session.sport] ?? session.sport,
                  sessionType: sessionTypeMap[session.sessionType] ?? session.sessionType,
                  name: session.name,
                  shortDescription: session.shortDescription,
                  warmup: session.warmup,
                  mainSet: session.mainSet,
                  cooldown: session.cooldown,
                  coachTip: session.coachTip,
                  rpe: session.rpe,
                  keyFocus: session.keyFocus,
                  plannedDistance: session.plannedDistanceKm,
                  plannedDuration: session.plannedDurationMin,
                  plannedPace: session.plannedPace,
                  plannedElevation: session.plannedElevationM ?? null,
                  terrain: session.terrain === "TRAIL" ? "TRAIL" : "ROAD",
                  plannedZones: session.zones,
                  isPriority: session.isPriority ?? (
                    session.sessionType === "LONG" ||
                    session.sessionType === "BRICK"
                  ),
                };
              }),
            },
            };
          }),
        },
      },
      include: { weeks: { orderBy: { weekNumber: "asc" }, include: { sessions: true } } },
    });

    // Detail the first week now, so the athlete opens a finished week rather
    // than a set of bare titles. Later weeks are filled in when they are opened.
    // A failure here leaves the plan intact — the detail can be fetched again.
    let firstWeekDetailed = false;
    const firstWeek = plan.weeks[0];
    if (firstWeek && firstWeek.sessions.length > 0) {
      try {
        const details = await detailSessions({
          athlete: athleteContext,
          event: eventContext,
          weekFocus: firstWeek.focus,
          sessions: firstWeek.sessions.map(s => ({
            id: s.id, name: s.name, sport: s.sport, sessionType: s.sessionType,
            dayOfWeek: s.dayOfWeek, plannedDistance: s.plannedDistance,
            plannedDuration: s.plannedDuration, plannedPace: s.plannedPace,
          })),
        });
        const permitidos = new Set(firstWeek.sessions.map(s => s.id));
        for (const d of details) {
          if (!permitidos.has(d.id)) continue;
          await prisma.trainingSession.update({
            where: { id: d.id },
            data: {
              shortDescription: d.shortDescription ?? null,
              warmup: d.warmup ?? null,
              mainSet: d.mainSet ?? null,
              cooldown: d.cooldown ?? null,
              coachTip: d.coachTip ?? null,
              rpe: d.rpe ?? null,
              keyFocus: d.keyFocus ?? null,
              ...(d.zones ? { plannedZones: d.zones } : {}),
        ...(d.steps ? { steps: d.steps as object } : {}),
            },
          });
        }
        firstWeekDetailed = true;
      } catch (detailErr) {
        console.error("First week detailing failed:", detailErr);
      }
    }

    // Training already done this week belongs to the new plan too: without this,
    // a plan generated after a morning run asks for that run again.
    await linkTrainedSessions(athlete.id, plan.id);

    // The plan exists and its first week is written: put it on the watch now,
    // rather than waiting for the athlete to discover the button.
    const firstWeekId = await currentOrNextWeekId(plan.id);
    if (firstWeekId) await sendWeekToWatch(athlete.id, firstWeekId);

    return NextResponse.json(
      {
        ...plan,
        firstWeekDetailed,
        // So the athlete is told what the other races moved, rather than finding
        // a long run missing and wondering.
        races: colocadas.placed.map(p => ({
          name: p.race.name,
          priority: p.race.priority,
          weekNumber: p.weekNumber,
          changes: p.changes,
        })),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Generate plan error:", err);
    return NextResponse.json({ error: "Erro ao gerar plano" }, { status: 500 });
  }
}
