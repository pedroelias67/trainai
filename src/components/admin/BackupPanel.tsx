"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Everything about the copies, in one tab.
 *
 * It used to be a single download button inside Estatísticas, which made two
 * things hard to know and one impossible to do: whether the automatic copy was
 * running, what it contained, and how to get anything back. So this says, in
 * order: when the next one is, what goes in it, how to take one right now, what
 * the last ones did, and how to read one back.
 */

type Config = {
  enabled: boolean;
  frequency: string;
  weekday: number;
  emailTo: string | null;
  skipTables: string[];
};

type Run = {
  id: string;
  startedAt: string;
  trigger: string;
  destination: string;
  status: string;
  sizeBytes: number | null;
  rowCount: number | null;
  sentTo: string | null;
  messageId: string | null;
  error: string | null;
};

type Settings = {
  config: Config;
  defaultEmail: string;
  cronHourUtc: number;
  nextRun: string | null;
  tables: string[];
  runs: Run[];
};

type Summary = {
  takenAt: string;
  totalRows: number;
  counts: Record<string, number>;
  athletes: Array<{
    athleteId: string; name: string | null; email: string | null;
    plans: number; sessions: number; activities: number;
  }>;
  unknownTables: string[];
};

type Plan = {
  athleteId: string;
  name: string | null;
  takenAt: string;
  rows: Array<{ table: string; current: number; fromFile: number }>;
  totalToDelete: number;
  totalToInsert: number;
  warnings: string[];
};

const DIAS = [
  { v: 1, l: "segunda" }, { v: 2, l: "terça" }, { v: 3, l: "quarta" },
  { v: 4, l: "quinta" }, { v: 5, l: "sexta" }, { v: 6, l: "sábado" }, { v: 0, l: "domingo" },
];

