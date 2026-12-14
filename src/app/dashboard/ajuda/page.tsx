import type { Metadata } from "next";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { AjudaConteudo } from "@/components/dashboard/AjudaConteudo";
import { AJUDA } from "@/lib/help";

export const metadata: Metadata = {
  title: "Ajuda — TrainAI",
  description: "Como usar a aplicação: os primeiros passos, o treino de cada dia, as provas e o que fazer quando algo não bate certo.",
};

/**
 * A Ajuda.
 *
 * Sem sessão de propósito: alguém que não consegue entrar também precisa de
 * ler isto, e não há aqui nada de ninguém — é o mesmo texto para toda a gente.
 */
export default function AjudaPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <DashboardHeader />

      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Ajuda</h1>
          <p className="text-[var(--text-muted)] text-sm mt-1 leading-relaxed">
            O que cada coisa faz e o que fazer quando alguma não bate certo.
            Se não encontrares aqui a tua dúvida, o Chat IA conhece o teu plano
            e responde a perguntas concretas sobre o teu treino.
          </p>
        </div>

        <AjudaConteudo seccoes={AJUDA} />
      </main>
    </div>
  );
}
