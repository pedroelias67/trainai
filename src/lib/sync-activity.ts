import { prisma } from "@/lib/prisma";
import { Prisma, Sport, Terrain } from "@prisma/client";
import {
  getStravaActivity,
  getStravaActivityStreams,
  getStravaActivityZones,
  mapStravaSportToSport,
  stravaTerrain,
  formatPaceFromSpeed,
  decodePolyline,
} from "@/lib/strava";
import { histogramaDeStreams } from "@/lib/activity-zones";

export async function syncStravaActivity(
  stravaActivityId: string,
  athleteId: string,
  accessToken: string
) {
  const detailed = await getStravaActivity(Number(stravaActivityId), accessToken);
  const streams = await getStravaActivityStreams(Number(stravaActivityId), accessToken);
  const zonesData = await getStravaActivityZones(Number(stravaActivityId), accessToken);

  // GPS track
  let gpsTrack: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
  if (detailed.map?.summary_polyline) {
    gpsTrack = decodePolyline(detailed.map.summary_polyline) as unknown as Prisma.InputJsonValue;
  } else if (streams.latlng?.data) {
    gpsTrack = (streams.latlng.data as unknown as [number, number][]).map((point, i) => ({
      lat: point[0], lng: point[1],
      ele: streams.altitude?.data?.[i],
      hr: streams.heartrate?.data?.[i],
    })) as unknown as Prisma.InputJsonValue;
  }

  // Splits
  const splits: Prisma.InputJsonValue | typeof Prisma.JsonNull = detailed.splits_metric
    ? (detailed.splits_metric.map((s) => ({
        km: s.split,
        pace: formatPaceFromSpeed(s.average_speed),
        hr: s.average_heartrate ? Math.round(s.average_heartrate) : null,
        // Null, not absent, when Strava sends nothing: a reader can then tell
        // "flat" from "we never knew".
        elevation: s.elevation_difference != null ? Math.round(s.elevation_difference) : null,
      })) as unknown as Prisma.InputJsonValue)
    : Prisma.JsonNull;

  // HR zones from Strava zones endpoint (time in seconds per zone).
  //
  // Kept, but no longer what the screens read: these buckets are drawn against
  // the maximum the athlete configured in Strava, and the plan is written in
  // the zones this app computes. They stay as the fallback for activities with
  // no heart-rate stream, and are shown as Strava's own — see activity-zones.
  let hrZones: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
  const bucketSource = zonesData && ((zonesData as any).distribution_buckets ?? (zonesData as any).heart_rate?.distribution_buckets);
  if (bucketSource) {
    hrZones = {
      z1: bucketSource[0]?.time ?? 0,
      z2: bucketSource[1]?.time ?? 0,
      z3: bucketSource[2]?.time ?? 0,
      z4: bucketSource[3]?.time ?? 0,
      z5: bucketSource[4]?.time ?? 0,
    };
  }

  // The per-second heart rate, kept as seconds-per-beat. The stream was already
  // being fetched for the GPS track; this is what lets every screen count time
  // in zone against the athlete's own zones instead of Strava's.
  const histograma = histogramaDeStreams(
    streams.heartrate?.data as Array<number | null> | undefined,
    streams.time?.data as Array<number | null> | undefined
  );
  const hrHistogram: Prisma.InputJsonValue | typeof Prisma.JsonNull =
    histograma ? (histograma as unknown as Prisma.InputJsonValue) : Prisma.JsonNull;

  // Average cadence from streams if not in activity summary
  const avgCadence = (detailed as any).average_cadence
    ?? (streams.cadence?.data?.length
      ? streams.cadence.data.reduce((a: number, b: number) => a + b, 0) / streams.cadence.data.length
      : null);

  const sport = mapStravaSportToSport(detailed.sport_type ?? detailed.type) as Sport;
  const terrain = stravaTerrain(detailed.sport_type ?? detailed.type) as Terrain;

  const activity = await prisma.activity.upsert({
    where: { garminActivityId: stravaActivityId },
    create: {
      athleteId,
      garminActivityId: stravaActivityId,
      sport,
      terrain,
      date: new Date(detailed.start_date),
      name: detailed.name,
      distance: detailed.distance,
      duration: detailed.moving_time,
      elevationGain: detailed.total_elevation_gain,
      avgHR: detailed.average_heartrate ? Math.round(detailed.average_heartrate) : null,
      maxHR: detailed.max_heartrate ? Math.round(detailed.max_heartrate) : null,
      avgPace: formatPaceFromSpeed(detailed.average_speed),
      avgPower: detailed.average_watts ?? null,
      avgCadence: avgCadence ? Math.round(avgCadence) : null,
      calories: detailed.calories ?? null,
      trainingLoad: detailed.suffer_score ?? null,
      perceivedExertion: (detailed as any).perceived_exertion ?? null,
      hrZones,
      hrHistogram,
      gpsTrack,
      splits,
      rawData: detailed as unknown as Prisma.InputJsonValue,
    },
    update: {
      name: detailed.name,
      terrain,
      distance: detailed.distance,
      duration: detailed.moving_time,
      elevationGain: detailed.total_elevation_gain,
      avgHR: detailed.average_heartrate ? Math.round(detailed.average_heartrate) : null,
      maxHR: detailed.max_heartrate ? Math.round(detailed.max_heartrate) : null,
      avgPace: formatPaceFromSpeed(detailed.average_speed),
      avgCadence: avgCadence ? Math.round(avgCadence) : null,
      calories: detailed.calories ?? null,
      perceivedExertion: (detailed as any).perceived_exertion ?? null,
      hrZones,
      // Só quando há mesmo um histograma para escrever. A sincronização manual
      // reimporta os últimos 28 dias a cada carregada, e o endpoint dos streams
      // devolve {} em qualquer resposta que não seja 200 — um limite de pedidos
      // da Strava apagaria o histograma das atividades todas e mandava os ecrãs
      // de volta para os baldes da Strava.
      ...(histograma ? { hrHistogram } : {}),
      gpsTrack,
      splits,
    },
  });

  // Match to training session
  const activityDate = new Date(detailed.start_date);
  const dayStart = new Date(activityDate); dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(activityDate); dayEnd.setHours(23, 59, 59, 999);

  const matchingSession = await prisma.trainingSession.findFirst({
    where: {
      week: { plan: { athleteId, status: "ACTIVE" } },
      date: { gte: dayStart, lte: dayEnd },
      sport,
      completed: false,
    },
  });

  if (matchingSession) {
    await prisma.trainingSession.update({
      where: { id: matchingSession.id },
      data: { completed: true, activityId: activity.id },
    });
  }

  // The session is handed back rather than analysed here. Writing the coach's
  // note costs a model call, and this function also runs in the manual sync,
  // which re-imports the last 28 days on every press: the caller is the only
  // one that knows whether this is one arriving run or a backfill.
  return { activity, sessionId: matchingSession?.id ?? null };
}
