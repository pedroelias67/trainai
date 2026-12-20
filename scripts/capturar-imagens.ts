/**
 * As capturas do manual, em resolução de impressão.
 *
 * O painel do browser devolve sempre 800 px de largura, haja a janela que
 * houver. A 160 mm no PDF isso dá ~127 DPI e o texto dentro das imagens não
 * se lê. Aqui conduz-se o Chrome instalado, por CDP, a 2x: 2400x1700 por
 * captura, ~380 DPI à largura a que o PDF as usa.
 *
 * Sem dependências: o Node traz WebSocket desde a v22.
 *
 * Precisa de sessão iniciada. O perfil do Chrome fica fora do projeto e
 * guarda o cookie de sessão — apaga-se quando deixar de ser preciso:
 *   npx tsx@4 scripts/capturar-imagens.ts --login   (abre a janela para entrares)
 *   npx tsx@4 scripts/capturar-imagens.ts           (tira as capturas)
 *   npx tsx@4 scripts/capturar-imagens.ts --esquecer (apaga o perfil)
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PERFIL = join(homedir(), ".cache", "trainai-capturas", "perfil-chrome");
const DESTINO = join(process.cwd(), "Documentos", "imagens");
const BASE = process.env.TRAINAI_BASE ?? "https://trainai.pedroelias.com";
const PORTA = 9333;

/** 1200x850 lógicos a 2x — a mesma proporção das capturas antigas. */
const ECRA = { largura: 1200, altura: 850 };
/** Um telemóvel: iPhone 14 em pontos, também a 2x. */
const TELEMOVEL = { largura: 390, altura: 844 };

const SESSAO = "cmxm8j1qf0004kvx4mt0uxrk6"; // Tempo Curto Limiar, 16 dez
// Uma sessão já corrida e já analisada — a de cima ainda não tinha sido feita,
// e a análise do treino só existe depois de a corrida chegar do Strava.
const SESSAO_FEITA = "cmxm8j1qg0007kvx43u335ej3"; // Longo Aeróbico Base, 20 dez

/**
 * JS para rolar até ao elemento mais fundo cujo texto bate com `padrao`.
 *
 * Rola duas vezes, com uma pausa pelo meio: estas páginas continuam a crescer
 * depois do load — gráficos, mapas, blocos que chegam — e o primeiro scroll
 * perde-se nesse rearranjo. Foi assim que a captura da semana 7 e a da
 * estrutura do treino saíram ambas no topo da página.
 */
const rolarAte = (padrao: string, recuo = 120) => `(async () => {
  const acha = () => {
    const todos = [...document.querySelectorAll("div,span,h2,h3,p,button")]
      .filter(e => ${padrao}.test(e.textContent ?? ""));
    if (todos.length === 0) throw new Error("não encontrei ${padrao}");
    return todos.reduce((a, b) =>
      (b.textContent ?? "").length < (a.textContent ?? "").length ? b : a);
  };
  acha().scrollIntoView({ block: "start" });
  await new Promise(r => setTimeout(r, 1200));
  acha().scrollIntoView({ block: "start" });
  window.scrollBy(0, -${recuo});
  await new Promise(r => setTimeout(r, 300));
  return "scrollY=" + Math.round(window.scrollY);
})()`;

type Captura = {
  ficheiro: string;
  url: string;
  /** O que mostra, para eu saber o que estou a ver quando a verificar. */
  mostra: string;
  telemovel?: boolean;
  /** Corre na página antes de disparar: rolar, abrir, escrever. */
  antes?: string;
  /** Milissegundos extra, para animações que o load não espera. */
  espera?: number;
};

