import { describe, it, expect } from "vitest";
import { goalPacePerKm } from "@/lib/secondary-races";

/**
 * O tempo que o atleta define para uma prova tem de chegar ao plano.
 *
 * Antes disto, a estrutura que levava as provas secundárias ao treinador tinha
 * nome, data, distância, modalidade e prioridade — e mais nada. Um atleta pediu
 * 49:00 aos 10 km e o plano marcou-lhe a prova a 4:35/km, que são 45:50.
 */
describe("goalPacePerKm", () => {
  it("converte o caso que motivou isto", () => {
    expect(goalPacePerKm("49:00", "TEN_K")).toBe("4:54/km");
  });

  it("lê horas, minutos e segundos", () => {
    expect(goalPacePerKm("1:47:00", "HALF_MARATHON")).toBe("5:04/km");
    expect(goalPacePerKm("00:48:00", "TEN_K")).toBe("4:48/km");
  });

  it("lê minutos e segundos", () => {
    expect(goalPacePerKm("24:14", "FIVE_K")).toBe("4:51/km");
  });

  it("arredonda ao segundo", () => {
    // 50:00 / 10 km = 5:00 exactos.
    expect(goalPacePerKm("50:00", "TEN_K")).toBe("5:00/km");
    // 45:50 / 10 km = 4:35.
    expect(goalPacePerKm("45:50", "TEN_K")).toBe("4:35/km");
  });

  it("devolve nada quando não há tempo", () => {
    expect(goalPacePerKm(null, "TEN_K")).toBeNull();
    expect(goalPacePerKm(undefined, "TEN_K")).toBeNull();
    expect(goalPacePerKm("", "TEN_K")).toBeNull();
  });

  it("devolve nada quando a distância não é conhecida em km", () => {
    // Um trail mede-se pela distância da prova, não por um nome de distância.
    expect(goalPacePerKm("49:00", "TRAIL")).toBeNull();
  });

  it("não inventa um ritmo a partir de lixo", () => {
    expect(goalPacePerKm("abc", "TEN_K")).toBeNull();
    expect(goalPacePerKm("0:00", "TEN_K")).toBeNull();
    expect(goalPacePerKm("-5:00", "TEN_K")).toBeNull();
  });
});
