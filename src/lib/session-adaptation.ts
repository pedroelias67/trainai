// What one weekly adjustment actually writes onto a session.
//
// Lifted out of the cron route because this is where the mistake lived and the
// route could not be tested. A reduce_intensity — the commonest adjustment of
// all — used to write the same distance and duration back and throw the prose
// away, so the athlete opened a session identical to the one he had already
// seen and the instruction survived only in the week's summary, two pages off.

import { Prisma } from "@prisma/client";
import { nameForSessionType, paceForSessionType } from "@/lib/threshold-pace";
import type { SessionAdjustment } from "@/lib/claude";

export type SessionToAdapt = {
  sessionType: string;
  name: string;
  plannedDistance: number | null;
  plannedDuration: number | null;
};

/**
 * The fields to write, or null when this adjustment changes nothing.
 *
 * Null rather than an empty object so the caller does not issue a database
 * write that sets nothing — which is exactly what a reduce_intensity with
 * multipliers of 1 used to do.
 */
export function updateForAdjustment(
  adj: SessionAdjustment,
  session: SessionToAdapt,
  thresholdSecPerKm: number
): Record<string, unknown> | null {
  if (adj.action === "keep") return null;
  // Said in the prompt, held to here: a race is the race.
  if (session.sessionType === "RACE") return null;

  const update: Record<string, unknown> = {};

  // On every adjustment, not only on the ones that change the kind of session.
  // For a reduce_intensity the prose IS the adjustment — "tecto de 140 bpm, e
  // se passares disso abranda" — and there is nothing else to write.
  if (adj.reason?.trim()) update.coachTip = adj.reason.trim();

  if (adj.action === "convert_to_easy" || adj.convertToType) {
    const tipo = adj.convertToType ?? "EASY";
    update.sessionType = tipo;
    // The pace and the name move with the kind. Changing only the type left an
    // easy run carrying an interval pace and an interval's name, contradicting
    // the note explaining why it had been eased.
    update.name = nameForSessionType(tipo) ?? `[Adaptado] ${session.name}`;
    const ritmo = paceForSessionType(tipo, thresholdSecPerKm);
    if (ritmo) update.plannedPace = ritmo;
    // The prose describes the session it used to be; it is written again when
    // the athlete opens it.
    update.shortDescription = null;
    update.warmup = null;
    update.mainSet = null;
    update.cooldown = null;
    // DbNull, not null: for a Json column the two are different values, and
    // only one of them is an empty column.
    update.steps = Prisma.DbNull;
  }

  // Only when they actually move the number. A multiplier of 1 is the model
  // saying "keep the volume", not an instruction to rewrite the same figure.
  if (adj.distanceMultiplier && adj.distanceMultiplier !== 1 && session.plannedDistance)
    update.plannedDistance = Math.round(session.plannedDistance * adj.distanceMultiplier * 10) / 10;
  if (adj.durationMultiplier && adj.durationMultiplier !== 1 && session.plannedDuration)
    update.plannedDuration = Math.round(session.plannedDuration * adj.durationMultiplier);

  return Object.keys(update).length > 0 ? update : null;
}
