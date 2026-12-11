// What a race distance implies for the training around it.
//
// The plan prompt named the event ("TEN_K") and left the rest to the model,
// which wrote an 18 km long run into a 10K plan — nearly twice the race. Any
// coach caps the long run against the distance being trained for, so the cap is
// stated in the prompt and then enforced on what comes back.

export const RACE_KM: Record<string, number> = {
  FIVE_K: 5,
  TEN_K: 10,
  HALF_MARATHON: 21.1,
  MARATHON: 42.2,
  ULTRA: 60,
  SPRINT_TRIATHLON: 5,
  OLYMPIC_TRIATHLON: 10,
  HALF_IRONMAN: 21.1,
  IRONMAN: 42.2,
};

/**
 * The longest single run a plan for this race should contain.
 *
 * Short races are trained with long runs well beyond the distance — a 5K plan
 * with a 12 km run is ordinary — while marathon plans stop short of it. The
 * ratio therefore falls as the race gets longer, and these are absolute
 * kilometres rather than a formula for that reason.
 */
export const LONG_RUN_CAP_KM: Record<string, number> = {
  FIVE_K: 12,
  TEN_K: 16,
  HALF_MARATHON: 22,
  MARATHON: 34,
  ULTRA: 45,
  SPRINT_TRIATHLON: 12,
  OLYMPIC_TRIATHLON: 16,
  HALF_IRONMAN: 22,
  IRONMAN: 32,
};

/** The stretch of weekly running volume a plan for this race normally sits in. */
const WEEKLY_KM_RANGE: Record<string, [number, number]> = {
  FIVE_K: [25, 60],
  TEN_K: [30, 70],
  HALF_MARATHON: [40, 90],
  MARATHON: [50, 110],
  ULTRA: [60, 140],
};

/**
 * What a race is, in the two numbers that drive the training around it.
 *
 * On the road the enum says it: a marathon is 42.2 km wherever it is run. On
 * trail it says nothing — 32 km with 600 m of climbing and 32 km with 2500 m
 * are different races — so the athlete's own figures win when present.
 */
export type RaceShape = {
  distance: string;
  terrain?: string | null;
  distanceKm?: number | null;
  elevationGainM?: number | null;
};

export const isTrail = (race: RaceShape) => race.terrain === "TRAIL";

/**
 * The race in one line, for a prompt or a screen.
 *
 * "TRAIL" alone says nothing — it is not a distance — so a trail race is named
 * by the pair that actually describes it.
 */
export function describeRace(race: RaceShape): string {
  if (!isTrail(race)) return race.distance;
  const km = raceKm(race);
  return [
    km ? `Trail de ${km} km` : "Trail",
    race.elevationGainM ? `${race.elevationGainM} m D+` : null,
  ].filter(Boolean).join(", ");
}

/** The race distance in kilometres, from the athlete's figure or the enum. */
export function raceKm(race: RaceShape): number | null {
  return race.distanceKm && race.distanceKm > 0 ? race.distanceKm : RACE_KM[race.distance] ?? null;
}

/**
 * The longest single outing a trail plan should contain, as a share of the
 * race.
 *
 * Scaled like the road caps and for the same reason — the longer the race, the
 * smaller the fraction of it anyone rehearses — but the ratios run higher,
 * because on technical ground the long day is also where descending, poles,
 * footing and eating are learnt, and none of that is trained in an hour.
 */
export function trailLongRunCapKm(km: number): number {
  if (km <= 25) return Math.round(km * 1.1);
  if (km <= 45) return Math.round(km * 0.8);
  return Math.round(km * 0.55);
}

/** What to tell the model about the race it is writing a plan for. */
export function raceGuidance(race: RaceShape | string): string {
  const r: RaceShape = typeof race === "string" ? { distance: race } : race;
  if (isTrail(r)) return trailGuidance(r);

  const km = RACE_KM[r.distance];
  const cap = LONG_RUN_CAP_KM[r.distance];
  if (!km || !cap) return "";

  const range = WEEKLY_KM_RANGE[r.distance];
  return [
    `DISTÂNCIA DA PROVA: ${km} km.`,
    `- O treino longo NUNCA excede ${cap} km. Numa prova curta o longo serve a base aeróbica,`,
    `  não a distância da prova — mas ${cap} km é o tecto, e a maioria das semanas fica abaixo.`,
    range ? `- Volume semanal típico para esta distância: ${range[0]}-${range[1]} km, conforme o nível e as horas disponíveis.` : "",
    `- A qualidade é específica da prova: quanto mais curta, mais curtas e rápidas as repetições.`,
  ].filter(Boolean).join("\n");
}

