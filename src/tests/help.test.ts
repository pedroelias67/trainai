import { describe, it, expect } from "vitest";
import { AJUDA, TODOS_OS_TOPICOS, procurar, topicoPorId, semAcentos } from "@/lib/help";

describe("conteúdo da ajuda", () => {
  it("não tem ids repetidos", () => {
    // Dois tópicos com o mesmo id partem as âncoras e os links entre eles.
    const ids = TODOS_OS_TOPICOS.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("não tem secções com ids repetidos", () => {
    const ids = AJUDA.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("só aponta para tópicos que existem", () => {
    // Um "ver também" partido é pior do que nenhum: promete e não entrega.
    const orfaos = TODOS_OS_TOPICOS.flatMap(t =>
      (t.ver ?? []).filter(id => !topicoPorId(id)).map(id => `${t.id} → ${id}`),
    );
    expect(orfaos).toEqual([]);
  });

  it("não deixa nenhum tópico sem resposta", () => {
    const vazios = TODOS_OS_TOPICOS.filter(t => t.resposta.length === 0 || t.resposta.some(p => !p.trim()));
    expect(vazios.map(t => t.id)).toEqual([]);
  });

  it("faz cada pergunta acabar em ponto de interrogação ou ponto final", () => {
    const estranhas = TODOS_OS_TOPICOS.filter(t => !/[?.]$/.test(t.pergunta));
    expect(estranhas.map(t => t.pergunta)).toEqual([]);
  });
});

describe("procurar", () => {
  it("ignora acentos e maiúsculas", () => {
    expect(semAcentos("Frequência Cardíaca")).toBe("frequencia cardiaca");
    const comAcento = procurar("cardíaca");
    const semAcento = procurar("cardiaca");
    expect(semAcento.length).toBeGreaterThan(0);
    expect(semAcento.map(t => t.id)).toEqual(comAcento.map(t => t.id));
  });

  it("procura no corpo da resposta, não só na pergunta", () => {
    // "Karvonen" não está em pergunta nenhuma, mas quem o lê nas Zonas
    // procura-o aqui.
    const r = procurar("taper");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every(t => t.pergunta.toLowerCase().includes("taper"))).toBe(false);
  });

  it("não devolve tudo quando se escreve uma letra", () => {
    expect(procurar("a")).toEqual([]);
    expect(procurar(" ")).toEqual([]);
  });

  it("encontra o que foi perguntado a sério", () => {
    // Dúvidas reais que apareceram a usar a aplicação.
    for (const termo of ["strava", "zonas", "prova B", "lesão", "relógio"]) {
      expect(procurar(termo).length, `nada para "${termo}"`).toBeGreaterThan(0);
    }
  });
});
