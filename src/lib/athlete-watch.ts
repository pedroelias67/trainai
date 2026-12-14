import { prisma } from "@/lib/prisma";
import { watchNotice, stravaNotice, type WatchNotice } from "@/lib/connection-status";

/**
 * What to tell this athlete about their workouts reaching their watch.
 *
 * Reads only what is already recorded — the same columns the admin page reads,
 * written when a week is sent — so showing this on a page costs one small query
 * and never an external call.
 */
export async function loadWatchNotice(athleteId: string): Promise<WatchNotice | null> {
  const athlete = await prisma.athlete.findUnique({
    where: { id: athleteId },
    select: {
      stravaConnected: true,
      stravaSyncError: true,
      stravaSyncErrorAt: true,
      intervalsIcuApiKey: true,
      intervalsIcuLastPushAt: true,
      intervalsIcuPushError: true,
      intervalsIcuHasRunThreshold: true,
      intervalsIcuWeekOnCalendar: true,
      intervalsIcuSendsToWatch: true,
      intervalsIcuWatchBrand: true,
      trainingPlans: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      // The newest activity, for the gap that says the training stopped
      // arriving. One indexed row, not a count.
      activities: { orderBy: { date: "desc" }, select: { date: true }, take: 1 },
    },
  });
  if (!athlete) return null;

  const factos = {
    stravaConnected: athlete.stravaConnected,
    stravaSyncError: athlete.stravaSyncError,
    stravaSyncErrorAt: athlete.stravaSyncErrorAt,
    lastActivityAt: athlete.activities[0]?.date ?? null,
    intervalsConnected: !!athlete.intervalsIcuApiKey,
    intervalsIcuLastPushAt: athlete.intervalsIcuLastPushAt,
    intervalsIcuPushError: athlete.intervalsIcuPushError,
    intervalsIcuHasRunThreshold: athlete.intervalsIcuHasRunThreshold,
    intervalsIcuWeekOnCalendar: athlete.intervalsIcuWeekOnCalendar,
    intervalsIcuSendsToWatch: athlete.intervalsIcuSendsToWatch,
    intervalsIcuWatchBrand: athlete.intervalsIcuWatchBrand,
    hasActivePlan: athlete.trainingPlans.length > 0,
  };

  // Training coming in before workouts going out: if Strava is broken there is
  // nothing for the plan to judge, and fixing the watch first fixes nothing.
  return stravaNotice(factos) ?? watchNotice(factos);
}
