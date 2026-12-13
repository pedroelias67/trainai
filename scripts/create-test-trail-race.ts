// One-off: put a trail race on an athlete's calendar so the new fields can be
// seen on screen.
//
// Writes the Event row directly, on purpose. The POST /api/athletes/events
// route also settles the active plan around a new race and re-sends the week to
// the watch — correct for a real race, wrong for one created just to be looked
// at, and especially wrong the day before a race.
//
// Run with: npx tsx scripts/create-test-trail-race.ts <email>

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const [email] = process.argv.slice(2);
  if (!email) throw new Error("Falta o email do atleta");

  const athlete = await prisma.athlete.findFirst({
    where: { user: { email } },
    select: { id: true, user: { select: { name: true, email: true } } },
  });
  if (!athlete) throw new Error(`Atleta não encontrado para ${email}`);

  const prova = await prisma.event.create({
    data: {
      athleteId: athlete.id,
      name: "[TESTE] Trail da Serra da Lousã",
      sport: "RUNNING",
      distance: "TRAIL",
      terrain: "TRAIL",
      distanceKm: 32,
      elevationGainM: 1800,
      // Bem depois da São Silvestre, para não entrar em nada do plano a correr:
      // otherRacesInPlan só olha para provas anteriores ao evento-alvo.
      date: new Date("2027-05-15T09:00:00Z"),
      goalType: "FINISH",
      priority: "C",
    },
  });

  console.log("Criada:", JSON.stringify({
    id: prova.id,
    nome: prova.name,
    terreno: prova.terrain,
    km: prova.distanceKm,
    dMais: prova.elevationGainM,
    data: prova.date.toISOString().slice(0, 10),
    prioridade: prova.priority,
    atleta: athlete.user.name,
  }, null, 2));

  const planos = await prisma.trainingPlan.count({ where: { eventId: prova.id } });
  console.log("Planos ligados a esta prova:", planos, "(0 = apagável com um clique)");
}

main()
  .catch(e => { console.error(e.message ?? e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
