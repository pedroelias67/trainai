import { describe, it, expect } from "vitest";
import { dayWithWeekday, formatWeekReview, reviewWeek, type ActivityRow, type PlannedRow } from "@/lib/week-review";

// A semana real de 16 a 22 de novembro de 2026, que deu origem a isto.
const sessao = (over: Partial<PlannedRow>): PlannedRow => ({
  id: "s", date: new Date("2026-11-18T00:00:00Z"), sessionType: "EASY", name: "Sessão",
  sport: "RUNNING", plannedDistance: 5, plannedDuration: 35, plannedPace: "6:45/km",
  warmup: null, mainSet: null, cooldown: null,
  completed: false, activityId: null, ...over,
});

const atividade = (over: Partial<ActivityRow>): ActivityRow => ({
  id: "a", date: new Date("2026-11-18T09:11:00Z"), name: "Corrida matinal", sport: "RUNNING",
  distance: 9500, duration: 3100, avgHR: 155, avgPace: "5:26/km", trainingLoad: null, ...over,
});

describe("reviewWeek", () => {
  it("mantém o emparelhamento que a app já tinha feito", () => {
    // O defeito: a análise recebia duas listas soltas e concluía que os
    // intervalos não tinham sido feitos, porque a corrida se chamava
    // "Corrida matinal" e não "Intervalos".
    const r = reviewWeek(
      [sessao({ id: "s1", sessionType: "INTERVALS", name: "Intervalos 5x600m", completed: true, activityId: "a1" })],
      [atividade({ id: "a1" })]
    );

    expect(r.sessions[0].done).toMatchObject({ distanceKm: 9.5, avgPace: "5:26/km", avgHR: 155 });
    expect(r.extra).toEqual([]);
  });

  it("diz o dia da semana, que antes não ia de todo", () => {
    const r = reviewWeek([sessao({ date: new Date("2026-11-18T00:00:00Z") })], []);
    expect(r.sessions[0].day).toBe("quarta-feira, 2026-11-18");
  });

  it("marca como não feita só o que não foi feito", () => {
    const r = reviewWeek(
      [
        sessao({ id: "s1", name: "Feita", completed: true, activityId: "a1" }),
        sessao({ id: "s2", name: "Por fazer", date: new Date("2026-11-21T00:00:00Z") }),
      ],
      [atividade({ id: "a1" })]
    );
    expect(r.sessions.find(s => s.name === "Feita")!.done).not.toBeNull();
    expect(r.sessions.find(s => s.name === "Por fazer")!.done).toBeNull();
  });

  it("aceita uma sessão marcada à mão, sem atividade ligada", () => {
    // O atleta disse que a fez. Chamar-lhe não feita seria contradizê-lo.
    const r = reviewWeek([sessao({ completed: true, activityId: null })], []);
    expect(r.sessions[0].done).toEqual({});
  });

  it("separa o treino que não estava no plano", () => {
    const r = reviewWeek(
      [sessao({ id: "s1", completed: true, activityId: "a1" })],
      [atividade({ id: "a1" }), atividade({ id: "a2", date: new Date("2026-11-15T10:31:00Z"), distance: 6300, avgPace: "6:46/km" })]
    );
    expect(r.extra).toHaveLength(1);
    expect(r.extra[0]).toMatchObject({ day: "domingo, 2026-11-15", distanceKm: 6.3 });
  });

  it("ordena as sessões pelo dia", () => {
    const r = reviewWeek(
      [
        sessao({ id: "s2", name: "Sábado", date: new Date("2026-11-21T00:00:00Z") }),
        sessao({ id: "s1", name: "Segunda", date: new Date("2026-11-16T00:00:00Z") }),
      ],
      []
    );
    expect(r.sessions.map(s => s.name)).toEqual(["Segunda", "Sábado"]);
  });
});

