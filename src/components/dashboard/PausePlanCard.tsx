"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Previsao = {
  remaining: number;
  daysPaused: number;
  resumesOn: string;
  newEndDate: string;
  weeksBeforeRace: number;
  blocked: boolean;
  reason: string | null;
};

const dia = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });

/**
 * Suspending the plan, and picking it up again.
 *
 * Kept small and deliberately two-step on the way back in: after weeks away
 * the remaining weeks rarely still fit before the race, and the athlete should
 * see what resuming would actually produce before it happens.
 */
export function PausePlanCard({ planId, paused, pausedReason }: {
  planId: string;
  paused: boolean;
  pausedReason: string | null;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [previsao, setPrevisao] = useState<Previsao | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function chamar(action: "pause" | "preview-resume" | "resume") {
    setWorking(true);
    setError(null);
    try {
      const res = await fetch("/api/training-plans/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, action, reason: motivo || undefined }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `Erro (${res.status})`);
      if (action === "preview-resume") setPrevisao(data as Previsao);
      else router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    }
    setWorking(false);
  }

  if (paused) {
    return (
      <div className="card mb-6 border-amber-500/30">
        <h2 className="font-semibold text-[var(--text-primary)] text-sm">Plano suspenso</h2>
        <p className="text-[var(--text-muted)] text-xs mt-1 leading-relaxed">
          {pausedReason ? `Motivo: ${pausedReason}. ` : ""}
          Nada avança enquanto estiver assim: sem análises semanais, sem semanas novas e sem
          treinos a chegar ao relógio.
        </p>

        {previsao ? (
          <div className="mt-3 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {previsao.daysPaused} dias parado. Sobravam <strong>{previsao.remaining} semanas</strong> e
              cabem <strong>{previsao.weeksBeforeRace}</strong> até à prova. A retomar, o plano
              recomeça a {dia(previsao.resumesOn)} e acaba a {dia(previsao.newEndDate)}.
            </p>
            {previsao.reason && (
              <p className="text-xs text-amber-300 mt-2 leading-relaxed">{previsao.reason}</p>
            )}
            {!previsao.blocked && (
              <button onClick={() => chamar("resume")} disabled={working}
                className="btn-primary text-xs py-2 mt-3 disabled:opacity-50">
                {working ? "A retomar…" : "Confirmar e retomar"}
              </button>
            )}
          </div>
        ) : (
          <button onClick={() => chamar("preview-resume")} disabled={working}
            className="btn-primary text-xs py-2 mt-3 disabled:opacity-50">
            {working ? "A calcular…" : "Ver o que acontece se retomar"}
          </button>
        )}
        {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mb-6">
      {aberto ? (
        <div className="card border-[var(--border-hover)]">
          <h2 className="font-semibold text-[var(--text-primary)] text-sm">Suspender o plano</h2>
          <p className="text-[var(--text-muted)] text-xs mt-1 leading-relaxed">
            Para uma lesão, uma viagem ou uma pausa. Os treinos saem do relógio e as análises
            semanais param até retomares. O que já treinaste fica guardado — isto não é arquivar.
          </p>
          <input
            value={motivo}
            onChange={e => setMotivo(e.target.value)}
            placeholder="Motivo (opcional) — p. ex. lesão no gémeo"
            maxLength={300}
            className="w-full mt-3 px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-xs outline-none"
          />
          <div className="flex items-center gap-2 mt-3">
            <button onClick={() => chamar("pause")} disabled={working}
              className="btn-primary text-xs py-2 disabled:opacity-50">
              {working ? "A suspender…" : "Suspender"}
            </button>
            <button onClick={() => { setAberto(false); setError(null); }}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)]">
              Cancelar
            </button>
          </div>
          {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
        </div>
      ) : (
        <button onClick={() => setAberto(true)}
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors">
          Suspender o plano (lesão, viagem…)
        </button>
      )}
    </div>
  );
}
