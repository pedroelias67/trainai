// Reads the structure out of a session written in prose: "6x800m com 2min de
// recuperação" becomes repetitions, work and rest in seconds.
//
// This began as the in-app timer's parser and outlived it. What uses it now is
// the watch: intervals-icu.ts turns these numbers into the steps an athlete
// sees on their Garmin, which is where a workout is actually paced.

function toSeconds(value: number, unit: string): number {
  return /^s/i.test(unit) ? value : value * 60;
}

/** First duration mentioned in a step's description, e.g. "10min caminhada" → 600. */
export function parseLeadingDuration(text: string | null): number | null {
  if (!text) return null;
  const m = text.match(/(\d{1,3})\s*(min\w*|'|s\w*)/i);
  if (!m) return null;
  const secs = toSeconds(parseInt(m[1], 10), m[2]);
  return secs >= 60 && secs <= 40 * 60 ? secs : null;
}

/**
 * Reads the repetition structure out of the coach's own words, e.g.
 * "5x3min Z5 com 2min de recuperação activa" → 5 reps of 3min, 2min apart.
 * Distance-based sets ("6x800m") are deliberately not matched — they cannot be
 * timed without assuming a pace — and fall back to the coarse phases.
 */
export function parseIntervals(
  mainSet: string | null
): { reps: number; workSecs: number; restSecs: number | null } | null {
  if (!mainSet) return null;

  const sane = (reps: number, workSecs: number) =>
    reps >= 2 && reps <= 30 && workSecs >= 20 && workSecs <= 30 * 60;
  const asRest = (secs: number | null) => (secs && secs > 0 && secs <= 15 * 60 ? secs : null);

  // "4x(3min forte + 2min fácil)" states the recovery without naming it.
  const paired = mainSet.match(
    /(\d{1,2})\s*[x×]\s*\(\s*(\d{1,3})\s*(min\w*|'|s\w*)[^)]*?\+\s*(\d{1,3})\s*(min\w*|'|s\w*)/i
  );
  if (paired) {
    const reps = parseInt(paired[1], 10);
    const workSecs = toSeconds(parseInt(paired[2], 10), paired[3]);
    if (sane(reps, workSecs)) {
      return { reps, workSecs, restSecs: asRest(toSeconds(parseInt(paired[4], 10), paired[5])) };
    }
  }

  // "5x3min" and the same thing spelled out — the coach writes both, and only
  // the first was ever recognised.
  const rep =
    mainSet.match(/(\d{1,2})\s*[x×]\s*\(?\s*(\d{1,3})\s*(min\w*|'|s\w*)/i) ??
    // \S* rather than \w+ after the stem: \w stops at the ç in "repetições".
    mainSet.match(
      /(\d{1,2})\s*(?:repeti\S*|s\S?ries?|blocos?|vezes)\s*(?:de\s*)?(\d{1,3})\s*(min\w*|'|s\w*)/i
    );
  if (!rep) return null;

  const reps = parseInt(rep[1], 10);
  const workSecs = toSeconds(parseInt(rep[2], 10), rep[3]);
  if (!sane(reps, workSecs)) return null;

  // The span of the work interval, so it cannot be read back as the recovery.
  const workSpan = { from: rep.index ?? 0, to: (rep.index ?? 0) + rep[0].length };
  return { reps, workSecs, restSecs: asRest(findRecovery(mainSet, workSpan)) };
}

/**
 * The recovery duration, found by proximity to the word naming it.
 *
 * Matching a fixed span of characters does not survive real phrasing: in
 * "3 minutos de corrida Z1 de recuperação" the digit in "Z1" cuts the span
 * short. Instead every duration in the text is located, and the one nearest a
 * recovery keyword wins — which also keeps a pace like "6:30/km" out, since no
 * such keyword sits beside it.
 */
function findRecovery(text: string, workSpan: { from: number; to: number }): number | null {
  const keywords = [...text.matchAll(/rec(?:upera\w*)?|descanso|pausa|trote/gi)].map(m => m.index ?? 0);
  if (keywords.length === 0) return null;

  const durations = [...text.matchAll(/(\d{1,3})\s*(min\w*|'|s\w*)/gi)]
    // Skip the seconds half of a pace such as "5:05/km" — the digits directly
    // after a colon. Only the character immediately before counts: allowing a
    // gap also excluded "repetições: 3min", where the colon belongs to the
    // sentence rather than to a time.
    .filter(m => text[(m.index ?? 0) - 1] !== ":")
    // Never the work interval itself.
    .filter(m => (m.index ?? 0) < workSpan.from || (m.index ?? 0) >= workSpan.to)
    .map(m => ({ at: m.index ?? 0, secs: toSeconds(parseInt(m[1], 10), m[2]) }));
  if (durations.length === 0) return null;

  let best: { distance: number; secs: number } | null = null;
  for (const d of durations) {
    for (const k of keywords) {
      const distance = Math.abs(k - d.at);
      if (distance > 60) continue;
      if (!best || distance < best.distance) best = { distance, secs: d.secs };
    }
  }
  return best?.secs ?? null;
}
