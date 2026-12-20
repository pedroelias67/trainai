import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { format } from "date-fns";
import { pt } from "date-fns/locale";
import { WorkoutExportButton } from "@/components/dashboard/WorkoutExportModal";
import { SessionJournal } from "@/components/dashboard/SessionJournal";
import NutritionPlan from "@/components/dashboard/NutritionPlan";
import { SessionDetailLoader } from "@/components/dashboard/SessionDetailLoader";
import { sessionTypeLabel, sessionTypeDescription } from "@/lib/session-types";
import { getSessionUserId } from "@/lib/session";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { ActivityRoute } from "@/components/dashboard/ActivityRoute";
import { ActivitySplits } from "@/components/dashboard/ActivitySplits";
import { SessionCoachNote } from "@/components/dashboard/SessionCoachNote";
import { ShoeSelector } from "@/components/dashboard/ShoeSelector";
import ActivityShareCard from "@/components/dashboard/ActivityShareCard";
import { trimTrackEnds } from "@/lib/share-privacy";
import { formatClock } from "@/lib/format";
import { zonasDaAtividade } from "@/lib/activity-zones";
import { ZoneBasisNote } from "@/components/dashboard/ZoneBasisNote";

const sessionTypeColors: Record<string, string> = {
  EASY: "bg-green-500/10 text-green-400 border-green-500/20",
  LONG: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  TEMPO: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  INTERVALS: "bg-red-500/10 text-red-400 border-red-500/20",
  RECOVERY: "bg-zinc-500/10 text-[var(--text-secondary)] border-zinc-500/20",
  STRENGTH: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  BRICK: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  SWIM: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  RACE: "bg-rose-500/10 text-rose-400 border-rose-500/20",
};


const sportIcons: Record<string, string> = {
  RUNNING: "🏃", CYCLING: "🚴", SWIMMING: "🏊",
  TRIATHLON_SPRINT: "🏊🚴🏃", TRIATHLON_OLYMPIC: "🏊🚴🏃",
  TRIATHLON_HALF: "🏊🚴🏃", TRIATHLON_FULL: "🏊🚴🏃",
};

const zoneColors = ["bg-zinc-500", "bg-green-500", "bg-yellow-500", "bg-orange-500", "bg-red-500"];

