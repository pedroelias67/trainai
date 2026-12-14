"use client";

import Link from "next/link";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { pt } from "date-fns/locale";
import { describeRace } from "@/lib/race-distances";
import { GeneratePlanForEvent } from "@/components/dashboard/GeneratePlanForEvent";
import {
  DISTANCES, DISTANCE_LABELS, formatGoalTime, GOAL_TYPES, needsTrailFigures,
  PRIORITIES, raceFieldsFor, SPORTS,
} from "@/lib/race-options";

export type Race = {
  id: string;
  name: string;
  date: string;
  sport: string;
  distance: string;
  terrain?: string | null;
  distanceKm?: number | null;
  elevationGainM?: number | null;
  priority: string;
  goalType: string;
  goalTime: string | null;
  /** A race a plan was built for. It cannot be removed without the plan going first. */
  hasPlans: boolean;
};

/**
 * What a grade means, in the list rather than only in the form that sets it.
 *
 * A bare "B" is the coach's shorthand: it means the three days before come
 * down and the day after is easy, and nothing on screen said so. The letter
 * stays, because it is how these are spoken about, but it no longer travels
 * alone.
 */
const PRIORITY_LABEL: Record<string, string> = {
  A: "A · prova principal",
  B: "B · importante",
  C: "C · como treino",
};

const PRIORITY_STYLE: Record<string, string> = {
  A: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  B: "text-sky-400 bg-sky-500/10 border-sky-500/20",
  C: "text-[var(--text-muted)] bg-[var(--surface-2)] border-[var(--border)]",
};

/**
 * The athlete's races, and a way to add one.
 *
 * Until now a race could only be entered during onboarding, so a second race —
 * the 10K on the way to the marathon — had nowhere to go, and the plan was
 * written as though the athlete's calendar were empty.
 */
