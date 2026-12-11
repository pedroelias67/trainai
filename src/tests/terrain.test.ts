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
