/**
 * Gera a parte de referência do manual a partir de src/lib/help.ts.
 *
 * O manual tem duas partes: um passeio pelos ecrãs, escrito à mão com as
 * capturas, e a referência pergunta-a-pergunta, que é a mesma coisa que está
 * na Ajuda dentro da aplicação. A segunda é gerada para não haver duas versões
 * da mesma resposta a envelhecerem em separado.
 *
 *   npx tsx@4 scripts/gerar-manual.ts
 *
 * Reescreve apenas o que está entre os marcadores no fim de Documentos/manual.md.
 * O resto do ficheiro é escrito à mão e fica intocado.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { AJUDA } from "../src/lib/help";

const INICIO = "<!-- GERADO A PARTIR DE src/lib/help.ts — não editar à mão daqui para baixo -->";
const FIM = "<!-- FIM DO GERADO -->";

function corpo(): string {
  const linhas: string[] = [INICIO, ""];

  linhas.push("## Referência: perguntas e respostas", "");
  linhas.push(
    "Esta parte é a mesma que está na **Ajuda** dentro da aplicação " +
      "(*Mais → Ajuda*), onde também se pode pesquisar.",
    "",
  );

  // Índice, para quem lê isto em papel ou em PDF e não tem pesquisa.
  for (const s of AJUDA) {
    linhas.push(`**${s.titulo}**  `);
    linhas.push(s.topicos.map(t => `[${t.pergunta}](#${t.id})`).join(" · "), "");
  }

  for (const s of AJUDA) {
    linhas.push(`### ${s.titulo}`, "", `*${s.intro}*`, "");
    for (const t of s.topicos) {
      linhas.push(`<a id="${t.id}"></a>`, "", `#### ${t.pergunta}`, "");
      linhas.push(...t.resposta.map(p => `${p}\n`));
      if (t.ver?.length) {
        const nomes = t.ver
          .map(id => AJUDA.flatMap(x => x.topicos).find(x => x.id === id))
          .filter(Boolean)
          .map(x => `[${x!.pergunta}](#${x!.id})`);
        if (nomes.length) linhas.push(`*Ver também: ${nomes.join(" · ")}*`, "");
      }
    }
  }

  linhas.push(FIM);
  return linhas.join("\n");
}

const caminho = "Documentos/manual.md";
const actual = readFileSync(caminho, "utf8");
const i = actual.indexOf(INICIO);
if (i === -1) {
  console.error(`Não encontrei o marcador em ${caminho}. Acrescenta-o no fim do ficheiro:\n${INICIO}\n${FIM}`);
  process.exit(1);
}
const f = actual.indexOf(FIM);
if (f === -1) {
  console.error(`Encontrei o início mas não o fim (${FIM}) em ${caminho}.`);
  process.exit(1);
}

writeFileSync(caminho, actual.slice(0, i) + corpo() + actual.slice(f + FIM.length));

const nTopicos = AJUDA.reduce((n, s) => n + s.topicos.length, 0);
console.log(`${caminho}: ${AJUDA.length} secções, ${nTopicos} perguntas.`);
