import { describe, it, expect } from "vitest";
import { sessionZonesLine } from "@/lib/claude";
import { zonesForPrompt } from "@/lib/session-review";
import { hrZonesForPrompt } from "@/lib/training-zones";

/** As zonas do Pedro: máxima 177, repouso 56 → Z2 129–141, Z3 141–153. */
const PEDRO = { maxHR: 177, restingHR: 56 };

describe("as zonas que vão no pedido que escreve as sessões", () => {
  it("são as do atleta, por Karvonen, e não uma percentagem da máxima", () => {
    // O defeito que isto previne: esta linha escrevia "Z2 106-124" — 60 a 70%
    // da máxima, sem olhar à FC de repouso — enquanto a página das Zonas, a
    // nota do treinador e as barras de cada corrida diziam que a Z2 do Pedro é
    // 129–141. O plano pedia-lhe uma zona inteira abaixo do que depois lhe era
    // avaliado: fazia a base toda demasiado leve e tinha razão num ecrã e não
    // tinha no outro ao mesmo tempo.
    const linha = sessionZonesLine(PEDRO);
    expect(linha).toContain("Z2 — Aeróbico base: 129–141 bpm");
    expect(linha).toContain("Z3 — Aeróbico moderado: 141–153 bpm");
    expect(linha).not.toContain("106");
    expect(linha).not.toContain("124");
  });

  it("diz ao modelo para não usar outra definição", () => {
    // Sem isto o modelo preenche os buracos com a tabela genérica que traz de
    // casa, que é a dos 60-70% da máxima.
    expect(sessionZonesLine(PEDRO)).toContain("Usa ESTAS zonas");
  });

  it("leva a FC de repouso no cabeçalho quando ela existe", () => {
    expect(sessionZonesLine(PEDRO)).toContain("FC máx 177, FC repouso 56");
    expect(sessionZonesLine({ maxHR: 177 })).toContain("FC máx 177");
    expect(sessionZonesLine({ maxHR: 177 })).not.toContain("FC repouso");
  });

  it("manda usar esforço percebido quando não há máxima", () => {
    // Inventar uma máxima a partir da idade era dar números com ar de medidos.
    const linha = sessionZonesLine({});
    expect(linha).toContain("RPE 1-10");
    expect(linha).not.toContain("bpm");
  });

  it("é a mesma conta que o treinador usa para julgar o treino", () => {
    // Uma definição só: se estas duas alguma vez divergirem, o plano volta a
    // pedir uma coisa e a análise a cobrar outra.
    const doTreinador = zonesForPrompt(PEDRO.maxHR, PEDRO.restingHR);
    expect(doTreinador).toBe(hrZonesForPrompt(PEDRO.maxHR, PEDRO.restingHR));
    for (const faixa of doTreinador!.split(" · ")) {
      expect(sessionZonesLine(PEDRO)).toContain(faixa);
    }
  });
});