export default async function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getSessionUserId();
  if (!userId) redirect("/auth/login");

  const athlete = await prisma.athlete.findUnique({ where: { userId } });
  if (!athlete) redirect("/onboarding");

  const session = await prisma.trainingSession.findUnique({
    where: { id },
    include: {
      week: { include: { plan: { include: { event: true } } } },
      activity: true,
    },
  });

  if (!session || session.week.plan.athleteId !== athlete.id) notFound();

  const sapatilhas = session.activity && session.sport === "RUNNING"
    ? await prisma.shoe.findMany({
        where: { athleteId: athlete.id },
        orderBy: [{ retired: "asc" }, { createdAt: "desc" }],
        select: { id: true, name: true, brand: true, retired: true },
      })
    : [];

  const zones = session.plannedZones as Record<string, number> | null;

  // Once the session has been run, the page is about the run, not the
  // instructions for it. The plan was six blocks above the result, so the
  // athlete had to scroll past advice he no longer needed — and then click
  // through to another page to see what he had actually done.
  const feito = session.activity;
  // Medidas contra as zonas deste atleta, não contra as da Strava: é nas
  // nossas que o treino foi pedido. Ver src/lib/activity-zones.ts.
  const zonasReais = feito
    ? zonasDaAtividade({
        hrHistogram: feito.hrHistogram,
        hrZones: feito.hrZones,
        maxHR: athlete.maxHR,
        restingHR: athlete.restingHR,
      })
    : null;
  // A consulta já trazia isto; faltava mostrá-lo. Eram a razão do segundo
  // clique: o mapa e os parciais viviam noutra página.
  const percurso = (feito?.gpsTrack ?? null) as
    Array<{ lat: number; lng: number; ele?: number; hr?: number; pace?: number }> | null;
  const parciais = (feito?.splits ?? null) as Array<{ km: number; pace: string; hr: number }> | null;

  // "5:51/km" as a headline number is too wide for a third of a phone screen —
  // it broke after the "k" and left an "m" on its own line. The unit belongs in
  // the label, like km and min. Split rather than strip "/km": a swim pace is
  // "1:45/100m" and must keep its own unit.
  const ritmo = (p: string | null) => {
    const [valor, unidade] = (p ?? "").split("/");
    return { valor: valor || "—", unidade: unidade ? `min/${unidade}` : "ritmo" };
  };
  const ritmoFeito = ritmo(feito?.avgPace ?? null);
  const ritmoAlvo = ritmo(session.plannedPace);
  const trilho = session.terrain === "TRAIL";

  // The target pace belongs to the main block, while the distance and duration
  // beside it belong to the whole session. Shown as a plain "alvo" the two
  // contradict each other: a tempo of 5,3 km at 5:00/km reads as 26 minutes
  // next to the 34 the plan asked for, and an athlete who ran the block
  // perfectly sees an average that misses the target by half a minute.
  //
  // The coach is already told to judge by the block and never by the average.
  // This says the same thing on screen. A session with no block — an easy run,
  // a long run — has one pace throughout, and there the word "alvo" is right.
  const alvoDoBloco = !!session.mainSet;
  const palavraAlvo = alvoDoBloco ? "no bloco" : "alvo";

  // The three numbers at the top: what was run, with the target as small print.
  const metricas = feito
    ? [
        {
          valor: feito.distance != null ? (feito.distance / 1000).toFixed(1) : "—",
          rotulo: "km",
          alvo: session.plannedDistance != null ? `${session.plannedDistance} previstos` : null,
        },
        {
          valor: feito.duration != null ? String(Math.round(feito.duration / 60)) : "—",
          rotulo: "min",
          alvo: session.plannedDuration != null ? `${session.plannedDuration} previstos` : null,
        },
        // Numa sessão de trilho o ritmo não tem alvo porque não serve de alvo:
        // o terceiro número é o desnível, que é o que ele pode cumprir.
        trilho
          ? {
              valor: feito.elevationGain != null ? Math.round(feito.elevationGain).toString() : "—",
              rotulo: "m D+",
              alvo: session.plannedElevation != null ? `${Math.round(session.plannedElevation)} alvo` : null,
            }
          : {
              valor: ritmoFeito.valor,
              rotulo: ritmoFeito.unidade,
              alvo: session.plannedPace ? `${ritmoAlvo.valor} ${palavraAlvo}` : null,
            },
      ]
    : [
        { valor: session.plannedDistance?.toString() ?? "—", rotulo: "km planeados", alvo: null },
        { valor: session.plannedDuration?.toString() ?? "—", rotulo: "min planeados", alvo: null },
        trilho
          ? {
              valor: session.plannedElevation != null ? Math.round(session.plannedElevation).toString() : "—",
              rotulo: "m D+ planeados", alvo: null,
            }
          : { valor: ritmoAlvo.valor, rotulo: `${ritmoAlvo.unidade} ${palavraAlvo}`, alvo: null },
      ];

  // Everything the watch recorded that we already store. All of it is filled in
  // on every activity we have, so these boxes do not come up empty — but each
  // is dropped rather than shown as a dash if it ever does.
  const detalhe = feito
    ? [
        { rotulo: "FC média", valor: feito.avgHR ? `${feito.avgHR} bpm` : null },
        { rotulo: "FC máxima", valor: feito.maxHR ? `${feito.maxHR} bpm` : null },
        { rotulo: "Desnível", valor: feito.elevationGain != null ? `+${Math.round(feito.elevationGain)} m` : null },
        { rotulo: "Cadência", valor: feito.avgCadence ? `${Math.round(feito.avgCadence)} ppm` : null },
        { rotulo: "Calorias", valor: feito.calories ? `${feito.calories} kcal` : null },
        { rotulo: "Carga de treino", valor: feito.trainingLoad != null ? String(Math.round(feito.trainingLoad)) : null },
      ].filter((m): m is { rotulo: string; valor: string } => m.valor !== null)
    : [];

  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <DashboardHeader
        back={{ href: "/dashboard/plan", label: "Plano" }}
      />

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-5">
        {/* Session header */}
        <div className="card">
          {/* Export button and type badge used to sit opposite the title with
              nothing stopping them from squeezing it, so on a phone the name
              broke across three lines and the badge overflowed the card. They
              stack below sm, and the right-hand group no longer shrinks. */}
          <div className="flex flex-col gap-3 mb-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-3xl shrink-0">{sportIcons[session.sport]}</span>
              <div className="min-w-0">
                <h1 className="text-xl font-bold text-[var(--text-primary)]">{session.name}</h1>
                <p className="text-[var(--text-muted)] text-sm first-letter:uppercase">
                  {format(new Date(session.date), "EEEE, d 'de' MMMM", { locale: pt })}
                  {" · "}{session.week.plan.event.name}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <WorkoutExportButton sessionId={session.id} weekId={session.weekId} />
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${sessionTypeColors[session.sessionType] ?? "bg-zinc-500/10 text-[var(--text-secondary)] border-zinc-500/20"}`}>
                {sessionTypeLabel(session.sessionType)}
              </span>
            </div>
          </div>

          {/* What this kind of session is for — "Brick" and "Tempo" mean nothing
              to someone new to the sport. Useless once the session is behind
              you, so it goes into the collapsed block in that case. */}
          {!feito && sessionTypeDescription(session.sessionType) && (
            <p className="text-xs text-[var(--text-muted)] leading-relaxed -mt-2 mb-4">
              {sessionTypeDescription(session.sessionType)}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 pt-5 border-t border-[var(--border)]">
            {metricas.map(m => (
              <div key={m.rotulo} className="text-center bg-[var(--bg-subtle)] rounded-xl py-3 px-1">
                <p className="text-2xl font-bold text-[var(--text-primary)] break-words">{m.valor}</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{m.rotulo}</p>
                {m.alvo && <p className="text-[11px] text-[var(--text-faint)] mt-1">{m.alvo}</p>}
              </div>
            ))}
          </div>
        </div>

        {/* ---- What was actually run. First on the page once it exists. ---- */}
        {feito && (
          <div className="card border-green-500/20 bg-green-500/3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-semibold text-[var(--text-primary)]">Atividade realizada</h2>
              <span className="text-green-400 text-xs font-medium">✓ Concluído</span>
            </div>

            {detalhe.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {detalhe.map(m => (
                  <div key={m.rotulo} className="bg-[var(--bg-subtle)] rounded-xl py-3 px-3">
                    <p className="text-lg font-bold text-[var(--text-primary)]">{m.valor}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{m.rotulo}</p>
                  </div>
                ))}
              </div>
            )}

            {/* The zones actually spent, not the ones asked for — and counted
                against this athlete's own zones, which is what the session was
                written in. The footnote says which. */}
            {zonasReais && (
              <div className="mt-5 pt-5 border-t border-[var(--border)]">
                <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">
                  Zonas de frequência cardíaca
                </h3>
                <div className="space-y-3">
                  {zonasReais.zonas.map((zona, i) => (
                    <div key={zona.chave} className="flex items-center gap-3">
                      <span className="text-xs font-medium text-[var(--text-muted)] w-6">Z{i + 1}</span>
                      <div className="flex-1 bg-[var(--bg-hover)] rounded-full h-2.5">
                        <div className={`h-2.5 rounded-full ${zoneColors[i]}`} style={{ width: `${zona.pct}%` }} />
                      </div>
                      <span className="text-sm font-medium text-[var(--text-secondary)] w-24 text-right whitespace-nowrap">
                        {zona.pct}% · {Math.round(zona.segundos / 60)}min
                      </span>
                    </div>
                  ))}
                </div>
                <ZoneBasisNote zonas={zonasReais} />
              </div>
            )}

          </div>
        )}

        {/* O que o relógio registou. Estava tudo noutra página, atrás de um
            link: quem clica num treino já feito quer ver o que correu, não
            uma antecâmara com o resumo e uma promessa do resto. */}
        {/* Directly under the numbers it reads. */}
        <SessionCoachNote note={session.coachAnalysis} writtenAt={session.analysedAt} />

        {feito && (
          <>
            <ActivityRoute gpsTrack={percurso} elevationGain={feito.elevationGain} />
            <ActivitySplits splits={parciais} />
            {session.sport === "RUNNING" && (
              <ShoeSelector
                activityId={feito.id}
                currentShoeId={feito.shoeId ?? null}
                shoes={sapatilhas}
              />
            )}
            <ActivityShareCard
              activityId={feito.id}
              shareToken={feito.shareToken}
              trimMap={athlete.shareTrimMap}
              route={athlete.shareTrimMap ? trimTrackEnds(percurso ?? []) : percurso ?? []}
              name={feito.name ?? session.name}
              distance={feito.distance != null ? (feito.distance / 1000).toFixed(2) : null}
              duration={feito.duration != null ? formatClock(feito.duration) : null}
              avgPace={feito.avgPace ?? null}
              avgHR={feito.avgHR ?? null}
              date={feito.date.toISOString()}
              sport={feito.sport}
            />
          </>
        )}

        {/* ---- The plan. Reference once the session is done, so it is folded
             away: nobody needs instructions for a run they have finished. ---- */}
        {feito ? (
          <details className="card group">
            <summary className="flex items-center justify-between cursor-pointer list-none font-semibold text-[var(--text-primary)]">
              <span>O que estava previsto</span>
              <span className="text-[var(--text-muted)] text-sm font-normal transition-transform group-open:rotate-180">▾</span>
            </summary>
            <div className="mt-5 space-y-5">
              {sessionTypeDescription(session.sessionType) && (
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  {sessionTypeDescription(session.sessionType)}
                </p>
              )}
              <PrevistoBlocks session={session} zones={zones} />
            </div>
          </details>
        ) : (
          <PrevistoBlocks session={session} zones={zones} />
        )}

        {/* A skeleton session has targets but no coaching yet — fetch it on
            arrival. Never for a session already run: generating instructions
            for a finished workout costs a model call and helps nobody. */}
        {!feito && !session.mainSet && !session.cancelled && (
          <SessionDetailLoader weekId={session.weekId} />
        )}

        {!feito && (
          <div className="text-center py-8 rounded-2xl border border-dashed border-[var(--border-hover)]">
            <p className="text-[var(--text-faint)] text-sm">Ainda sem atividade registada para este treino</p>
            <p className="text-[var(--text-faint)] text-xs mt-1">Será preenchido automaticamente após sincronização Strava</p>
          </div>
        )}

        {/* Training journal */}
        <SessionJournal sessionId={session.id} initialNote={session.athleteNote ?? null} />
      </main>
    </div>
  );
}

/**
 * Everything the plan asked for: target zones, the structure to run, the
 * nutrition helper and the coach's note.
 *
 * Shown plainly while the session is still ahead, and folded into a disclosure
 * once it has been run — the same markup either way, so the two cannot drift.
 */
function PrevistoBlocks({
  session,
  zones,
}: {
  session: { id: string; weekId: string; warmup: string | null; mainSet: string | null; cooldown: string | null; coachTip: string | null; rpe: string | null; keyFocus: string | null };
  zones: Record<string, number> | null;
}) {
  return (
    <>
      {(session.rpe || session.keyFocus) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {session.rpe && (
            <div className="bg-blue-500/5 border border-blue-500/15 rounded-xl p-3">
              <p className="text-xs font-medium text-blue-400 uppercase tracking-wide mb-1">Esforço Percebido (RPE)</p>
              <p className="text-sm text-[var(--text-secondary)]">{session.rpe}</p>
            </div>
          )}
          {session.keyFocus && (
            <div className="bg-purple-500/5 border border-purple-500/15 rounded-xl p-3">
              <p className="text-xs font-medium text-purple-400 uppercase tracking-wide mb-1">Foco Técnico</p>
              <p className="text-sm text-[var(--text-secondary)]">{session.keyFocus}</p>
            </div>
          )}
        </div>
      )}

      {zones && (
        <div className="card">
          <h2 className="font-semibold text-[var(--text-primary)] mb-4">Distribuição por zonas prevista</h2>
          <div className="space-y-3">
            {["z1", "z2", "z3", "z4", "z5"].map((z, i) => {
              const pct = zones[z] ?? 0;
              return (
                <div key={z} className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[var(--text-muted)] w-6">Z{i + 1}</span>
                  <div className="flex-1 bg-[var(--bg-hover)] rounded-full h-2.5">
                    <div className={`h-2.5 rounded-full ${zoneColors[i]}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-sm font-medium text-[var(--text-secondary)] w-10 text-right">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {session.mainSet && (
        <div className="card space-y-5">
          <h2 className="font-semibold text-[var(--text-primary)]">Estrutura do treino</h2>
          {session.warmup && (
            <div className="border-l-2 border-green-500 pl-4">
              <p className="text-xs font-semibold text-green-400 uppercase tracking-wide mb-1.5">Aquecimento</p>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{session.warmup}</p>
            </div>
          )}
          <div className="border-l-2 border-blue-500 pl-4">
            <p className="text-xs font-semibold text-blue-400 uppercase tracking-wide mb-1.5">Parte principal</p>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{session.mainSet}</p>
          </div>
          {session.cooldown && (
            <div className="border-l-2 border-zinc-500 pl-4">
              <p className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wide mb-1.5">Arrefecimento</p>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{session.cooldown}</p>
            </div>
          )}
        </div>
      )}

      <NutritionPlan sessionId={session.id} />

      {session.coachTip && (
        <div className="flex gap-3 p-4 rounded-2xl border border-yellow-500/20 bg-yellow-500/5">
          <span className="text-2xl shrink-0">💡</span>
          <div>
            <p className="text-xs font-semibold text-yellow-400 uppercase tracking-wide mb-1">Nota do treinador</p>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{session.coachTip}</p>
          </div>
        </div>
      )}
    </>
  );
}
