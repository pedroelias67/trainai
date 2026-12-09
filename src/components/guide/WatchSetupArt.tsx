// Drawings of the screens the setup guide talks about.
//
// Not screenshots: the Intervals.icu settings page belongs to each athlete and
// changes with its own releases, so a photograph of it would go stale and show
// someone else's data. These are schematics — the same blocks in the same
// order, with the one thing that matters marked — and the guide says in words
// that the labels may read slightly differently on the day.
//
// Everything is drawn in the app's own variables so it follows the theme, and
// sized against a ~360pt viewBox so the type is still legible on a phone.

const C = {
  card: "var(--bg-card)",
  sub: "var(--bg-subtle)",
  hover: "var(--bg-hover)",
  line: "var(--border)",
  lineUp: "var(--border-hover)",
  text: "var(--text-primary)",
  dim: "var(--text-secondary)",
  faint: "var(--text-faint)",
  accent: "var(--accent)",
};

const FONT = "ui-sans-serif, system-ui, -apple-system, sans-serif";

function Svg({
  children, viewBox, title,
}: { children: React.ReactNode; viewBox: string; title: string }) {
  return (
    <svg viewBox={viewBox} role="img" aria-label={title} fontFamily={FONT}
      className="w-full h-auto rounded-xl border border-[var(--border)] bg-[var(--bg-base)]">
      <title>{title}</title>
      {children}
    </svg>
  );
}

/** A browser-ish frame, so it reads as "a page you will be looking at". */
function Janela({ x, y, w, h, url }: { x: number; y: number; w: number; h: number; url: string }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={h} rx={10} fill={C.card} stroke={C.line} />
      <path d={`M${x} ${y + 10} a10 10 0 0 1 10-10 h${w - 20} a10 10 0 0 1 10 10 v14 h-${w} z`}
        fill={C.sub} />
      <circle cx={x + 12} cy={y + 12} r={2.5} fill={C.lineUp} />
      <circle cx={x + 21} cy={y + 12} r={2.5} fill={C.lineUp} />
      <circle cx={x + 30} cy={y + 12} r={2.5} fill={C.lineUp} />
      <text x={x + 42} y={y + 15.5} fontSize={8} fill={C.faint}>{url}</text>
      <line x1={x} y1={y + 24} x2={x + w} y2={y + 24} stroke={C.line} />
    </>
  );
}

/** The marker that says "this is the bit". */
function Foco({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <rect x={x} y={y} width={w} height={h} rx={7} fill="none"
      stroke={C.accent} strokeWidth={1.6} />
  );
}

function Nota({ x, y, texto, ancora }: {
  x: number; y: number; texto: string; ancora?: "start" | "middle" | "end";
}) {
  return (
    <text x={x} y={y} fontSize={9} fontWeight={600} fill={C.accent} textAnchor={ancora ?? "start"}>
      {texto}
    </text>
  );
}

