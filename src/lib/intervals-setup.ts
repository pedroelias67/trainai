// Setting up Intervals.icu, written once.
//
// These steps existed inside the connect form, which is the one place an
// athlete only reaches if they already know to look for it. They are now also
// sent by email to someone whose watch is not receiving workouts, and the two
// must not drift: an athlete comparing the mail against the screen should find
// the same four steps in the same order.

export const INTERVALS_STEPS = [
  {
    title: "Cria uma conta gratuita",
    detail: "Em intervals.icu. Leva um minuto e não custa nada.",
  },
  {
    title: "Liga lá o teu relógio",
    detail:
      "Ícone do perfil → Settings → Integrations → escolhe a tua marca → Connect. " +
      "Inicia sessão com a mesma conta do relógio.",
  },
  {
    title: "Copia a API key",
    detail: "Ainda em Settings, desce até ao fundo, a Developer Settings.",
  },
  {
    title: "Cola-a no TrainAI",
    detail: "No Perfil, no cartão do Intervals.icu, carrega em Ligar.",
  },
];

/**
 * Why a threshold pace has to be set, in the athlete's terms.
 *
 * The failure it prevents is the quietest one in the whole app: the workout
 * reaches the watch with every step in place, and only the pace targets are
 * gone, so the watch counts down minutes and guides by heart rate instead.
 */
export const THRESHOLD_HELP = {
  where: "intervals.icu → Settings → Corrida → Definições de Ritmo → Ritmo de Limiar",
  why:
    "Sem esse valor, o Intervals.icu descarta os alvos de ritmo a caminho do relógio. " +
    "O treino aparece correto na app e no Intervals.icu, e chega ao relógio com as fases " +
    "sem ritmo nenhum — só com a duração.",
};

/** The one page to send someone who is setting this up. */
export const GUIDE_PATH = "/guia/relogio";

export type GuideStep = {
  title: string;
  detail: string;
  /** Paragraphs, in the order they are read. */
  body: string[];
  /** Which illustration sits beside the step. */
  art: "ligar" | "chave" | "colar" | "conta";
  link?: { href: string; label: string };
  /** The mistake people actually make at this step. */
  atencao?: string;
};

// Written against INTERVALS_STEPS rather than beside it: the heading of each
// step in the guide and the one-liner in the setup email are the same string,
// so the two cannot come to say different things. Four entries, one per step —
// the tuple type is what stops a step being added here and nowhere else.
const DETALHE: [
  Omit<GuideStep, "title" | "detail">,
  Omit<GuideStep, "title" | "detail">,
  Omit<GuideStep, "title" | "detail">,
  Omit<GuideStep, "title" | "detail">,
] = [
  {
    art: "conta",
    link: { href: "https://intervals.icu", label: "Abrir intervals.icu" },
    body: [
      "O Intervals.icu é um site gratuito de análise de treino. Aqui serve de carteiro: " +
        "o TrainAI entrega-lhe os treinos da semana e ele põe-nos no calendário do teu relógio.",
      "Entra com a conta Google, Facebook ou Strava que já tiveres — é mais rápido do que " +
        "criar uma palavra-passe nova, e serve na mesma.",
    ],
    atencao:
      "Não precisas de perceber nada do site nem de o voltar a abrir depois. Fica a trabalhar sozinho.",
  },
  {
    art: "ligar",
    link: { href: "https://intervals.icu/settings", label: "Abrir as definições" },
    body: [
      "Nas definições, desce até encontrares o bloco da tua marca — Garmin, COROS, Suunto ou " +
        "Wahoo. Carrega em Connect e inicia sessão com a mesma conta que usas no telemóvel para " +
        "ver os teus treinos.",
      "Nesse bloco há várias caixas para marcar. Interessa-te sobretudo a que autoriza o " +
        "Intervals a enviar treinos planeados para o teu calendário — costuma ser a última. " +
        "Sem ela, o Intervals recebe as tuas corridas mas nunca te manda nada.",
    ],
    atencao:
      "A Polar não é suportada pelo Intervals.icu. Com uma Polar, o plano continua a funcionar na " +
      "app e no telemóvel; só não vai parar ao pulso.",
  },
  {
    art: "chave",
    link: { href: "https://intervals.icu/settings", label: "Abrir as definições" },
    body: [
      "Ainda na mesma página de definições, vai até ao fundo de tudo, a uma secção chamada " +
        "Developer Settings. Lá está uma API key: uma palavra-passe comprida que serve só para " +
        "o TrainAI falar com o Intervals em teu nome.",
      "Copia-a inteira. É a única coisa que tens de trazer de lá.",
    ],
    atencao:
      "Trata-a como uma palavra-passe: não a mandes por mensagem a ninguém. Se a perderes ou a " +
      "quiseres anular, gera outra ali mesmo — a antiga deixa de funcionar.",
  },
  {
    art: "colar",
    link: { href: "/dashboard/profile", label: "Abrir o meu perfil" },
    body: [
      "No TrainAI, abre o Perfil e procura o cartão Integrações. Na linha do Intervals.icu, " +
        "carrega em Ligar, cola a chave e confirma.",
      "A app verifica a chave na hora. Se estiver certa, a linha passa a dizer «Ligado» e cada " +
        "semana do teu plano ganha um botão para enviar os treinos.",
    ],
    atencao:
      "Se aparecer «Chave inválida», é quase sempre um espaço a mais ou meia chave copiada. " +
      "Volta ao Intervals e copia outra vez, do princípio ao fim.",
  },
];

export const INTERVALS_GUIDE: GuideStep[] = INTERVALS_STEPS.map((s, i) => ({ ...s, ...DETALHE[i] }));
