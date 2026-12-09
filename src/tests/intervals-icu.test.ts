import { describe, it, expect, vi, afterEach } from "vitest";
import {
  buildWorkoutDescription,
  buildCalendarEvent,
  formatDuration,
  normalisePace,
  sanitiseSteps,
  renderSteps,
  replaceEvents,
  hasRunThresholdPace,
  paceMidSeconds,
  inferThresholdPace,
  zoneToPaceTarget,
  retargetToPace,
  type PlannedSession,
  nameForWatch,
  raceStepsOnly,
  readWatchDelivery,
  type WorkoutBlock,
} from "@/lib/intervals-icu";

const base: PlannedSession = {
  id: "abc123",
  name: "Intervalos VO2max",
  sport: "RUNNING",
  sessionType: "INTERVALS",
  date: new Date("2026-09-02T00:00:00Z"),
  plannedDuration: 55,
  plannedPace: null,
  warmup: "15min progressivo Z2.",
  mainSet: "5x3min Z5 com 2min de recuperação.",
  cooldown: "10min trote leve.",
};

describe("formatDuration", () => {
  it("uses the shapes Intervals.icu parses", () => {
    expect(formatDuration(600)).toBe("10m");
    expect(formatDuration(330)).toBe("5m30s");
    expect(formatDuration(45)).toBe("45s");
  });
});

describe("normalisePace", () => {
  it("passes through a well-formed pace", () => {
    expect(normalisePace("5:02/km")).toBe("5:02/km");
    expect(normalisePace("7:30 / mi")).toBe("7:30/mi");
  });

  it("finds a pace inside a longer phrase", () => {
    // Plans write "5:02/km nas repetições"; requiring the exact string threw
    // the target away and the session fell back to heart-rate zones.
    expect(normalisePace("5:02/km nas repetições")).toBe("5:02/km");
  });

  it("keeps a band as a range, slowest first", () => {
    expect(normalisePace("4:58-5:05/km")).toBe("5:05-4:58/km");
    expect(normalisePace("5:00-5:05/km, Z4 baixo")).toBe("5:05-5:00/km");
  });

  it("rejects anything it cannot trust as a target", () => {
    expect(normalisePace("confortável")).toBeNull();
    expect(normalisePace("Z4")).toBeNull();
    expect(normalisePace(null)).toBeNull();
  });
});

describe("buildWorkoutDescription", () => {
  it("emits a repeat block for an interval session", () => {
    expect(buildWorkoutDescription(base)).toBe(
      [
        "Warmup",
        "- 15m Z1 HR",
        "",
        "5x",
        "- 3m Z5 HR",
        "- 2m Z1 HR",
        "",
        "Cooldown",
        "- 10m Z1 HR",
      ].join("\n")
    );
  });

  it("targets an absolute pace when the session has one", () => {
    const out = buildWorkoutDescription({ ...base, plannedPace: "5:02/km" });
    expect(out).toContain("- 3m 5:02/km Pace");
    expect(out).not.toContain("Z5 HR");
  });

  it("keeps pace targets off non-running sessions", () => {
    const out = buildWorkoutDescription({
      ...base, sport: "CYCLING", plannedPace: "5:02/km",
    });
    expect(out).toContain("Z5 HR");
    expect(out).not.toContain("5:02/km");
  });

  it("omits the recovery step when the set states none", () => {
    const out = buildWorkoutDescription({ ...base, mainSet: "4x8min no limiar." });
    expect(out).toContain("4x\n- 8m Z5 HR\n");
    expect(out.match(/^- /gm)).toHaveLength(3); // warmup, work, cooldown
  });

  it("builds a continuous block when there are no reps", () => {
    const out = buildWorkoutDescription({
      ...base,
      sessionType: "EASY",
      plannedDuration: 40,
      warmup: null,
      mainSet: "40min contínuos Z2.",
      cooldown: null,
    });
    expect(out).toBe(
      ["Warmup", "- 6m Z1 HR", "", "- 30m Z2 HR", "", "Cooldown", "- 4m Z1 HR"].join("\n")
    );
  });

  it("keeps a recovery run as one easy block", () => {
    expect(buildWorkoutDescription({
      ...base, sessionType: "RECOVERY", plannedDuration: 30,
      warmup: null, mainSet: "30min muito leve.", cooldown: null,
    })).toBe("- 30m Z1 HR");
  });

  it("never emits a zero-length step", () => {
    const out = buildWorkoutDescription({
      ...base, sessionType: "EASY", plannedDuration: 5,
      warmup: null, mainSet: "5min.", cooldown: null,
    });
    expect(out).not.toMatch(/- 0[ms]/);
  });
});