function Caixa({ x, y, marcada }: { x: number; y: number; marcada?: boolean }) {
  return (
    <>
      <rect x={x} y={y} width={11} height={11} rx={3}
        fill={marcada ? C.accent : "none"} stroke={marcada ? C.accent : C.lineUp} />
      {marcada && (
        <path d={`M${x + 2.8} ${y + 5.6} l2.4 2.4 l3.9 -4.5`} fill="none"
          stroke="var(--accent-fg)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </>
  );
}

/* ── O caminho que um treino faz ────────────────────────────────────────── */

export function CaminhoArt() {
  const cx = (i: number) => 24 + i * 108;
  const caixa = (i: number, titulo: string, subs: string[], cor: string) => (
    <g key={titulo}>
      <rect x={cx(i)} y={30} width={92} height={52} rx={10} fill={C.card} stroke={C.line} />
      <circle cx={cx(i) + 14} cy={46} r={4} fill={cor} />
      <text x={cx(i) + 24} y={49} fontSize={10.5} fontWeight={700} fill={C.text}>{titulo}</text>
      {subs.map((s, n) => (
        <text key={s} x={cx(i) + 12} y={62 + n * 10} fontSize={8} fill={C.faint}>{s}</text>
      ))}
    </g>
  );
  const seta = (i: number, y: number) => (
    <g key={`${i}-${y}`}>
      <line x1={cx(i) + 94} y1={y} x2={cx(i) + 104} y2={y} stroke={C.lineUp} strokeWidth={1.4} />
      <path d={`M${cx(i) + 104} ${y - 3} l4 3 l-4 3`} fill="none"
        stroke={C.lineUp} strokeWidth={1.4} strokeLinecap="round" />
    </g>
  );

  return (
    <Svg viewBox="0 0 360 166" title="O percurso de um treino entre o TrainAI, o Intervals.icu e o relógio">
      <text x={24} y={18} fontSize={9.5} fontWeight={700} fill={C.accent}>
        IDA — o treino de amanhã
      </text>
      {caixa(0, "TrainAI", ["faz o plano"], C.accent)}
      {caixa(1, "Intervals", ["o carteiro"], "#60a5fa")}
      {caixa(2, "Relógio", ["Garmin, COROS,", "Suunto, Wahoo"], C.dim)}
      {seta(0, 56)}
      {seta(1, 56)}

      <line x1={24} y1={100} x2={336} y2={100} stroke={C.line} strokeDasharray="3 3" />

      <text x={24} y={120} fontSize={9.5} fontWeight={700} fill="#fb923c">
        VOLTA — a corrida que fizeste
      </text>
      <rect x={24} y={128} width={92} height={24} rx={8} fill={C.card} stroke={C.line} />
      <text x={36} y={143} fontSize={9.5} fill={C.dim}>Relógio</text>
      <rect x={132} y={128} width={92} height={24} rx={8} fill={C.card} stroke={C.line} />
      <circle cx={146} cy={140} r={4} fill="#fb923c" />
      <text x={156} y={143} fontSize={9.5} fontWeight={700} fill={C.text}>Strava</text>
      <rect x={240} y={128} width={92} height={24} rx={8} fill={C.card} stroke={C.line} />
      <circle cx={254} cy={140} r={4} fill={C.accent} />
      <text x={264} y={143} fontSize={9.5} fontWeight={700} fill={C.text}>TrainAI</text>
      <g>
        <line x1={118} y1={140} x2={128} y2={140} stroke={C.lineUp} strokeWidth={1.4} />
        <path d="M128 137 l4 3 l-4 3" fill="none" stroke={C.lineUp} strokeWidth={1.4} strokeLinecap="round" />
        <line x1={226} y1={140} x2={236} y2={140} stroke={C.lineUp} strokeWidth={1.4} />
        <path d="M236 137 l4 3 l-4 3" fill="none" stroke={C.lineUp} strokeWidth={1.4} strokeLinecap="round" />
      </g>
    </Svg>
  );
}

/* ── Passo 1: a conta ───────────────────────────────────────────────────── */

export function ContaArt() {
  const botao = (y: number, texto: string, cor: string) => (
    <g key={texto}>
      <rect x={96} y={y} width={168} height={22} rx={7} fill={C.sub} stroke={C.lineUp} />
      <circle cx={112} cy={y + 11} r={4} fill={cor} />
      <text x={124} y={y + 14.5} fontSize={9} fill={C.dim}>{texto}</text>
    </g>
  );
  return (
    <Svg viewBox="0 0 360 150" title="Ecrã de entrada do Intervals.icu com as opções de conta">
      <Janela x={60} y={10} w={240} h={130} url="intervals.icu" />
      <text x={180} y={52} fontSize={12} fontWeight={700} fill={C.text} textAnchor="middle">
        Entrar no Intervals.icu
      </text>
      {botao(64, "Continuar com o Strava", "#fb923c")}
      {botao(92, "Continuar com a Google", "#60a5fa")}
      <Foco x={92} y={60} w={176} h={30} />
      <Nota x={180} y={128} texto="a mais rápida: usa o Strava que já tens" ancora="middle" />
    </Svg>
  );
}

/* ── Passo 2: ligar o relógio ───────────────────────────────────────────── */

export function LigarArt() {
  const linha = (y: number, texto: string, marcada: boolean) => (
    <g key={texto}>
      <Caixa x={88} y={y} marcada={marcada} />
      <text x={106} y={y + 9} fontSize={9} fill={marcada ? C.text : C.faint}>{texto}</text>
    </g>
  );
  return (
    <Svg viewBox="0 0 360 170" title="Bloco da marca do relógio nas definições do Intervals.icu">
      <Janela x={40} y={10} w={280} h={150} url="intervals.icu/settings" />
      <text x={64} y={50} fontSize={11} fontWeight={700} fill={C.text}>Garmin Connect</text>
      <rect x={236} y={39} width={60} height={20} rx={10} fill={C.accent} />
      <text x={266} y={52.5} fontSize={9} fontWeight={700} fill="var(--accent-fg)" textAnchor="middle">
        Connect
      </text>
      <line x1={64} y1={68} x2={296} y2={68} stroke={C.line} />
      {linha(78, "Importar as minhas atividades", true)}
      {linha(98, "Importar sono e frequência cardíaca", true)}
      {linha(120, "Enviar treinos planeados para o calendário", true)}
      <Foco x={80} y={113} w={224} h={26} />
      <Nota x={88} y={154} texto="esta é a que leva os treinos ao relógio" />
    </Svg>
  );
}

/* ── Passo 3: a chave ───────────────────────────────────────────────────── */

export function ChaveArt() {
  return (
    <Svg viewBox="0 0 360 150" title="Secção Developer Settings com a API key">
      <Janela x={40} y={10} w={280} h={130} url="intervals.icu/settings" />
      <text x={64} y={48} fontSize={8.5} fill={C.faint}>… fundo da página …</text>
      <text x={64} y={68} fontSize={11} fontWeight={700} fill={C.text}>Developer Settings</text>
      <text x={64} y={82} fontSize={8.5} fill={C.faint}>API Key</text>
      <rect x={64} y={90} width={196} height={24} rx={7} fill={C.hover} stroke={C.lineUp} />
      <text x={74} y={106} fontSize={10} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fill={C.dim} letterSpacing={1.5}>
        k7f3q9xw2mb8vt4n
      </text>
      <rect x={268} y={90} width={28} height={24} rx={7} fill={C.sub} stroke={C.lineUp} />
      <rect x={277} y={97} width={7} height={9} rx={1.5} fill="none" stroke={C.dim} strokeWidth={1.2} />
      <path d="M280 96 v-2 h7 v9 h-2" fill="none" stroke={C.dim} strokeWidth={1.2} strokeLinecap="round" />
      <Foco x={58} y={86} w={244} h={32} />
      <Nota x={64} y={134} texto="copia isto inteiro — é tudo o que trazes de lá" />
    </Svg>
  );
}

/* ── Passo 4: colar no TrainAI ──────────────────────────────────────────── */

export function ColarArt() {
  return (
    <Svg viewBox="0 0 360 180" title="Cartão Integrações no perfil do TrainAI">
      <rect x={40} y={10} width={280} height={160} rx={12} fill={C.card} stroke={C.line} />
      <text x={64} y={34} fontSize={11} fontWeight={700} fill={C.text}>Integrações</text>

      <circle cx={70} cy={54} r={8} fill="rgba(251,146,60,0.12)" stroke="rgba(251,146,60,0.35)" />
      <circle cx={70} cy={54} r={3} fill="#fb923c" />
      <text x={86} y={51} fontSize={9.5} fontWeight={600} fill={C.text}>Strava</text>
      <text x={86} y={62} fontSize={8} fill={C.faint}>Ligado · traz as tuas corridas</text>

      <line x1={64} y1={74} x2={296} y2={74} stroke={C.line} />

      <circle cx={70} cy={92} r={8} fill="rgba(96,165,250,0.12)" stroke="rgba(96,165,250,0.35)" />
      <circle cx={70} cy={92} r={3} fill="#60a5fa" />
      <text x={86} y={89} fontSize={9.5} fontWeight={600} fill={C.text}>Intervals.icu</text>
      <text x={86} y={100} fontSize={8} fill={C.faint}>Envia os treinos para o relógio</text>
      <rect x={248} y={82} width={48} height={20} rx={10} fill={C.accent} />
      <text x={272} y={95.5} fontSize={9} fontWeight={700} fill="var(--accent-fg)" textAnchor="middle">
        Ligar
      </text>

      <rect x={64} y={116} width={232} height={24} rx={7} fill={C.hover} stroke="var(--accent)" />
      <text x={74} y={132} fontSize={10} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fill={C.dim} letterSpacing={1.5}>
        k7f3q9xw2mb8vt4n
      </text>
      <rect x={64} y={146} width={232} height={22} rx={7} fill={C.accent} />
      <text x={180} y={160.5} fontSize={9.5} fontWeight={700} fill="var(--accent-fg)" textAnchor="middle">
        Ligar Intervals.icu
      </text>
    </Svg>
  );
}

/* ── O ritmo de limiar ──────────────────────────────────────────────────── */

export function RitmoArt() {
  const relogio = (x: number, titulo: string, ritmo: string | null, ok: boolean) => (
    <g key={titulo}>
      <rect x={x} y={34} width={124} height={86} rx={16} fill={C.card}
        stroke={ok ? C.accent : "var(--border-strong)"} strokeWidth={ok ? 1.6 : 1} />
      <text x={x + 62} y={24} fontSize={9} fontWeight={700} textAnchor="middle"
        fill={ok ? C.accent : C.faint}>{titulo}</text>
      <text x={x + 62} y={58} fontSize={8} fill={C.faint} textAnchor="middle">FASE 2 · 4 km</text>
      <text x={x + 62} y={84} fontSize={ritmo ? 17 : 15} fontWeight={700} textAnchor="middle"
        fill={ritmo ? C.text : "var(--border-strong)"}>
        {ritmo ?? "— : — —"}
      </text>
      <text x={x + 62} y={100} fontSize={8} fill={C.faint} textAnchor="middle">
        {ritmo ? "ritmo-alvo" : "sem alvo nenhum"}
      </text>
      <text x={x + 62} y={113} fontSize={8} fill={C.faint} textAnchor="middle">FC 162</text>
    </g>
  );
  return (
    <Svg viewBox="0 0 360 130" title="O mesmo treino no relógio, com e sem ritmo de limiar preenchido">
      {relogio(28, "COM ritmo de limiar", "4:50/km", true)}
      {relogio(208, "SEM ritmo de limiar", null, false)}
      <text x={180} y={78} fontSize={14} fill={C.faint} textAnchor="middle">vs</text>
    </Svg>
  );
}

/* ── A janela dos 7 dias ────────────────────────────────────────────────── */

export function JanelaArt() {
  const dias = ["S", "T", "Q", "Q", "S", "S", "D", "S", "T", "Q", "Q", "S", "S", "D"];
  return (
    <Svg viewBox="0 0 360 120" title="Os próximos sete dias chegam ao relógio; o resto fica à espera">
      {dias.map((d, i) => {
        const dentro = i < 7;
        const x = 22 + i * 24;
        return (
          <g key={i}>
            <rect x={x} y={40} width={19} height={26} rx={5}
              fill={dentro ? "rgba(34,197,94,0.14)" : C.sub}
              stroke={dentro ? C.accent : C.line} />
            <text x={x + 9.5} y={57} fontSize={8.5} textAnchor="middle"
              fill={dentro ? C.accent : C.faint} fontWeight={dentro ? 700 : 400}>{d}</text>
          </g>
        );
      })}
      <text x={22} y={32} fontSize={9} fontWeight={700} fill={C.accent}>
        já no relógio
      </text>
      <text x={196} y={32} fontSize={9} fontWeight={700} fill={C.faint}>
        ainda só no Intervals
      </text>
      <line x1={186} y1={36} x2={186} y2={72} stroke={C.lineUp} strokeDasharray="3 3" />
      <text x={22} y={88} fontSize={9} fill={C.dim}>
        Todos os dias o Intervals empurra mais um dia para a frente.
      </text>
      <text x={22} y={102} fontSize={9} fill={C.dim}>
        Um calendário vazio daqui a duas semanas é normal — não é avaria.
      </text>
    </Svg>
  );
}

export const ART = {
  conta: ContaArt,
  ligar: LigarArt,
  chave: ChaveArt,
  colar: ColarArt,
} as const;