describe("formatWeekReview", () => {
  const revista = () =>
    reviewWeek(
      [
        sessao({ id: "s1", sessionType: "INTERVALS", name: "Intervalos 5x600m", plannedDistance: 6,
                 plannedPace: "4:35/km", completed: true, activityId: "a1" }),
        sessao({ id: "s2", name: "Corrida Fácil Z2", date: new Date("2026-11-21T00:00:00Z") }),
      ],
      [atividade({ id: "a1" }), atividade({ id: "a2", date: new Date("2026-11-15T10:31:00Z"), distance: 6300 })]
    );

  it("conta as realizadas e diz o que foi corrido em cada uma", () => {
    const t = formatWeekReview(revista());
    expect(t).toContain("1 de 2 realizadas");
    expect(t).toContain('quarta-feira, 2026-11-18 — INTERVALS "Intervalos 5x600m"');
    expect(t).toContain("FEITO: 9.5 km");
  });

  it("marca claramente o que ficou por fazer", () => {
    expect(formatWeekReview(revista())).toContain("NÃO FEITO");
  });

  it("proíbe o modelo de refazer o emparelhamento", () => {
    // A instrução é o que impede a conclusão errada a partir dos nomes.
    const t = formatWeekReview(revista());
    expect(t).toContain("Não voltes a emparelhar");
    expect(t).toContain("seja qual");
  });

  it("apresenta o treino extra como extra, não como falha", () => {
    const t = formatWeekReview(revista());
    expect(t).toContain("não é incumprimento");
  });

  it("omite a secção de extras quando não há nenhum", () => {
    const t = formatWeekReview(reviewWeek([sessao({ completed: true, activityId: "a1" })], [atividade({ id: "a1" })]));
    expect(t).not.toContain("FORA DO PLANO");
  });
});

describe("o bloco principal e os splits", () => {
  // A quarta-feira de 2 de dezembro de 2026, que deu origem a isto. O plano
  // pedia "3 km contínuos a 5:00/km" entre aquecimento e arrefecimento, e o
  // campo plannedPace guarda 5:00/km contra os 6 km da sessão inteira. A
  // análise comparou o alvo do bloco com a média do treito todo (5:13/km) e
  // escreveu que o atleta tinha ficado aquém — quando os km do bloco foram
  // 4:25, 4:32 e 4:55, ou seja 23 segundos ABAIXO do alvo.
  const quarta = () =>
    reviewWeek(
      [sessao({
        id: "tempo", date: new Date("2026-12-02T00:00:00Z"), sessionType: "TEMPO",
        name: "Tempo Curto Afinação", plannedDistance: 6, plannedDuration: 40,
        plannedPace: "5:00/km", completed: true, activityId: "corrida",
        warmup: "10 minutos em Z2 a 6:40/km seguidos de 4 strides.",
        mainSet: "3 km contínuos a 5:00/km — ritmo de limiar.",
        cooldown: "10 minutos em Z1-Z2 a 6:50-7:00/km.",
      })],
      [atividade({
        id: "corrida", date: new Date("2026-12-02T08:00:00Z"), name: "Corrida matinal",
        distance: 6460, duration: 2040, avgHR: 152, avgPace: "5:13/km",
        splits: [
          { km: 1, pace: "5:34/km", hr: 134 }, { km: 2, pace: "6:06/km", hr: 147 },
          { km: 3, pace: "5:25/km", hr: 149 }, { km: 4, pace: "4:25/km", hr: 161 },
          { km: 5, pace: "4:32/km", hr: 163 }, { km: 6, pace: "4:55/km", hr: 164 },
          { km: 7, pace: "5:57/km", hr: 152 },
        ],
      })]
    );

  it("leva o bloco principal, para o alvo não parecer da sessão inteira", () => {
    const t = formatWeekReview(quarta());
    expect(t).toContain("BLOCO PRINCIPAL pedido: 3 km contínuos a 5:00/km");
    expect(t).toContain("aquecimento pedido:");
    expect(t).toContain("arrefecimento pedido:");
  });

  it("leva o ritmo km a km, que é onde o bloco se vê", () => {
    const t = formatWeekReview(quarta());
    expect(t).toContain("km4 4:25/km FC161");
    expect(t).toContain("km5 4:32/km FC163");
    expect(t).toContain("km6 4:55/km FC164");
  });

  it("diz que a média não é o critério, e porquê nos dois sentidos", () => {
    const t = formatWeekReview(quarta());
    expect(t).toContain("nunca pela média");
    expect(t).toContain("excesso de intensidade");
  });

  it("marca a média como média, para não ser lida como ritmo do bloco", () => {
    expect(formatWeekReview(quarta())).toContain("média 5:13/km");
  });

  it("ordena os splits por quilómetro mesmo que cheguem trocados", () => {
    const r = reviewWeek(
      [sessao({ id: "s1", completed: true, activityId: "a1" })],
      [atividade({ id: "a1", splits: [{ km: 3, pace: "5:00/km", hr: 150 }, { km: 1, pace: "6:00/km", hr: 130 }] })]
    );
    expect(r.sessions[0].done?.splits?.map(s => s.km)).toEqual([1, 3]);
  });

  it("aguenta splits em falta ou com lixo lá dentro", () => {
    const semNada = reviewWeek([sessao({ id: "s1", completed: true, activityId: "a1" })],
      [atividade({ id: "a1", splits: null })]);
    expect(semNada.sessions[0].done?.splits).toBeUndefined();

    const comLixo = reviewWeek([sessao({ id: "s1", completed: true, activityId: "a1" })],
      [atividade({ id: "a1", splits: [{ km: 1, pace: "5:00/km", hr: null }, null, "não é um split", { semKm: true }] })]);
    expect(comLixo.sessions[0].done?.splits).toHaveLength(1);
    expect(() => formatWeekReview(comLixo)).not.toThrow();
  });

  it("não inventa estrutura quando a sessão não tem nenhuma", () => {
    const t = formatWeekReview(reviewWeek([sessao({ completed: true, activityId: "a1" })], [atividade({ id: "a1", splits: null })]));
    // Os prefixos das linhas da sessão, não as palavras soltas: o bloco de
    // instruções no fim fala sempre de "BLOCO PRINCIPAL" e de "ritmo km a km".
    expect(t).not.toContain("BLOCO PRINCIPAL pedido:");
    expect(t).not.toContain("ritmo km a km:");
  });
});

