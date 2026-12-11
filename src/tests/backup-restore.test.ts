import { describe, it, expect, vi } from "vitest";

// A reposição escreve na base de dados, por isso o que tem de estar certo é o
// que ela decide ANTES de escrever: que o ficheiro é o que diz ser, que recorta
// um atleta só, e que nunca passa um null por cima de uma credencial viva.

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  parseBackup, summariseBackup, reviver, ATHLETE_TABLES,
} from "@/lib/backup-restore";

const ficheiro = {
  formatVersion: 1,
  takenAt: "2026-12-10T03:00:00.000Z",
  counts: {},
  tables: {
    User: [
      { id: "u1", email: "pedro@exemplo.pt", name: "Pedro", passwordHash: null },
      { id: "u2", email: "francisco@exemplo.pt", name: "Francisco", passwordHash: null },
    ],
    Athlete: [
      { id: "a1", userId: "u1", ltPace: "4:45", stravaAccessToken: null, intervalsIcuApiKey: null },
      { id: "a2", userId: "u2", ltPace: "5:30", stravaAccessToken: null, intervalsIcuApiKey: null },
    ],
    Event: [
      { id: "e1", athleteId: "a1", name: "São Silvestre", date: "2026-12-12T09:00:00.000Z" },
      { id: "e2", athleteId: "a2", name: "Outra", date: "2027-03-01T09:00:00.000Z" },
    ],
    TrainingPlan: [
      { id: "p1", athleteId: "a1", eventId: "e1", startDate: "2026-10-01T00:00:00.000Z" },
      { id: "p2", athleteId: "a2", eventId: "e2", startDate: "2026-11-01T00:00:00.000Z" },
    ],
    TrainingWeek: [
      { id: "w1", planId: "p1", weekNumber: 1 },
      { id: "w2", planId: "p1", weekNumber: 2 },
      { id: "w9", planId: "p2", weekNumber: 1 },
    ],
    TrainingSession: [
      { id: "s1", weekId: "w1", name: "Fácil", date: "2026-10-01T00:00:00.000Z" },
      { id: "s2", weekId: "w2", name: "Longo", date: "2026-10-08T00:00:00.000Z" },
      { id: "s9", weekId: "w9", name: "Do outro", date: "2026-11-02T00:00:00.000Z" },
    ],
    Activity: [{ id: "ac1", athleteId: "a1", distance: 10000 }],
  },
};

const texto = JSON.stringify(ficheiro);

describe("parseBackup", () => {
  it("lê uma cópia válida", () => {
    const b = parseBackup(texto);
    expect(b.takenAt).toBe("2026-12-10T03:00:00.000Z");
    expect(b.tables.Athlete).toHaveLength(2);
  });

  it("recusa o que não é JSON", () => {
    expect(() => parseBackup("isto não é json")).toThrow(/não é JSON/);
  });

  it("recusa um formato que não sabe ler, em vez de adivinhar", () => {
    expect(() => parseBackup(JSON.stringify({ ...ficheiro, formatVersion: 2 })))
      .toThrow(/não suportada/);
  });

  it("recusa uma cópia sem data — não se repõe o que não se sabe de quando é", () => {
    expect(() => parseBackup(JSON.stringify({ ...ficheiro, takenAt: "ontem" })))
      .toThrow(/quando foi feita/);
  });

  it("recusa uma tabela que não é uma lista", () => {
    const mau = { ...ficheiro, tables: { ...ficheiro.tables, Event: { id: "e1" } } };
    expect(() => parseBackup(JSON.stringify(mau))).toThrow(/não é uma lista/);
  });
});

describe("summariseBackup", () => {
  it("diz quem está no ficheiro, com nome e não com id", () => {
    const r = summariseBackup(parseBackup(texto));
    expect(r.athletes.map(a => a.name)).toEqual(["Pedro", "Francisco"]);
    expect(r.athletes[0].email).toBe("pedro@exemplo.pt");
  });

  it("conta os treinos pelo caminho plano→semana→sessão, não pelo athleteId", () => {
    // Uma sessão não tem athleteId: chega-se a ela pela semana e pelo plano.
    // Contá-la de outra maneira daria zero e o painel mentiria.
    const r = summariseBackup(parseBackup(texto));
    const pedro = r.athletes.find(a => a.name === "Pedro")!;
    expect(pedro.plans).toBe(1);
    expect(pedro.sessions).toBe(2);
    expect(pedro.activities).toBe(1);

    const francisco = r.athletes.find(a => a.name === "Francisco")!;
    expect(francisco.sessions).toBe(1);
  });

  it("assinala tabelas que esta versão não conhece", () => {
    const comExtra = {
      ...ficheiro,
      tables: { ...ficheiro.tables, TabelaDoFuturo: [{ id: "x" }] },
    };
    const r = summariseBackup(parseBackup(JSON.stringify(comExtra)));
    expect(r.unknownTables).toEqual(["TabelaDoFuturo"]);
  });
});

describe("reviver", () => {
  it("volta a transformar as datas em Date, que é o que o Prisma aceita", () => {
    const r = reviver({ id: "s1", date: "2026-10-01T00:00:00.000Z" }, "TrainingSession");
    expect(r.date).toBeInstanceOf(Date);
    expect((r.date as Date).toISOString()).toBe("2026-10-01T00:00:00.000Z");
  });

  it("não escreve credenciais — nem os nulos que o ficheiro traz no lugar delas", () => {
    // O ponto crítico: o ficheiro tem stravaAccessToken: null. Escrever esse
    // null desligaria do Strava o atleta que a reposição vinha ajudar.
    const r = reviver(
      { id: "a1", ltPace: "4:45", stravaAccessToken: null, stravaRefreshToken: null, intervalsIcuApiKey: null },
      "Athlete"
    );
    expect(r).toEqual({ id: "a1", ltPace: "4:45" });
    expect("stravaAccessToken" in r).toBe(false);
    expect("intervalsIcuApiKey" in r).toBe(false);
  });

  it("deixa em paz os campos que só parecem datas", () => {
    const r = reviver({ id: "x", name: "2026 não é uma data", weekNumber: 3 }, "TrainingWeek");
    expect(r.name).toBe("2026 não é uma data");
    expect(r.weekNumber).toBe(3);
  });
});

describe("o recorte de um atleta", () => {
  it("cobre todas as tabelas que pertencem a um atleta", () => {
    // Se uma tabela nova com athleteId aparecer e não entrar aqui, a reposição
    // deixa-a para trás em silêncio.
    expect([...ATHLETE_TABLES]).toEqual([
      "Event", "Shoe", "Activity", "TrainingPlan", "TrainingWeek", "TrainingSession",
      "GarminDay", "WellnessLog", "WeeklyReport", "PersonalRecord", "NutritionPlan",
    ]);
  });

  it("insere cada tabela depois daquela de que depende", async () => {
    const { TABLE_ORDER } = await import("@/lib/backup");
    for (const t of ATHLETE_TABLES) expect(TABLE_ORDER).toContain(t);
    expect(ATHLETE_TABLES.indexOf("Activity")).toBeLessThan(ATHLETE_TABLES.indexOf("TrainingSession"));
    expect(ATHLETE_TABLES.indexOf("Shoe")).toBeLessThan(ATHLETE_TABLES.indexOf("Activity"));
    expect(ATHLETE_TABLES.indexOf("TrainingWeek")).toBeLessThan(ATHLETE_TABLES.indexOf("TrainingSession"));
  });
});
