import { describe, it, expect } from "vitest";
import {
  CLIMB_BREAKS_PACE_M_PER_KM, climbPerKm, describeClimb, effectiveTerrain, paceIsMeaningful,
} from "@/lib/terrain";

// O furo que o Pedro apontou: um atleta a seguir um plano de trail que grava a
// sessão com o perfil de corrida de sempre. O Strava manda "Run", e sem mais
// nada a análise julgava uma montanha por um alvo de planície.

const subida = { distance: 18000, elevationGain: 1100 };  // 61 m/km
const plano = { distance: 10000, elevationGain: 40 };     // 4 m/km

describe("effectiveTerrain", () => {
  it("acredita no Strava quando ele diz trail", () => {
    expect(effectiveTerrain({ ...plano, terrain: "TRAIL" })).toBe("TRAIL");
  });

  it("acredita no plano quando o relógio ficou calado", () => {
    // A sessão planeada era trail e a app emparelhou esta atividade com ela.
    // O plano é melhor testemunha do que o botão que ele carregou.
    expect(effectiveTerrain({ ...plano, terrain: "ROAD" }, "TRAIL")).toBe("TRAIL");
  });

  it("acredita no desnível quando nem o relógio nem o plano sabem", () => {
    expect(effectiveTerrain({ ...subida, terrain: "ROAD" })).toBe("TRAIL");
    expect(effectiveTerrain(subida)).toBe("TRAIL");
  });

  it("não transforma uma corrida de estrada em trail por ter uma ladeira", () => {
    expect(effectiveTerrain(plano)).toBe("ROAD");
    expect(effectiveTerrain({ distance: 10000, elevationGain: 200 })).toBe("ROAD"); // 20 m/km
  });

  it("corta exatamente no limiar declarado", () => {
    const noLimiar = { distance: 10000, elevationGain: CLIMB_BREAKS_PACE_M_PER_KM * 10 };
    expect(effectiveTerrain(noLimiar)).toBe("TRAIL");
    expect(effectiveTerrain({ distance: 10000, elevationGain: 249 })).toBe("ROAD");
  });

  it("não decide nada a partir de números que não tem", () => {
    expect(effectiveTerrain({ distance: null, elevationGain: 900 })).toBe("ROAD");
    expect(effectiveTerrain({ distance: 10000, elevationGain: null })).toBe("ROAD");
    expect(effectiveTerrain({})).toBe("ROAD");
  });

  it("ignora um desnível negativo, que é lixo e não uma descida", () => {
    expect(effectiveTerrain({ distance: 10000, elevationGain: -50 })).toBe("ROAD");
  });
});

describe("paceIsMeaningful", () => {
  it("é a mesma pergunta pelo avesso", () => {
    expect(paceIsMeaningful(plano)).toBe(true);
    expect(paceIsMeaningful(subida)).toBe(false);
    expect(paceIsMeaningful(plano, "TRAIL")).toBe(false);
  });

  it("protege também a prova de estrada que sobe uma montanha", () => {
    // Não é trail e nunca será; mas o ritmo também não a mede, e é só isso que
    // esta função responde.
    expect(paceIsMeaningful({ distance: 21000, elevationGain: 1200, terrain: "ROAD" })).toBe(false);
  });
});

describe("climbPerKm e describeClimb", () => {
  it("dá os metros por quilómetro", () => {
    expect(Math.round(climbPerKm(subida)!)).toBe(61);
  });

  it("não divide por zero", () => {
    expect(climbPerKm({ distance: 0, elevationGain: 100 })).toBeNull();
  });

  it("escreve o desnível como se lê num relatório", () => {
    expect(describeClimb(subida)).toBe("D+ 1100 m (61 m/km)");
  });

  it("cala-se quando não houve subida nenhuma", () => {
    expect(describeClimb({ distance: 10000, elevationGain: 0 })).toBeNull();
    expect(describeClimb({ distance: 10000 })).toBeNull();
  });

  it("diz o total mesmo sem distância com que o relativizar", () => {
    expect(describeClimb({ elevationGain: 420 })).toBe("D+ 420 m");
  });
});

describe("subida concentrada", () => {
  // A prova de 12/12: 128 m em 9,91 km dá 12,9 m/km e o módulo classificou-a
  // como estrada plana. Mas o km 4 levava a rampa toda, e uma média não a vê.
  const prova = [
    { km: 1, pace: "5:57/km", elevation: 4 },
    { km: 2, pace: "5:33/km", elevation: 6 },
    { km: 3, pace: "5:46/km", elevation: 21 },
    { km: 4, pace: "6:19/km", elevation: 62 },
    { km: 5, pace: "6:09/km", elevation: 28 },
    { km: 6, pace: "4:47/km", elevation: -14 },
  ];

  it("encontra o quilómetro que leva a rampa", async () => {
    const { steepestKm } = await import("@/lib/terrain");
    expect(steepestKm(prova)).toEqual({ km: 4, gain: 62 });
  });

  it("vê a rampa que a média esconde", async () => {
    const { hasConcentratedClimb, climbPerKm } = await import("@/lib/terrain");
    // A média diz "plano"...
    expect(climbPerKm({ distance: 9910, elevationGain: 128 })!).toBeLessThan(25);
    // ...e o quilómetro diz o contrário.
    expect(hasConcentratedClimb(prova)).toBe(true);
  });

  it("não chama rampa a uma estrada ondulada", async () => {
    const { hasConcentratedClimb } = await import("@/lib/terrain");
    const ondulada = [
      { km: 1, elevation: 18 }, { km: 2, elevation: 22 },
      { km: 3, elevation: -15 }, { km: 4, elevation: 20 },
    ];
    expect(hasConcentratedClimb(ondulada)).toBe(false);
  });

  it("ignora descidas, que não são rampas a subir", async () => {
    const { steepestKm } = await import("@/lib/terrain");
    expect(steepestKm([{ km: 1, elevation: -80 }, { km: 2, elevation: -60 }])).toBeNull();
  });

  it("cala-se quando não há desnível guardado", async () => {
    const { steepestKm, hasConcentratedClimb, describeSteepestKm } = await import("@/lib/terrain");
    const semDados = [{ km: 1, pace: "5:00/km" }, { km: 2, pace: "5:00/km", elevation: null }];
    expect(steepestKm(semDados)).toBeNull();
    expect(hasConcentratedClimb(semDados)).toBe(false);
    expect(describeSteepestKm(semDados)).toBeNull();
    expect(steepestKm(null)).toBeNull();
    expect(steepestKm(undefined)).toBeNull();
  });

  it("escreve a rampa como se lê", async () => {
    const { describeSteepestKm } = await import("@/lib/terrain");
    expect(describeSteepestKm(prova)).toBe("o km 4 subiu 62 m");
  });
});