describe("sanitiseSteps", () => {
  it("keeps a well-formed workout, including distance steps and repeats", () => {
    const out = sanitiseSteps([
      { name: "Aquecimento", steps: [{ duration: "10m", target: "Z1 HR" }] },
      { repeat: 4, steps: [{ duration: "80mtr", target: "4:30/km Pace" }, { duration: "45s", target: "Z1 HR" }] },
      { repeat: 2, steps: [{ duration: "10m", target: "5:05-4:58/km Pace" }, { duration: "3m", target: "Z1 HR" }] },
    ]);
    expect(out).toHaveLength(3);
    expect(out![1]).toMatchObject({ repeat: 4 });
    expect(out![2].steps[0].target).toBe("5:05-4:58/km Pace");
  });

  it("drops what Intervals.icu would not parse", () => {
    // These would otherwise be sent verbatim to someone's watch.
    const out = sanitiseSteps([
      { steps: [
        { duration: "10 minutos", target: "Z1 HR" },   // unit spelled out
        { duration: "4x80mtr", target: "Z2 HR" },      // a repeat smuggled into a duration
        { duration: "10m", target: "ritmo forte" },    // target not machine-readable
        { duration: "10m", target: "Z9 HR" },          // zone out of range
      ] },
    ]);
    expect(out).toHaveLength(1);
    // The two with a valid duration survive. Their unreadable targets fall back
    // to Z1 rather than being left blank: a step with no target gives the athlete
    // nothing on the watch, and appears to stop Intervals.icu reading further.
    expect(out![0].steps).toEqual([
      { duration: "10m", target: "Z1 HR" },
      { duration: "10m", target: "Z1 HR" },
    ]);
  });

  it("gives every step a target, including those that arrive without one", () => {
    const out = sanitiseSteps([{ steps: [{ duration: "2m" }, { duration: "30s" }] }]);
    expect(out![0].steps.every(s => s.target)).toBe(true);
  });

  it("ignores a repeat that is absent, one, or absurd", () => {
    expect(sanitiseSteps([{ repeat: 1, steps: [{ duration: "5m" }] }])![0].repeat).toBeUndefined();
    expect(sanitiseSteps([{ repeat: 99, steps: [{ duration: "5m" }] }])![0].repeat).toBeUndefined();
  });

  it("returns null when nothing survives", () => {
    expect(sanitiseSteps([{ steps: [{ duration: "uma hora" }] }])).toBeNull();
    expect(sanitiseSteps("não é um array")).toBeNull();
    expect(sanitiseSteps(null)).toBeNull();
  });
});

describe("renderSteps", () => {
  it("writes the line format Intervals.icu reads", () => {
    expect(renderSteps([
      { name: "Aquecimento", steps: [{ duration: "10m", target: "Z1 HR" }] },
      { repeat: 4, steps: [{ duration: "80mtr", target: "4:30/km Pace" }, { duration: "45s", target: "Z1 HR" }] },
      { name: "Arrefecimento", steps: [{ duration: "8m" }] },
    ])).toBe(
      [
        "Aquecimento",
        "- 10m Z1 HR",
        "",
        "4x",
        "- 80mtr 4:30/km Pace",
        "- 45s Z1 HR",
        "",
        "Arrefecimento",
        "- 8m",
      ].join("\n")
    );
  });
});

describe("buildWorkoutDescription with declared steps", () => {
  it("uses the structure rather than parsing the prose", () => {
    // The strides here exist only in the structure: the prose route flattens a
    // warmup to a single block and loses them.
    const out = buildWorkoutDescription({
      ...base,
      steps: [
        { name: "Aquecimento", steps: [{ duration: "10m", target: "Z1 HR" }] },
        { repeat: 4, steps: [{ duration: "80mtr", target: "4:30/km Pace" }] },
        { repeat: 2, steps: [{ duration: "10m", target: "5:02/km Pace" }, { duration: "3m", target: "Z1 HR" }] },
      ],
    });
    expect(out).toContain("4x\n- 80mtr 4:30/km Pace");
    expect(out).toContain("2x\n- 10m 5:02/km Pace");
  });

  it("falls back to the prose when the structure is unusable", () => {
    const out = buildWorkoutDescription({ ...base, steps: [{ steps: [{ duration: "meia hora" }] }] });
    expect(out).toContain("5x"); // from parsing base.mainSet
  });
});

