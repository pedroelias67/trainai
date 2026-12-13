import { describe, it, expect } from "vitest";
import { proximaSegunda, MINIMO_SEMANAS_UTEIS } from "@/lib/plan-pause";

describe("proximaSegunda", () => {
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

  it("devolve a própria segunda quando já é segunda", () => {
    expect(proximaSegunda(d("2026-12-14")).toISOString().slice(0, 10)).toBe("2026-12-14");
  });

  it("salta da terça para a segunda seguinte", () => {
    expect(proximaSegunda(d("2026-12-15")).toISOString().slice(0, 10)).toBe("2026-12-21");
  });

  it("trata o domingo como véspera, não como fim de semana passado", () => {
    // O domingo é dia 0 em JavaScript, que é onde este cálculo costuma falhar.
    expect(proximaSegunda(d("2026-12-20")).toISOString().slice(0, 10)).toBe("2026-12-21");
  });

  it("atravessa a mudança de ano", () => {
    expect(proximaSegunda(d("2026-12-31")).toISOString().slice(0, 10)).toBe("2027-01-04");
  });

  it("ignora a hora do dia", () => {
    expect(proximaSegunda(new Date("2026-12-15T23:30:00.000Z")).toISOString().slice(0, 10)).toBe("2026-12-21");
  });

  it("exige pelo menos duas semanas para valer a pena retomar", () => {
    expect(MINIMO_SEMANAS_UTEIS).toBe(2);
  });
});
