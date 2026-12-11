// Converts a planned session into an Intervals.icu calendar event.
//
// Intervals.icu pushes planned workouts on to Garmin, COROS, Suunto and Wahoo,
// so one integration covers the brands whose own APIs each need a separate
// partnership. Their workout format is line based: steps start with "-", a bare
// "Nx" line opens a repeat block, and each step carries a duration and a target
// (an HR zone, or an absolute pace for running).

import { parseIntervals, parseLeadingDuration } from "./workout-phases";

const SPORT_TO_TYPE: Record<string, string> = {
  RUNNING: "Run",
  CYCLING: "Ride",
  SWIMMING: "Swim",
};

/** The zone each session type is built around, when no pace target is available. */
const TYPE_TO_ZONE: Record<string, string> = {
  EASY: "Z2",
  RECOVERY: "Z1",
  LONG: "Z2",
  TEMPO: "Z4",
  INTERVALS: "Z5",
  STRENGTH: "Z3",
  BRICK: "Z3",
  SWIM: "Z2",
  RACE: "Z4",
};

/**
 * A workout as structure rather than prose, written by the AI when it details
 * the session. Deriving this from the coach's text loses whatever the text does
 * not spell out in a shape the parser recognises — the strides inside a warmup
 * being the clearest example, since they vanish into a single easy block.
 */
export type WorkoutStep = {
  /** "10m", "5m30s", "45s", "800mtr", "1km" — the forms Intervals.icu parses. */
  duration: string;
  /** "Z2 HR", "5:02/km Pace", "5:05-4:58/km Pace". Omitted means no target. */
  target?: string;
};

export type WorkoutBlock = {
  /** Section heading, e.g. "Aquecimento". Omitted for the body of the session. */
  name?: string;
  /** Times to repeat the steps below. Absent or 1 means once. */
  repeat?: number;
  steps: WorkoutStep[];
};

const DURATION_RE = /^\d{1,4}(m|s|km|mtr)(\d{1,2}s)?$/;
const TARGET_RE = /^(Z[1-5] HR|\d{1,2}:\d{2}(-\d{1,2}:\d{2})?\/(km|mi) Pace)$/;

/**
 * Keeps only what Intervals.icu will actually accept. The model writes these,
 * and a malformed duration or target would be sent verbatim to someone's watch.
 */
export function sanitiseSteps(raw: unknown): WorkoutBlock[] | null {
  if (!Array.isArray(raw)) return null;

  const blocks: WorkoutBlock[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object" || !Array.isArray((b as any).steps)) continue;

    const steps: WorkoutStep[] = [];
    for (const s of (b as any).steps) {
      const duration = typeof s?.duration === "string" ? s.duration.trim() : "";
      if (!DURATION_RE.test(duration)) continue;
      const target = typeof s?.target === "string" ? s.target.trim() : "";
      // Every step gets a target. A bare "- 2m" tells the athlete to run for two
      // minutes at nothing in particular, and appears to be where Intervals.icu
      // stops reading the workout. Walking, mobility and stretching — which is
      // what these untargeted steps are — belong in Z1 anyway.
      steps.push({ duration, target: TARGET_RE.test(target) ? target : "Z1 HR" });
    }
    if (steps.length === 0) continue;

    const repeat = Number((b as any).repeat);
    blocks.push({
      ...(typeof (b as any).name === "string" && (b as any).name.trim()
        ? { name: (b as any).name.trim().slice(0, 40) }
        : {}),
      ...(Number.isInteger(repeat) && repeat > 1 && repeat <= 30 ? { repeat } : {}),
      steps,
    });
  }

  return blocks.length > 0 ? blocks : null;
}

/** Renders the structure in Intervals.icu's line format. */
export function renderSteps(blocks: WorkoutBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    if (out.length > 0) out.push("");
    if (b.name) out.push(b.name);
    if (b.repeat && b.repeat > 1) out.push(`${b.repeat}x`);
    for (const s of b.steps) out.push(`- ${s.duration}${s.target ? ` ${s.target}` : ""}`);
  }
  return out.join("\n");
}