describe("paceMidSeconds", () => {
  it("reads a single pace and the middle of a range", () => {
    expect(paceMidSeconds("5:00/km")).toBe(300);
    expect(paceMidSeconds("5:10-4:50/km")).toBe(300);
    expect(paceMidSeconds("5:02/km nas repetições")).toBe(302);
  });

  it("converts a mile pace to the kilometre it stands for", () => {
    expect(Math.round(paceMidSeconds("8:03/mi")!)).toBe(300);
  });

  it("has nothing to read in prose", () => {
    expect(paceMidSeconds("confortável")).toBeNull();
    expect(paceMidSeconds(null)).toBeNull();
  });
});

describe("inferThresholdPace", () => {
  const session = (sessionType: string, plannedPace: string | null) =>
    ({ sport: "RUNNING", sessionType, plannedPace });

  it("takes the athlete's own threshold when they have stated one", () => {
    expect(inferThresholdPace("5:30/km", [session("EASY", "6:00/km")])).toBe(330);
  });

  it("reads it back out of the plan when they have not", () => {
    // A tempo session run at 5:02 is Z4, which sits at 1.015x threshold.
    const t = inferThresholdPace(null, [
      session("TEMPO", "5:02/km"),
      session("EASY", "6:20/km"),
      session("RECOVERY", "7:15/km"),
    ]);
    expect(Math.round(t!)).toBe(308);
  });

  it("ignores what it cannot place: other sports, paceless sessions, nonsense", () => {
    expect(inferThresholdPace(null, [
      { sport: "CYCLING", sessionType: "TEMPO", plannedPace: "5:00/km" },
      session("EASY", null),
      session("EASY", "0:30/km"), // implies a 24s/km threshold
    ])).toBeNull();
  });

  it("falls back to the plan when the stated threshold is not a pace", () => {
    expect(Math.round(inferThresholdPace("rápido", [session("TEMPO", "5:02/km")])!)).toBe(298);
  });
});

describe("zoneToPaceTarget", () => {
  it("expands a zone into the band it stands for", () => {
    expect(zoneToPaceTarget("Z2 HR", 300)).toBe("6:36-5:45/km Pace");
    expect(zoneToPaceTarget("Z5 HR", 300)).toBe("4:57-4:30/km Pace");
  });

  it("leaves a target that is already a pace alone", () => {
    expect(zoneToPaceTarget("5:02/km Pace", 300)).toBe("5:02/km Pace");
  });
});

describe("retargetToPace", () => {
  it("converts every heart-rate step, keeping structure and paces intact", () => {
    expect(retargetToPace([
      { name: "Aquecimento", steps: [{ duration: "10m", target: "Z1 HR" }] },
      { repeat: 2, steps: [
        { duration: "10m", target: "5:02/km Pace" },
        { duration: "5m", target: "Z1 HR" },
      ] },
    ], 300)).toEqual([
      { name: "Aquecimento", steps: [{ duration: "10m", target: "7:30-6:15/km Pace" }] },
      { repeat: 2, steps: [
        { duration: "10m", target: "5:02/km Pace" },
        { duration: "5m", target: "7:30-6:15/km Pace" },
      ] },
    ]);
  });
});

describe("buildWorkoutDescription with a pace reference", () => {
  // The session the athlete ran on 2 September: twelve steps, two of which
  // carried a pace. The watch guided by heart rate for the other ten and only
  // reported the pace once each was over.
  const tempo: PlannedSession = {
    ...base,
    sessionType: "TEMPO",
    steps: [
      { name: "Aquecimento", steps: [{ duration: "7m", target: "Z2 HR" }] },
      { repeat: 2, steps: [
        { duration: "10m", target: "5:02/km Pace" },
        { duration: "5m", target: "Z1 HR" },
      ] },
      { name: "Arrefecimento", steps: [{ duration: "10m", target: "Z1 HR" }] },
    ],
  };

  it("leaves no step guiding by heart rate", () => {
    const out = buildWorkoutDescription(tempo, 308);
    expect(out).not.toContain("HR");
    expect(out.match(/^- .*Pace$/gm)).toHaveLength(4);
  });

  it("keeps heart rate when there is no reference to convert against", () => {
    expect(buildWorkoutDescription(tempo)).toContain("Z2 HR");
  });

  it("keeps heart rate off running's units for other sports", () => {
    // 5:00/km on a bike is a number about nothing.
    expect(buildWorkoutDescription({ ...tempo, sport: "CYCLING" }, 308)).toContain("Z2 HR");
  });

  it("converts the prose fallback too, warmup and cooldown included", () => {
    const out = buildWorkoutDescription({ ...base, steps: undefined }, 300);
    expect(out).not.toContain("HR");
    expect(out).toContain("- 15m 7:30-6:15/km Pace"); // warmup, was Z1 HR
  });

  it("refuses a reference pace that cannot be right", () => {
    expect(buildWorkoutDescription(tempo, 12)).toContain("Z2 HR");
  });
});

