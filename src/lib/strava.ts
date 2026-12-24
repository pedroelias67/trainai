// Strava API v3 integration

import { formatPacePerKm } from "./format";

/**
 * Where the Strava API lives. Exported so there is ONE place to change.
 *
 * Strava is moving the base URL to https://v3.api.strava.com in early 2027 —
 * no date announced yet. Do NOT move before they say it is available: they
 * first announced https://api-v3.strava.com for 4 January 2027 and then
 * withdrew both the host and the date, so anyone who migrated early migrated
 * to a host that will never exist. They promised a longer window once the real
 * date is confirmed.
 *
 * These constants were not exported, and three call sites wrote the address by
 * hand instead. A grep for the constant alone would have missed two of them,
 * and a half-done migration fails at runtime, not at build.
 */
export const STRAVA_API = "https://www.strava.com/api/v3";
export const STRAVA_AUTH = "https://www.strava.com/oauth";

/** Holds the OAuth state between sending the athlete to Strava and their return. */
export const STRAVA_STATE_COOKIE = "strava_oauth_state";

export interface StravaTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete: { id: number; id_str?: string; firstname: string; lastname: string };
}

export interface StravaActivity {
  id: number;
  /** The same id as text. From June 2027 this is the only one safe to read. */
  id_str?: string;
  name: string;
  type: string;
  sport_type: string;
  start_date: string;
  distance: number;           // metros
  moving_time: number;        // segundos
  elapsed_time: number;       // segundos
  total_elevation_gain: number;
  average_speed: number;      // m/s
  max_speed: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  average_watts?: number;
  calories?: number;
  suffer_score?: number;      // training load proxy
  map?: { summary_polyline: string };
  splits_metric?: Array<{
    distance: number;
    elapsed_time: number;
    moving_time: number;
    average_speed: number;
    average_heartrate?: number;
    /**
     * Metres gained or lost in this kilometre. Strava has always sent it and
     * we threw it away, which left the average gradient as the only thing the
     * app knew about a course — and an average cannot see a climb. A race with
     * 128 m packed into one kilometre and a gently rolling 10K both come out at
     * 13 m/km, and only one of them makes pace meaningless.
     */
    elevation_difference?: number;
    split: number;
  }>;
  laps?: Array<{
    average_speed: number;
    average_heartrate?: number;
    elapsed_time: number;
    distance: number;
  }>;
}

export interface StravaDetailedActivity extends StravaActivity {
  streams?: Record<string, any>;
}

export function getStravaAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID!,
    redirect_uri: process.env.STRAVA_CALLBACK_URL!,
    response_type: "code",
    approval_prompt: "auto",
    scope: "read,activity:read_all",
    state,
  });
  return `${STRAVA_AUTH}/authorize?${params}`;
}

export async function exchangeStravaCode(code: string): Promise<StravaTokens> {
  const res = await fetch(`${STRAVA_AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      code,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Strava token error: ${res.status}`);
  return res.json();
}

export async function refreshStravaToken(refreshToken: string): Promise<StravaTokens> {
  const res = await fetch(`${STRAVA_AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    // 400 and 401 here mean Strava no longer accepts this athlete's grant —
    // almost always because they removed the app from their Strava settings.
    if (res.status === 400 || res.status === 401) throw new StravaAuthError(res.status);
    throw new Error(`Strava refresh error: ${res.status}`);
  }
  return res.json();
}

/** Strava refused the athlete's credentials: the link has to be made again. */
export class StravaAuthError extends Error {
  constructor(public status: number) {
    super(`Strava recusou o acesso (${status})`);
    this.name = "StravaAuthError";
  }
}

export async function getStravaActivity(
  activityId: number,
  accessToken: string
): Promise<StravaActivity> {
  const res = await fetch(`${STRAVA_API}/activities/${activityId}?include_all_efforts=false`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Strava activity error: ${res.status}`);
  return res.json();
}

export async function getStravaActivityStreams(
  activityId: number,
  accessToken: string
): Promise<Record<string, { data: number[] }>> {
  const keys = "latlng,altitude,heartrate,velocity_smooth,time,cadence,watts";
  const res = await fetch(
    `${STRAVA_API}/activities/${activityId}/streams?keys=${keys}&key_by_type=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return {};
  return res.json();
}

export async function getStravaActivityZones(
  activityId: number,
  accessToken: string
): Promise<{ heart_rate?: { distribution_buckets: Array<{ min: number; max: number; time: number }> } } | null> {
  const res = await fetch(
    `${STRAVA_API}/activities/${activityId}/zones`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return null;
  const zones = await res.json();
  return Array.isArray(zones) ? zones.find((z: any) => z.type === "heartrate") ?? null : null;
}

export async function getRecentStravaActivities(
  accessToken: string,
  afterTimestamp: number
): Promise<StravaActivity[]> {
  const res = await fetch(
    `${STRAVA_API}/athlete/activities?after=${afterTimestamp}&per_page=30`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`Strava activities error: ${res.status}`);
  return res.json();
}

/**
 * Whether Strava says this was run off-road.
 *
 * Only ever a yes: an athlete who starts their usual running profile on a
 * mountain sends "Run", so the absence of TrailRun proves nothing and is
 * settled later, against the plan and the climbing. See lib/terrain.ts.
 */
export function stravaTerrain(stravaType: string): "ROAD" | "TRAIL" {
  return stravaType === "TrailRun" ? "TRAIL" : "ROAD";
}

export function mapStravaSportToSport(stravaType: string): string {
  const map: Record<string, string> = {
    // Trail running is running: the terrain is kept separately rather than
    // made into a sport of its own, because a trail plan contains road
    // sessions and they must not be mislabelled.
    Run: "RUNNING", TrailRun: "RUNNING", VirtualRun: "RUNNING",
    Ride: "CYCLING", VirtualRide: "CYCLING", MountainBikeRide: "CYCLING",
    Swim: "SWIMMING", OpenWaterSwim: "SWIMMING",
  };
  return map[stravaType] ?? "RUNNING";
}

export function formatPaceFromSpeed(speedMs: number): string {
  if (!speedMs || speedMs === 0) return "—";
  return formatPacePerKm(1000 / speedMs);
}

// Descodificar polyline do Google/Strava para array de coordenadas
export function decodePolyline(encoded: string): Array<{ lat: number; lng: number }> {
  const points: Array<{ lat: number; lng: number }> = [];
  let index = 0, lat = 0, lng = 0;

  while (index < encoded.length) {
    let shift = 0, result = 0, byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0; result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}