export type PlannedSession = {
  id: string;
  name: string;
  sport: string;
  sessionType: string;
  date: Date | string;
  plannedDuration: number | null; // minutes
  /** Kilometres. Used to check that a trimmed race workout is still the race. */
  plannedDistance?: number | null;
  plannedPace: string | null;
  /** "TRAIL" keeps the targets on heart rate: a pace target on a climb is unrunnable. */
  terrain?: string | null;
  warmup: string | null;
  mainSet: string | null;
  cooldown: string | null;
  /** Structure written by the AI; when present it is used verbatim. */
  steps?: unknown;
};

export type IntervalsEvent = {
  category: "WORKOUT";
  start_date_local: string;
  type: string;
  name: string;
  description: string;
  external_id: string;
};

/** Intervals.icu durations look like "10m" or "5m30s". */
export function formatDuration(secs: number): string {
  const rounded = Math.max(Math.round(secs), 1);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m${s}s`;
}

/**
 * Pulls a pace target out of whatever the coach wrote.
 *
 * Requiring the whole field to be exactly "5:02/km" threw away most of them:
 * plans say "5:02/km nas repetições" or give a band, "4:58-5:05/km". Both are
 * usable, and a band is better — Intervals.icu takes a range directly, which is
 * closer to how the session is meant to be run. Ranges are emitted slowest
 * first, matching their format.
 */
export function normalisePace(pace: string | null): string | null {
  if (!pace) return null;

  const range = pace.match(/(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})\s*\/\s*(km|mi)/i);
  if (range) {
    const a = parseInt(range[1], 10) * 60 + parseInt(range[2], 10);
    const b = parseInt(range[3], 10) * 60 + parseInt(range[4], 10);
    const unit = range[5].toLowerCase();
    const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    return `${fmt(Math.max(a, b))}-${fmt(Math.min(a, b))}/${unit}`;
  }

  const single = pace.match(/(\d{1,2}:\d{2})\s*\/\s*(km|mi)/i);
  return single ? `${single[1]}/${single[2].toLowerCase()}` : null;
}

/**
 * Pace band per zone, as multiples of threshold pace, slowest bound first to
 * match Intervals.icu's range order.
 *
 * The easy end is deliberately wide. A recovery jog pinned to a narrow band is
 * a watch that beeps at an athlete who is doing exactly what the session asks.
 */
const ZONE_PACE_BAND: Record<string, [number, number]> = {
  Z1: [1.50, 1.25],
  Z2: [1.32, 1.15],
  Z3: [1.16, 1.05],
  Z4: [1.06, 0.97],
  Z5: [0.99, 0.90],
};

/** Midpoint of each band, for reading a threshold pace back out of a session. */
const ZONE_PACE_MID: Record<string, number> = {
  Z1: 1.375, Z2: 1.235, Z3: 1.105, Z4: 1.015, Z5: 0.945,
};

/** 2:30/km to 10:00/km. Outside this, whatever produced the number is wrong. */
const PLAUSIBLE_THRESHOLD = { min: 150, max: 600 };
const plausible = (secs: number) =>
  secs >= PLAUSIBLE_THRESHOLD.min && secs <= PLAUSIBLE_THRESHOLD.max;

function formatPaceSecs(secs: number): string {
  const s = Math.round(secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Seconds per kilometre for a written pace, taking the middle of a range. */
export function paceMidSeconds(pace: string | null): number | null {
  const norm = normalisePace(pace);
  if (!norm) return null;
  const m = norm.match(/^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?\/(km|mi)$/);
  if (!m) return null;
  const a = Number(m[1]) * 60 + Number(m[2]);
  const b = m[3] ? Number(m[3]) * 60 + Number(m[4]) : a;
  const perUnit = (a + b) / 2;
  return m[5] === "mi" ? perUnit / 1.609344 : perUnit;
}

/**
 * The athlete's threshold pace in seconds per kilometre, which anchors every
 * zone-to-pace conversion.
 *
 * Their stated threshold wins. Failing that it is read back out of the plan
 * itself: each session carries a planned pace and a session type, and the type
 * says which zone that pace belongs to — so dividing by the zone's midpoint
 * gives an implied threshold. The median across the week absorbs the odd
 * session whose pace the plan wrote loosely.
 */
export function inferThresholdPace(
  ltPace: string | null,
  sessions: Array<{ sport: string; sessionType: string; plannedPace: string | null }>
): number | null {
  const stated = paceMidSeconds(ltPace);
  if (stated && plausible(stated)) return stated;

  const implied: number[] = [];
  for (const s of sessions) {
    if (s.sport !== "RUNNING") continue;
    const pace = paceMidSeconds(s.plannedPace);
    const mid = ZONE_PACE_MID[TYPE_TO_ZONE[s.sessionType] ?? ""];
    if (!pace || !mid) continue;
    const threshold = pace / mid;
    if (plausible(threshold)) implied.push(threshold);
  }
  if (implied.length === 0) return null;

  implied.sort((a, b) => a - b);
  return implied[Math.floor(implied.length / 2)];
}

/** Rewrites a single "Z3 HR" target as the pace band that zone corresponds to. */
export function zoneToPaceTarget(target: string, thresholdSecPerKm: number): string {
  const m = target.match(/^Z([1-5]) HR$/);
  if (!m) return target;
  const [slow, fast] = ZONE_PACE_BAND[`Z${m[1]}`];
  return `${formatPaceSecs(thresholdSecPerKm * slow)}-${formatPaceSecs(thresholdSecPerKm * fast)}/km Pace`;
}

/** The athlete's pace bands written out, for a prompt or an explanation. */
export function zonePaceTable(thresholdSecPerKm: number): string {
  return (["Z1", "Z2", "Z3", "Z4", "Z5"] as const)
    .map(z => `${z} ${zoneToPaceTarget(`${z} HR`, thresholdSecPerKm).replace("/km Pace", "")}`)
    .join(", ");
}

/**
 * Turns every heart-rate target in a workout into a pace band.
 *
 * A watch can only guide towards what the step targets. Target heart rate and
 * the pace is left to the lap summary — which arrives once the step is already
 * over, so the athlete learns how fast they ran instead of how fast to run. It
 * also means a single session guides by heart rate in some steps and by pace in
 * others, which reads as two different workouts stitched together.
 */
export function retargetToPace(
  blocks: WorkoutBlock[],
  thresholdSecPerKm: number
): WorkoutBlock[] {
  return blocks.map(b => ({
    ...b,
    steps: b.steps.map(s => ({
      ...s,
      ...(s.target ? { target: zoneToPaceTarget(s.target, thresholdSecPerKm) } : {}),
    })),
  }));
}

const AQUECIMENTO = /^(aquecimento|activa[cç][aã]o|ativa[cç][aã]o|warm[\s-]?up)/i;
const ARREFECIMENTO = /^(arrefecimento|retorno|cool[\s-]?down)/i;

/** Kilometres a block list covers, counting only its distance steps. */
function distanciaKm(blocks: WorkoutBlock[]): number {
  let metros = 0;
  for (const b of blocks) {
    const vezes = b.repeat && b.repeat > 1 ? b.repeat : 1;
    for (const s of b.steps) {
      const km = /^(\d{1,4})km$/.exec(s.duration);
      const m = /^(\d{1,4})mtr$/.exec(s.duration);
      if (km) metros += Number(km[1]) * 1000 * vezes;
      else if (m) metros += Number(m[1]) * vezes;
    }
  }
  return metros / 1000;
}

/**
 * For a race, the workout on the watch is the race — nothing before it and
 * nothing after.
 *
 * Sent whole, the structured workout began with ten minutes of warm-up jogging
 * and four strides. Started at the gun it would still be walking the athlete
 * through a warm-up at kilometre three, with every phase boundary displaced
 * for the rest of the race; started at the warm-up it records one activity of
 * thirteen kilometres at a mixed pace. That second one is the worse of the
 * two, and it is silent: Strava sends us that activity, and a 10K run in 48
 * minutes arrives as a 13 km run at 5:30 — no personal record, and a weekly
 * report discussing a session nobody ran.
 *
 * Warming up needs no watch telling you to. Knowing your race time does.
 *
 * Falls back to the whole workout whenever stripping leaves nothing, removes
 * nothing, or leaves something that is not the distance of the race: a wrongly
 * cut race workout is worse than a padded one.
 */
export function raceStepsOnly(blocks: WorkoutBlock[], raceKm: number | null): WorkoutBlock[] {
  const corrida = blocks.filter(
    b => !AQUECIMENTO.test(b.name ?? "") && !ARREFECIMENTO.test(b.name ?? "")
  );
  if (corrida.length === 0 || corrida.length === blocks.length) return blocks;

  if (raceKm != null && raceKm > 0) {
    const km = distanciaKm(corrida);
    // Only judge it when the race blocks are measured in distance at all; a
    // race written in time steps has nothing to compare against.
    if (km > 0 && Math.abs(km - raceKm) > Math.max(1, raceKm * 0.15)) return blocks;
  }
  return corrida;
}

export function buildWorkoutDescription(
  session: PlannedSession,
  thresholdSecPerKm: number | null = null
): string {
  // Pace targets are for running on level ground: on a bike, in the water, or
  // up a mountain the same number means nothing, and heart rate remains the
  // honest target there. Converting a zone to a pace for a trail session would
  // put "5:10/km" in front of someone climbing at fifteen per cent, who then
  // spends the session failing to reach a number nobody could reach.
  const threshold =
    session.sport === "RUNNING" && session.terrain !== "TRAIL"
      && thresholdSecPerKm && plausible(thresholdSecPerKm)
      ? thresholdSecPerKm
      : null;
  const zoneTarget = (zone: string) =>
    threshold ? zoneToPaceTarget(`${zone} HR`, threshold) : `${zone} HR`;

  // Structure the model declared beats structure inferred from its prose, and
  // carries detail the prose route cannot — strides, drills, distance steps.
  const declared = sanitiseSteps(session.steps);
  if (declared) {
    const blocos =
      session.sessionType === "RACE"
        ? raceStepsOnly(declared, session.plannedDistance ?? null)
        : declared;
    return renderSteps(threshold ? retargetToPace(blocos, threshold) : blocos);
  }

  const total = (session.plannedDuration ?? 60) * 60;
  const zone = TYPE_TO_ZONE[session.sessionType] ?? "Z2";
  // The pace often sits in the main set rather than the dedicated field, which
  // is where the band lives too.
  const pace =
    session.sport === "RUNNING"
      ? normalisePace(session.plannedPace) ?? normalisePace(session.mainSet)
      : null;
  const workTarget = pace ? `${pace} Pace` : zoneTarget(zone);
  const easy = zoneTarget("Z1");

  const spec = parseIntervals(session.mainSet);
  const lines: string[] = [];

  if (spec) {
    const warmupSecs = parseLeadingDuration(session.warmup) ?? Math.round(total * 0.2);
    const cooldownSecs = parseLeadingDuration(session.cooldown) ?? Math.round(total * 0.15);

    lines.push("Warmup", `- ${formatDuration(warmupSecs)} ${easy}`, "");
    lines.push(`${spec.reps}x`, `- ${formatDuration(spec.workSecs)} ${workTarget}`);
    if (spec.restSecs) lines.push(`- ${formatDuration(spec.restSecs)} ${easy}`);
    lines.push("", "Cooldown", `- ${formatDuration(cooldownSecs)} ${easy}`);
    return lines.join("\n");
  }

  // Continuous session: a short warmup and cooldown around one sustained block,
  // matching how the in-app timer splits the same session.
  if (session.sessionType === "RECOVERY") {
    return `- ${formatDuration(total)} ${easy}`;
  }

  const warmupSecs = parseLeadingDuration(session.warmup) ?? Math.round(total * 0.15);
  const cooldownSecs = parseLeadingDuration(session.cooldown) ?? Math.round(total * 0.1);
  const mainSecs = Math.max(total - warmupSecs - cooldownSecs, 60);

  lines.push("Warmup", `- ${formatDuration(warmupSecs)} ${easy}`, "");
  lines.push(`- ${formatDuration(mainSecs)} ${workTarget}`, "");
  lines.push("Cooldown", `- ${formatDuration(cooldownSecs)} ${easy}`);
  return lines.join("\n");
}

const API = "https://intervals.icu/api/v1";

/** Intervals.icu uses basic auth with the literal username "API_KEY". */
function authHeader(apiKey: string): string {
  return `Basic ${Buffer.from(`API_KEY:${apiKey}`).toString("base64")}`;
}

/** Confirms a key works and returns the athlete it belongs to. */
export async function verifyApiKey(
  apiKey: string
): Promise<{ id: string; name: string | null } | null> {
  const res = await fetch(`${API}/athlete/0/profile`, {
    headers: { Authorization: authHeader(apiKey) },
  });
  if (!res.ok) return null;

  const data = await res.json().catch(() => null);
  const athlete = data?.athlete ?? data;
  if (!athlete?.id) return null;
  return { id: String(athlete.id), name: athlete.name ?? null };
}

/**
 * Upserts events by external_id, so re-pushing a week updates the existing
 * entries rather than stacking duplicates on the athlete's calendar.
 */
export async function pushEvents(
  apiKey: string,
  athleteId: string,
  events: IntervalsEvent[]
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  if (events.length === 0) return { ok: true, count: 0 };

  const res = await fetch(`${API}/athlete/${athleteId}/events/bulk?upsert=true`, {
    method: "POST",
    headers: {
      Authorization: authHeader(apiKey),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(events),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return { ok: false, error: `Intervals.icu respondeu ${res.status}. ${detail.slice(0, 200)}`.trim() };
  }
  return { ok: true, count: events.length };
}

/**
 * Whether the athlete has a run threshold pace set on Intervals.icu.
 *
 * Without one, Intervals.icu strips every pace target as it hands the workout
 * to Garmin. The workout still parses on their calendar and the watch still
 * counts the step down — the athlete is simply told to run for 25 minutes
 * without being told how fast. Heart-rate targets survive, since those are
 * derived from settings that are filled in, which is how a session arrives
 * guided in some steps and mute in others.
 *
 * Null when we could not find out; silence is better than a false alarm.
 */
export async function hasRunThresholdPace(
  apiKey: string,
  athleteId: string
): Promise<boolean | null> {
  const check = await checkIntervalsConnection(apiKey, athleteId);
  return check.status === "ok" ? check.hasRunThreshold : null;
}

export type IntervalsCheck =
  | { status: "ok"; hasRunThreshold: boolean | null; watch: WatchDelivery | null }
  | { status: "invalid-key" }
  | { status: "unreachable" };

/** What Intervals.icu is set to do with the workouts we put on the calendar. */
export type WatchDelivery = {
  /** Brands set to receive planned workouts. Empty means nothing leaves Intervals. */
  receiving: string[];
  /** Brands linked to Intervals whose planned-workout switch is off. */
  silent: string[];
};

// The switch that decides whether a workout ever leaves Intervals.icu, by brand.
//
// Field names read off a working account rather than guessed: Garmin's carries
// an `icu_` prefix and the others do not. `linked` is a field that is only set
// once the brand is actually connected, so a brand the athlete does not own is
// never named at them.
const MARCAS: { nome: string; upload: string; linked: string[] }[] = [
  { nome: "Garmin", upload: "icu_garmin_upload_workouts",
    linked: ["icu_garmin_training", "icu_garmin_health", "icu_garmin_sync_activities"] },
  { nome: "COROS", upload: "coros_upload_workouts", linked: ["coros_user_id"] },
  { nome: "Suunto", upload: "suunto_upload_workouts", linked: ["suunto_user_id"] },
  { nome: "Wahoo", upload: "wahoo_upload_workouts", linked: ["wahoo_user_id"] },
  { nome: "Zwift", upload: "zwift_upload_workouts", linked: ["zwift_user_id"] },
];

/**
 * Reads, per brand, whether Intervals.icu will pass our workouts on to it.
 *
 * This is the failure that sends people back to the setup guide: the key is
 * valid, the events land on the Intervals calendar, the app reports a
 * successful send — and the watch stays empty, because the one checkbox that
 * authorises Intervals to write to the device calendar was never ticked.
 *
 * Returns null when the athlete object cannot be read or does not look like
 * one; an unanswered question must not read as a problem found.
 */
export function readWatchDelivery(athlete: unknown): WatchDelivery | null {
  if (!athlete || typeof athlete !== "object") return null;
  const a = athlete as Record<string, unknown>;
  // Every brand missing means this is not the shape we think it is — more
  // likely a changed API than an athlete who disabled all five.
  if (!MARCAS.some(m => m.upload in a)) return null;

  const receiving: string[] = [];
  const silent: string[] = [];
  for (const m of MARCAS) {
    if (a[m.upload] === true) receiving.push(m.nome);
    else if (m.linked.some(k => Boolean(a[k]))) silent.push(m.nome);
  }
  return { receiving, silent };
}

async function fetchWatchDelivery(apiKey: string, athleteId: string): Promise<WatchDelivery | null> {
  const res = await fetch(`${API}/athlete/${athleteId}`, {
    headers: { Authorization: authHeader(apiKey) },
  }).catch(() => null);
  if (!res?.ok) return null;
  return readWatchDelivery(await res.json().catch(() => null));
}

/**
 * Tries the athlete's key against their sport settings, which answers two
 * questions in one call: does the key still work, and is there a run threshold
 * pace. A revoked or regenerated key is the other way the watch silently stops
 * getting workouts.
 */
export async function checkIntervalsConnection(
  apiKey: string,
  athleteId: string
): Promise<IntervalsCheck> {
  const res = await fetch(`${API}/athlete/${athleteId}/sport-settings`, {
    headers: { Authorization: authHeader(apiKey) },
  }).catch(() => null);
  if (!res) return { status: "unreachable" };
  if (res.status === 401 || res.status === 403) return { status: "invalid-key" };
  if (!res.ok) return { status: "unreachable" };

  const groups = await res.json().catch(() => null);
  if (!Array.isArray(groups)) return { status: "unreachable" };

  const run = groups.find(g => Array.isArray(g?.types) && g.types.includes("Run"));
  return {
    status: "ok",
    hasRunThreshold: run ? Boolean(run.threshold_pace) : null,
    watch: await fetchWatchDelivery(apiKey, athleteId),
  };
}

/** "5:08/km", for telling the athlete what to put in that empty field. */
export function formatThresholdPace(secsPerKm: number): string {
  return `${formatPaceSecs(secsPerKm)}/km`;
}

/**
 * Which of our sessions are on the athlete's calendar in a date range.
 *
 * Answers the only question that matters about the link — are this week's
 * workouts actually there — rather than when we last tried to put them there.
 * Returns null when the calendar could not be read, which is not the same as
 * empty.
 */
export async function pushedSessionIds(
  apiKey: string,
  athleteId: string,
  oldest: string,
  newest: string
): Promise<Set<string> | null> {
  const found = await ourEventIds(apiKey, athleteId, oldest, newest);
  return found && new Set([...found.keys()].map(id => id.replace("trainai-", "")));
}

/** Our events on the athlete's calendar in a date range, or null if it could not be read. */
async function ourEventIds(
  apiKey: string,
  athleteId: string,
  oldest: string,
  newest: string
): Promise<Map<string, number> | null> {
  const res = await fetch(
    `${API}/athlete/${athleteId}/events?oldest=${oldest}&newest=${newest}`,
    { headers: { Authorization: authHeader(apiKey) } }
  ).catch(() => null);
  if (!res?.ok) return null;

  const events = await res.json().catch(() => null);
  if (!Array.isArray(events)) return null;

  const found = new Map<string, number>();
  for (const e of events) {
    // Only ever our own: anything the athlete planned themselves, or that came
    // from another app, carries a different external_id or none at all.
    if (typeof e?.external_id === "string" && e.external_id.startsWith("trainai-") && e.id) {
      found.set(e.external_id, e.id);
    }
  }
  return found;
}

/**
 * Removes our events for the given sessions from the athlete's calendar.
 *
 * Archiving a plan used to leave its workouts sitting there, so a new plan for
 * the same race put a second workout on every day — and the watch showed both.
 * Only events this app wrote are touched.
 */
export async function deleteEventsForSessions(
  apiKey: string,
  athleteId: string,
  sessionIds: string[],
  oldest: string,
  newest: string
): Promise<number> {
  if (sessionIds.length === 0) return 0;

  const existing = await ourEventIds(apiKey, athleteId, oldest, newest);
  if (!existing) return 0;

  const wanted = new Set(sessionIds.map(id => `trainai-${id}`));
  const ids = [...existing.entries()].filter(([ext]) => wanted.has(ext)).map(([, id]) => id);

  const results = await Promise.all(
    ids.map(id =>
      fetch(`${API}/athlete/${athleteId}/events/${id}`, {
        method: "DELETE",
        headers: { Authorization: authHeader(apiKey) },
      })
        .then(res => res.ok)
        .catch(() => false)
    )
  );
  return results.filter(Boolean).length;
}

/**
 * Makes a stretch of the athlete's calendar match the workouts given, exactly.
 *
 * Intervals.icu hands a workout to Garmin when the event is created. Updating
 * an existing event changes it on their calendar without exporting it again, so
 * a correction on our side — or a setting that was wrong on theirs when the
 * event was first written — never reaches the watch. Deleting our own events
 * first makes every send a real export.
 *
 * Every one of our events in the window goes, not only the ones about to be
 * written again. It used to delete just those, which meant a workout that left
 * the week never left the watch: a session the athlete cancelled, or one a race
 * displaced, stayed on the calendar for good. On the day of a race that showed
 * up as the race and the long run it had replaced, both asking to be run.
 *
 * Nothing but ours is touched — whatever the athlete planned themselves on
 * those days stays where it is.
 *
 * A delete that fails is not fatal: the create that follows still upserts.
 * Losing the re-export is better than losing the week.
 */
export async function replaceEvents(
  apiKey: string,
  athleteId: string,
  events: IntervalsEvent[],
  /** The days this send is responsible for. Defaults to the span of the events. */
  window?: { from: string; to: string }
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const dates = events.map(e => e.start_date_local.split("T")[0]).sort();
  const from = window?.from ?? dates[0];
  const to = window?.to ?? dates[dates.length - 1];
  // Without a window and without events there is nothing to be responsible for.
  if (!from || !to) return { ok: true, count: 0 };

  // A calendar we could not read means nothing to replace; the upsert still stands.
  const existing = (await ourEventIds(apiKey, athleteId, from, to)) ?? new Map();

  await Promise.all(
    [...existing.values()].map(id =>
      fetch(`${API}/athlete/${athleteId}/events/${id}`, {
        method: "DELETE",
        headers: { Authorization: authHeader(apiKey) },
      }).catch(() => null)
    )
  );

  if (events.length === 0) return { ok: true, count: 0 };
  return pushEvents(apiKey, athleteId, events);
}

/**
 * Markers the app puts in a session's name for its own screens.
 *
 * "[Adaptado]" tells the athlete, in the app, that the weekly adaptation
 * changed this session. On a watch it is noise: you are at the door about to
 * run, the screen has room for a few words, and two of them are a bracket and
 * a participle. What changed and why is in the app, where there is room to
 * read it.
 */
const MARCAS_INTERNAS = /^\s*\[(Adaptado|Modificado)\]\s*/i;

export function nameForWatch(name: string): string {
  return name.replace(MARCAS_INTERNAS, "").trim() || name.trim();
}

export function buildCalendarEvent(
  session: PlannedSession,
  thresholdSecPerKm: number | null = null
): IntervalsEvent {
  const date = new Date(session.date);
  // Intervals.icu expects a local timestamp with no zone suffix.
  const startLocal = `${date.toISOString().split("T")[0]}T00:00:00`;

  return {
    category: "WORKOUT",
    start_date_local: startLocal,
    type: SPORT_TO_TYPE[session.sport] ?? "Run",
    name: nameForWatch(session.name),
    description: buildWorkoutDescription(session, thresholdSecPerKm),
    // Lets a re-push update the same event instead of duplicating it.
    external_id: `trainai-${session.id}`,
  };
}
