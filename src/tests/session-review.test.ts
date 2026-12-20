import { describe, it, expect } from "vitest";
import { sessionAnalysisPrompt, zonesForPrompt } from "@/lib/session-review";
import {
  formatReviewedSession,
  formatWeekReview,
  reviewWeek,
  type ActivityRow,
  type PlannedRow,
} from "@/lib/week-review";

const sessao = (over: Partial<PlannedRow>): PlannedRow => ({
  id: "s", date: new Date("2026-12-20T00:00:00Z"), sessionType: "LONG", name: "Longo Aeróbico Base",
  sport: "RUNNING", plannedDistance: 10.7, plannedDuration: 73, plannedPace: "6:45/km",
  warmup: null, mainSet: null, cooldown: null,
  completed: true, activityId: "a", ...over,
});

const atividade = (over: Partial<ActivityRow>): ActivityRow => ({
  id: "a", date: new Date("2026-12-20T08:24:00Z"), name: "Corrida matinal", sport: "RUNNING",
  distance: 10100, duration: 3720, avgHR: 143, avgPace: "6:07/km", trainingLoad: null, ...over,
});

const revista = (s: Partial<PlannedRow> = {}, a: Partial<ActivityRow> = {}) =>
  reviewWeek([sessao(s)], [atividade(a)]).sessions[0];

const prompt = (over: Partial<Parameters<typeof sessionAnalysisPrompt>[0]> = {}) =>
  sessionAnalysisPrompt({
    athleteName: "Pedro", fitnessLevel: "INTERMEDIATE",
    weekNumber: 1, totalWeeks: 12, eventName: "Maratona do Porto",
    session: revista(), zones: zonesForPrompt(177, 56), avgHR: 143, maxHR: 153,
    ...over,
  });

describe("as zonas que vão no pedido", () => {
  it("são as do plano, por Karvonen, e não as da Strava", () => {
    // O defeito que isto previne: a atividade traz baldes de zonas calculados
    // pela Strava contra a máxima configurada lá, e o plano é escrito nas
    // zonas que esta app calcula. Para o Pedro os dois discordam — 143 bpm é
    // Z4 para a Strava e Z3 aqui. Julgar uma sessão pedida numas zonas com os
    // números de outras é como o atleta leva um raspanete por uma corrida que
    // não fez.
    const z = zonesForPrompt(177, 56);
    expect(z).toContain("Z2 — Aeróbico base: 129–141 bpm");
    expect(z).toContain("Z3 — Aeróbico moderado: 141–153 bpm");
    expect(z).toContain("Z4 — Limiar anaeróbico: 153–165 bpm");
  });

  it("não inventa zonas quando não há máxima", () => {
    expect(zonesForPrompt(null, 56)).toBeNull();
  });

  it("usa a fórmula simples quando falta a FC de repouso", () => {
    expect(zonesForPrompt(180, null)).toContain("Z2 — Aeróbico base: 108–126 bpm");
  });
});

describe("o pedido escrito para uma sessão", () => {
  it("leva a sessão reconciliada, com pedido e feito lado a lado", () => {
    const p = prompt();
    expect(p).toContain("pedido 10.7 km, 73 min, 6:45/km");
    expect(p).toContain("FEITO: 10.1 km, 62 min, média 6:07/km, FC 143");
  });

  it("manda usar as zonas do plano e diz quais são", () => {
    const p = prompt();
    expect(p).toContain("129–141 bpm");
    expect(p).toContain("Usa ESTAS zonas");
    expect(p).toContain("média 143 bpm, máxima 153 bpm");
  });

  it("leva sempre a regra do bloco principal", () => {
    // Sem ela, a média de um treino com aquecimento é comparada com o alvo do
    // bloco e dá sempre incumprimento.
    expect(prompt()).toContain("O ritmo-alvo de uma sessão é o ritmo do BLOCO PRINCIPAL");
  });

  it("só fala do terreno quando o terreno conta", () => {
    expect(prompt()).not.toContain("TRAIL E TERRENO");
    const trail = prompt({ session: revista({ terrain: "TRAIL" }) });
    expect(trail).toContain("TRAIL E TERRENO");
  });

  it("só invoca a nota do atleta quando ele escreveu alguma coisa", () => {
    expect(prompt()).not.toContain("O QUE O ATLETA ESCREVEU");
    const comNota = prompt({ session: revista({ athleteNote: "Dormi mal." }) });
    expect(comNota).toContain("O QUE O ATLETA ESCREVEU");
    expect(comNota).toContain('"Dormi mal."');
  });

  it("pede uma nota curta, não um relatório", () => {
    const p = prompt();
    expect(p).toContain("Dois a quatro períodos");
    expect(p).toContain("o relatório é ao domingo");
  });

  it("situa a sessão no plano", () => {
    expect(prompt()).toContain("semana 1 de 12, a preparar Maratona do Porto");
  });
});

describe("a sessão é formatada uma só vez para os dois leitores", () => {
  it("a linha da análise semanal e a da nota individual são a mesma", () => {
    // O que isto protege: duas leituras dos mesmos factos não podem divergir.
    // Se alguém mudar o formato num sítio e não no outro, a nota de segunda e
    // o relatório de domingo passam a dizer coisas diferentes do mesmo treino.
    const s = revista({ mainSet: "8 km a 6:45/km" });
    const linha = formatReviewedSession(s);
    expect(linha).toContain("BLOCO PRINCIPAL pedido: 8 km a 6:45/km");
    expect(formatWeekReview({ sessions: [s], extra: [] })).toContain(linha);
    expect(prompt({ session: s })).toContain(linha);
  });

  it("uma sessão por fazer aparece como não feita, sem inventar números", () => {
    const porFazer = reviewWeek([sessao({ completed: false, activityId: null })], []).sessions[0];
    expect(formatReviewedSession(porFazer)).toContain("NÃO FEITO.");
    expect(formatReviewedSession(porFazer)).not.toContain("FEITO:");
  });
});
