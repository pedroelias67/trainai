export const dynamic = "force-dynamic";

import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { StravaAuthError } from "@/lib/strava";
import { idFromJsonText } from "@/lib/strava-ids";
import { syncStravaActivity } from "@/lib/sync-activity";
import { analyseSession } from "@/lib/session-review";
import { recalculatePersonalRecords } from "@/lib/personal-records";
import * as Sentry from "@sentry/nextjs";
import {
  checkStravaConnection,
  getValidStravaToken,
  handleStravaDeauthorization,
  isDeauthorization,
  recordStravaSync,
} from "@/lib/strava-connection";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const verifyToken = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN ?? "trainai_webhook";

  if (mode === "subscribe" && token === verifyToken) {
    return NextResponse.json({ "hub.challenge": challenge });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  // Read as text and take the ids out of it by hand. The webhook payload has
  // no id_str, and from June 2027 these are 64-bit: JSON.parse would round
  // them before anything here could stringify them, and the activity would be
  // filed under an id that does not exist.
  const corpo = await req.text().catch(() => "");
  if (!corpo) return NextResponse.json({ ok: true });

  const event = (() => {
    try {
      return JSON.parse(corpo);
    } catch {
      return null;
    }
  })();
  if (!event) return NextResponse.json({ ok: true });

  // Only the owner is needed to find the athlete; the object matters to an
  // activity event and not to a deauthorisation, so it is required where it is
  // used rather than here.
  const ownerId = idFromJsonText(corpo, "owner_id");
  if (!ownerId) return NextResponse.json({ ok: true });
  const objectId = idFromJsonText(corpo, "object_id");

  // Strava wants a 200 within two seconds and retries up to three times without
  // one. Importing an activity — three Strava calls, then records — takes longer,
  // so the work runs after the response instead of before it.
  after(() => handleEvent(event, objectId, ownerId));
  return NextResponse.json({ ok: true });
}

async function handleEvent(
  event: {
    object_type?: string;
    aspect_type?: string;
    updates?: Record<string, unknown>;
  },
  // Taken from the raw body rather than from `event`, which is why they are
  // passed in instead of read off it.
  objectId: string | null,
  ownerId: string
) {
  const stravaAthleteId = ownerId;
  const athlete = await prisma.athlete.findFirst({ where: { stravaAthleteId } });
  if (!athlete) return;

  if (isDeauthorization(event)) {
    // Strava does not sign these events, so anyone could post one. Before
    // dropping a link, make sure Strava really no longer honours it.
    const check = await checkStravaConnection(athlete.id);
    if (!check.ok) await handleStravaDeauthorization(stravaAthleteId);
    return;
  }

  if (event.object_type !== "activity" || event.aspect_type !== "create") return;

  let sessionId: string | null = null;
  try {
    const accessToken = await getValidStravaToken(athlete);
    if (!objectId) return;
    ({ sessionId } = await syncStravaActivity(objectId, athlete.id, accessToken));
    await recordStravaSync(athlete.id, null);
  } catch (err) {
    await recordStravaSync(athlete.id, err).catch(() => {});
    if (!(err instanceof StravaAuthError)) {
      Sentry.captureException(err, { tags: { stage: "webhook-sync" } });
    }
    return;
  }

  // This is how nearly every activity arrives, and records were only ever
  // recalculated by the manual sync — so a half marathon synced on its own
  // never reached the records page.
  try {
    await recalculatePersonalRecords(athlete.id);
  } catch (err) {
    // The activity is already saved; a records failure must not undo that.
    Sentry.captureException(err, { tags: { stage: "webhook-records" } });
  }

  // The point of doing this here, and not on Sunday with the rest of the week:
  // the athlete reads it while the run is still the thing he is thinking about.
  // Last on purpose — a model call is the slowest and most failure-prone step,
  // and the activity and the records must already be saved before it is tried.
  if (sessionId) {
    try {
      await analyseSession(sessionId);
    } catch (err) {
      // No note is a note missing, not an activity lost. The weekly analysis
      // still reads this session on Sunday either way.
      Sentry.captureException(err, { tags: { stage: "webhook-session-note" } });
    }
  }
}
