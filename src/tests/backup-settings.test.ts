import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { validateConfig } from "@/lib/backup-settings";

describe("validateConfig", () => {
  it("aceita uma configuração sensata", () => {
    expect(validateConfig({ enabled: true, frequency: "WEEKLY", weekday: 1 })).toBeNull();
    expect(validateConfig({ frequency: "DAILY" })).toBeNull();
    expect(validateConfig({ emailTo: "pedro@exemplo.pt" })).toBeNull();
    expect(validateConfig({ emailTo: "" })).toBeNull();  // vazio = o email do admin
  });

  it("recusa uma frequência que ninguém sabe cumprir", () => {
    expect(validateConfig({ frequency: "MENSAL" })).toMatch(/DAILY ou WEEKLY/);
  });

  it("recusa um dia da semana fora do calendário", () => {
    expect(validateConfig({ weekday: 7 })).toMatch(/0 \(domingo\) a 6/);
    expect(validateConfig({ weekday: -1 })).toMatch(/0 \(domingo\) a 6/);
    expect(validateConfig({ weekday: 1.5 })).toMatch(/0 \(domingo\) a 6/);
  });

  it("recusa um email onde a cópia nunca chegaria", () => {
    expect(validateConfig({ emailTo: "não é um email" })).toMatch(/não é válido/);
  });

  it("recusa tabelas que não existem, em vez de as ignorar", () => {
    expect(validateConfig({ skipTables: ["Inventada"] })).toMatch(/desconhecidas/);
  });

  it("não deixa tirar da cópia aquilo sem que ela não se consegue repor", () => {
    // Tudo o resto no ficheiro aponta para um atleta, e um atleta aponta para
    // uma conta. Sem essas duas tabelas o ficheiro é ilegível na reposição.
    expect(validateConfig({ skipTables: ["User"] })).toMatch(/não pode ficar de fora/);
    expect(validateConfig({ skipTables: ["Athlete"] })).toMatch(/não pode ficar de fora/);
    expect(validateConfig({ skipTables: ["GarminDay"] })).toBeNull();
  });
});
