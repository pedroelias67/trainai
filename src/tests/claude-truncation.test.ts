import { describe, it, expect, vi, beforeEach } from "vitest";

// O defeito que isto prende, de 20 de dezembro de 2026: a resposta do modelo
// bateu no limite de tokens, parou a meio de uma frase, e a única coisa que
// alguém chegou a ver foi "Expected double-quoted property name in JSON at
// position 2697". Nem a causa nem o remédio estavam nessa frase. O atleta
// recebeu um email a dizer que a semana seguinte não tinha sido ajustada.
const criar = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: criar };
  },
}));

const resposta = (texto: string, stop: string, extra: Record<string, unknown> = {}) => ({
  content: [{ type: "text", text: texto }],
  stop_reason: stop,
  ...extra,
});

beforeEach(() => criar.mockReset());

describe("uma resposta cortada no limite de tokens", () => {
  it("diz que foi cortada, em vez de se queixar do JSON", async () => {
    const { analyzeWeekAndAdapt } = await import("@/lib/claude");
    // Exatamente a forma do que aconteceu: JSON que começa bem e para a meio.
    criar.mockResolvedValue(resposta('{"summary":"A semana correu', "max_tokens"));

    await expect(
      analyzeWeekAndAdapt({
        athlete: { name: "Pedro", fitnessLevel: "INTERMEDIATE" },
        review: { sessions: [], extra: [] },
        weekNumber: 1, totalWeeks: 12,
        eventName: "Maratona", eventDate: new Date("2027-03-07T00:00:00Z"),
      })
    ).rejects.toThrow(/cortada ao atingir o limite de 4000 tokens/);
  });

  it("nomeia a chamada, porque quem lê o erro vem de um cron às sete da tarde", async () => {
    const { suggestSessionAdaptations } = await import("@/lib/claude");
    criar.mockResolvedValue(resposta("[{\"sessionId\":\"s1\",\"act", "max_tokens"));

    await expect(
      suggestSessionAdaptations({
        analysis: "a", nextWeekAdjustments: "b", wellnessSummary: "c",
        sessions: [{ id: "s1", name: "Longo", sessionType: "LONG",
          plannedDistance: 10, plannedDuration: 70, plannedPace: "6:45/km" }],
      })
    ).rejects.toThrow(/ajustes às sessões da semana seguinte/);
  });
});

describe("o limite dos ajustes às sessões", () => {
  it("já não é 1024 — cinco sessões não cabiam lá", async () => {
    const { suggestSessionAdaptations } = await import("@/lib/claude");
    criar.mockResolvedValue(resposta("[]", "end_turn"));

    await suggestSessionAdaptations({
      analysis: "a", nextWeekAdjustments: "b", wellnessSummary: "c",
      sessions: [{ id: "s1", name: "Longo", sessionType: "LONG",
        plannedDistance: 10, plannedDuration: 70, plannedPace: "6:45/km" }],
    });

    expect(criar).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 4000 }));
  });
});

describe("a nota do treinador sobre uma sessão", () => {
  it("não é guardada a meio da frase quando bate no limite", async () => {
    // Esta chamada não interpreta JSON nenhum, por isso uma resposta cortada
    // não dava erro: era guardada tal e qual e mostrada ao atleta como a
    // leitura que o treinador fez da corrida dele. Melhor nota nenhuma.
    const { pedeTexto } = await import("@/lib/claude");
    criar.mockResolvedValue(resposta("No próximo longo, começa mais", "max_tokens"));

    await expect(pedeTexto("p", 600, "nota do treinador sobre uma sessão"))
      .rejects.toThrow(/cortada ao atingir o limite de 600 tokens/);
  });
});

describe("uma resposta inteira mas malformada", () => {
  it("é reportada como JSON inválido, e diz de que chamada veio", async () => {
    const { suggestSessionAdaptations } = await import("@/lib/claude");
    criar.mockResolvedValue(resposta("isto não é json", "end_turn"));

    await expect(
      suggestSessionAdaptations({
        analysis: "a", nextWeekAdjustments: "b", wellnessSummary: "c", sessions: [],
      })
    ).rejects.toThrow(/não é JSON válido/);
  });

  it("aceita JSON embrulhado em ```json, como o modelo às vezes manda", async () => {
    const { suggestSessionAdaptations } = await import("@/lib/claude");
    criar.mockResolvedValue(resposta('```json\n[{"sessionId":"s1","action":"keep","reason":"ok"}]\n```', "end_turn"));

    const r = await suggestSessionAdaptations({
      analysis: "a", nextWeekAdjustments: "b", wellnessSummary: "c", sessions: [],
    });
    expect(r).toEqual([{ sessionId: "s1", action: "keep", reason: "ok" }]);
  });
});
