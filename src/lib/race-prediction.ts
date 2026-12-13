// Race-time prediction from a known performance.
//
// Every distance here is in METRES and every time in SECONDS, matching how
// PersonalRecord and Activity store them. Mixing the two units silently
// produces confident nonsense, so the boundary is stated once, here.

/** Riegel: T2 = T1 × (D2/D1)^1.06 */
export function riegel(knownTimeSecs: number, knownDistM: number, targetDistM: number): number {
  if (knownTimeSecs <= 0 || knownDistM <= 0 || targetDistM <= 0) return 0;
  return knownTimeSecs * Math.pow(targetDistM / knownDistM, 1.06);
}

export type RecordLike = { distance: number; timeSeconds: number };

/**
 * How far a reference may be stretched: at most this many times its own
 * distance.
 *
 * Riegel degrades the further it reaches, because it assumes an endurance the
 * runner may simply not have yet. Stated as a multiple rather than a fraction
 * of the target, which is the honest way round — what matters is how far the
 * formula is being asked to extrapolate from what was actually run.
 *
 * At 4.5: a 10 km may speak for a marathon (4.2x) and a 5 km for a half
 * (4.2x), but a 5 km may not speak for a marathon (8.4x).
 */
export const MAX_EXTRAPOLATION = 4.5;

/**
 * The record that best represents current form for this target.
 *
 * This used to take the record closest in distance, which sounds right and is
 * wrong in one common case: a record AT the target distance is then used
 * verbatim, so a single bad race becomes the athlete's permanent prediction.
 * One runner here had a 49:07 10 km — worth about 1:48 for a half — and a
 * 2:04:35 half run on a bad day, and was told 2:04:35 for every half, and
 * 4:19 for a marathon, forever.
 *
 * A slow performance never proves the athlete cannot do better; a fast one is
 * evidence of what they can do. So among references long enough to extrapolate
 * from, this takes the one predicting the BEST time. A genuine half-marathon
 * PR still wins when it is genuinely the strongest performance — which is the
 * case the old rule was reaching for.
 */
export function pickReferenceRecord<T extends RecordLike>(records: T[], targetMetres: number): T | null {
  const usable = records.filter(r => r.distance > 0 && r.timeSeconds > 0);
  if (usable.length === 0) return null;

  const longoBastante = usable.filter(r => targetMetres / r.distance <= MAX_EXTRAPOLATION);
  // Nothing long enough: fall back to the longest there is rather than nothing,
  // and let the caller's own wording say what it was based on.
  const candidatos = longoBastante.length > 0
    ? longoBastante
    : [usable.reduce((a, b) => (b.distance > a.distance ? b : a))];

  const previsto = (r: RecordLike) => riegel(r.timeSeconds, r.distance, targetMetres);
  const melhor = Math.min(...candidatos.map(previsto));

  // Among performances that say the same thing, trust the one that is stretched
  // least — the reference nearest the target in ratio, in either direction. A
  // 10 km is a better witness to a half than a 5 km that happens to predict it
  // forty seconds quicker; and a 5 km is a better witness to a 5 km than a
  // 10 km scaled down. "Longer is better" would get the second case backwards.
  const esticao = (r: RecordLike) => Math.max(targetMetres / r.distance, r.distance / targetMetres);
  const equivalentes = candidatos.filter(r => previsto(r) <= melhor * (1 + EQUIVALENT_MARGIN));
  return equivalentes.reduce((a, b) => (esticao(b) < esticao(a) ? b : a));
}

/**
 * How close two predictions must be to count as the same performance.
 *
 * Two per cent of a two-hour half is about two and a half minutes — inside the
 * noise of a course, a day and a pair of shoes.
 */
export const EQUIVALENT_MARGIN = 0.02;

/** 5000 → "5 km", 21097 → "21,1 km" */
export function formatRaceDistance(metres: number): string {
  const km = metres / 1000;
  const text = Number.isInteger(km) ? String(km) : km.toFixed(1).replace(".", ",");
  return `${text} km`;
}
