import { describe, it, expect } from "vitest";
import {
  dueToday, nextRun, humanSize, weekdayName, DEFAULT_CONFIG, CRON_HOUR_UTC,
} from "@/lib/backup-schedule";

const config = (extra: Partial<typeof DEFAULT_CONFIG> = {}) => ({ ...DEFAULT_CONFIG, ...extra });

// 2026-12-11 é uma sexta-feira.
const sexta = new Date("2026-12-11T03:00:00Z");
const segunda = new Date("2026-12-14T03:00:00Z");

describe("dueToday", () => {
  it("não faz nada enquanto estiver desligada", () => {
    const r = dueToday(config({ enabled: false, frequency: "DAILY" }), sexta);
    expect(r.due).toBe(false);
    expect(r.reason).toContain("desligada");
  });

  it("corre todos os dias quando é diária", () => {
    expect(dueToday(config({ enabled: true, frequency: "DAILY" }), sexta).due).toBe(true);
    expect(dueToday(config({ enabled: true, frequency: "DAILY" }), segunda).due).toBe(true);
  });

  it("corre só no dia marcado quando é semanal", () => {
    const c = config({ enabled: true, frequency: "WEEKLY", weekday: 1 }); // segunda
    expect(dueToday(c, segunda).due).toBe(true);
    expect(dueToday(c, sexta).due).toBe(false);
  });

  it("explica por que não correu, para não se confundir com uma avaria", () => {
    const r = dueToday(config({ enabled: true, frequency: "WEEKLY", weekday: 1 }), sexta);
    expect(r.reason).toContain("sexta-feira");
    expect(r.reason).toContain("segunda-feira");
  });

  it("trata domingo como 0, e não como 7", () => {
    const domingo = new Date("2026-12-13T03:00:00Z");
    expect(dueToday(config({ enabled: true, frequency: "WEEKLY", weekday: 0 }), domingo).due).toBe(true);
  });

  it("perante uma frequência estragada faz uma cópia semanal, não nenhuma", () => {
    // Uma configuração corrompida não deve calar as cópias em silêncio.
    const r = dueToday(config({ enabled: true, frequency: "LUNAR", weekday: 3 }), segunda);
    expect(r.due).toBe(true);
    expect(r.reason).toContain("não reconhecida");
  });
});

describe("nextRun", () => {
  it("não promete nada quando está desligada", () => {
    expect(nextRun(config({ enabled: false }), sexta)).toBeNull();
  });

  it("marca a hora do cron, não a hora a que se perguntou", () => {
    const d = nextRun(config({ enabled: true, frequency: "DAILY" }), new Date("2026-12-11T10:30:00Z"))!;
    expect(d.getUTCHours()).toBe(CRON_HOUR_UTC);
    expect(d.getUTCMinutes()).toBe(0);
  });

  it("salta para amanhã quando a hora de hoje já passou", () => {
    const d = nextRun(config({ enabled: true, frequency: "DAILY" }), new Date("2026-12-11T10:00:00Z"))!;
    expect(d.toISOString().slice(0, 10)).toBe("2026-12-12");
  });

  it("aterra no dia da semana escolhido", () => {
    const d = nextRun(config({ enabled: true, frequency: "WEEKLY", weekday: 1 }), new Date("2026-12-11T10:00:00Z"))!;
    expect(d.getUTCDay()).toBe(1);
    expect(d.toISOString().slice(0, 10)).toBe("2026-12-14");
  });

  it("não devolve o passado quando hoje é o dia certo mas a hora passou", () => {
    const agora = new Date("2026-12-14T10:00:00Z"); // segunda, depois das 03:00
    const d = nextRun(config({ enabled: true, frequency: "WEEKLY", weekday: 1 }), agora)!;
    expect(d.getTime()).toBeGreaterThan(agora.getTime());
    expect(d.getUTCDay()).toBe(1);
  });
});

describe("apresentação", () => {
  it("escreve os tamanhos como se leem", () => {
    expect(humanSize(512)).toBe("512 B");
    expect(humanSize(2048)).toBe("2 KB");
    expect(humanSize(3_900_000)).toBe("3.7 MB");
  });

  it("nomeia os dias, incluindo um número fora do intervalo", () => {
    expect(weekdayName(0)).toBe("domingo");
    expect(weekdayName(6)).toBe("sábado");
    expect(weekdayName(7)).toBe("domingo");
    expect(weekdayName(-1)).toBe("sábado");
  });
});
