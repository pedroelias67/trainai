import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { format } from "date-fns";
import { pt } from "date-fns/locale";
import { LogoFull } from "@/components/ui/Logo";
import { WeeklyAnalysis } from "@/components/dashboard/WeeklyAnalysis";
import { PlanWeekGrid } from "@/components/dashboard/PlanWeekGrid";
import { PlanWeekCollapsible } from "@/components/dashboard/PlanWeekCollapsible";
import { ArchivePlan } from "@/components/dashboard/ArchivePlan";
import { GeneratePlanForEvent } from "@/components/dashboard/GeneratePlanForEvent";
import { PausePlanCard } from "@/components/dashboard/PausePlanCard";
import { getSessionUserId } from "@/lib/session";
import { parseWeekAnalysis } from "@/lib/week-analysis";
import { WatchNoticeBanner } from "@/components/dashboard/WatchNoticeBanner";
import { loadWatchNotice } from "@/lib/athlete-watch";


export default async function PlanPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/auth/login");

  const athlete = await prisma.athlete.findUnique({
    where: { userId },
    include: {
      trainingPlans: {
        // PAUSED as well as ACTIVE: a suspended plan still has to be visible,
        // or the athlete who paused it has no way back to it.
        where: { status: { in: ["ACTIVE", "PAUSED"] } },
        orderBy: { createdAt: "desc" },
        include: {
          event: true,
          weeks: {
            orderBy: { weekNumber: "asc" },
            include: { sessions: { orderBy: { date: "asc" } } },
          },
        },
        take: 1,
      },
    },
  });

  if (!athlete) redirect("/onboarding");

  const plan = athlete.trainingPlans[0];

  // Said here as well as on the dashboard: this is the page with the button
  // that fixes it, and the page someone opens when the watch looks wrong.
  const avisoRelogio = await loadWatchNotice(athlete.id);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // Races already entered that no active plan covers.
  //
  // This used to be computed only when there was no plan at all, which left an
  // athlete stuck on the day after their race: the block was over, the plan was
  // still ACTIVE until the Monday cron archived it, and the only control that
  // starts the next one lived inside the "no active plan" empty state. So the
  // next race could be entered and never planned for, with nothing on screen
  // explaining why.
  const porCobrir = await prisma.event.findMany({
    where: {
      athleteId: athlete.id,
      date: { gte: new Date() },
      trainingPlans: { none: { status: "ACTIVE" } },
    },
    orderBy: { date: "asc" },
    select: { id: true, name: true, date: true, distance: true, priority: true },
  });

  // Only a target race gets a plan. A B or C race is run inside the plan built
  // for the A race, which reads the calendar as it is generated and eases the
  // days around it. Offering to generate one FOR a secondary race would aim
  // the block at the wrong day and supersede the right plan — and it offered
  // exactly that, right after the athlete marked the race as secondary.
  //
  // The fallback matters: an athlete whose only pending race is a B still
  // needs a way out, or the page has no door at all. Onboarding defaults to A,
  // so this is the uncommon path.
  const alvos = porCobrir.filter(e => e.priority === "A");
  const pendingEvents = alvos.length > 0 ? alvos : porCobrir;

  // The plan is over: its race has been run and its last week has passed.
  // Until the cron completes it, the plan is still the active one — true, and
  // no reason to hide the door to the next block.
  const planoTerminado = !!plan && plan.status === "ACTIVE" && new Date(plan.endDate) < startOfToday;
  const suspenso = plan?.status === "PAUSED";

  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-xl bg-[var(--bg-base)]/80 px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <LogoFull size={30} href="/dashboard" />
          <nav className="hidden md:flex items-center gap-1">
            {[
              { href: "/dashboard", label: "Dashboard" },
              { href: "/dashboard/plan", label: "Plano" },
              { href: "/dashboard/nutrition", label: "Nutrição" },
              { href: "/dashboard/calendar", label: "Calendário" },
              { href: "/dashboard/fitness", label: "Fitness" },
              { href: "/dashboard/activities", label: "Atividades" },
              { href: "/dashboard/chat", label: "Chat IA" },
              { href: "/dashboard/profile", label: "Perfil" },
            ].map((item) => (
              <Link key={item.href} href={item.href}
                className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all">
                {item.label}
              </Link>
            ))}
          </nav>
          <Link href="/dashboard" className="text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-sm transition-colors">← Dashboard</Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {avisoRelogio && (
          <div className="mb-6">
            <WatchNoticeBanner notice={avisoRelogio} />
          </div>
        )}

        {!plan ? (
          <div className="card text-center py-20">
            <p className="text-4xl mb-4">📋</p>
            <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Sem plano ativo</h2>
            <p className="text-[var(--text-muted)] text-sm mb-6">
              {pendingEvents.length > 0
                ? "Gera o plano para uma prova que já tens, ou cria uma nova."
                : "Cria um evento para gerar o teu plano personalizado"}
            </p>
            <Link href="/onboarding" className={pendingEvents.length > 0 ? "btn-secondary inline-block" : "btn-primary inline-block"}>
              {pendingEvents.length > 0 ? "Criar outra prova" : "Criar plano"}
            </Link>
            <GeneratePlanForEvent events={pendingEvents.map(e => ({ ...e, date: e.date.toISOString() }))} />
            <Link href="/dashboard/plans" className="block mt-8 text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-xs transition-colors">
              Histórico de planos →
            </Link>
          </div>
        ) : (
          <div>
            {/* Plan header */}
            {/* On a phone the title and the actions cannot share a row: the
                actions are shrink-0, so the race name was the only thing that
                could give, and "São Silvestre de Coimbra" came out one word per
                line. Below sm they stack, and the actions sit in a row of their
                own. The coach's notes are no longer inside the title column —
                full width, they read as a paragraph instead of a ribbon. */}
            <PausePlanCard
              planId={plan.id}
              paused={suspenso}
              pausedReason={plan.pausedReason ?? null}
            />

            {planoTerminado && (
              <div className="card mb-6 border-blue-500/30">
                <h2 className="font-semibold text-[var(--text-primary)] text-sm">
                  Este plano chegou ao fim
                </h2>
                <p className="text-[var(--text-muted)] text-xs mt-1 leading-relaxed">
                  {pendingEvents.length > 0
                    ? "A prova foi corrida e o plano cumpriu o seu curso. Gera o plano da próxima — este fica guardado no teu histórico, com tudo o que treinaste."
                    : "A prova foi corrida e o plano cumpriu o seu curso. Cria a próxima prova para gerares o plano seguinte."}
                </p>
                {pendingEvents.length > 0 ? (
                  <GeneratePlanForEvent events={pendingEvents.map(e => ({ ...e, date: e.date.toISOString() }))} />
                ) : (
                  <Link href="/dashboard/profile" className="btn-primary inline-block text-xs py-2 mt-3">
                    Criar a próxima prova
                  </Link>
                )}
              </div>
            )}

            <div className="mb-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className={`text-xs font-medium uppercase tracking-widest mb-1 ${
                    suspenso ? "text-amber-400" : planoTerminado ? "text-blue-400" : "text-green-400"}`}>
                    {suspenso ? "Plano suspenso" : planoTerminado ? "Plano terminado" : "Plano ativo"}
                  </p>
                  <h1 className="text-2xl font-bold text-[var(--text-primary)]">{plan.event.name}</h1>
                  <p className="text-[var(--text-muted)] text-sm mt-1 first-letter:uppercase">
                    {format(new Date(plan.event.date), "d 'de' MMMM yyyy", { locale: pt })}
                    {" · "}{plan.totalWeeks} semanas
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:flex-col sm:items-end sm:gap-2 sm:shrink-0">
                  <Link href="/dashboard/plan/edit" className="btn-secondary text-sm py-2">
                    Editar preferências
                  </Link>
                  <ArchivePlan planId={plan.id} />
                  <Link href="/dashboard/plans" className="text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-xs transition-colors">
                    Histórico de planos →
                  </Link>
                </div>
              </div>
              {plan.coachNotes && (
                <p className="mt-4 text-[var(--text-secondary)] text-sm leading-relaxed max-w-2xl">{plan.coachNotes}</p>
              )}
            </div>

            {/* Weeks — current + future first, past weeks at the bottom */}
            <div className="space-y-3">
              {[
                ...plan.weeks.filter(w => w.weekNumber >= plan.currentWeek),
                ...plan.weeks.filter(w => w.weekNumber < plan.currentWeek).reverse(),
              ].map((week) => {
                const isCurrentWeek = week.weekNumber === plan.currentWeek;
                const isPastWeek = week.weekNumber < plan.currentWeek;
                const isFutureWeek = week.weekNumber > plan.currentWeek;
                const completedCount = week.sessions.filter((s) => s.completed).length;
                // Past weeks collapsed by default; current and future open
                const defaultOpen = !isPastWeek;

                const weekHeader = (
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {isCurrentWeek && (
                      <span className="shrink-0 text-xs font-medium text-green-400 bg-green-500/10 border border-green-500/20 px-2 py-0.5 rounded-full">
                        Semana atual
                      </span>
                    )}
                    <h2 className={`font-semibold text-sm truncate ${isPastWeek ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"}`}>
                      Semana {week.weekNumber}
                      {week.focus && <span className="text-[var(--text-muted)] font-normal"> · {week.focus}</span>}
                    </h2>
                    <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] ml-auto shrink-0">
                      <span>{completedCount}/{week.sessions.length} treinos</span>
                      {week.totalDistance && <span>{week.totalDistance} km</span>}
                      {isPastWeek && completedCount === week.sessions.filter(s => !s.cancelled).length && (
                        <span className="text-green-400">✓</span>
                      )}
                      {isFutureWeek && <span className="text-[var(--text-faint)]">Em breve</span>}
                    </div>
                  </div>
                );

                return (
                  <div key={week.id}
                    className={`rounded-2xl border overflow-hidden transition-all ${
                      isCurrentWeek
                        ? "border-green-500/30 bg-green-500/3"
                        : isPastWeek
                        ? "border-[var(--border)] bg-[var(--bg-card)]/50 opacity-70 hover:opacity-100 transition-opacity"
                        : "border-[var(--border)] bg-[var(--bg-card)]"
                    }`}>
                    <PlanWeekCollapsible
                      weekId={week.id}
                      defaultOpen={defaultOpen}
                      header={weekHeader}
                      zipHref={`/api/weeks/${week.id}/export-tcx-zip`}
                      intervalsConnected={!!athlete.intervalsIcuApiKey}
                      past={week.endDate < startOfToday}
                    >
                      {/* Sessions */}
                      <PlanWeekGrid sessions={week.sessions.map((s) => ({
                        id: s.id,
                        name: s.name,
                        sessionType: s.sessionType,
                        sport: s.sport,
                        date: s.date.toISOString(),
                        dayOfWeek: s.dayOfWeek,
                        plannedDistance: s.plannedDistance ?? null,
                        plannedDuration: s.plannedDuration ?? null,
                        completed: s.completed,
                        isPriority: s.isPriority,
                        cancelled: s.cancelled,
                        shortDescription: s.shortDescription ?? null,
                        coachTip: s.coachTip ?? null,
                      }))} />

                      {/* Week coach message */}
                      {week.coachMessage && (
                        <div className="mx-3 mb-3 p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hover)]">
                          <p className="text-xs text-[var(--text-muted)] uppercase tracking-widest mb-1">Nota do treinador</p>
                          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{week.coachMessage}</p>
                        </div>
                      )}

                      {/* AI adaptations applied */}
                      {week.adaptationsApplied && week.adaptations && (
                        <div className="mx-3 mb-3 p-3 rounded-xl bg-blue-500/8 border border-blue-500/20">
                          <p className="text-xs text-blue-400 uppercase tracking-widest mb-1.5">✦ Plano adaptado pela IA</p>
                          <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">{week.adaptations}</p>
                        </div>
                      )}

                      {/* Weekly AI analysis */}
                      {(isPastWeek || isCurrentWeek) && (
                        <div className="mx-3 mb-3 p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
                          <WeeklyAnalysis
                            weekId={week.id}
                            weekNumber={week.weekNumber}
                            savedAnalysis={parseWeekAnalysis(week.aiAnalysis)}
                          />
                        </div>
                      )}
                    </PlanWeekCollapsible>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