describe("replaceEvents", () => {
  afterEach(() => vi.unstubAllGlobals());

  const events = [
    buildCalendarEvent({ ...base, id: "aaa", date: new Date("2026-09-10T00:00:00Z") }),
    buildCalendarEvent({ ...base, id: "bbb", date: new Date("2026-09-12T00:00:00Z") }),
  ];

  /** Records every call, answering the listing with `calendar`. */
  function stubFetch(calendar: unknown[], postOk = true) {
    const calls: Array<{ url: string; method: string }> = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET" });
      if (url.includes("?oldest=")) return { ok: true, json: async () => calendar };
      return { ok: postOk, json: async () => ({}), text: async () => "" };
    }));
    return calls;
  }

  it("deletes our own events before writing them again", async () => {
    // Intervals.icu exports to Garmin on create, not on update: without the
    // delete, a corrected workout never reaches the watch.
    const calls = stubFetch([
      { id: 111, external_id: "trainai-aaa" },
      { id: 222, external_id: "trainai-bbb" },
    ]);

    expect(await replaceEvents("k", "i1", events)).toEqual({ ok: true, count: 2 });
    expect(calls.filter(c => c.method === "DELETE").map(c => c.url)).toEqual([
      "https://intervals.icu/api/v1/athlete/i1/events/111",
      "https://intervals.icu/api/v1/athlete/i1/events/222",
    ]);
    expect(calls.at(-1)!.method).toBe("POST");
  });

  it("leaves everything the athlete planned themselves alone", async () => {
    const calls = stubFetch([
      { id: 111, external_id: "trainai-aaa" },
      { id: 333, external_id: "sometrainer-xyz" }, // another app's
      { id: 444 },                                 // written by hand
    ]);

    await replaceEvents("k", "i1", events);
    expect(calls.filter(c => c.method === "DELETE")).toHaveLength(1);
  });

  it("still writes the week when the calendar cannot be read", async () => {
    // Losing the re-export is bad; losing the week is worse.
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.includes("?oldest=")
        ? { ok: false, json: async (): Promise<unknown> => null }
        : { ok: true, json: async (): Promise<unknown> => ({}), text: async () => "" }
    ));
    expect(await replaceEvents("k", "i1", events)).toEqual({ ok: true, count: 2 });
  });

  it("reports a failed write", async () => {
    stubFetch([], false);
    expect(await replaceEvents("k", "i1", events)).toMatchObject({ ok: false });
  });

  it("touches nothing when there is nothing to send", async () => {
    const calls = stubFetch([]);
    expect(await replaceEvents("k", "i1", [])).toEqual({ ok: true, count: 0 });
    expect(calls).toHaveLength(0);
  });
});

describe("hasRunThresholdPace", () => {
  afterEach(() => vi.unstubAllGlobals());

  const settings = (groups: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => groups })));

  it("reads the running group, not the swimming one", async () => {
    settings([
      { types: ["Swim"], threshold_pace: 0.83 },
      { types: ["Run", "TrailRun"], threshold_pace: null },
    ]);
    expect(await hasRunThresholdPace("k", "i1")).toBe(false);

    settings([{ types: ["Run"], threshold_pace: 3.24 }]);
    expect(await hasRunThresholdPace("k", "i1")).toBe(true);
  });

  it("says nothing rather than raising a false alarm", async () => {
    settings([{ types: ["Ride"], ftp: 250 }]);
    expect(await hasRunThresholdPace("k", "i1")).toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => null })));
    expect(await hasRunThresholdPace("k", "i1")).toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await hasRunThresholdPace("k", "i1")).toBeNull();
  });
});