/**
 * The same job for a trail race, which is a different job.
 *
 * The one thing this has to prevent is a plan written in paces. A runner who
 * holds 4:50/km on the flat runs 9:00/km up a 15% slope and is working harder,
 * not slacking; a pace target on a climb is a number nobody can run to and an
 * analysis nobody can pass. Trail is prescribed in effort and in metres
 * climbed, and the weekly total of those metres is the number that progresses.
 */
export /** What a climbing ratio means, in the words a runner would use. */
function perfilDoPercurso(metrosPorKm: number): string {
  if (metrosPorKm >= 60) return "percurso duro, muito tempo a subir e a descer";
  if (metrosPorKm >= 40) return "percurso exigente, com subidas longas";
  if (metrosPorKm >= 20) return "percurso ondulado";
  return "percurso pouco acidentado";
}

function trailGuidance(race: RaceShape): string {
  const km = raceKm(race);
  const dmais = race.elevationGainM ?? null;
  if (!km) return "";

  const cap = trailLongRunCapKm(km);
  // The ratio the race itself sets, which is what makes a course hard: 30 m of
  // climbing per kilometre is rolling, 80 is steep.
  const porKm = dmais ? Math.round(dmais / km) : null;
  const capDmais = dmais ? Math.round((cap / km) * dmais) : null;

  return [
    `PROVA DE TRAIL: ${km} km${dmais ? ` com ${dmais} m de desnível positivo (D+)` : ""}.`,
    porKm ? `- Perfil: ${porKm} m de D+ por quilómetro — ${perfilDoPercurso(porKm)}.` : "",
    "",
    "COMO SE PRESCREVE UM TREINO DE TRAIL — lê isto antes de escrever a primeira sessão:",
    "- NUNCA escrevas alvos de ritmo (min/km) para sessões em trilho. Em subida o ritmo",
    "  depende da inclinação e não diz nada sobre o esforço. Prescreve por ZONA DE FC e por RPE.",
    "  Deixa o campo do ritmo vazio nessas sessões.",
    "- A carga de uma sessão de trail mede-se em DESNÍVEL (metros de D+) e em TEMPO EM PÉ,",
    "  não em quilómetros. Dá a cada sessão em trilho um alvo de D+.",
    dmais
      ? `- O D+ semanal é o número que progride ao longo do plano. Leva-o até perto de ${Math.round(dmais * 0.8)}-${dmais} m na semana mais cheia, e corta-o no taper como cortarias o volume.`
      : "- O D+ semanal é o número que progride ao longo do plano.",
    `- O treino longo NUNCA excede ${cap} km${capDmais ? ` nem ${capDmais} m de D+` : ""}. Numa prova longa de trail`,
    "  o longo rehearsa o terreno, a alimentação e o calçado — não a distância da prova.",
    "- Inclui trabalho de DESCIDA a sério. Descer destrói os quadríceps e é onde se perdem as provas;",
    "  tem de ser treinado, e não se treina sozinho a subir.",
    "- Subidas longas em Z2-Z3 e, onde for muito inclinado, marcha rápida: andar a subir é técnica",
    "  de trail, não desistência. Diz quando esperas que ele ande.",
    "- Mantém uma ou duas sessões em piso liso por semana (fáceis ou de qualidade): é aí que se",
    "  trabalha a velocidade sem o desgaste do trilho. Nessas, o alvo de ritmo faz sentido.",
  ].filter(Boolean).join("\n");
}

export type SessionVolume = { sessionType: string; plannedDistanceKm?: number | null; plannedDurationMin?: number | null };

/**
 * Brings an over-long session back to the cap, shortening its duration in step
 * so the pace it implies stays the same.
 *
 * The prompt says the same thing, but a plan is written once and trained for
 * weeks: worth enforcing rather than hoping.
 */
export function capLongRun<T extends SessionVolume>(session: T, race: RaceShape | string): T {
  const r: RaceShape = typeof race === "string" ? { distance: race } : race;
  const km = raceKm(r);
  const cap = isTrail(r) ? (km ? trailLongRunCapKm(km) : null) : LONG_RUN_CAP_KM[r.distance];
  const feito = session.plannedDistanceKm;
  // A race session is the race: never cut that one.
  if (!cap || !feito || feito <= cap || session.sessionType === "RACE") return session;

  const factor = cap / feito;
  return {
    ...session,
    plannedDistanceKm: cap,
    ...(session.plannedDurationMin
      ? { plannedDurationMin: Math.round(session.plannedDurationMin * factor) }
      : {}),
  };
}