const CAPTURAS: Captura[] = [
  { ficheiro: "01-inicio", url: "/dashboard", mostra: "o ecrã inicial, de cima" },
  { ficheiro: "02-plano", url: "/dashboard/plan", mostra: "o plano, com a semana 1 aberta" },
  {
    ficheiro: "03-semana-com-prova-b", url: "/dashboard/plan",
    mostra: "a semana 7, a da prova B, com a nota do treinador",
    antes: rolarAte("/Semana 7\\b/"),
    espera: 600,
  },
  {
    ficheiro: "04-provas", url: "/dashboard/plan",
    mostra: "a caixa das provas, no fundo da página",
    antes: rolarAte("/^Provas|As provas/", 90),
    espera: 600,
  },
  { ficheiro: "05-calendario", url: "/dashboard/calendar", mostra: "o mês inteiro" },
  { ficheiro: "06-zonas", url: "/dashboard/zones", mostra: "zonas de FC e de pace" },
  { ficheiro: "07-atividades", url: "/dashboard/activities", mostra: "a lista de atividades" },
  { ficheiro: "08-fitness", url: "/dashboard/fitness", mostra: "forma, fadiga e carga" },
  { ficheiro: "09-sessao", url: `/dashboard/session/${SESSAO}`, mostra: "uma sessão, de cima" },
  {
    ficheiro: "10-sessao-estrutura", url: `/dashboard/session/${SESSAO}`,
    mostra: "a estrutura do treino, passo a passo",
    antes: rolarAte("/Estrutura do treino/i", 60),
    espera: 600,
  },
  {
    ficheiro: "17-analise-do-treino", url: `/dashboard/session/${SESSAO_FEITA}`,
    mostra: "o que o treinador escreveu sobre o treino",
    // Enquadrada na própria análise, e não a partir de "Atividade realizada"
    // acima dela. Essa moldura apanhava as barras de zonas no mesmo ecrã, e as
    // barras vêm da Strava enquanto a análise usa as zonas desta app: a mesma
    // corrida aparecia como "Z4 70%" na barra e "Z3" no texto, três centímetros
    // abaixo. Enquanto isso não estiver resolvido, uma captura com as duas
    // coisas faz a análise parecer errada quando quem está errado é o gráfico.
    antes: rolarAte("/^Análise do treino$/", 110),
    espera: 900,
  },
  { ficheiro: "11-ligacoes", url: "/dashboard/profile/ligacoes", mostra: "Strava, Intervals.icu e Garmin" },
  { ficheiro: "12-telemovel-inicio", url: "/dashboard", mostra: "o início num telemóvel", telemovel: true },
  {
    ficheiro: "13-telemovel-mais", url: "/dashboard", telemovel: true,
    mostra: "a folha do Mais aberta, com os sete destinos",
    antes: `(() => {
      // Só os que estão mesmo à vista: o "Mais" do cabeçalho de computador
      // fica no DOM mesmo num telemóvel, escondido por CSS, e clicá-lo não
      // faz nada — era por isso que a folha não abria.
      const b = [...document.querySelectorAll("button")].filter(e =>
        /Mais/.test(e.textContent ?? "") && e.offsetParent !== null);
      if (b.length === 0) throw new Error("não encontrei o botão Mais visível");
      b[b.length - 1].click();
      return "cliquei em " + b.length + " visível(eis)";
    })()`,
    espera: 600,
  },
  {
    ficheiro: "14-perfil", url: "/dashboard/profile",
    // O email dele está no topo. A captura começa abaixo disso.
    mostra: "o perfil, já abaixo do email",
    antes: `(() => { window.scrollTo(0, 320); return "scrollY=320"; })()`,
  },
  {
    ficheiro: "15-ajuda", url: "/dashboard/ajuda",
    // A legenda no manual diz "com o Mais aberto" — e agora está mesmo.
    mostra: "a Ajuda com o menu Mais aberto no topo",
    antes: `(() => {
      // Só os que estão mesmo à vista: o "Mais" do cabeçalho de computador
      // fica no DOM mesmo num telemóvel, escondido por CSS, e clicá-lo não
      // faz nada — era por isso que a folha não abria.
      const b = [...document.querySelectorAll("button")].filter(e =>
        /Mais/.test(e.textContent ?? "") && e.offsetParent !== null);
      if (b.length === 0) throw new Error("não encontrei o botão Mais visível");
      b[b.length - 1].click();
      return "cliquei em " + b.length + " visível(eis)";
    })()`,
    espera: 600,
  },
  {
    ficheiro: "16-ajuda-pesquisa", url: "/dashboard/ajuda",
    mostra: "a Ajuda com 'relogio' pesquisado, sem acento",
    antes: `(() => {
      // Pelo placeholder: a caixa não declara type, por isso [type=text]
      // não lhe toca (o atributo não existe, só o comportamento por omissão).
      const i = document.querySelector('input[placeholder*="Procurar"]')
        ?? document.querySelector("input");
      if (!i) throw new Error("não encontrei a caixa de pesquisa");
      // Sem o "!" do TypeScript: isto corre no browser como JS puro.
      const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
      if (!d || !d.set) throw new Error("não consegui escrever na caixa");
      d.set.call(i, "relogio");
      i.dispatchEvent(new Event("input", { bubbles: true }));
    })()`,
    espera: 500,
  },
];