describe("buildCalendarEvent", () => {
  it("maps the session on to the event fields", () => {
    const event = buildCalendarEvent(base);
    expect(event).toMatchObject({
      category: "WORKOUT",
      type: "Run",
      name: "Intervalos VO2max",
      start_date_local: "2026-09-02T00:00:00",
      external_id: "trainai-abc123",
    });
  });

  it("maps sports to Intervals.icu activity types", () => {
    expect(buildCalendarEvent({ ...base, sport: "CYCLING" }).type).toBe("Ride");
    expect(buildCalendarEvent({ ...base, sport: "SWIMMING" }).type).toBe("Swim");
  });

  it("keys the event on the session so re-pushing updates rather than duplicates", () => {
    expect(buildCalendarEvent(base).external_id).toBe(buildCalendarEvent({ ...base, name: "Outro nome" }).external_id);
  });
});

describe("nameForWatch", () => {
  it("tira a marca interna que só serve na app", () => {
    // No relógio lê-se o nome e pouco mais; "[Adaptado]" gasta duas palavras
    // a dizer algo que só faz sentido com o ecrã da app à frente.
    expect(nameForWatch("[Adaptado] Corrida Fácil Z2")).toBe("Corrida Fácil Z2");
    expect(nameForWatch("[adaptado]  Longo Aeróbico")).toBe("Longo Aeróbico");
    expect(nameForWatch("[Modificado] Tempo Contínuo")).toBe("Tempo Contínuo");
  });

  it("deixa em paz um nome normal", () => {
    expect(nameForWatch("Intervalos 1000m — Ritmo 10K")).toBe("Intervalos 1000m — Ritmo 10K");
    // Parênteses retos no meio não são marca nossa.
    expect(nameForWatch("Longo [progressivo]")).toBe("Longo [progressivo]");
  });

  it("nunca devolve um nome vazio", () => {
    expect(nameForWatch("[Adaptado]")).toBe("[Adaptado]");
  });
});

