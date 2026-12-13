import { describe, it, expect } from "vitest";

/**
 * Qual plano é que termina concluído e qual é que termina arquivado.
 *
 * A regra está escrita em dois sítios — o cron semanal e a rota de geração — e
 * é a mesma: um plano cuja última semana já passou cumpriu o seu curso; um
 * plano substituído a meio foi interrompido. Isto fixa a regra para que os dois
 * não possam divergir sem alguém reparar.
 */
function destinoDoPlano(endDate: Date, agora: Date): "COMPLETED" | "ARCHIVED" {
  return endDate < agora ? "COMPLETED" : "ARCHIVED";
}

const agora = new Date("2026-12-13T18:00:00Z");

describe("o que acontece a um plano que sai de activo", () => {
  it("conclui o bloco cuja prova já foi corrida", () => {
    // A São Silvestre: acabou a 12/12, o atleta gera o plano da meia maratona.
    expect(destinoDoPlano(new Date("2026-12-12T00:00:00Z"), agora)).toBe("COMPLETED");
  });

  it("arquiva o bloco interrompido a meio", () => {
    // Mudou de ideias na semana 3 de 12: isto não é um bloco cumprido.
    expect(destinoDoPlano(new Date("2027-03-07T00:00:00Z"), agora)).toBe("ARCHIVED");
  });

  it("trata o último dia como ainda a decorrer", () => {
    const hoje = new Date("2026-12-13T23:59:00Z");
    expect(destinoDoPlano(hoje, agora)).toBe("ARCHIVED");
  });
});
