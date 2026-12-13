// Reading the athlete's resting heart rate from the watch instead of asking.
//
// Without a resting rate the training zones fall back to a flat percentage of
// maximum, which sits most of a zone lower than the reserve method: an easy run
// at 150 reads Z4 instead of Z3, and a correct long run comes back looking like
// a mistake. The figure was a profile field nobody filled in — three of six
// athletes here had it empty — while the watch had been measuring it nightly
// the whole time and Intervals.icu had been storing it.

import { prisma } from "@/lib/prisma";

const API = "https://intervals.icu/api/v1";
const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back to look. Long enough to survive a bad week, short enough to follow fitness. */
export const JANELA_DIAS = 30;

/** Below or above these, the reading is an artefact rather than a resting rate. */
export const MIN_PLAUSIVEL = 30;
export const MAX_PLAUSIVEL = 100;

const dia = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The median, not the mean and not the minimum.
 *
 * The mean is dragged up by the nights after a hard session or a late meal; the
 * minimum is one unusually deep night and overstates the reserve for every zone
 * built on it. The median is the ordinary night, which is what a resting rate
 * is meant to describe.
 */
export function mediana(valores: number[]): number | null {
  const v = valores.filter(n => Number.isFinite(n) && n >= MIN_PLAUSIVEL && n <= MAX_PLAUSIVEL)
                   .sort((a, b) => a - b);
  if (v.length === 0) return null;
  const meio = Math.floor(v.length / 2);
  return v.length % 2 ? v[meio] : Math.round((v[meio - 1] + v[meio]) / 2);
}

export type WellnessDay = { id?: string; restingHR?: number | null };

/** The resting rates Intervals.icu holds for the last `dias` days. */
export async function fetchRestingHRs(
  apiKey: string,
  intervalsAthleteId: string,
  dias = JANELA_DIAS
): Promise<number[] | null> {
  const hoje = new Date();
  const desde = new Date(hoje.getTime() - (dias - 1) * DAY_MS);
  const url = `${API}/athlete/${intervalsAthleteId}/wellness?oldest=${dia(desde)}&newest=${dia(hoje)}`;

  const r = await fetch(url, {
    headers: { Authorization: `Basic ${Buffer.from(`API_KEY:${apiKey}`).toString("base64")}` },
  });
  if (!r.ok) return null;

  const dados = (await r.json()) as WellnessDay[];
  if (!Array.isArray(dados)) return null;
  return dados.map(d => d.restingHR).filter((n): n is number => typeof n === "number");
}

export type RestingResult =
  | { status: "saved"; restingHR: number; days: number; previous: number | null }
  | { status: "unchanged"; restingHR: number; days: number }
  | { status: "skipped"; reason: "not-connected" | "no-data" };

/**
 * Updates the stored resting rate from the watch.
 *
 * Never throws: this runs beside work that matters more, and zones that are a
 * week stale are better than a job that died trying to refresh them.
 */
export async function syncRestingHR(athleteId: string): Promise<RestingResult> {
  try {
    const a = await prisma.athlete.findUnique({
      where: { id: athleteId },
      select: { intervalsIcuApiKey: true, intervalsIcuAthleteId: true, restingHR: true },
    });
    if (!a?.intervalsIcuApiKey || !a.intervalsIcuAthleteId) {
      return { status: "skipped", reason: "not-connected" };
    }

    const valores = await fetchRestingHRs(a.intervalsIcuApiKey, a.intervalsIcuAthleteId);
    const novo = valores ? mediana(valores) : null;
    if (novo == null) return { status: "skipped", reason: "no-data" };

    if (a.restingHR === novo) return { status: "unchanged", restingHR: novo, days: valores!.length };

    await prisma.athlete.update({ where: { id: athleteId }, data: { restingHR: novo } });
    return { status: "saved", restingHR: novo, days: valores!.length, previous: a.restingHR };
  } catch {
    return { status: "skipped", reason: "no-data" };
  }
}
