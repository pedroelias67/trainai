// Deciding what ground a run happened on, and whether pace may be used to
// judge it.
//
// Three things claim to know, and they disagree. The athlete's watch sends a
// label — "Run" or "TrailRun" — which is whatever profile they happened to
// start, and someone who always presses the same button labels a mountain as a
// road run for a whole season. The plan knows which session this was, because
// the app paired them. And the activity itself carries the climbing it
// actually did, which no one chose.
//
// They are read in that reverse order of trust: the ground beneath the run
// first, the plan second, the label last.

/** How the weekly review and the pace rules should treat a run. */
export type Terrain = "ROAD" | "TRAIL";

/**
 * Metres of climbing per kilometre above which pace stops measuring effort.
 *
 * Deliberately not a definition of "trail". A road race up a mountain is still
 * a road race, and it still cannot be judged against a flat target — so the
 * question asked here is not what the ground was but whether pace is a fair
 * measure of it, which is the only thing the answer is used for.
 *
 * 25 m/km is roughly a steady 2.5% average: a rolling course. Below it, pace
 * still carries; above it, the profile dominates the clock.
 */
export const CLIMB_BREAKS_PACE_M_PER_KM = 25;

export type ActivityShape = {
  terrain?: Terrain | string | null;
  /** Metres. */
  elevationGain?: number | null;
  /** Metres. */
  distance?: number | null;
};

/** Metres of climbing per kilometre, or null when either figure is missing. */
export function climbPerKm(a: ActivityShape): number | null {
  const km = (a.distance ?? 0) / 1000;
  if (km <= 0 || a.elevationGain == null || a.elevationGain < 0) return null;
  return a.elevationGain / km;
}

/**
 * The terrain to believe for an activity, given the session it was paired with.
 *
 * An athlete following a trail plan who records the session with their road
 * profile has not run a road: the plan said trail, the app matched this
 * activity to that session, and the plan is the better witness than the button
 * they pressed. The climbing settles the cases where there is no plan to ask.
 */
export function effectiveTerrain(
  activity: ActivityShape,
  plannedTerrain?: Terrain | string | null
): Terrain {
  if (activity.terrain === "TRAIL") return "TRAIL";
  if (plannedTerrain === "TRAIL") return "TRAIL";

  const subida = climbPerKm(activity);
  if (subida != null && subida >= CLIMB_BREAKS_PACE_M_PER_KM) return "TRAIL";

  return "ROAD";
}

/**
 * Whether this run may be judged against a pace target.
 *
 * False does not mean the run was bad or unmeasurable — it means the clock is
 * the wrong instrument, and effort, heart rate and climbing are the right
 * ones.
 */
export function paceIsMeaningful(
  activity: ActivityShape,
  plannedTerrain?: Terrain | string | null
): boolean {
  return effectiveTerrain(activity, plannedTerrain) === "ROAD";
}

/** "D+ 1240 m · 41 m/km", for showing why pace was set aside. */
export function describeClimb(a: ActivityShape): string | null {
  if (a.elevationGain == null || a.elevationGain <= 0) return null;
  const porKm = climbPerKm(a);
  return porKm == null
    ? `D+ ${Math.round(a.elevationGain)} m`
    : `D+ ${Math.round(a.elevationGain)} m (${Math.round(porKm)} m/km)`;
}