export function RacesCard({ races, targetEventId }: { races: Race[]; targetEventId: string | null }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nota, setNota] = useState<string[] | null>(null);
  /**
   * A race just created that no plan covers.
   *
   * Adding a race usually needs no new plan: the one in force absorbs it, and
   * the note above says what moved. But a race the plan cannot reach — the next
   * target, after this block ends — needs its own, and the only control that
   * made one lived on another page. The athlete had to know to go there. Most
   * of the time nothing told them, so the race sat there unplanned.
   */
  const [porPlanear, setPorPlanear] = useState<
    { id: string; name: string; date: string; distance: string } | null
  >(null);
  const [apagar, setApagar] = useState<string | null>(null);
  const [editar, setEditar] = useState<string | null>(null);
  const [objetivo, setObjetivo] = useState({ goalType: "FINISH", goalTime: "" });

  // `sport` here is what the athlete picked, which for trail is not what gets
  // stored — raceFieldsFor does that translation on the way out.
  const [form, setForm] = useState({
    name: "",
    sport: "RUNNING",
    distance: "TEN_K",
    date: "",
    priority: "B",
    goalType: "FINISH",
    goalTime: "",
    distanceKm: "",
    elevationGainM: "",
  });
  const trail = needsTrailFigures(form.sport);

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    setWorking(true);
    setError(null);
    setNota(null);
    try {
      const res = await fetch("/api/athletes/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          ...raceFieldsFor(form.sport),
          distanceKm: trail && form.distanceKm ? Number(form.distanceKm) : undefined,
          elevationGainM: trail && form.elevationGainM ? Number(form.elevationGainM) : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `Erro ao guardar a prova (${res.status})`);

      // What it moved in the plan, so a missing long run is explained rather
      // than discovered.
      // A null plan means no active plan took this race in — either there is
      // none, or this one falls outside the weeks it covers.
      const semPlano = !data?.plan;
      // Only a target race gets a plan of its own. A B or C race is run inside
      // the plan built for the A race, which reads the calendar when it is
      // generated and tapers or substitutes around what it finds. Offering to
      // generate a plan FOR a secondary race would build the wrong block and
      // supersede the right one.
      const alvo = data?.priority === "A";
      setNota(
        data?.plan?.changes?.length
          ? data.plan.changes
          : semPlano && alvo
            ? ["Prova guardada. Nenhum plano em vigor a cobre."]
            : semPlano
              ? ["Prova guardada. Entra no plano da prova principal quando o gerares — ou no plano em vigor, se criares um que chegue até lá."]
              : ["Prova guardada. O plano não tinha nada a mudar nesta semana."]
      );
      setPorPlanear(
        semPlano && alvo && data?.id
          ? { id: data.id, name: data.name, date: data.date, distance: data.distance }
          : null
      );
      setForm({ ...form, name: "", date: "", goalTime: "" });
      setAberto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setWorking(false);
    }
  }

  async function gravarObjetivo(id: string) {
    setWorking(true);
    setError(null);
    setNota(null);
    try {
      const res = await fetch(`/api/athletes/events/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(objetivo),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `Erro ao gravar (${res.status})`);
      setNota(
        data?.planNeedsRegenerating
          ? ["Objetivo guardado. O plano em curso foi escrito para o objetivo anterior — os ritmos saem daqui, por isso vale a pena regenerá-lo em Preferências de treino."]
          : ["Objetivo guardado."]
      );
      setEditar(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setWorking(false);
    }
  }

  async function remover(id: string) {
    setWorking(true);
    setError(null);
    setNota(null);
    try {
      const res = await fetch(`/api/athletes/events/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `Erro ao apagar (${res.status})`);
      setNota(
        data?.removedSessions > 0
          ? ["Prova apagada e retirada do plano e do relógio."]
          : ["Prova apagada."]
      );
      setApagar(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setWorking(false);
    }
  }

  const distancias = DISTANCES[form.sport] ?? DISTANCES.RUNNING;

  // A race that has been run is history. It stays visible, but below and quiet:
  // what the athlete comes here for is what is still ahead.
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  // The target race leads, whatever the calendar says.
  //
  // By date alone the race the whole plan is built for sinks below every 10K
  // on the way to it — and those are precisely the races that are numerous.
  // Within a grade the date still decides, so the order stays readable.
  const ORDEM: Record<string, number> = { A: 0, B: 1, C: 2 };
  const grau = (r: Race) => ORDEM[r.priority] ?? ORDEM.C;

  const futuras = races
    .filter(r => new Date(r.date) >= hoje)
    .sort((a, b) => grau(a) - grau(b) || +new Date(a.date) - +new Date(b.date));

  // Races already run stay in calendar order, newest first. Sorting history by
  // importance would only make it harder to find a race by when it happened.
  const passadas = races.filter(r => new Date(r.date) < hoje).reverse();

  function linha(race: Race, passada: boolean) {
    const alvo = race.id === targetEventId;
    // The race being trained for, given the weight it has. Not conditional on
    // a plan existing: it is the A race before the plan is generated too, and
    // that is exactly when the athlete is looking for it.
    const destaque = !passada && race.priority === "A";
    // Offering to delete a race a plan was built for would only produce a
    // refusal: the plan points at it.
    const podeApagar = !alvo && !race.hasPlans;

    return (
      <div
        key={race.id}
        className={`flex items-center justify-between gap-3 ${
          destaque
            ? "p-3 mb-1 rounded-xl border border-amber-500/25 bg-amber-500/5"
            : "py-2.5 border-b border-[var(--border)] last:border-0"
        } ${passada ? "opacity-60" : ""}`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className={`text-[var(--text-primary)] truncate ${
              destaque ? "text-[15px] font-semibold" : "text-sm font-medium"
            }`}>{race.name}</p>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${PRIORITY_STYLE[race.priority] ?? PRIORITY_STYLE.C}`}>
              {PRIORITY_LABEL[race.priority] ?? race.priority}
            </span>
            {alvo && (
              <span className="text-green-400 text-[10px] bg-green-500/10 border border-green-500/20 px-1.5 py-0.5 rounded-full">
                Plano ativo
              </span>
            )}
          </div>
          <p className="text-[var(--text-muted)] text-xs">
            {format(new Date(race.date), "d 'de' MMMM 'de' yyyy", { locale: pt })}
            {/* "Trail" on its own is not a distance; the race's own figures are. */}
            {race.terrain === "TRAIL"
              ? ` · ${describeRace(race)}`
              : DISTANCE_LABELS[race.distance] ? ` · ${DISTANCE_LABELS[race.distance]}` : ""}
          </p>
          {!passada && (
            <p className="text-[var(--text-muted)] text-xs mt-0.5">
              {race.goalType === "TIME" && race.goalTime
                ? <>Objetivo: <strong className="text-[var(--text-secondary)] font-medium">{formatGoalTime(race.goalTime)}</strong></>
                : race.goalType === "PODIUM"
                ? "Objetivo: pódio"
                : "Objetivo: terminar"}
              {" · "}
              <button
                onClick={() => {
                  setEditar(editar === race.id ? null : race.id);
                  setObjetivo({ goalType: race.goalType, goalTime: race.goalTime ?? "" });
                  setNota(null);
                  setError(null);
                }}
                className="underline underline-offset-2 hover:text-[var(--text-secondary)]"
              >
                {editar === race.id ? "fechar" : "alterar"}
              </button>
            </p>
          )}

          {/* The race-day strategy — what to run the first kilometre at, when to
              drink, what to do if it goes wrong. It was built, it works, and it
              had no link anywhere in the app: the only way in was to type the
              event's id into the address bar. */}
          {!passada && (
            <Link
              href={`/dashboard/race-plan/${race.id}`}
              className="inline-block mt-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] underline underline-offset-2 transition-colors"
            >
              Estratégia para o dia da prova →
            </Link>
          )}

          {editar === race.id && (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {GOAL_TYPES.map(g => (
                  <button
                    key={g.value}
                    onClick={() => setObjetivo({ ...objetivo, goalType: g.value })}
                    className={`text-[11px] px-2 py-1 rounded-lg border transition-all ${
                      objetivo.goalType === g.value
                        ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-primary)]"
                        : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-hover)]"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              {objetivo.goalType === "TIME" && (
                <input
                  value={objetivo.goalTime}
                  onChange={e => setObjetivo({ ...objetivo, goalTime: e.target.value })}
                  placeholder="50:00 ou 1:45:00"
                  className="w-32 px-2 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-xs outline-none"
                />
              )}
              <button
                onClick={() => gravarObjetivo(race.id)}
                disabled={working}
                className="block text-[11px] px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white disabled:opacity-50"
              >
                {working ? "A guardar…" : "Guardar objetivo"}
              </button>
            </div>
          )}
        </div>

        {podeApagar && (
          apagar === race.id ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => remover(race.id)}
                disabled={working}
                className="text-xs text-red-400 hover:text-red-300 disabled:opacity-50"
              >
                {working ? "A apagar…" : "Confirmar"}
              </button>
              <button onClick={() => setApagar(null)} className="text-xs text-[var(--text-muted)]">
                Não
              </button>
            </div>
          ) : (
            <button
              onClick={() => setApagar(race.id)}
              className="text-xs text-[var(--text-muted)] hover:text-red-400 shrink-0 transition-colors"
            >
              Apagar
            </button>
          )
        )}
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-[var(--text-primary)]">Provas</h2>
        <button
          onClick={() => { setAberto(!aberto); setError(null); setNota(null); }}
          className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-all"
        >
          {aberto ? "Cancelar" : "+ Adicionar prova"}
        </button>
      </div>

      {races.length === 0 && !aberto && (
        <p className="text-[var(--text-muted)] text-sm">
          Ainda não tens provas no calendário.
        </p>
      )}

      {futuras.length > 0 && (
        <div className="space-y-3 mb-4">{futuras.map(r => linha(r, false))}</div>
      )}

      {futuras.length === 0 && passadas.length > 0 && !aberto && (
        <p className="text-[var(--text-muted)] text-sm mb-4">
          Não tens nenhuma prova por correr.
        </p>
      )}

      {passadas.length > 0 && (
        <details className="mb-4 group">
          <summary className="text-xs text-[var(--text-muted)] cursor-pointer hover:text-[var(--text-secondary)] transition-colors list-none">
            {passadas.length === 1 ? "1 prova já corrida" : `${passadas.length} provas já corridas`}
            <span className="ml-1 group-open:hidden">▸</span>
            <span className="ml-1 hidden group-open:inline">▾</span>
          </summary>
          <div className="space-y-3 mt-3">{passadas.map(r => linha(r, true))}</div>
        </details>
      )}

      {nota && (
        <div className="mb-4 p-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] space-y-1">
          {nota.map((linha, i) => (
            <p key={i} className="text-xs text-[var(--text-secondary)]">{linha}</p>
          ))}
          {porPlanear && (
            <div className="pt-1">
              <GeneratePlanForEvent
                events={[porPlanear]}
                heading="Esta prova precisa do plano dela:"
                framed={false}
              />
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="mb-4 text-xs text-red-400">{error}</p>
      )}

      {aberto && (
        <form onSubmit={adicionar} className="space-y-4 pt-2 border-t border-[var(--border)]">
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">Nome da prova</label>
            <input
              required minLength={2} maxLength={120}
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              placeholder="ex: São Silvestre de Coimbra"
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm focus:border-[var(--border-strong)] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1.5">Modalidade</label>
              <select
                value={form.sport}
                onChange={e => {
                  const sport = e.target.value;
                  setForm({ ...form, sport, distance: (DISTANCES[sport] ?? DISTANCES.RUNNING)[0].value });
                }}
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none"
              >
                {SPORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            {trail ? (
              // A trail race is not on any list: 32 km with 600 m of climbing
              // and 32 km with 2500 m are different races, and the plan is
              // built from the pair.
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1.5">Distância (km)</label>
                <input
                  type="number" min="1" max="500" step="0.1" required
                  value={form.distanceKm}
                  onChange={e => setForm({ ...form, distanceKm: e.target.value })}
                  placeholder="32"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1.5">Distância</label>
                <select
                  value={form.distance}
                  onChange={e => setForm({ ...form, distance: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none"
                >
                  {distancias.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </div>
            )}
          </div>

          {trail && (
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                Desnível positivo (m D+)
              </label>
              <input
                type="number" min="0" max="30000" step="10"
                value={form.elevationGainM}
                onChange={e => setForm({ ...form, elevationGainM: e.target.value })}
                placeholder="1800"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none"
              />
              <p className="mt-1.5 text-xs text-[var(--text-faint)]">
                Vem no regulamento da prova. É o que diz se o percurso é ondulado ou duro, e é daqui
                que sai o desnível semanal do teu plano.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">Data</label>
            <input
              type="date" required
              value={form.date}
              onChange={e => setForm({ ...form, date: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-2">O que queres desta prova?</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {GOAL_TYPES.map(g => (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => setForm({ ...form, goalType: g.value })}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                    form.goalType === g.value
                      ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-primary)]"
                      : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-hover)]"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            {form.goalType === "TIME" && (
              <input
                value={form.goalTime}
                onChange={e => setForm({ ...form, goalTime: e.target.value })}
                placeholder="50:00 ou 1:45:00"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none"
              />
            )}
            <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
              {GOAL_TYPES.find(g => g.value === form.goalType)?.help} Os ritmos do plano saem daqui.
            </p>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-2">Que peso tem esta prova?</label>
            <div className="space-y-2">
              {PRIORITIES.map(p => (
                <label
                  key={p.value}
                  className={`block p-2.5 rounded-lg border cursor-pointer transition-all ${
                    form.priority === p.value
                      ? "border-[var(--border-strong)] bg-[var(--surface-2)]"
                      : "border-[var(--border)] hover:border-[var(--border-hover)]"
                  }`}
                >
                  <input
                    type="radio" name="priority" value={p.value}
                    checked={form.priority === p.value}
                    onChange={() => setForm({ ...form, priority: p.value })}
                    className="sr-only"
                  />
                  <span className="block text-sm text-[var(--text-primary)]">{p.label}</span>
                  <span className="block text-xs text-[var(--text-muted)] mt-0.5">{p.help}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={working}
            className="w-full py-2.5 rounded-lg bg-[var(--accent)] text-white text-sm font-medium disabled:opacity-50 transition-opacity"
          >
            {working ? "A guardar…" : "Guardar prova"}
          </button>

          <p className="text-[11px] text-[var(--text-muted)]">
            A prova entra no plano que tens em curso, sem o refazer: aparece no dia certo e os
            treinos à volta dela dão-lhe lugar.
          </p>
        </form>
      )}
    </div>
  );
}
