import { describe, it, expect } from "vitest";
import { riegel, pickReferenceRecord, formatRaceDistance } from "@/lib/race-prediction";

const HALF = 21097;
const FIVE_K = 5000;

describe("riegel", () => {
  it("returns the known time for the known distance", () => {
    expect(riegel(1500, FIVE_K, FIVE_K)).toBeCloseTo(1500, 5);
  });

  it("projects a 25:00 5K to a plausible half marathon", () => {
    const secs = riegel(25 * 60, FIVE_K, HALF);
    // Around 1h55 — the point is that it lands in the right order of magnitude.
    expect(secs).toBeGreaterThan(105 * 60);
    expect(secs).toBeLessThan(125 * 60);
  });

  it("guards against the unit slip that produced 5-second half marathons", () => {
    // Passing kilometres where metres are expected used to yield sub-second times.
    const correct = riegel(25 * 60, FIVE_K, HALF);
    expect(correct).toBeGreaterThan(60);
  });

  it("returns zero rather than NaN on empty input", () => {
    expect(riegel(0, FIVE_K, HALF)).toBe(0);
    expect(riegel(1500, 0, HALF)).toBe(0);
  });
});

describe("pickReferenceRecord", () => {
  const records = [
    { distance: 5000, timeSeconds: 1500 },
    { distance: 10000, timeSeconds: 3150 },
  ];

  it("picks the record nearest the target", () => {
    expect(pickReferenceRecord(records, HALF)!.distance).toBe(10000);
    expect(pickReferenceRecord(records, 5000)!.distance).toBe(5000);
  });

  it("skips records with no usable time or distance", () => {
    const out = pickReferenceRecord([{ distance: 5000, timeSeconds: 0 }, ...records], 5000);
    expect(out!.timeSeconds).toBe(1500);
  });

  it("returns null when there is nothing to work from", () => {
    expect(pickReferenceRecord([], HALF)).toBeNull();
  });
});

describe("formatRaceDistance", () => {
  it("reads as a distance, not a raw metre count", () => {
    expect(formatRaceDistance(5000)).toBe("5 km");
    expect(formatRaceDistance(10000)).toBe("10 km");
    expect(formatRaceDistance(21097)).toBe("21,1 km");
  });
});

describe("a referência que representa a forma actual", () => {
  // Os recordes reais do Pedro a 13/12/2026.
  const pedro = [
    { distance: 5000, timeSeconds: 1454 },   // 24:14
    { distance: 10000, timeSeconds: 2947 },  // 49:07
    { distance: 21097, timeSeconds: 7475 },  // 2:04:35, uma prova atípica
  ];
  const hms = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;

  it("deixa de deixar uma prova má ser a previsão para sempre", () => {
    // A regra antiga escolhia o recorde mais próximo — aos 21,1 km, a própria
    // meia maratona — e devolvia 2:04:35 como previsão de 2:04:35.
    const ref = pickReferenceRecord(pedro, 21097)!;
    expect(ref.distance).toBe(10000);
    expect(hms(riegel(ref.timeSeconds, ref.distance, 21097))).toBe("1:48");
  });

  it("arrasta a correcção para a maratona", () => {
    const ref = pickReferenceRecord(pedro, 42195)!;
    expect(ref.distance).toBe(10000);  // e não a meia de 2:04
  });

  it("não deixa um 5 km muito rápido prever uma maratona", () => {
    // 42195/5000 = 8.4x, demasiado esticado; 42195/10000 = 4.2x, aceitável.
    // Sem o limite, o 5 km a 20:00 ganharia por prever o tempo mais baixo.
    const so5e10 = [
      { distance: 5000, timeSeconds: 1200 },   // 20:00
      { distance: 10000, timeSeconds: 2947 },  // 49:07
    ];
    expect(pickReferenceRecord(so5e10, 42195)!.distance).toBe(10000);
  });

  it("deixa um 5 km falar de uma meia, que é 4,2x", () => {
    const so5 = [{ distance: 5000, timeSeconds: 1454 }];
    expect(pickReferenceRecord(so5, 21097)!.distance).toBe(5000);
  });

  it("respeita uma meia maratona que é mesmo a melhor marca", () => {
    // O caso que a regra antiga queria acertar, e que continua a acertar.
    const forte = [
      { distance: 10000, timeSeconds: 2947 },  // 49:07 -> prevê 1:48
      { distance: 21097, timeSeconds: 6000 },  // 1:40:00, mais forte
    ];
    expect(pickReferenceRecord(forte, 21097)!.distance).toBe(21097);
  });

  it("usa o que houver quando nada é comprido que chegue", () => {
    const so5 = [{ distance: 5000, timeSeconds: 1454 }];
    expect(pickReferenceRecord(so5, 42195)!.distance).toBe(5000);
  });

  it("continua a devolver nada quando não há recordes utilizáveis", () => {
    expect(pickReferenceRecord([], 21097)).toBeNull();
    expect(pickReferenceRecord([{ distance: 0, timeSeconds: 100 }], 21097)).toBeNull();
    expect(pickReferenceRecord([{ distance: 5000, timeSeconds: 0 }], 21097)).toBeNull();
  });
});
