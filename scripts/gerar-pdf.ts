/**
 * Junta o guia e o manual num PDF único, com as imagens lá dentro.
 *
 *   npx tsx@4 scripts/gerar-pdf.ts
 *
 * Corre tudo nesta máquina: o Markdown é convertido aqui, as imagens entram no
 * HTML em base64, e o PDF sai do Chrome em modo sem janela. Nada é enviado para
 * lado nenhum — o documento tem dados de treino de pessoas reais.
 *
 * O conversor de Markdown é propositadamente pequeno: cobre o que estes dois
 * ficheiros usam (títulos, parágrafos, negrito, itálico, código, ligações,
 * imagens, tabelas, listas, citações, separadores e o HTML solto das âncoras) e
 * mais nada. Se um dia o Markdown crescer para além disto, vale mais trazer uma
 * biblioteca do que ir remendando aqui.
 */
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";

const RAIZ = "Documentos";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Imagem lida do disco e metida no próprio HTML, para o ficheiro andar sozinho. */
function imagemEmbutida(src: string, base: string): string {
  const caminho = join(base, src);
  if (!existsSync(caminho)) throw new Error(`imagem em falta: ${caminho}`);
  const tipo = caminho.endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${tipo};base64,${readFileSync(caminho).toString("base64")}`;
}

/** Negrito, itálico, código, ligações e imagens dentro de uma linha. */
function emLinha(t: string, base: string): string {
  return t
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) =>
      `<img src="${imagemEmbutida(src, base)}" alt="${escapar(alt)}">`)
    // Um link para o outro ficheiro .md não existe ao lado do PDF: aqui os dois
    // documentos são um só, por isso aponta-se para o título lá dentro.
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, txt, href) => {
      const destino = href === "manual.md" ? "#manual"
        : href === "guia-de-utilizacao.md" ? "#guia"
        : href;
      return `<a href="${destino}">${txt}</a>`;
    })
    .replace(/`([^`]+)`/g, (_, c) => `<code>${escapar(c)}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function converter(md: string, base: string): string {
  const linhas = md.split("\n");
  const saida: string[] = [];
  let i = 0;

  const paragrafoAberto = () => saida.length && saida[saida.length - 1] === "<p>";

  while (i < linhas.length) {
    const l = linhas[i];

    // Comentários de Markdown não vão para o papel.
    if (/^<!--/.test(l)) {
      while (i < linhas.length && !/-->/.test(linhas[i])) i++;
      i++;
      continue;
    }

    // HTML solto (as âncoras <a id="…">) passa tal e qual.
    if (/^<[a-z]/i.test(l)) { saida.push(l); i++; continue; }

    if (!l.trim()) { i++; continue; }

    const titulo = l.match(/^(#{1,4})\s+(.*)$/);
    if (titulo) {
      const n = titulo[1].length;
      saida.push(`<h${n}>${emLinha(titulo[2], base)}</h${n}>`);
      i++;
      continue;
    }

    if (/^---+$/.test(l.trim())) { saida.push("<hr>"); i++; continue; }

    // Tabela: cabeçalho, linha de traços, corpo.
    if (l.trim().startsWith("|") && linhas[i + 1]?.includes("---")) {
      const celulas = (linha: string) =>
        linha.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const cab = celulas(l);
      i += 2;
      const corpo: string[][] = [];
      while (i < linhas.length && linhas[i].trim().startsWith("|")) {
        corpo.push(celulas(linhas[i]));
        i++;
      }
      // Uma tabela de capturas esmaga-as a meia largura de A4 e deixa-as
      // ilegíveis. Lado a lado é bom no ecrã; no papel, empilhadas.
      const comImagens = corpo.some(r => r.some(c => c.includes("![")));
      if (comImagens) {
        for (const r of corpo) {
          r.forEach((c, n) => {
            const html = emLinha(c, base);
            const img = html.match(/<img [^>]+>/)?.[0];
            if (!img) return;
            saida.push(`<figure>${img}<figcaption>${escapar(cab[n] ?? "")}</figcaption></figure>`);
          });
        }
        continue;
      }

      saida.push(
        "<table><thead><tr>" +
          cab.map(c => `<th>${emLinha(c, base)}</th>`).join("") +
          "</tr></thead><tbody>" +
          corpo.map(r => "<tr>" + r.map(c => `<td>${emLinha(c, base)}</td>`).join("") + "</tr>").join("") +
          "</tbody></table>",
      );
      continue;
    }

    if (l.startsWith("> ")) {
      const bloco: string[] = [];
      while (i < linhas.length && linhas[i].startsWith(">")) {
        bloco.push(linhas[i].replace(/^>\s?/, ""));
        i++;
      }
      saida.push(`<blockquote>${emLinha(bloco.join(" "), base)}</blockquote>`);
      continue;
    }

    if (/^-\s+/.test(l)) {
      const itens: string[] = [];
      while (i < linhas.length && /^-\s+/.test(linhas[i])) {
        itens.push(`<li>${emLinha(linhas[i].replace(/^-\s+/, ""), base)}</li>`);
        i++;
      }
      saida.push(`<ul>${itens.join("")}</ul>`);
      continue;
    }

    // Parágrafo: junta linhas até à próxima em branco.
    const p: string[] = [];
    while (i < linhas.length && linhas[i].trim() && !/^(#{1,4}\s|---+$|\||>\s|-\s|<)/.test(linhas[i])) {
      p.push(linhas[i].replace(/\s{2}$/, "<br>"));
      i++;
    }
    const html = emLinha(p.join(" "), base);
    // Uma imagem sozinha não é texto: fica em bloco, com legenda.
    if (/^<img [^>]+>$/.test(html)) {
      const alt = html.match(/alt="([^"]*)"/)?.[1] ?? "";
      saida.push(`<figure>${html}${alt ? `<figcaption>${alt}</figcaption>` : ""}</figure>`);
    } else {
      saida.push(`<p>${html}</p>`);
    }
    void paragrafoAberto;
  }

  return saida.join("\n");
}

const ESTILO = `
@page { size: A4; margin: 17mm 16mm 18mm; }
* { box-sizing: border-box; }
body {
  font: 10.5pt/1.55 -apple-system, "Helvetica Neue", Arial, sans-serif;
  color: #1a1d21; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
h1 { font-size: 22pt; letter-spacing: -.4pt; margin: 0 0 .3em; page-break-before: always; page-break-after: avoid; }
h1:first-of-type { page-break-before: avoid; }
h2 { font-size: 15pt; letter-spacing: -.2pt; margin: 1.9em 0 .5em; padding-bottom: .25em;
     border-bottom: 1px solid #e4e7ea; page-break-after: avoid; }
h3 { font-size: 12.5pt; margin: 1.5em 0 .4em; page-break-after: avoid; }
h4 { font-size: 10.5pt; margin: 1.3em 0 .3em; color: #0b7a3b; page-break-after: avoid; }
p { margin: 0 0 .75em; orphans: 3; widows: 3; }
a { color: #0b7a3b; text-decoration: none; }
strong { font-weight: 600; }
code { font: 9.5pt ui-monospace, "SF Mono", Menlo, monospace; background: #f1f3f5;
       padding: .1em .35em; border-radius: 3px; }
hr { border: 0; border-top: 1px solid #e4e7ea; margin: 2em 0; }
blockquote { margin: 1em 0; padding: .7em 1em; background: #f7f9fa;
             border-left: 3px solid #cfd6dc; color: #4a5560; font-size: 9.8pt; }
ul { margin: 0 0 .8em; padding-left: 1.2em; }
li { margin-bottom: .3em; }
table { width: 100%; border-collapse: collapse; margin: 1em 0; font-size: 9.5pt;
        page-break-inside: avoid; }
th { text-align: left; font-weight: 600; border-bottom: 1.5px solid #cfd6dc; padding: .45em .6em; }
td { border-bottom: 1px solid #eceff1; padding: .45em .6em; vertical-align: top; }
figure { margin: 1.1em 0; page-break-inside: avoid; text-align: center; }
figure img { max-width: 100%; max-height: 118mm; border: 1px solid #e4e7ea; border-radius: 5px; }
figcaption { font-size: 8.5pt; color: #6b7682; margin-top: .45em; font-style: italic; }
td img { max-width: 100%; max-height: 92mm; border: 1px solid #e4e7ea; border-radius: 4px; }

/* Capa */
.capa { page-break-after: always; padding-top: 62mm; text-align: center; }
.capa .marca { font-size: 30pt; font-weight: 700; letter-spacing: -1pt; }
.capa .marca span { color: #0b7a3b; }
.capa .sub { font-size: 13pt; color: #4a5560; margin-top: .5em; }
.capa .linha { width: 46mm; height: 2px; background: #0b7a3b; margin: 2.2em auto; }
.capa .nota { font-size: 9.5pt; color: #6b7682; max-width: 108mm; margin: 0 auto; line-height: 1.6; }
.capa .data { font-size: 8.5pt; color: #96a0aa; margin-top: 3.5em; }
`;

function montar(): string {
  const guia = readFileSync(join(RAIZ, "guia-de-utilizacao.md"), "utf8");
  const manual = readFileSync(join(RAIZ, "manual.md"), "utf8");
  const hoje = new Date().toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });

  return `<!DOCTYPE html>
<html lang="pt-PT"><head><meta charset="utf-8">
<title>TrainAI — Guia e Manual</title><style>${ESTILO}</style></head><body>
<div class="capa">
  <div class="marca">Train<span>AI</span></div>
  <div class="sub">Guia e Manual</div>
  <div class="linha"></div>
  <p class="nota">Como usar a aplicação, de uma ponta à outra. A primeira parte lê-se
  em dez minutos; a segunda é referência, para consultar quando faz falta.</p>
  <p class="data">${hoje}</p>
</div>
<div id="guia">${converter(guia, RAIZ)}</div>
<div id="manual">${converter(manual, RAIZ)}</div>
</body></html>`;
}

const html = montar();
const caminhoHtml = join(RAIZ, "trainai-guia-e-manual.html");
writeFileSync(caminhoHtml, html);

if (!existsSync(CHROME)) {
  console.log(`HTML escrito em ${caminhoHtml}. O Chrome não está em ${CHROME}; abre o HTML e imprime para PDF.`);
  process.exit(0);
}

const caminhoPdf = join(RAIZ, "trainai-guia-e-manual.pdf");
execFileSync(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-pdf-header-footer",
  `--print-to-pdf=${join(process.cwd(), caminhoPdf)}`,
  `file://${join(process.cwd(), caminhoHtml)}`,
], { stdio: "pipe" });

const mb = (statSync(caminhoPdf).size / 1024 / 1024).toFixed(1);
console.log(`${caminhoPdf} — ${mb} MB`);
void dirname;
