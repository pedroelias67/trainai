// The races an athlete can enter, in one place.
//
// These lists lived inside the onboarding page, which was the only screen that
// could create a race. Now that races can also be added later, they are shared
// rather than copied — a second copy is how the distance labels would drift
// apart from the enum the plan generator reads.

/**
 * What the athlete picks, which is not quite what gets stored.
 *
 * Trail is its own choice here because that is how a runner thinks of it, and
 * stored as running on trail terrain because that is what it is. A trail plan
 * contains road sessions — the easy run on tarmac, the intervals on a track —
 * and a `TRAIL` sport would mislabel every one of them, besides breaking
 * everything that reads `sport === "RUNNING"`: the watch export, the records,
 * the VO2max estimate.
 */
export const SPORTS = [
  { value: "RUNNING", label: "Corrida", icon: "🏃" },
  { value: "TRAIL", label: "Trail", icon: "⛰️" },
  { value: "TRIATHLON_SPRINT", label: "Triatlo Sprint", icon: "⚡" },
  { value: "TRIATHLON_OLYMPIC", label: "Triatlo Olímpico", icon: "🔱" },
  { value: "TRIATHLON_HALF", label: "Half Ironman", icon: "💪" },
  { value: "TRIATHLON_FULL", label: "Ironman", icon: "🔴" },
];

/** The chosen card turned into what the event actually stores. */
export function raceFieldsFor(choice: string): { sport: string; terrain: "ROAD" | "TRAIL" } {
  return choice === "TRAIL"
    ? { sport: "RUNNING", terrain: "TRAIL" }
    : { sport: choice, terrain: "ROAD" };
}

/** And back again, for showing a stored race in the picker. */
export const raceChoiceFor = (e: { sport: string; terrain?: string | null }) =>
  e.terrain === "TRAIL" ? "TRAIL" : e.sport;

/** Trail asks for figures instead of a distance from a list. */
export const needsTrailFigures = (choice: string) => choice === "TRAIL";

export const DISTANCES: Record<string, Array<{ value: string; label: string }>> = {
  RUNNING: [
    { value: "FIVE_K", label: "5km" },
    { value: "TEN_K", label: "10km" },
    { value: "HALF_MARATHON", label: "Meia Maratona" },
    { value: "MARATHON", label: "Maratona" },
    { value: "ULTRA", label: "Ultra" },
  ],
  // One value, because the race is described by its own numbers rather than
  // chosen from a list. The picker hides this menu for trail.
  TRAIL: [{ value: "TRAIL", label: "Trail" }],
  TRIATHLON_SPRINT: [{ value: "SPRINT_TRIATHLON", label: "Triatlo Sprint" }],
  TRIATHLON_OLYMPIC: [{ value: "OLYMPIC_TRIATHLON", label: "Triatlo Olímpico" }],
  TRIATHLON_HALF: [{ value: "HALF_IRONMAN", label: "70.3 Half Ironman" }],
  TRIATHLON_FULL: [{ value: "IRONMAN", label: "140.6 Ironman" }],
};

/** The written-out distance, for showing a race back to the athlete. */
export const DISTANCE_LABELS: Record<string, string> = Object.fromEntries(
  Object.values(DISTANCES).flat().map(d => [d.value, d.label])
);

/**
 * What each grade of race does to the plan around it.
 *
 * Shown where a race is entered, because the difference between B and C is the
 * difference between losing three days of training and losing none — and the
 * athlete is the only one who knows which the race deserves.
 */
export const PRIORITIES = [
  {
    value: "A",
    label: "A — Objetivo principal",
    help: "A prova para que o plano é construído, com taper completo.",
  },
  {
    value: "B",
    label: "B — Importa",
    help: "Alivia os três dias antes e o dia seguinte. Se for longa, faz de treino longo dessa semana.",
  },
  {
    value: "C",
    label: "C — Como treino",
    help: "Sem aliviar nada. Ocupa o lugar do treino duro dessa semana, em vez de se somar a ele.",
  },
];

/**
 * What the athlete is running the race for.
 *
 * Asked for every race, not only the main one: a B race run for a time is
 * prepared differently from one run to be finished, and the plan's paces are
 * built from the answer. The add-a-race form did not ask at all, so a race
 * created there was silently stored as "finish".
 */
export const GOAL_TYPES = [
  { value: "FINISH", label: "Terminar", help: "Chegar ao fim, sem tempo em mente." },
  { value: "TIME", label: "Fazer um tempo", help: "Tens uma marca em vista." },
  { value: "PODIUM", label: "Pódio", help: "Vais a lugar." },
];

/** "00:50:00" → "50:00", which is how a time is spoken. */
export function formatGoalTime(goalTime: string | null): string | null {
  if (!goalTime) return null;
  const partes = goalTime.split(":");
  if (partes.length === 3 && partes[0] === "00") return `${Number(partes[1])}:${partes[2]}`;
  return goalTime;
}