const tamanho = (b: number | null) =>
  b == null ? "—"
  : b < 1024 ? `${b} B`
  : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB`
  : `${(b / (1024 * 1024)).toFixed(1)} MB`;

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" });

export function BackupPanel() {
  const [s, setS] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  const [acao, setAcao] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/backup/settings");
      if (!res.ok) throw new Error(`Não consegui ler a configuração (${res.status})`);
      setS(await res.json());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  async function guardar(mudanca: Partial<Config>) {
    if (!s) return;
    setAcao("guardar");
    setErro(null);
    setNota(null);
    try {
      const res = await fetch("/api/admin/backup/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...s.config, ...mudanca }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `Não consegui guardar (${res.status})`);
      setS({ ...s, config: data.config, nextRun: data.nextRun });
      setNota("Configuração guardada.");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setAcao(null);
    }
  }

  async function enviarAgora() {
    setAcao("enviar");
    setErro(null);
    setNota(null);
    try {
      const res = await fetch("/api/admin/backup/send", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `O envio falhou (${res.status})`);
      setNota(
        `Enviada para ${data.sentTo} — ${data.rowCount} registos, ${tamanho(data.sizeBytes)}.`
      );
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setAcao(null);
    }
  }

  async function descarregar() {
    setAcao("descarregar");
    setErro(null);
    setNota(null);
    try {
      const res = await fetch("/api/admin/backup");
      if (!res.ok) throw new Error(`A cópia falhou (${res.status})`);
      const nome = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1]
        ?? "trainai-backup.json";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNota(`Descarregado: ${nome} — ${tamanho(blob.size)}.`);
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setAcao(null);
    }
  }

  if (loading) {
    return <div className="card text-center py-12 text-[var(--text-muted)] text-sm">A carregar…</div>;
  }
  if (!s) {
    return <div className="card text-sm text-red-400">{erro ?? "Não consegui ler a configuração."}</div>;
  }

  const c = s.config;

  return (
    <div className="space-y-4">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Cópias de segurança</h1>
        <p className="text-[var(--text-muted)] text-sm mt-0.5">
          O que sai da base de dados, quando sai, e como voltar atrás
        </p>
      </div>

      {nota && <div className="card text-xs text-green-400">{nota}</div>}
      {erro && <div className="card text-xs text-red-400">{erro}</div>}

      {/* Right now */}
      <div className="card">
        <h2 className="font-semibold text-[var(--text-primary)] text-sm">Agora</h2>
        <p className="text-[var(--text-muted)] text-xs mt-1 leading-relaxed max-w-2xl">
          Contas, planos, semanas, treinos, atividades, sono e HRV, análises e recordes. Sem
          credenciais: ao repor, as ligações ao Strava e ao relógio não são tocadas.
        </p>
        <div className="flex gap-2 mt-3 flex-wrap">
          <button onClick={descarregar} disabled={acao !== null}
            className="btn-primary text-xs py-2 disabled:opacity-50">
            {acao === "descarregar" ? "A preparar…" : "Descarregar para o computador"}
          </button>
          <button onClick={enviarAgora} disabled={acao !== null}
            className="px-3 py-2 rounded-lg border border-[var(--border-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] text-xs transition-all disabled:opacity-50">
            {acao === "enviar" ? "A enviar…" : `Enviar por email para ${c.emailTo || s.defaultEmail}`}
          </button>
        </div>
        <p className="mt-3 text-[11px] text-[var(--text-faint)] leading-relaxed">
          O botão de email corre exactamente o que o agendamento corre. É assim que se sabe que o
          agendamento funciona, sem esperar pela noite.
        </p>
      </div>

      {/* The schedule */}
      <div className="card">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h2 className="font-semibold text-[var(--text-primary)] text-sm">Automática</h2>
            <p className="text-[var(--text-muted)] text-xs mt-1">
              {c.enabled
                ? s.nextRun
                  ? `Próxima: ${quando(s.nextRun)}.`
                  : "Ligada."
                : "Desligada — não está a ser feita nenhuma cópia automática."}
            </p>
          </div>
          <button
            onClick={() => guardar({ enabled: !c.enabled })}
            disabled={acao !== null}
            className={`text-xs py-2 px-3 rounded-lg border transition-all disabled:opacity-50 ${
              c.enabled
                ? "border-[var(--border-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                : "btn-primary border-transparent"
            }`}
          >
            {acao === "guardar" ? "A guardar…" : c.enabled ? "Desligar" : "Ligar"}
          </button>
        </div>

        {c.enabled && (
          <div className="mt-4 space-y-3 pt-4 border-t border-[var(--border)]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1.5">Frequência</label>
                <select
                  value={c.frequency}
                  onChange={e => guardar({ frequency: e.target.value })}
                  disabled={acao !== null}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none disabled:opacity-50"
                >
                  <option value="WEEKLY">Semanal</option>
                  <option value="DAILY">Diária</option>
                </select>
              </div>
              {c.frequency === "WEEKLY" && (
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1.5">Dia</label>
                  <select
                    value={c.weekday}
                    onChange={e => guardar({ weekday: Number(e.target.value) })}
                    disabled={acao !== null}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none disabled:opacity-50"
                  >
                    {DIAS.map(d => <option key={d.v} value={d.v}>{d.l}</option>)}
                  </select>
                </div>
              )}
            </div>

            <EmailField
              value={c.emailTo ?? ""}
              placeholder={s.defaultEmail}
              disabled={acao !== null}
              onSave={v => guardar({ emailTo: v })}
            />

            <p className="text-[11px] text-[var(--text-faint)] leading-relaxed">
              Corre sempre às {String(s.cronHourUtc).padStart(2, "0")}:00 UTC — essa hora está no
              vercel.json e é lida quando a aplicação é publicada, por isso não se muda daqui.
              Deixa o email vazio para a cópia ir para {s.defaultEmail}.
            </p>
          </div>
        )}
      </div>

      <TableChooser
        tables={s.tables}
        skip={c.skipTables}
        disabled={acao !== null}
        onSave={skipTables => guardar({ skipTables })}
      />

      <History runs={s.runs} />

      <RestoreCard onDone={carregar} />

      <div className="card">
        <h2 className="font-semibold text-[var(--text-primary)] text-sm">A cópia completa</h2>
        <p className="text-[var(--text-muted)] text-xs mt-1 leading-relaxed max-w-2xl">
          Esta cópia leva os dados da aplicação, sem esquema nem credenciais — chega para repor um
          atleta, não para reconstruir a base de dados de zero. Para isso corre{" "}
          <code className="text-[var(--text-secondary)]">scripts/backup-db.sh</code> no Mac: faz o
          pg_dump inteiro, cifrado, e já corre todas as noites às 03:15 pelo launchd. As duas não
          são alternativas — uma corre sem o Mac ligado, a outra leva tudo.
        </p>
      </div>
    </div>
  );
}

/** Kept uncontrolled until blur: saving on every keystroke would be a request per letter. */
function EmailField({
  value, placeholder, disabled, onSave,
}: { value: string; placeholder: string; disabled: boolean; onSave: (v: string) => void }) {
  const [texto, setTexto] = useState(value);
  useEffect(() => { setTexto(value); }, [value]);

  return (
    <div>
      <label className="block text-xs text-[var(--text-muted)] mb-1.5">Enviar para</label>
      <input
        type="email" value={texto} placeholder={placeholder} disabled={disabled}
        onChange={e => setTexto(e.target.value)}
        onBlur={() => { if (texto !== value) onSave(texto); }}
        className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none disabled:opacity-50"
      />
    </div>
  );
}

function TableChooser({
  tables, skip, disabled, onSave,
}: { tables: string[]; skip: string[]; disabled: boolean; onSave: (s: string[]) => void }) {
  const [aberto, setAberto] = useState(false);
  // User and Athlete are refused by the server: without them nothing else in
  // the file can be placed, so the checkbox says so rather than failing later.
  const fixas = new Set(["User", "Athlete"]);

  return (
    <div className="card">
      <button onClick={() => setAberto(!aberto)} className="w-full flex items-center justify-between gap-4 text-left">
        <div>
          <h2 className="font-semibold text-[var(--text-primary)] text-sm">O que vai na cópia</h2>
          <p className="text-[var(--text-muted)] text-xs mt-1">
            {skip.length === 0
              ? `Todas as ${tables.length} tabelas.`
              : `${tables.length - skip.length} de ${tables.length} — fora: ${skip.join(", ")}.`}
          </p>
        </div>
        <span className="text-[var(--text-muted)] text-xs shrink-0">{aberto ? "Fechar" : "Escolher"}</span>
      </button>

      {aberto && (
        <div className="mt-4 pt-4 border-t border-[var(--border)]">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {tables.map(t => {
              const dentro = !skip.includes(t);
              const bloqueada = fixas.has(t);
              return (
                <label key={t} className={`flex items-center gap-2 text-xs ${bloqueada ? "opacity-50" : ""}`}>
                  <input
                    type="checkbox" checked={dentro} disabled={disabled || bloqueada}
                    onChange={() => onSave(dentro ? [...skip, t] : skip.filter(x => x !== t))}
                  />
                  <span className="text-[var(--text-secondary)] truncate">{t}</span>
                </label>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-[var(--text-faint)] leading-relaxed">
            Tirar uma tabela torna a cópia mais pequena e a reposição mais pobre. Contas e atletas
            não se podem tirar: sem eles nada no ficheiro se consegue voltar a pôr no lugar.
          </p>
        </div>
      )}
    </div>
  );
}

function History({ runs }: { runs: Run[] }) {
  const COR: Record<string, string> = {
    OK: "text-green-400", FAILED: "text-red-400", SKIPPED: "text-[var(--text-faint)]",
  };
  // "feita" was a lie for an email: the copy was built and Resend accepted it,
  // which is not the same as it arriving. A panel that shows green while the
  // mailbox stays empty is the failure this history was built to prevent.
  const palavra = (r: Run) =>
    r.status === "FAILED" ? "falhou"
    : r.status === "SKIPPED" ? "não era hoje"
    : r.destination === "EMAIL" ? "aceite pelo Resend"
    : "descarregada";

  return (
    <div className="card">
      <h2 className="font-semibold text-[var(--text-primary)] text-sm">Últimas cópias</h2>
      {runs.length === 0 ? (
        <p className="text-[var(--text-muted)] text-xs mt-1">
          Ainda não há registo de nenhuma. Carrega num dos botões acima para a primeira.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {runs.map(r => (
            <li key={r.id} className="text-xs flex items-start justify-between gap-3 flex-wrap">
              <span className="text-[var(--text-secondary)]">
                {quando(r.startedAt)} · {r.destination === "EMAIL" ? "email" : "download"}
                {r.trigger === "SCHEDULED" ? " · automática" : ""}
              </span>
              <span className={COR[r.status] ?? "text-[var(--text-muted)]"}>
                {palavra(r)}
                {r.status === "OK" && r.rowCount != null ? ` · ${r.rowCount} registos · ${tamanho(r.sizeBytes)}` : ""}
                {r.error ? ` · ${r.error}` : ""}
              </span>
              {r.messageId && (
                <span className="basis-full text-[11px] text-[var(--text-faint)]">
                  id {r.messageId} — vê a entrega em{" "}
                  <a href="https://resend.com/emails" target="_blank" rel="noopener noreferrer"
                     className="underline hover:text-[var(--text-muted)]">resend.com/emails</a>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-[var(--text-faint)] leading-relaxed">
        «Aceite pelo Resend» é tudo o que a aplicação consegue saber sozinha: que a cópia foi feita
        e entregue ao serviço de email. Se não chegou à caixa, o motivo está no Resend — caixa de
        spam, recusa do destinatário, ou o anexo comprimido barrado pelo Gmail.
      </p>
    </div>
  );
}

/**
 * Reading a file back, in three deliberate steps.
 *
 * Inspect and plan write nothing. Only the third button writes, and only for
 * one athlete — the case that actually happens. The full disaster is pg_restore,
 * which is said plainly rather than approximated with a dangerous button.
 */
function RestoreCard({ onDone }: { onDone: () => void }) {
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [resumo, setResumo] = useState<Summary | null>(null);
  const [atleta, setAtleta] = useState<string>("");
  const [plano, setPlano] = useState<Plan | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [acao, setAcao] = useState<string | null>(null);

  async function chamar(mode: string, extra: Record<string, string> = {}) {
    if (!ficheiro) throw new Error("Escolhe primeiro um ficheiro.");
    const form = new FormData();
    form.set("mode", mode);
    form.set("file", ficheiro);
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
    const res = await fetch("/api/admin/backup/restore", { method: "POST", body: form });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error ?? `Falhou (${res.status})`);
    return data;
  }

  async function inspecionar(f: File) {
    setFicheiro(f);
    setResumo(null); setPlano(null); setFeito(null); setErro(null); setAtleta("");
    setAcao("inspecionar");
    try {
      const form = new FormData();
      form.set("mode", "inspect");
      form.set("file", f);
      const res = await fetch("/api/admin/backup/restore", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `Não consegui ler o ficheiro (${res.status})`);
      setResumo(data.summary);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setAcao(null);
    }
  }

  async function simular() {
    setErro(null); setFeito(null);
    setAcao("simular");
    try {
      setPlano((await chamar("plan", { athleteId: atleta })).plan);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setAcao(null);
    }
  }

  async function aplicar() {
    if (!plano || !resumo) return;
    setErro(null);
    setAcao("aplicar");
    try {
      const data = await chamar("apply", { athleteId: atleta, confirmTakenAt: resumo.takenAt });
      const total = Object.values(data.result.inserted as Record<string, number>)
        .reduce((t, n) => t + n, 0);
      setFeito(`Reposto: ${total} registos de ${quando(resumo.takenAt)}.`);
      setPlano(null);
      onDone();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setAcao(null);
    }
  }

  const escolhido = resumo?.athletes.find(a => a.athleteId === atleta);

  return (
    <div className="card">
      <h2 className="font-semibold text-[var(--text-primary)] text-sm">Repor a partir de uma cópia</h2>
      <p className="text-[var(--text-muted)] text-xs mt-1 leading-relaxed max-w-2xl">
        Abre um ficheiro de cópia (<code className="text-[var(--text-secondary)]">.json</code> ou{" "}
        <code className="text-[var(--text-secondary)]">.json.gz</code>, como chega por email) e vê
        o que tem dentro. Nada é escrito até carregares no último botão.
      </p>

      <input
        type="file" accept=".json,.gz,application/json,application/gzip"
        onChange={e => { const f = e.target.files?.[0]; if (f) void inspecionar(f); }}
        disabled={acao !== null}
        className="mt-3 block w-full text-xs text-[var(--text-muted)] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[var(--border-hover)] file:bg-transparent file:text-[var(--text-secondary)] file:text-xs disabled:opacity-50"
      />
      {acao === "inspecionar" && <p className="mt-2 text-xs text-[var(--text-muted)]">A ler o ficheiro…</p>}

      {resumo && (
        <div className="mt-4 pt-4 border-t border-[var(--border)] space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Cópia de <strong>{quando(resumo.takenAt)}</strong> — {resumo.totalRows} registos,{" "}
            {resumo.athletes.length} atleta{resumo.athletes.length === 1 ? "" : "s"}.
          </p>
          {resumo.unknownTables.length > 0 && (
            <p className="text-xs text-amber-400">
              Tabelas que esta versão não conhece: {resumo.unknownTables.join(", ")}.
            </p>
          )}

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">Atleta a repor</label>
            <select
              value={atleta}
              onChange={e => { setAtleta(e.target.value); setPlano(null); setFeito(null); }}
              disabled={acao !== null}
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] text-sm outline-none disabled:opacity-50"
            >
              <option value="">— escolhe —</option>
              {resumo.athletes.map(a => (
                <option key={a.athleteId} value={a.athleteId}>
                  {a.name ?? a.email ?? a.athleteId} · {a.plans} planos, {a.sessions} treinos, {a.activities} atividades
                </option>
              ))}
            </select>
          </div>

          {escolhido && !plano && (
            <button onClick={simular} disabled={acao !== null}
              className="px-3 py-2 rounded-lg border border-[var(--border-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs transition-all disabled:opacity-50">
              {acao === "simular" ? "A calcular…" : "Ver o que isto mudaria"}
            </button>
          )}

          {plano && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <p className="text-xs text-[var(--text-primary)] font-medium">
                {plano.name ?? plano.athleteId}: apagar {plano.totalToDelete} registos actuais e
                escrever {plano.totalToInsert} da cópia de {quando(plano.takenAt)}.
              </p>
              <ul className="text-[11px] text-[var(--text-muted)] space-y-0.5">
                {plano.rows.filter(r => r.current > 0 || r.fromFile > 0).map(r => (
                  <li key={r.table}>
                    {r.table}: {r.current} → {r.fromFile}
                    {r.fromFile < r.current ? "  (perde registos)" : ""}
                  </li>
                ))}
              </ul>
              {plano.warnings.map((w, i) => (
                <p key={i} className="text-[11px] text-amber-400 leading-relaxed">{w}</p>
              ))}
              <div className="flex gap-2 pt-1 flex-wrap">
                <button onClick={aplicar} disabled={acao !== null}
                  className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 text-xs transition-all disabled:opacity-50">
                  {acao === "aplicar" ? "A repor…" : "Repor este atleta"}
                </button>
                <button onClick={() => setPlano(null)} disabled={acao !== null}
                  className="px-3 py-2 rounded-lg border border-[var(--border-hover)] text-[var(--text-secondary)] text-xs transition-all disabled:opacity-50">
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {feito && <p className="text-xs text-green-400">{feito}</p>}
          {erro && <p className="text-xs text-red-400">{erro}</p>}
        </div>
      )}

      {!resumo && erro && <p className="mt-3 text-xs text-red-400">{erro}</p>}
    </div>
  );
}
