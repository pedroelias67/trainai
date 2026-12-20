export const dynamic = "force-dynamic";

import { NextResponse, after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { getRecentStravaActivities, StravaAuthError } from "@/lib/strava";
import { stravaId } from "@/lib/strava-ids";
import { getValidStravaToken, recordStravaSync } from "@/lib/strava-connection";
import { syncStravaActivity } from "@/lib/sync-activity";
import { analyseSession } from "@/lib/session-review";
import { recalculatePersonalRecords } from "@/lib/personal-records";
import { getSessionUserId } from "@/lib/session";

export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const athlete = await prisma.athlete.findUnique({ where: { userId } });
  if (!athlete?.stravaConnected) {
    return NextResponse.json({ error: "Strava não conectado" }, { status: 400 });
  }

  let synced = 0;
  // Sessions this sync linked for the first time. A re-press does not refill
  // this list: syncStravaActivity only matches sessions still marked undone, so
  // the twenty activities it re-imports every time return no session at all.
  const porAnalisar: string[] = [];
  try {
    const accessToken = await getValidStravaToken(athlete);
    const afterTimestamp = Math.floor(Date.now() / 1000) - 28 * 24 * 60 * 60;
    const stravaActivities = await getRecentStravaActivities(accessToken, afterTimestamp);
    for (const sa of stravaActivities) {
      // id_str quando a Strava o manda: a partir de junho de 2027 o campo
      // numérico já vem arredondado do JSON.parse.
      const id = stravaId(sa);
      if (!id) continue;
      const { sessionId } = await syncStravaActivity(id, athlete.id, accessToken);
      if (sessionId) porAnalisar.push(sessionId);
      synced++;
    }
    await recordStravaSync(athlete.id, null);
  } catch (err) {
    await recordStravaSync(athlete.id, err).catch(() => {});
    if (err instanceof StravaAuthError) {
      return NextResponse.json(
        { error: "O Strava deixou de aceitar a ligação. Liga o Strava outra vez no perfil." },
        { status: 401 }
      );
    }
    throw err;
  }

  // Records are derived from the full activity history, so they only stay
  // current if this runs whenever new activities land.
  let records: string[] = [];
  if (synced > 0) {
    try {
      records = await recalculatePersonalRecords(athlete.id);
    } catch (err) {
      // A failure here must not lose the activities that were just imported.
      console.error("Personal records recalculation failed:", err);
    }
  }

  // After the response: the athlete gets his activities back at once, and the
  // notes are written behind it. Sequential, not in parallel — a sync that
  // caught up on a week of training would otherwise fire five model calls at
  // the same instant.
  if (porAnalisar.length > 0) {
    after(async () => {
      for (const id of porAnalisar) {
        try {
          await analyseSession(id);
        } catch (err) {
          Sentry.captureException(err, { tags: { stage: "sync-session-note" } });
        }
      }
    });
  }

  return NextResponse.json({ synced, records: records.length });
}
