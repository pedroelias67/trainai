"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { procurar, topicoPorId, type Seccao } from "@/lib/help";

/** **negrito** e `código` — o suficiente para o texto respirar, sem trazer um parser. */
function Texto({ children }: { children: string }) {
  const pedacos = children.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {pedacos.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) {
          return <strong key={i} className="text-[var(--text-primary)] font-semibold">{p.slice(2, -2)}</strong>;
        }
        if (p.startsWith("`") && p.endsWith("`")) {
          return <code key={i} className="text-[13px] bg-[var(--surface-2)] px-1 py-0.5 rounded">{p.slice(1, -1)}</code>;
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

function Resposta({ paragrafos, ver }: { paragrafos: string[]; ver?: string[] }) {
  const relacionados = (ver ?? []).map(id => ({ id, t: topicoPorId(id) })).filter(r => r.t);
  return (
    <div className="pb-4 pl-1 pr-4 space-y-2.5">
      {paragrafos.map((p, i) => (
        <p key={i} className="text-sm text-[var(--text-secondary)] leading-relaxed">
          <Texto>{p}</Texto>
        </p>
      ))}
      {relacionados.length > 0 && (
        <p className="text-xs text-[var(--text-muted)] pt-1">
          Ver também:{" "}
          {relacionados.map((r, i) => (
            <span key={r.id}>
              {i > 0 && " · "}
              <a href={`#${r.id}`} className="underline underline-offset-2 hover:text-[var(--text-secondary)]">
                {r.t!.pergunta}
              </a>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * A Ajuda, em acordeão com pesquisa.
 *
 * Tudo aberto de uma vez são sete ecrãs de texto que ninguém lê; tudo fechado
 * obriga a abrir um a um à procura. A pesquisa resolve os dois: escrever duas
 * letras mostra só o que interessa, já aberto.
 */
export function AjudaConteudo({ seccoes }: { seccoes: Seccao[] }) {
  const [termo, setTermo] = useState("");
  const [abertos, setAbertos] = useState<Set<string>>(new Set());

  const resultados = useMemo(() => procurar(termo), [termo]);
  const aProcurar = termo.trim().length >= 2;

  // Uma ligação com #âncora vinda de outro sítio deve abrir o tópico, não
  // deixar o leitor a olhar para um título fechado.
  useEffect(() => {
    const abrirDoEndereco = () => {
      const id = window.location.hash.slice(1);
      if (!id) return;
      setAbertos(a => new Set(a).add(id));
      // Depois de abrir, levar lá.
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "center" }));
    };
    abrirDoEndereco();
    window.addEventListener("hashchange", abrirDoEndereco);
    return () => window.removeEventListener("hashchange", abrirDoEndereco);
  }, []);

  const alternar = (id: string) =>
    setAbertos(a => {
      const novo = new Set(a);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });

  const cabecalhoTopico = (id: string, pergunta: string, aberto: boolean) => (
    <button
      onClick={() => alternar(id)}
      aria-expanded={aberto}
      className="w-full flex items-start justify-between gap-3 text-left py-3 group"
    >
      <span className={`text-sm transition-colors ${
        aberto ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
      }`}>
        {pergunta}
      </span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
           className={`w-4 h-4 shrink-0 mt-0.5 text-[var(--text-faint)] transition-transform ${aberto ? "rotate-180" : ""}`}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="relative">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
             className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
        </svg>
        <input
          value={termo}
          onChange={e => setTermo(e.target.value)}
          placeholder="Procurar na ajuda — zonas, strava, prova…"
          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--border-strong)]"
        />
        {termo && (
          <button onClick={() => setTermo("")} aria-label="Limpar"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)] hover:text-[var(--text-secondary)] text-lg leading-none">
            ×
          </button>
        )}
      </div>

      {aProcurar ? (
        resultados.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-sm text-[var(--text-secondary)]">
              Nada encontrado para <strong className="text-[var(--text-primary)]">{termo}</strong>.
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-2">
              Experimenta o{" "}
              <Link href="/dashboard/chat" className="underline underline-offset-2">Chat IA</Link>
              {" "}— conhece o teu plano e responde a perguntas concretas.
            </p>
          </div>
        ) : (
          <div className="card divide-y divide-[var(--border)]">
            <p className="text-xs text-[var(--text-muted)] pb-3">
              {resultados.length === 1 ? "1 resultado" : `${resultados.length} resultados`}
            </p>
            {resultados.map(t => (
              <div key={t.id} id={t.id} className="scroll-mt-20">
                <p className="text-[10px] uppercase tracking-widest text-[var(--text-faint)] pt-3">{t.seccao}</p>
                {cabecalhoTopico(t.id, t.pergunta, abertos.has(t.id))}
                {abertos.has(t.id) && <Resposta paragrafos={t.resposta} ver={t.ver} />}
              </div>
            ))}
          </div>
        )
      ) : (
        seccoes.map(s => (
          <section key={s.id} id={s.id} className="card scroll-mt-20">
            <h2 className="font-semibold text-[var(--text-primary)]">{s.titulo}</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-2">{s.intro}</p>
            <div className="divide-y divide-[var(--border)]">
              {s.topicos.map(t => (
                <div key={t.id} id={t.id} className="scroll-mt-20">
                  {cabecalhoTopico(t.id, t.pergunta, abertos.has(t.id))}
                  {abertos.has(t.id) && <Resposta paragrafos={t.resposta} ver={t.ver} />}
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      <p className="text-xs text-[var(--text-muted)] text-center pt-2">
        Falta aqui alguma coisa? Usa o botão de feedback, no canto do ecrã.
      </p>
    </div>
  );
}