describe("raceStepsOnly", () => {
  // A estrutura real do evento de 12 de dezembro de 2026: 13.2 km, dos quais
  // 10 são a prova. Enviado inteiro, o relógio pede o aquecimento depois do
  // tiro de partida e a atividade que chega ao Strava é uma só, de 13 km a
  // ritmo misturado — nenhum recorde pessoal aos 10 km seria detetado.
  const PROVA: WorkoutBlock[] = [
    {
      name: "Aquecimento",
      steps: [
        { duration: "10m", target: "6:50-6:20/km Pace" },
        { duration: "60mtr", target: "4:50/km Pace" },
        { duration: "1m", target: "6:50-6:30/km Pace" },
        { duration: "60mtr", target: "4:40/km Pace" },
        { duration: "1m", target: "6:50-6:30/km Pace" },
        { duration: "2m", target: "7:00-6:30/km Pace" },
      ],
    },
    { name: "Fase 1 — Controlo", steps: [{ duration: "3km", target: "4:52-4:50/km Pace" }] },
    { name: "Fase 2 — Ritmo de Prova", steps: [{ duration: "4km", target: "4:50-4:46/km Pace" }] },
    { name: "Fase 3 — Aceleração Final", steps: [{ duration: "2km", target: "4:46-4:40/km Pace" }] },
    { name: "Sprint Final", steps: [{ duration: "1km", target: "4:40-4:20/km Pace" }] },
    { name: "Arrefecimento", steps: [{ duration: "5m", target: "7:27-7:00/km Pace" }] },
  ];

  it("deixa no relógio só a prova", () => {
    const r = raceStepsOnly(PROVA, 10);
    expect(r.map(b => b.name)).toEqual([
      "Fase 1 — Controlo", "Fase 2 — Ritmo de Prova", "Fase 3 — Aceleração Final", "Sprint Final",
    ]);
  });

  it("reconhece as outras formas de dizer aquecimento e arrefecimento", () => {
    const r = raceStepsOnly(
      [
        { name: "Ativação", steps: [{ duration: "10m" }] },
        { name: "Warm-up", steps: [{ duration: "5m" }] },
        { name: "Prova", steps: [{ duration: "10km" }] },
        { name: "Retorno à calma", steps: [{ duration: "5m" }] },
        { name: "Cool down", steps: [{ duration: "3m" }] },
      ],
      10
    );
    expect(r.map(b => b.name)).toEqual(["Prova"]);
  });

  it("não corta nada quando não há nada a cortar", () => {
    const so = [PROVA[1], PROVA[2], PROVA[3], PROVA[4]];
    expect(raceStepsOnly(so, 10)).toBe(so);
  });

  it("não corta tudo quando os blocos são todos aquecimento", () => {
    // Uma prova sem fases declaradas: o que sobra é nada, e nada no relógio é
    // pior do que um aquecimento a mais.
    const todos = [PROVA[0], PROVA[5]];
    expect(raceStepsOnly(todos, 10)).toBe(todos);
  });

  it("recua quando o que sobra não tem a distância da prova", () => {
    // O corte só é seguro se o que fica for reconhecivelmente a prova. Aqui
    // sobram 3 km de uma prova de 10: alguém escreveu a estrutura de outra
    // maneira e cortar seria mandar o atleta parar ao terceiro quilómetro.
    const mal: WorkoutBlock[] = [
      PROVA[0],
      { name: "Bloco", steps: [{ duration: "3km", target: "4:50/km Pace" }] },
      PROVA[5],
    ];
    expect(raceStepsOnly(mal, 10)).toBe(mal);
  });

  it("aceita a margem de quem escreve 10 km como 9.8 ou 10.5", () => {
    const quase: WorkoutBlock[] = [
      PROVA[0],
      { name: "Prova", steps: [{ duration: "9km" }, { duration: "800mtr" }] },
      PROVA[5],
    ];
    expect(raceStepsOnly(quase, 10).map(b => b.name)).toEqual(["Prova"]);
  });

  it("conta as repetições ao medir o que sobra", () => {
    const voltas: WorkoutBlock[] = [
      PROVA[0],
      { name: "5 voltas", repeat: 5, steps: [{ duration: "2km" }] },
      PROVA[5],
    ];
    expect(raceStepsOnly(voltas, 10).map(b => b.name)).toEqual(["5 voltas"]);
  });

  it("corta uma prova escrita em tempo, que não tem distância a comparar", () => {
    const porTempo: WorkoutBlock[] = [
      PROVA[0],
      { name: "Prova", steps: [{ duration: "48m", target: "4:48/km Pace" }] },
      PROVA[5],
    ];
    expect(raceStepsOnly(porTempo, 10).map(b => b.name)).toEqual(["Prova"]);
  });

  it("corta mesmo sem distância planeada, por não ter com que discordar", () => {
    expect(raceStepsOnly(PROVA, null)).toHaveLength(4);
  });
});

describe("buildWorkoutDescription no dia da prova", () => {
  const PROVA = [
    { name: "Aquecimento", steps: [{ duration: "10m", target: "Z1 HR" }] },
    { name: "Fase 1", steps: [{ duration: "5km", target: "4:50/km Pace" }] },
    { name: "Fase 2", steps: [{ duration: "5km", target: "4:40/km Pace" }] },
    { name: "Arrefecimento", steps: [{ duration: "5m", target: "Z1 HR" }] },
  ];

  it("manda para o relógio a prova e nada mais", () => {
    const out = buildWorkoutDescription({
      ...base, sessionType: "RACE", name: "PROVA — São Silvestre 10K",
      plannedDistance: 10, steps: PROVA,
    });
    expect(out).toBe(["Fase 1", "- 5km 4:50/km Pace", "", "Fase 2", "- 5km 4:40/km Pace"].join("\n"));
    expect(out).not.toContain("Aquecimento");
    expect(out).not.toContain("Arrefecimento");
  });

  it("não mexe num treino que não é prova", () => {
    // Num treino normal o aquecimento no relógio é útil: é ele que diz quando
    // começa o bloco. Só na prova é que o tiro de partida manda.
    const out = buildWorkoutDescription({
      ...base, sessionType: "TEMPO", plannedDistance: 10, steps: PROVA,
    });
    expect(out).toContain("Aquecimento");
    expect(out).toContain("Arrefecimento");
  });

  it("continua a converter as zonas em ritmo na prova", () => {
    const out = buildWorkoutDescription(
      { ...base, sessionType: "RACE", plannedDistance: 10,
        steps: [...PROVA.slice(0, 1), { name: "Prova", steps: [{ duration: "10km", target: "Z4 HR" }] }, PROVA[3]] },
      290
    );
    expect(out).toContain("Prova");
    expect(out).not.toContain("Z4 HR");
    expect(out).not.toContain("Aquecimento");
  });
});

