import { describe, it, expect } from "vitest";
import {
  histogramaDeStreams,
  tempoPorZona,
  zonasDaAtividade,
} from "@/lib/activity-zones";

/** As zonas do Pedro: máxima 177, repouso 56 → Z3 141–153, Z4 153–165. */
const PEDRO = { maxHR: 177, restingHR: 56 };

/** Uma corrida inteira a um batimento só, em segundos. */
const aBater = (bpm: number, segundos: number) => ({ [String(bpm)]: segundos });

describe("o tempo por zona de uma atividade", () => {
  it("conta pelas zonas do atleta, não pelas da Strava", () => {
    // O defeito, com o caso real: "Longo Aeróbico Base", 20 de dezembro de
    // 2026, 143 bpm de média e 153 de máxima, 61 minutos. Pelas zonas do Pedro
    // (Z3 141–153) nunca saiu da Z3. Os baldes que a Strava guardou diziam 43
    // minutos — 70% — em Z4, e o ecrã da sessão dizia-lhe isso enquanto a
    // página das Zonas dizia que aqueles batimentos são Z3.
    const histograma = { "143": 43 * 60, "147": 15 * 60, "153": 3 * 60 };
    const tempos = tempoPorZona(histograma, PEDRO.maxHR, PEDRO.restingHR);

    expect(tempos.z4).toBe(0);
    expect(tempos.z3).toBe(61 * 60);
  });

  it("põe um batimento em cima da fronteira na zona de baixo", () => {
    // 153 é o topo da Z3 e o fundo da Z4 ao mesmo tempo. Uma máxima de 153 numa
    // corrida em Z3 não é ter ido à Z4.
    const tempos = tempoPorZona(aBater(153, 600), PEDRO.maxHR, PEDRO.restingHR);
    expect(tempos.z3).toBe(600);
    expect(tempos.z4).toBe(0);
  });

  it("conta como Z1 o que está abaixo do fundo da Z1", () => {
    // Aquecimento a andar, 100 bpm: está abaixo dos 117 em que a Z1 começa,
    // mas o tempo foi passado e tem de aparecer em algum lado.
    const tempos = tempoPorZona(aBater(100, 300), PEDRO.maxHR, PEDRO.restingHR);
    expect(tempos.z1).toBe(300);
  });

  it("conta como Z5 o que passa a máxima do perfil", () => {
    // A máxima guardada ficou curta. O que se correu, correu-se.
    const tempos = tempoPorZona(aBater(185, 120), PEDRO.maxHR, PEDRO.restingHR);
    expect(tempos.z5).toBe(120);
  });

  it("muda de sítio quando o atleta mede a FC de repouso", () => {
    // É esta a razão de se guardar o histograma e não o total por zona: a
    // página das Zonas anda a pedir-lhe que meça a FC de repouso, e no dia em
    // que ele a medir as fronteiras mudam todas. Um total já somado ficava
    // errado para sempre; um histograma volta a cortar-se.
    const histograma = aBater(143, 3600);
    expect(tempoPorZona(histograma, 177, null).z4).toBe(3600);
    expect(tempoPorZona(histograma, 177, 56).z3).toBe(3600);
  });
});

describe("o histograma que sai dos streams da Strava", () => {
  it("conta um segundo por amostra quando não há stream de tempo", () => {
    expect(histogramaDeStreams([140, 140, 141])).toEqual({ "140": 2, "141": 1 });
  });

  it("usa os intervalos do stream de tempo", () => {
    // Smart recording: as amostras não vêm de segundo a segundo.
    const h = histogramaDeStreams([140, 150, 160], [0, 5, 8]);
    expect(h).toEqual({ "140": 5, "150": 3, "160": 3 });
  });

  it("não deixa uma pausa inventar minutos de zona", () => {
    // Dez minutos parado entre duas amostras: sem teto, os 600 segundos iam
    // todos para o batimento de antes da pausa.
    const h = histogramaDeStreams([150, 120], [0, 600]);
    expect(h!["150"]).toBe(10);
  });

  it("ignora as amostras sem batimento", () => {
    expect(histogramaDeStreams([140, null, 0, 141])).toEqual({ "140": 1, "141": 1 });
  });

  it("devolve null quando não há batimentos nenhuns", () => {
    // Entrada manual, passadeira sem banda.
    expect(histogramaDeStreams(undefined)).toBeNull();
    expect(histogramaDeStreams([])).toBeNull();
    expect(histogramaDeStreams([null, null])).toBeNull();
  });
});

describe("o que o ecrã mostra", () => {
  const baldesDaStrava = { z1: 0, z2: 600, z3: 480, z4: 2580, z5: 0 };

  it("prefere o histograma aos baldes da Strava", () => {
    const z = zonasDaAtividade({
      hrHistogram: { "143": 3660 },
      hrZones: baldesDaStrava,
      ...PEDRO,
    });
    expect(z!.base).toBe("perfil");
    expect(z!.zonas.find(x => x.chave === "z3")!.pct).toBe(100);
    expect(z!.zonas.find(x => x.chave === "z4")!.pct).toBe(0);
  });

  it("cai nos baldes da Strava, e di-lo, quando falta a FC máxima", () => {
    const z = zonasDaAtividade({
      hrHistogram: { "143": 3660 },
      hrZones: baldesDaStrava,
      maxHR: null,
      restingHR: null,
    });
    // Sem máxima não há zonas para desenhar. Inventar uma máxima seria pior do
    // que mostrar as da Strava com o nome delas.
    expect(z!.base).toBe("strava");
    expect(z!.motivo).toBe("sem-maxhr");
    expect(z!.zonas.find(x => x.chave === "z4")!.segundos).toBe(2580);
  });

  it("cai nos baldes da Strava quando a atividade não trouxe batimentos", () => {
    const z = zonasDaAtividade({ hrHistogram: null, hrZones: baldesDaStrava, ...PEDRO });
    expect(z!.base).toBe("strava");
    expect(z!.motivo).toBe("sem-batimentos");
  });

  it("não mostra zona nenhuma quando não há nem histograma nem baldes", () => {
    expect(zonasDaAtividade({ hrHistogram: null, hrZones: null, ...PEDRO })).toBeNull();
    // Baldes todos a zero valem o mesmo que não os haver.
    expect(
      zonasDaAtividade({
        hrHistogram: null,
        hrZones: { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 },
        ...PEDRO,
      })
    ).toBeNull();
  });

  it("não se engasga com o que vier da base em vez de um histograma", () => {
    // `hrHistogram` é uma coluna Json: o que lá está não é garantido por tipo
    // nenhum. Um valor estranho cai nos baldes, não rebenta a página.
    const z = zonasDaAtividade({ hrHistogram: [1, 2, 3], hrZones: baldesDaStrava, ...PEDRO });
    expect(z!.base).toBe("strava");
  });
});
