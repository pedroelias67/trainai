import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { pausePlan, planResume, resumePlan } from "@/lib/plan-pause";

const schema = z.object({
  planId: z.string().min(1),
  action: z.enum(["pause", "preview-resume", "resume"]),
  reason: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });

  const athlete = await prisma.athlete.findUnique({ where: { userId }, select: { id: true } });
  if (!athlete) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  // The plan must be this athlete's. Checked here rather than trusted from the
  // body: the id travels through the browser.
  const plan = await prisma.trainingPlan.findFirst({
    where: { id: body.data.planId, athleteId: athlete.id },
    select: { id: true },
  });
  if (!plan) return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });

  try {
    switch (body.data.action) {
      case "pause":
        return NextResponse.json(await pausePlan(plan.id, body.data.reason));
      case "preview-resume":
        return NextResponse.json(await planResume(plan.id));
      case "resume":
        return NextResponse.json(await resumePlan(plan.id));
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro inesperado" },
      { status: 400 }
    );
  }
}
