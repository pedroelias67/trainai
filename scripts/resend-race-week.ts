// One-off: re-send the week that holds a race, so the calendar event is
// rebuilt with the race-only steps.
//
// Run with: npx tsx scripts/resend-race-week.ts <email> <YYYY-MM-DD>

import { PrismaClient } from "@prisma/client";
import { sendWeekToWatch } from "../src/lib/watch-sync";

const prisma = new PrismaClient();

async function main() {
  const [email, dia] = process.argv.slice(2);
  if (!email || !dia) throw new Error("uso: resend-race-week.ts <email> <YYYY-MM-DD>");

  const athlete = await prisma.athlete.findFirst({
    where: { user: { email } },
    select: { id: true },
  });
  if (!athlete) throw new Error(`sem atleta para ${email}`);

  const week = await prisma.trainingWeek.findFirst({
    where: {
      plan: { athleteId: athlete.id, status: { not: "ARCHIVED" } },
      startDate: { lte: new Date(`${dia}T00:00:00Z`) },
      endDate: { gte: new Date(`${dia}T00:00:00Z`) },
    },
    select: { id: true, weekNumber: true, startDate: true, endDate: true },
  });
  if (!week) throw new Error(`sem semana que contenha ${dia}`);

  console.log(
    `semana ${week.weekNumber}: ${week.startDate.toISOString().slice(0, 10)} a ${week.endDate
      .toISOString()
      .slice(0, 10)}`
  );
  console.log(await sendWeekToWatch(athlete.id, week.id));
}

main()
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