describe("readWatchDelivery", () => {
  // A falha que manda as pessoas de volta ao guia: a chave é válida, os
  // eventos chegam ao calendário do Intervals, o envio diz que correu bem — e
  // o relógio fica vazio, porque a caixa que autoriza o Intervals a escrever
  // no aparelho nunca foi marcada. Os nomes dos campos foram lidos de uma
  // conta a funcionar, não adivinhados: o do Garmin leva prefixo icu_ e os
  // outros não.
  const LIGADO = {
    icu_garmin_training: true, icu_garmin_health: true, icu_garmin_sync_activities: true,
    icu_garmin_upload_workouts: true,
    coros_user_id: null, coros_upload_workouts: false,
    suunto_user_id: null, suunto_upload_workouts: null,
    wahoo_user_id: null, wahoo_upload_workouts: false,
    zwift_user_id: null, zwift_upload_workouts: false,
  };

  it("vê o relógio que está a receber", () => {
    expect(readWatchDelivery(LIGADO)).toEqual({ receiving: ["Garmin"], silent: [] });
  });

  it("não fala de marcas que o atleta não tem", () => {
    // Com a COROS, a Suunto, a Wahoo e o Zwift todas a falso por nunca terem
    // sido ligadas, dizer-lhe que "a COROS não recebe treinos" seria mandá-lo
    // procurar uma definição de um aparelho que não existe.
    const r = readWatchDelivery(LIGADO)!;
    expect(r.silent).toEqual([]);
    expect(JSON.stringify(r)).not.toContain("COROS");
  });

  it("apanha a marca ligada com o envio desligado", () => {
    const r = readWatchDelivery({ ...LIGADO, icu_garmin_upload_workouts: false });
    expect(r).toEqual({ receiving: [], silent: ["Garmin"] });
  });

  it("reconhece a ligação do Garmin por qualquer um dos seus sinais", () => {
    // Quem só sincroniza atividades tem training e health a falso.
    const r = readWatchDelivery({
      ...LIGADO, icu_garmin_upload_workouts: false,
      icu_garmin_training: false, icu_garmin_health: false,
    });
    expect(r).toEqual({ receiving: [], silent: ["Garmin"] });
  });

  it("vê as outras marcas pelo user_id, que só existe depois de ligadas", () => {
    const r = readWatchDelivery({
      ...LIGADO, icu_garmin_training: false, icu_garmin_health: false,
      icu_garmin_sync_activities: false, icu_garmin_upload_workouts: false,
      coros_user_id: "1234", coros_upload_workouts: false,
    });
    expect(r).toEqual({ receiving: [], silent: ["COROS"] });
  });

  it("conta mais do que um relógio a receber", () => {
    const r = readWatchDelivery({ ...LIGADO, wahoo_user_id: "99", wahoo_upload_workouts: true });
    expect(r?.receiving).toEqual(["Garmin", "Wahoo"]);
  });

  it("diz nada quando ninguém está ligado, que não é o mesmo que estar mal", () => {
    const r = readWatchDelivery({
      icu_garmin_training: false, icu_garmin_health: false, icu_garmin_sync_activities: false,
      icu_garmin_upload_workouts: false, coros_upload_workouts: false,
      suunto_upload_workouts: false, wahoo_upload_workouts: false, zwift_upload_workouts: false,
    });
    expect(r).toEqual({ receiving: [], silent: [] });
  });

  it("devolve null quando não reconhece a resposta, em vez de a dar por vazia", () => {
    // Se o Intervals mudar os nomes dos campos, a resposta passa a parecer um
    // atleta sem relógio nenhum. Não dizer nada é melhor do que avisar toda a
    // gente de um defeito que não têm.
    expect(readWatchDelivery({ id: "i123", name: "Alguém" })).toBeNull();
    expect(readWatchDelivery(null)).toBeNull();
    expect(readWatchDelivery("não é um atleta")).toBeNull();
    expect(readWatchDelivery([])).toBeNull();
  });

  it("não lê um valor que não seja exatamente true como autorização", () => {
    // O campo chega a null em marcas nunca tocadas; "truthy" não serve aqui.
    const r = readWatchDelivery({ ...LIGADO, icu_garmin_upload_workouts: "yes" });
    expect(r?.receiving).toEqual([]);
  });
});
