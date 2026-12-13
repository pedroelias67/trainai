import { describe, it, expect } from "vitest";
import { mediana, MIN_PLAUSIVEL, MAX_PLAUSIVEL } from "@/lib/resting-hr";

describe("a FC de repouso que se guarda", () => {
  it("usa a mediana, não a média nem o mínimo", () => {
    // Os 30 dias reais do Pedro em dezembro: uma noite má não deve mandar.
    const dias = [58, 59, 54, 55, 61, 56, 57, 54, 57, 55, 53, 55];
    expect(mediana(dias)).toBe(56);
    const media = Math.round(dias.reduce((a, b) => a + b, 0) / dias.length);
    expect(media).toBe(56);  // aqui coincidem
  });

  it("não deixa uma noite excepcional puxar as zonas todas", () => {
    // Uma leitura de 38 é plausível mas rara; a mediana ignora-a.
    expect(mediana([38, 55, 56, 57, 58])).toBe(56);
  });

  it("deita fora leituras impossíveis", () => {
    expect(mediana([0, 55, 56, 57, 250])).toBe(56);
    expect(mediana([MIN_PLAUSIVEL - 1, MAX_PLAUSIVEL + 1])).toBeNull();
  });

  it("aceita os extremos plausíveis", () => {
    expect(mediana([MIN_PLAUSIVEL])).toBe(MIN_PLAUSIVEL);
    expect(mediana([MAX_PLAUSIVEL])).toBe(MAX_PLAUSIVEL);
  });

  it("faz a média dos dois do meio num número par de dias", () => {
    expect(mediana([50, 52, 55, 57])).toBe(54);  // (52+55)/2 = 53.5 -> 54
  });

  it("devolve nada quando não há leituras", () => {
    expect(mediana([])).toBeNull();
    expect(mediana([NaN, Infinity])).toBeNull();
  });
});
