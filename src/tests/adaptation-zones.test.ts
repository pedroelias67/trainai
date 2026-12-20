import { describe, it, expect } from "vitest";
import { sessionAdaptationPrompt } from "@/lib/claude";

// 20 de dezembro de 2026. A adaptação da semana 2 do Pedro falhou por um tecto
// de tokens; depois de o corrigir, voltei a corrê-la sem escrever nada e o que
// saiu era pior do que a falha. O pedido não levava zona nenhuma, e o modelo
// inventou-as a partir de uma percentagem da máxima: tecto de 125 bpm para as
// corridas fáceis, quando a Z2 dele é 129–141, e 106 bpm para a recuperação,
// quando a Z1 começa aos 116. Cumprir aquilo era andar a pé.
const pedido = (over: Partial<Parameters<typeof sessionAdaptationPrompt>[0]> = {}) =>
  sessionAdaptationPrompt({
    analysis: "Correu acima do pedido.",
    nextWeekAdjustments: "Segurar a intensidade.",
    wellnessSummary: "HRV desequilibrado em 5 dos 7 dias.",
    sessions: [{
      id: "s1", name: "Corrida Fácil Z2", sessionType: "EASY",
      plannedDistance: 7, plannedDuration: 46, plannedPace: "6:35/km",
    }],
    athlete: { maxHR: 177, restingHR: 56 },
    ...over,
  });

describe("as zonas no pedido que ajusta as sessões", () => {
  it("leva as zonas do atleta, por Karvonen", () => {
    const p = pedido();
    expect(p).toContain("129–141 bpm");
    expect(p).toContain("FC máx 177");
    expect(p).toContain("FC repouso 56");
  });

  it("não deixa passar os limites que o modelo inventava", () => {
    // 106–124 é a Z2 por percentagem da máxima — a conta errada, a que deu
    // o tecto de 125. Se voltar a aparecer no pedido, alguém a repôs.
    // (travessão, não hífen: é assim que a linha das zonas é escrita.)
    const p = pedido();
    expect(p).not.toContain("106–124");
    expect(p).toContain("nem inventes limites");
  });

  it("manda escrever a justificação para o atleta, que a vai ler na sessão", () => {
    expect(pedido()).toContain("mostrada ao atleta na própria sessão");
  });

  it("manda usar esforço percebido quando não há máxima", () => {
    const p = pedido({ athlete: {} });
    expect(p).toContain("esforço percebido");
    expect(p).not.toContain("FC máx undefined");
  });

  it("aguenta não lhe darem atleta nenhum", () => {
    expect(() => pedido({ athlete: undefined })).not.toThrow();
  });
});
