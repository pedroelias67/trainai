// O tempo que uma atividade passou em cada zona — medido contra as zonas
// DESTA aplicação, não contra as da Strava.
//
// O defeito que isto corrige: `Activity.hrZones` guarda os baldes que a Strava
// devolve, e esses são desenhados contra a frequência máxima que o atleta
// configurou *lá*. O plano, a análise de cada sessão e a página das Zonas são
// escritos nas zonas que esta app calcula por Karvonen, a partir da máxima e da
// frequência em repouso guardadas no perfil. Os dois discordam: o "Longo
// Aeróbico Base" de 20 de dezembro, com 143 bpm de média e 153 de máxima, é Z3
// do princípio ao fim pelas zonas do Pedro (Z3 141–153) e, pelos baldes da
// Strava, teve 70% do tempo em Z4. O ecrã da sessão dizia-lhe 43 minutos em Z4
// enquanto a página das Zonas dizia que aqueles batimentos são Z3.
//
// A correção não é converter baldes — não dá: uma vez somado o tempo em cinco
// caixas com outras fronteiras, não há como voltar a cortá-lo nas nossas. O que
// se guarda agora é um histograma: quantos segundos a atividade passou em cada
// batimento. Daí sai o tempo em qualquer definição de zonas, a qualquer momento,
// exatamente — incluindo depois de o atleta medir a frequência em repouso e as
// zonas todas mudarem de sítio, que é precisamente o que a página das Zonas lhe
// anda a pedir que faça.

import { calculateHRZones } from "./training-zones";

/** Segundos passados em cada batimento: { "143": 58, "144": 31, ... } */
export type HistogramaFC = Record<string, number>;

export type TempoPorZona = { z1: number; z2: number; z3: number; z4: number; z5: number };

export const CHAVES_ZONA = ["z1", "z2", "z3", "z4", "z5"] as const;
export type ChaveZona = (typeof CHAVES_ZONA)[number];

/**
 * Um intervalo entre amostras nunca conta mais do que isto.
 *
 * A Strava grava "smart recording" em alguns relógios: as amostras não vêm de
 * segundo a segundo, e uma pausa de dez minutos aparece como um único intervalo
 * enorme entre duas amostras. Sem teto, os 600 segundos parados iam todos para
 * o batimento da última amostra antes da pausa e inventavam dez minutos de zona
 * que ninguém correu.
 */
const TETO_INTERVALO = 10;

/**
 * O histograma de uma corrida, a partir dos streams da Strava.
 *
 * `heartrate` são os batimentos por amostra e `time` os segundos desde o
 * início. Sem `time` assume-se uma amostra por segundo, que é como gravam os
 * relógios todos em modo normal.
 *
 * Devolve null quando não há batimentos — entrada manual, passadeira sem banda,
 * ou um relógio que não leu o peito. Nesses casos não há nada para recalcular e
 * o ecrã diz o que a Strava disser, ou não diz nada.
 */
export function histogramaDeStreams(
  heartrate: Array<number | null> | undefined,
  time?: Array<number | null>
): HistogramaFC | null {
  if (!heartrate || heartrate.length === 0) return null;

  const histograma: HistogramaFC = {};
  let amostras = 0;

  for (let i = 0; i < heartrate.length; i++) {
    const bpm = heartrate[i];
    if (bpm == null || !Number.isFinite(bpm) || bpm <= 0) continue;

    let segundos = 1;
    if (time && time.length === heartrate.length) {
      const agora = time[i];
      const proximo = time[i + 1];
      if (agora != null && proximo != null) {
        segundos = Math.min(Math.max(proximo - agora, 0), TETO_INTERVALO);
      }
      // A última amostra não tem seguinte: vale o intervalo anterior, ou um
      // segundo. Contá-la como zero perdia o batimento mais alto da corrida
      // quando ele calhava no fim.
      else if (agora != null && i > 0) {
        const anterior = time[i - 1];
        segundos = anterior != null ? Math.min(Math.max(agora - anterior, 0), TETO_INTERVALO) : 1;
      }
    }

    if (segundos <= 0) continue;
    const chave = String(Math.round(bpm));
    histograma[chave] = (histograma[chave] ?? 0) + segundos;
    amostras++;
  }

  return amostras > 0 ? histograma : null;
}

/**
 * Em que zona cai um batimento, dadas as fronteiras desta app.
 *
 * Um batimento exatamente em cima de uma fronteira fica na zona de baixo: as
 * zonas do Pedro põem o topo da Z3 e o fundo da Z4 ambos em 153, e uma máxima
 * de 153 numa corrida inteira em Z3 não é sair para Z4. Abaixo do fundo da Z1
 * (aquecimento a andar) conta como Z1; acima do topo da Z5 — a máxima do perfil
 * ficou curta — conta como Z5, que é o que de facto se correu.
 */