describe("dayWithWeekday", () => {
  // A análise de 6 de dezembro de 2026 recebeu a data da prova como
  // "2026-12-12" e escreveu "sábado ou domingo — assumindo domingo dado o
  // nome", montando depois a semana da prova à volta do dia errado.
  it("diz o dia da semana, para não ser adivinhado", () => {
    expect(dayWithWeekday(new Date("2026-12-12T00:00:00Z"))).toBe("sábado, 2026-12-12");
  });

  it("lê o dia em UTC, como o resto da grelha do plano", () => {
    // Meia-noite UTC continua a ser sábado, e não sexta de madrugada nalgum
    // fuso: a grelha do plano é toda UTC e esta data tem de concordar com ela.
    expect(dayWithWeekday(new Date("2026-12-12T00:00:00Z"))).toContain("sábado");
    expect(dayWithWeekday(new Date("2026-12-12T23:59:59Z"))).toContain("sábado");
  });

  it("cobre a semana inteira", () => {
    const dias = ["07", "08", "09", "10", "11", "12", "13"].map(d =>
      dayWithWeekday(new Date(`2026-12-${d}T00:00:00Z`)).split(",")[0]);
    expect(dias).toEqual([
      "segunda-feira", "terça-feira", "quarta-feira",
      "quinta-feira", "sexta-feira", "sábado", "domingo",
    ]);
  });
});

describe("trail na análise semanal", () => {
  // O cenário que interessa: o plano pediu trail, o atleta gravou como corrida
  // normal, e o Strava mandou "Run". Sem isto, a análise comparava 8:12/km de
  // montanha com um alvo de planície e escrevia que ele esteve lento.
  const semanaTrail = (terrenoDaAtividade: string) =>
    reviewWeek(
      [sessao({
        id: "longo", date: new Date("2026-12-05T00:00:00Z"), sessionType: "LONG",
        name: "Longo em trilho", plannedDistance: 18, plannedDuration: 150,
        plannedPace: null, terrain: "TRAIL", plannedElevation: 1000,
        completed: true, activityId: "corrida",
      })],
      [atividade({
        id: "corrida", date: new Date("2026-12-05T08:00:00Z"), name: "Corrida matinal",
        distance: 18200, duration: 9100, avgHR: 148, avgPace: "8:20/km",
        elevationGain: 1120, terrain: terrenoDaAtividade,
      })]
    );

  it("avisa que o ritmo não mede nada quando o plano pediu trilho", () => {
    const t = formatWeekReview(semanaTrail("ROAD"));
    expect(t).toContain("TERRENO: a subir");
    expect(t).toContain("NÃO mede o esforço");
  });

  it("leva o desnível, que é o alvo que se pode cumprir", () => {
    const t = formatWeekReview(semanaTrail("ROAD"));
    expect(t).toContain("1000 m D+");       // o pedido
    expect(t).toContain("D+ 1120 m");        // o feito
    expect(t).toContain("62 m/km");          // o perfil
  });

  it("dá ao modelo a regra inteira, não só a marca na linha", () => {
    const t = formatWeekReview(semanaTrail("ROAD"));
    expect(t).toContain("TRAIL E TERRENO");
    expect(t).toContain("está a trabalhar MAIS, não menos");
  });

  it("chega à mesma conclusão quando o relógio acertou na etiqueta", () => {
    expect(formatWeekReview(semanaTrail("TRAIL"))).toContain("TERRENO: a subir");
  });

  it("não diz nada disto numa semana de estrada", () => {
    const t = formatWeekReview(
      reviewWeek(
        [sessao({ id: "s1", completed: true, activityId: "a1" })],
        [atividade({ id: "a1", distance: 9500, elevationGain: 60 })]
      )
    );
    expect(t).not.toContain("TERRENO: a subir");
    expect(t).not.toContain("TRAIL E TERRENO");
  });

  it("protege a sessão de estrada que por acaso subiu uma montanha", () => {
    // Nenhum plano disse trail e o relógio disse "Run". O desnível basta.
    const t = formatWeekReview(
      reviewWeek(
        [sessao({ id: "s1", completed: true, activityId: "a1" })],
        [atividade({ id: "a1", distance: 12000, elevationGain: 900, avgPace: "7:10/km" })]
      )
    );
    expect(t).toContain("TERRENO: a subir");
  });
});

