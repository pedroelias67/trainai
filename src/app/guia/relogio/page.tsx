// The page to send someone whose watch is not getting their workouts.
//
// Public on purpose: it is meant to be pasted into an email to someone who may
// not have signed in yet, and a link that demands a login first is a link that
// does not get followed. There is nothing personal on it.

import type { Metadata } from "next";
import Link from "next/link";
import { LogoFull } from "@/components/ui/Logo";
import { INTERVALS_GUIDE, THRESHOLD_HELP } from "@/lib/intervals-setup";
import { ART, CaminhoArt, RitmoArt, JanelaArt } from "@/components/guide/WatchSetupArt";
import { PrintButton } from "@/components/guide/PrintButton";

export const metadata: Metadata = {
  title: "Pôr os treinos no relógio — TrainAI",
  description:
    "Guia passo a passo para ligar o TrainAI ao teu Garmin, COROS, Suunto ou Wahoo através do Intervals.icu.",
};

function Seccao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold text-[var(--text-primary)]">{titulo}</h2>
      {children}
    </section>
  );
}

export default function GuiaRelogioPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-xl bg-[var(--bg-base)]/80 px-6 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <LogoFull size={28} />
          <Link href="/"
            className="print:hidden text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-sm transition-colors">
            ← Voltar
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-12 space-y-12">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[var(--accent)] uppercase mb-3">
            Configuração · uma vez só
          </p>
          <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-4 leading-tight">
            Pôr os treinos do TrainAI no teu relógio
          </h1>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Dez minutos, quatro passos, e nunca mais pensas nisto. No fim, o treino de cada dia
            aparece sozinho no teu Garmin, COROS, Suunto ou Wahoo — com as fases, as distâncias e
            os ritmos — e tu só tens de carregar em começar.
          </p>
          <div className="mt-6">
            <PrintButton />
          </div>
        </div>

        <Seccao titulo="Porque é preciso um site pelo meio">
          <p className="text-[var(--text-secondary)] leading-relaxed">
            As marcas de relógios não aceitam treinos vindos diretamente de uma app pequena como o
            TrainAI: exigem um contrato comercial. O <strong className="text-[var(--text-primary)]">Intervals.icu</strong> já
            tem esse acordo com todas elas, é gratuito, e deixa-nos usá-lo como carteiro. É só isso
            que ele faz aqui.
          </p>
          <CaminhoArt />
          <p className="text-[var(--text-secondary)] leading-relaxed text-sm">
            Repara que são dois caminhos diferentes. O <strong className="text-[var(--text-primary)]">Strava</strong> traz
            para a app as corridas que já fizeste, e é o que faz funcionar a análise semanal — isso
            provavelmente já tens. O <strong className="text-[var(--text-primary)]">Intervals.icu</strong> faz o
            contrário: leva ao relógio os treinos que ainda vais fazer. Um não substitui o outro.
          </p>
        </Seccao>

        <Seccao titulo="Antes de começares">
          <ul className="space-y-2.5 text-[var(--text-secondary)] text-sm leading-relaxed">
            <li className="flex gap-3">
              <span className="text-[var(--accent)] shrink-0">·</span>
              <span>Conta no TrainAI, criada e com sessão iniciada.</span>
            </li>
            <li className="flex gap-3">
              <span className="text-[var(--accent)] shrink-0">·</span>
              <span>
                Os dados de acesso do teu relógio — o email e a palavra-passe do Garmin Connect,
                do COROS, do que usares no telemóvel. Vais precisar deles uma vez.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-[var(--accent)] shrink-0">·</span>
              <span>
                De preferência um computador. Dá para fazer tudo no telemóvel, mas há uma chave
                comprida para copiar e colar entre dois sites, e isso é mais fácil num ecrã grande.
              </span>
            </li>
          </ul>
        </Seccao>

        <div className="space-y-10">
          {INTERVALS_GUIDE.map((passo, i) => {
            const Desenho = ART[passo.art];
            return (
              <section key={passo.title} className="space-y-4">
                <div className="flex items-start gap-3">
                  <span className="shrink-0 w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <h2 className="text-lg font-semibold text-[var(--text-primary)] leading-snug">
                      {passo.title}
                    </h2>
                    <p className="text-[var(--text-muted)] text-sm">{passo.detail}</p>
                  </div>
                </div>

                <div className="sm:pl-10 space-y-4">
                  {passo.body.map(p => (
                    <p key={p} className="text-[var(--text-secondary)] leading-relaxed">{p}</p>
                  ))}

                  <Desenho />

                  {passo.atencao && (
                    <div className="flex gap-3 p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
                      <span className="shrink-0 text-sm">💡</span>
                      <p className="text-[var(--text-secondary)] text-sm leading-relaxed">
                        {passo.atencao}
                      </p>
                    </div>
                  )}

                  {passo.link && (
                    <a href={passo.link.href}
                      target={passo.link.href.startsWith("http") ? "_blank" : undefined}
                      rel="noopener noreferrer"
                      className="inline-block text-sm text-[var(--accent)] hover:text-[var(--accent-hover)] underline underline-offset-4">
                      {passo.link.label} →
                    </a>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <Seccao titulo="O quinto passo, que ninguém te diz">
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Este é o erro que mais vezes vimos, e o mais difícil de descobrir sozinho, porque nada
            falha: o treino chega ao relógio inteiro, com as fases certas e as distâncias certas, e
            apenas <em>sem ritmos</em>. O relógio acaba a orientar-te pela frequência cardíaca e tu
            nunca percebes porquê.
          </p>
          <RitmoArt />
          <p className="text-[var(--text-secondary)] leading-relaxed">
            A causa é uma definição em falta no Intervals.icu: ele recusa-se a mandar alvos de ritmo
            para o relógio enquanto não souber a que ritmo corres.
          </p>
          <p className="text-[var(--text-secondary)] leading-relaxed">{THRESHOLD_HELP.why}</p>
          <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] space-y-2">
            <p className="text-[var(--text-primary)] text-sm font-medium">Onde se preenche</p>
            <p className="text-[var(--text-secondary)] text-sm leading-relaxed">{THRESHOLD_HELP.where}</p>
            <p className="text-[var(--text-muted)] text-sm leading-relaxed">
              Põe o ritmo a que aguentas correr cerca de uma hora no máximo esforço. Não tem de ser
              exacto — serve para converter zonas em ritmos, e podes afiná-lo depois. Se não fazes
              ideia, usa o teu ritmo médio de uma prova de 10 km.
            </p>
          </div>
          <p className="text-[var(--text-secondary)] text-sm leading-relaxed">
            O TrainAI verifica isto por ti no momento em que ligas a chave, e avisa-te no ecrã se
            estiver em falta.
          </p>
        </Seccao>

        <Seccao titulo="Como saber que funcionou">
          <ol className="space-y-3 text-[var(--text-secondary)] leading-relaxed">
            <li className="flex gap-3">
              <span className="text-[var(--accent)] font-semibold shrink-0">1.</span>
              <span>No TrainAI, abre o <strong className="text-[var(--text-primary)]">Plano</strong> e
                carrega em enviar os treinos da semana. Deve dizer-te quantos foram.</span>
            </li>
            <li className="flex gap-3">
              <span className="text-[var(--accent)] font-semibold shrink-0">2.</span>
              <span>Abre o calendário do teu relógio no telemóvel — o Garmin Connect, por exemplo.
                Os treinos dos próximos dias devem estar lá, com os nomes do teu plano.</span>
            </li>
            <li className="flex gap-3">
              <span className="text-[var(--accent)] font-semibold shrink-0">3.</span>
              <span>Abre um deles e confirma que cada fase tem um ritmo-alvo e não só uma duração.
                Se tiver, está tudo feito.</span>
            </li>
          </ol>
        </Seccao>

        <Seccao titulo="O que parece avaria e não é">
          <div className="space-y-5">
            <div>
              <p className="text-[var(--text-primary)] font-medium mb-2">
                O calendário do relógio está vazio daqui a duas semanas
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed text-sm mb-4">
                É assim de propósito. O Intervals.icu só entrega ao relógio os próximos sete dias,
                para não encher o aparelho com treinos distantes. Todos os dias empurra mais um dia.
                Os treinos que não vês estão lá, à espera da vez.
              </p>
              <JanelaArt />
            </div>

            <div>
              <p className="text-[var(--text-primary)] font-medium mb-2">
                Enviei a semana e o calendário do relógio ficou vazio
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed text-sm">
                Cada envio reescreve a semana, e o relógio demora a receber a versão nova. Medimos:
                menos de uma hora. Se passou muito mais do que isso, confirma no Intervals.icu que a
                opção de enviar treinos planeados continua marcada no bloco da tua marca.
              </p>
            </div>

            <div>
              <p className="text-[var(--text-primary)] font-medium mb-2">
                Mudei o treino na app e o relógio mostra o antigo
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed text-sm">
                O plano envia-se sozinho sempre que muda, mas o relógio só vai buscar o calendário
                quando sincroniza. Abre a app do relógio no telemóvel e deixa-a sincronizar, ou
                espera pela sincronização automática seguinte.
              </p>
            </div>

            <div>
              <p className="text-[var(--text-primary)] font-medium mb-2">
                Tenho uma Polar
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed text-sm">
                Aí não há volta a dar: o Intervals.icu não suporta a Polar. O plano, a análise
                semanal e tudo o resto funcionam na mesma — só os treinos é que não chegam ao pulso,
                e tens de os ler no telemóvel.
              </p>
            </div>
          </div>
        </Seccao>

        <div className="pt-6 border-t border-[var(--border)] space-y-3">
          {/* Numa folha ou num PDF reencaminhado não há link para seguir, e a
              versão no site é a que está a par das mudanças do Intervals. */}
          <p className="hidden print:block text-[var(--text-muted)] text-sm">
            Versão sempre actual deste guia: trainai.pedroelias.com/guia/relogio
          </p>
          <p className="text-[var(--text-secondary)] leading-relaxed text-sm">
            Encalhaste nalgum passo? Escreve para{" "}
            <a href="mailto:pedro@trainai.pedroelias.com"
              className="text-[var(--accent)] hover:text-[var(--accent-hover)]">
              pedro@trainai.pedroelias.com
            </a>{" "}
            e diz em qual — é mais rápido do que insistir.
          </p>
        </div>
      </main>
    </div>
  );
}