function zonaDoBatimento(bpm: number, fronteiras: Array<{ low: number }>): number {
  for (let i = fronteiras.length - 1; i >= 0; i--) {
    if (bpm > fronteiras[i].low) return i;
  }
  return 0;
}

/** O tempo por zona que sai de um histograma, nas zonas deste atleta. */
export function tempoPorZona(
  histograma: HistogramaFC,
  maxHR: number,
  restingHR?: number | null
): TempoPorZona {
  const fronteiras = calculateHRZones(maxHR, restingHR ?? undefined);
  const total: TempoPorZona = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };

  for (const [chave, segundos] of Object.entries(histograma)) {
    const bpm = Number(chave);
    if (!Number.isFinite(bpm) || !Number.isFinite(segundos) || segundos <= 0) continue;
    total[CHAVES_ZONA[zonaDoBatimento(bpm, fronteiras)]] += segundos;
  }

  return total;
}

/**
 * De onde vêm os números que o ecrã está a mostrar.
 *
 * "perfil" — recalculados aqui, contra as zonas do atleta. É o que o plano usa
 * e o que a página das Zonas mostra.
 * "strava" — os baldes que a Strava mandou, por não haver histograma (atividade
 * anterior a isto, ou sem batimentos gravados) ou por faltar a FC máxima no
 * perfil. Ficam no ecrã, mas ditos pelo nome: são de outra régua.
 */
export type BaseDasZonas = "perfil" | "strava";

/** Porque é que se caiu nos baldes da Strava — o ecrã diz qual ao atleta. */
export type MotivoStrava = "sem-maxhr" | "sem-batimentos";

export type ZonasDaAtividade = {
  base: BaseDasZonas;
  motivo?: MotivoStrava;
  /** Segundos em cada zona, por ordem, Z1 a Z5. */
  zonas: Array<{ chave: ChaveZona; segundos: number; pct: number }>;
  totalSegundos: number;
};

/**
 * O que mostrar no ecrã para uma atividade, e com que régua foi medido.
 *
 * Prefere sempre o histograma: é o único que concorda com o plano. Só cai nos
 * baldes da Strava quando não há histograma ou não há máxima no perfil para
 * desenhar zonas — e nesse caso diz-se que são da Strava, em vez de os pintar
 * de "Z1..Z5" como se fossem nossos. Devolve null quando não há zona nenhuma
 * para mostrar.
 */
export function zonasDaAtividade(params: {
  hrHistogram: unknown;
  hrZones: unknown;
  maxHR: number | null;
  restingHR: number | null;
}): ZonasDaAtividade | null {
  const histograma = lerHistograma(params.hrHistogram);

  const tempos =
    histograma && params.maxHR
      ? tempoPorZona(histograma, params.maxHR, params.restingHR)
      : lerBaldes(params.hrZones);
  if (!tempos) return null;

  const base: BaseDasZonas = histograma && params.maxHR ? "perfil" : "strava";
  const totalSegundos = CHAVES_ZONA.reduce((soma, chave) => soma + tempos[chave], 0);
  if (totalSegundos <= 0) return null;

  return {
    base,
    // Falta a máxima, ou falta o histograma? São problemas diferentes e um
    // deles o atleta resolve em dez segundos no perfil.
    ...(base === "strava"
      ? { motivo: (params.maxHR ? "sem-batimentos" : "sem-maxhr") as MotivoStrava }
      : {}),
    totalSegundos,
    zonas: CHAVES_ZONA.map(chave => ({
      chave,
      segundos: tempos[chave],
      pct: Math.round((tempos[chave] / totalSegundos) * 100),
    })),
  };
}

/** O Json da base, que o Prisma devolve como `unknown`, lido com desconfiança. */
function lerHistograma(valor: unknown): HistogramaFC | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const entradas = Object.entries(valor as Record<string, unknown>).filter(
    ([chave, segundos]) => Number.isFinite(Number(chave)) && typeof segundos === "number"
  );
  return entradas.length > 0 ? (Object.fromEntries(entradas) as HistogramaFC) : null;
}

/** Os baldes da Strava, guardados em `Activity.hrZones` como { z1..z5 }. */
function lerBaldes(valor: unknown): TempoPorZona | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const bruto = valor as Record<string, unknown>;
  const tempos: TempoPorZona = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };
  let algum = false;
  for (const chave of CHAVES_ZONA) {
    const segundos = bruto[chave];
    if (typeof segundos === "number" && Number.isFinite(segundos) && segundos > 0) {
      tempos[chave] = segundos;
      algum = true;
    }
  }
  return algum ? tempos : null;
}
