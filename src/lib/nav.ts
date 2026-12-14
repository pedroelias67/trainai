// Where you can go in the app, written once.
//
// The header used to be copied into seventeen pages, each with its own list.
// They drifted: ten destinations on the home page, nine on Zonas, four on
// Nutrição, none at all on the plan history. "Nutrição" was reachable from six
// pages and invisible from five, so an athlete who went to the calendar found
// the app had quietly lost a section. Nobody wrote that on purpose — it is what
// copying a menu seventeen times does over a year.
//
// The mobile bar read a second, shorter list of its own, which is how five
// sections ended up with no route at all on a phone — in an app installed as a
// PWA and used standing in the street after a run. Both now read this.

export type Destino = {
  href: string;
  label: string;
  /** One line saying what is there, for the "Mais" sheet. */
  nota?: string;
};

/**
 * The four a runner opens without thinking: what am I doing today, what does
 * the plan say, when is it, and what did I actually do. These stay in reach on
 * every screen size.
 */
export const PRINCIPAIS: Destino[] = [
  { href: "/dashboard", label: "Início" },
  { href: "/dashboard/plan", label: "Plano" },
  { href: "/dashboard/calendar", label: "Calendário" },
  { href: "/dashboard/activities", label: "Atividades" },
];

/** Opened on purpose rather than by habit — but opened, which is the point. */
export const SECUNDARIOS: Destino[] = [
  { href: "/dashboard/fitness", label: "Fitness", nota: "Forma, fadiga e carga ao longo do tempo" },
  { href: "/dashboard/zones", label: "Zonas", nota: "Em que frequência cardíaca e ritmo treinar" },
  { href: "/dashboard/nutrition", label: "Nutrição", nota: "O plano alimentar à volta do treino" },
  { href: "/dashboard/shoes", label: "Sapatilhas", nota: "Quilómetros por par e quando trocar" },
  { href: "/dashboard/plans", label: "Histórico", nota: "Os blocos já cumpridos e o que foi treinado" },
  { href: "/dashboard/chat", label: "Chat IA", nota: "Perguntas ao treinador sobre o teu treino" },
  { href: "/dashboard/ajuda", label: "Ajuda", nota: "Como usar a aplicação, de uma ponta à outra" },
];

export const PERFIL: Destino = { href: "/dashboard/profile", label: "Perfil", nota: "Dados, ligações e notificações" };

export const TODOS: Destino[] = [...PRINCIPAIS, ...SECUNDARIOS, PERFIL];

/**
 * Whether a destination is the one being shown.
 *
 * "/dashboard" has to match exactly or it would light up on every page, and
 * "/dashboard/plan" must not claim "/dashboard/plans" — two destinations whose
 * names differ by one letter, which is its own problem.
 */
export function estaActivo(href: string, pathname: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}
