export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { Sport, Distance, GoalType, Priority, Terrain } from "@prisma/client";
import { getSessionUserId } from "@/lib/session";
import { applyRacesToPlan, type ApplyResult } from "@/lib/secondary-races";
import { sendWeekToWatch } from "@/lib/watch-sync";
import * as Sentry from "@sentry/nextjs";

// Nothing was validated here: an unparseable date reached Prisma as Invalid Date
// and surfaced as a generic 500, a past date was stored and counted down to a
// negative number on the dashboard, and a bad enum failed the same opaque way.
// No upper bound on how far ahead an event may be — that is deliberate.
const eventSchema = z.object({
  name: z.string().trim().min(2, "O nome do evento é demasiado curto").max(120),
  sport: z.nativeEnum(Sport, { errorMap: () => ({ message: "Modalidade inválida" }) }),
  distance: z.nativeEnum(Distance, { errorMap: () => ({ message: "Distância inválida" }) }),
  date: z
    .string()
    .refine(v => !Number.isNaN(Date.parse(v)), "Data inválida")
    .refine(v => Date.parse(v) > Date.now(), "A data do evento já passou"),
  goalType: z.nativeEnum(GoalType, { errorMap: () => ({ message: "Tipo de objetivo inválido" }) }),
  goalTime: z
    .string()
    .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, "Tempo alvo deve ser no formato H:MM:SS ou MM:SS")
    .optional()
    .or(z.literal("")),
  priority: z.nativeEnum(Priority).optional(),
  terrain: z.nativeEnum(Terrain).optional(),
  // A trail race is its distance and its climbing; the Distance enum cannot
  // say either. Bounded rather than free: 500 km and 40 000 m are typing
  // slips, and a plan built from one would be absurd before anyone noticed.
  distanceKm: z.coerce.number().positive().max(500, "Distância pouco plausível").optional(),
  elevationGainM: z.coerce.number().int().nonnegative().max(30000, "Desnível pouco plausível").optional(),
}).refine(
  e => e.terrain !== "TRAIL" || (e.distanceKm != null && e.distanceKm > 0),
  { message: "Indica a distância da prova de trail em km", path: ["distanceKm"] }
);

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  try {
    const parsed = eventSchema.safeParse(await req.json());
    if (!parsed.success) {
      // Surface the first specific message rather than a blanket "invalid data".
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados do evento inválidos" },
        { status: 400 }
      );
    }
    const body = parsed.data;

    const athlete = await prisma.athlete.findUnique({ where: { userId } });
    if (!athlete) return NextResponse.json({ error: "Atleta não encontrado" }, { status: 404 });

    const event = await prisma.event.create({
      data: {
        athleteId: athlete.id,
        name: body.name,
        sport: body.sport,
        distance: body.distance,
        terrain: body.terrain ?? "ROAD",
        distanceKm: body.distanceKm ?? null,
        elevationGainM: body.elevationGainM ?? null,
        date: new Date(body.date),
        goalType: body.goalType,
        goalTime: body.goalTime || null,
        priority: body.priority ?? "A",
      },
    });

    // A race entered now usually falls inside weeks written weeks ago. Settle
    // the plan around it here, rather than leaving the athlete to regenerate —
    // which would cost them the block they have been training.
    let plano: ApplyResult | null = null;
    try {
      const ativo = await prisma.trainingPlan.findFirst({
        where: { athleteId: athlete.id, status: "ACTIVE" },
        select: { id: true },
      });
      if (ativo) {
        plano = await applyRacesToPlan(athlete.id, ativo.id);
        // The watch is holding the week as it was before the race existed.
        for (const weekId of plano.weekIds) await sendWeekToWatch(athlete.id, weekId);
      }
    } catch (e) {
      // The race is entered either way; it reaches the plan on the next
      // regeneration or when the horizon is extended.
      Sentry.captureException(e, { tags: { stage: "event-apply-races" }, extra: { eventId: event.id } });
    }

    return NextResponse.json(
      {
        ...event,
        plan: plano && (plano.created || plano.cancelled || plano.updated)
          ? {
              created: plano.created,
              cancelled: plano.cancelled,
              updated: plano.updated,
              changes: plano.placed.flatMap(p => p.changes),
            }
          : null,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Event creation error:", err);
    return NextResponse.json({ error: "Erro ao criar evento" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const athlete = await prisma.athlete.findUnique({ where: { userId } });
  if (!athlete) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  const events = await prisma.event.findMany({
    where: { athleteId: athlete.id },
    orderBy: { date: "asc" },
  });

  return NextResponse.json(events);
}