// ─────────────────────────── CDP, o mínimo ───────────────────────────

type Ligacao = { envia: (m: string, p?: unknown) => Promise<any>; fecha: () => void };

async function ligar(wsUrl: string): Promise<Ligacao> {
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((ok, mal) => {
    ws.addEventListener("open", () => ok(), { once: true });
    ws.addEventListener("error", () => mal(new Error("o CDP não abriu")), { once: true });
  });
  let id = 0;
  const porResponder = new Map<number, { ok: (v: any) => void; mal: (e: Error) => void }>();
  ws.addEventListener("message", ev => {
    const m = JSON.parse(String(ev.data));
    const p = porResponder.get(m.id);
    if (!p) return;
    porResponder.delete(m.id);
    m.error ? p.mal(new Error(`${m.error.message}`)) : p.ok(m.result);
  });
  return {
    envia: (method, params) => new Promise((ok, mal) => {
      const n = ++id;
      porResponder.set(n, { ok, mal });
      ws.send(JSON.stringify({ id: n, method, params: params ?? {} }));
    }),
    fecha: () => ws.close(),
  };
}

const dorme = (ms: number) => new Promise(r => setTimeout(r, ms));

/** O Chrome da entrada ainda está aberto? O perfil só serve uma instância. */
async function jaAberto(): Promise<boolean> {
  try {
    const r = await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch { return false; }
}

async function alvoDaPagina(): Promise<string> {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORTA}/json/list`);
      const alvos = (await r.json()) as { type: string; webSocketDebuggerUrl?: string }[];
      const p = alvos.find(a => a.type === "page" && a.webSocketDebuggerUrl);
      if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl;
    } catch { /* ainda a arrancar */ }
    await dorme(250);
  }
  throw new Error("o Chrome não respondeu na porta de depuração");
}

function arrancaChrome(visivel: boolean): ChildProcess {
  mkdirSync(PERFIL, { recursive: true });
  return spawn(CHROME, [
    ...(visivel ? [] : ["--headless=new"]),
    "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    `--remote-debugging-port=${PORTA}`,
    `--user-data-dir=${PERFIL}`,
    visivel ? `${BASE}/auth/login` : "about:blank",
  ], { stdio: "ignore", detached: false });
}

/** A página de login diz que não há sessão. */
async function temSessao(c: Ligacao): Promise<boolean> {
  const { result } = await c.envia("Runtime.evaluate", {
    expression: "location.pathname", returnByValue: true,
  });
  return !String(result.value).startsWith("/auth/");
}

// ────────────────────────────── as ordens ──────────────────────────────

async function login() {
  console.log("A abrir o Chrome na página de entrada.");
  console.log("Entra na tua conta nessa janela e deixa-a ficar aberta; depois corre o script sem --login.\n");
  const ch = arrancaChrome(true);
  ch.unref();
  await dorme(2500);
  console.log(`Perfil em ${PERFIL}`);
}

async function esquecer() {
  if (!existsSync(PERFIL)) return console.log("já não havia perfil nenhum.");
  rmSync(PERFIL, { recursive: true, force: true });
  console.log(`Perfil apagado — o cookie de sessão foi com ele.\n  ${PERFIL}`);
}

async function capturar() {
  if (!existsSync(PERFIL)) {
    console.error("Não há perfil. Corre primeiro: npx tsx@4 scripts/capturar-imagens.ts --login");
    process.exit(1);
  }
  // Se a janela da entrada continua aberta, usa-se essa: o perfil não aceita
  // duas instâncias, e assim não se mexe na janela que o utilizador abriu.
  const reutiliza = await jaAberto();
  const ch = reutiliza ? null : arrancaChrome(false);
  if (reutiliza) console.log("A usar o Chrome que já está aberto.\n");
  let falhou = false;
  // Fora do try: se algo rebentar a meio, isto tem de fechar na mesma. Um
  // WebSocket aberto segura o event loop e o processo fica pendurado sem
  // dizer porquê — foi exatamente o que aconteceu à primeira tentativa.
  let c: Ligacao | null = null;
  try {
    c = await ligar(await alvoDaPagina());
    await c.envia("Page.enable");
    await c.envia("Runtime.enable");

    // Uma ida ao dashboard antes de tudo, só para saber se há sessão.
    await c.envia("Page.navigate", { url: `${BASE}/dashboard` });
    await dorme(3000);
    if (!await temSessao(c)) {
      console.error("A sessão expirou. Corre: npx tsx@4 scripts/capturar-imagens.ts --login");
      falhou = true;
      return;
    }

    // A faixa "Instalar TrainAI" é legítima, mas num perfil novo aparece
    // sempre e tapa metade do ecrã inicial do telemóvel. Dispensa-se uma vez;
    // fica no localStorage do perfil das capturas.
    await c.envia("Runtime.evaluate", {
      expression: `localStorage.setItem("pwa_dismissed", String(Date.now()))`,
    });

    // --so <nome> repete só uma, para afinar um selector sem voltar a tirar
    // as dezasseis.
    const so = process.argv.includes("--so") ? process.argv[process.argv.indexOf("--so") + 1] : null;
    const lista = so ? CAPTURAS.filter(c => c.ficheiro.includes(so)) : CAPTURAS;
    if (so && lista.length === 0) throw new Error(`nenhuma captura se chama "${so}"`);

    for (const cap of lista) {
      // Uma captura que falhe não leva as outras atrás: vale mais ficar com
      // as quinze boas e saber qual é a que precisa de outro selector.
      try {
        let nota = "";
        const { largura, altura } = cap.telemovel ? TELEMOVEL : ECRA;
        await c.envia("Emulation.setDeviceMetricsOverride", {
          width: largura, height: altura, deviceScaleFactor: 2, mobile: !!cap.telemovel,
        });
        // about:blank pelo meio: navegar para o URL onde já se está não
        // recarrega, e a captura seguinte sairia com o scroll da anterior.
        await c.envia("Page.navigate", { url: "about:blank" });
        await dorme(250);
        await c.envia("Page.navigate", { url: BASE + cap.url });
        await dorme(3200);

        if (cap.antes) {
          const r = await c.envia("Runtime.evaluate", {
            expression: cap.antes, returnByValue: true, awaitPromise: true,
          });
          if (r.exceptionDetails) {
            throw new Error(r.exceptionDetails.exception?.description ?? "o passo antes da captura falhou");
          }
          if (r.result?.value != null) nota = ` [${r.result.value}]`;
          await dorme(cap.espera ?? 400);
        }

        const { data } = await c.envia("Page.captureScreenshot", { format: "jpeg", quality: 92 });
        writeFileSync(join(DESTINO, `${cap.ficheiro}.jpg`), Buffer.from(data, "base64"));
        console.log(`  ok      ${cap.ficheiro}.jpg — ${largura * 2}x${altura * 2} — ${cap.mostra}${nota}`);
      } catch (e) {
        falhou = true;
        console.log(`  FALHOU  ${cap.ficheiro}: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      }
    }
    // Devolve a janela ao tamanho dela: se está a ser vista, não deve ficar
    // presa na última emulação.
    await c.envia("Emulation.clearDeviceMetricsOverride").catch(() => {});
    console.log(falhou
      ? "\nAlgumas falharam — ver acima."
      : `\n${lista.length} capturas em Documentos/imagens/.`);
  } catch (e) {
    falhou = true;
    console.error(`\n${e instanceof Error ? e.message : e}`);
  } finally {
    c?.fecha();  // sempre, ou o processo fica pendurado
    ch?.kill();  // a janela que não fui eu a abrir fica como estava
    if (falhou) process.exitCode = 1;
  }
}

const ordem = process.argv[2];
(ordem === "--login" ? login() : ordem === "--esquecer" ? esquecer() : capturar());
