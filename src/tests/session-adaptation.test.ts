import { describe, it, expect } from "vitest";
import { updateForAdjustment, type SessionToAdapt } from "@/lib/session-adaptation";
import type { SessionAdjustment } from "@/lib/claude";

const sessao = (over: Partial<SessionToAdapt> = {}): SessionToAdapt => ({
  sessionType: "EASY", name: "Corrida Fácil Z2",
  plannedDistance: 7, plannedDuration: 46, ...over,
});

const ajuste = (over: Partial<SessionAdjustment> = {}): SessionAdjustment => ({
  sessionId: "s1", action: "reduce_intensity", reason: "Tecto de 140 bpm.", ...over,
});

// 270 segundos/km, um limiar plausível, para as conversões.
const LIMIAR = 270;

describe("um ajuste de intensidade", () => {
  it("escreve a justificação na sessão, que é onde ela toda vive", () => {
    // O defeito: coachTip só era escrito no ramo que converte a sessão, e um
    // reduce_intensity nunca lá chega. As cinco adaptações do Pedro a 20 de
    // dezembro de 2026 eram todas desta forma — a instrução ficava só no
    // resumo da semana, a duas páginas de distância da sessão.
    const u = updateForAdjustment(ajuste(), sessao(), LIMIAR);
    expect(u).toMatchObject({ coachTip: "Tecto de 140 bpm." });
  });

  it("não reescreve os mesmos números quando os multiplicadores são 1", () => {
    // Era uma escrita na base de dados que não mudava nada.
    const u = updateForAdjustment(
      ajuste({ distanceMultiplier: 1, durationMultiplier: 1 }), sessao(), LIMIAR);
    expect(u).not.toHaveProperty("plannedDistance");
    expect(u).not.toHaveProperty("plannedDuration");
    expect(u).toHaveProperty("coachTip");
  });

  it("mexe nos números quando eles mudam mesmo", () => {
    const u = updateForAdjustment(
      ajuste({ action: "reduce_distance", distanceMultiplier: 0.85, durationMultiplier: 0.85 }),
      sessao(), LIMIAR);
    expect(u).toMatchObject({ plannedDistance: 6, plannedDuration: 39 });
  });
});

describe("o que não deve ser tocado", () => {
  it("um 'keep' não escreve nada", () => {
    expect(updateForAdjustment(ajuste({ action: "keep" }), sessao(), LIMIAR)).toBeNull();
  });

  it("uma prova é a prova", () => {
    expect(updateForAdjustment(ajuste(), sessao({ sessionType: "RACE" }), LIMIAR)).toBeNull();
  });

  it("um ajuste sem substância nenhuma não gera escrita", () => {
    expect(updateForAdjustment(
      ajuste({ reason: "   " }), sessao(), LIMIAR)).toBeNull();
  });
});

describe("converter uma sessão", () => {
  it("leva o nome, o ritmo e a justificação, e limpa a prosa antiga", () => {
    const u = updateForAdjustment(
      ajuste({ action: "convert_to_easy", reason: "Fadiga alta." }),
      sessao({ sessionType: "INTERVALS", name: "Intervalos 5x1000m" }), LIMIAR);
    expect(u).toMatchObject({ sessionType: "EASY", coachTip: "Fadiga alta." });
    expect(u).toHaveProperty("name");
    // A prosa descreve a sessão que isto deixou de ser.
    expect(u).toMatchObject({ warmup: null, mainSet: null, cooldown: null });
  });
});