describe("a nota do atleta", () => {
  // O caso que a motivou: 5:27/km numa prova com alvo de 4:48, e a razão era
  // ter almoçado de mais. O campo existia desde o diário de treino e a análise
  // nunca o via — lia cinco quilómetros lentos e concluía falta de forma.
  const comNota = (nota: string | null) =>
    formatWeekReview(reviewWeek(
      [sessao({
        id: "prova", sessionType: "RACE", name: "PROVA — São Silvestre",
        plannedDistance: 10, plannedPace: "4:48/km", athleteNote: nota,
        completed: true, activityId: "a1",
      })],
      [atividade({ id: "a1", distance: 9910, duration: 3245, avgPace: "5:27/km", avgHR: 154 })]
    ));

  it("leva à análise o que o atleta escreveu", () => {
    const t = comNota("Estômago pesado nos primeiros km, comi muito ao almoço.");
    expect(t).toContain('O ATLETA ESCREVEU: "Estômago pesado nos primeiros km, comi muito ao almoço."');
  });

  it("diz ao modelo que a nota tem precedência sobre o que ele inferiria", () => {
    const t = comNota("Dormi mal.");
    expect(t).toContain("O QUE O ATLETA ESCREVEU");
    expect(t).toContain("precedência");
    expect(t).toContain("não a trates como desculpa");
  });

  it("não diz nada quando não há nota", () => {
    const t = comNota(null);
    expect(t).not.toContain("O ATLETA ESCREVEU");
    expect(t).not.toContain("O QUE O ATLETA ESCREVEU");
  });

  it("ignora uma nota que é só espaço em branco", () => {
    const t = comNota("   \n  ");
    expect(t).not.toContain("O ATLETA ESCREVEU");
  });

  it("põe a nota antes dos ritmos, porque é o que os explica", () => {
    const t = comNota("Estômago pesado.");
    expect(t.indexOf("O ATLETA ESCREVEU")).toBeLessThan(t.indexOf("ritmo km a km") === -1 ? Infinity : t.indexOf("ritmo km a km"));
  });
});

describe("a rampa na análise", () => {
  const comSplits = (splits: unknown) =>
    formatWeekReview(reviewWeek(
      [sessao({ id: "prova", sessionType: "RACE", name: "PROVA", plannedDistance: 10,
                plannedPace: "4:48/km", completed: true, activityId: "a1" })],
      [atividade({ id: "a1", distance: 9910, duration: 3245, avgPace: "5:27/km",
                   avgHR: 154, elevationGain: 128, splits })]
    ));

  const prova = [
    { km: 3, pace: "5:46/km", hr: 146, elevation: 21 },
    { km: 4, pace: "6:19/km", hr: 156, elevation: 62 },
    { km: 6, pace: "4:47/km", hr: 151, elevation: -14 },
  ];

  it("avisa que a rampa explica aquele quilómetro", () => {
    const t = comSplits(prova);
    expect(t).toContain("SUBIDA CONCENTRADA: o km 4 subiu 62 m");
    expect(t).toContain("não se compara com o alvo");
  });

  it("leva o desnível de cada quilómetro, com sinal", () => {
    const t = comSplits(prova);
    expect(t).toContain("km4 6:19/km FC156 +62m");
    expect(t).toContain("km6 4:47/km FC151 -14m");
  });

  it("não inventa uma rampa numa prova plana", () => {
    const t = comSplits([
      { km: 1, pace: "4:50/km", hr: 160, elevation: 3 },
      { km: 2, pace: "4:48/km", hr: 162, elevation: -2 },
    ]);
    expect(t).not.toContain("SUBIDA CONCENTRADA");
  });

  it("continua a funcionar com splits antigos, sem desnível guardado", () => {
    const t = comSplits([{ km: 1, pace: "4:50/km", hr: 160 }]);
    expect(t).toContain("km1 4:50/km FC160");
    expect(t).not.toContain("SUBIDA CONCENTRADA");
  });
});
