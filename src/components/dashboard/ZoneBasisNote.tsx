import Link from "next/link";
import type { ZonasDaAtividade } from "@/lib/activity-zones";

/**
 * Com que régua é que as barras acima foram medidas.
 *
 * Existe porque durante muito tempo não existiu: os ecrãs pintavam os baldes da
 * Strava como "Z1..Z5" e a página das Zonas mostrava outras fronteiras, sem
 * nada a dizer que eram duas contas diferentes. Uma linha em letra pequena é o
 * que separa um número que se pode ler de um número que engana.
 *
 * Sem hooks de propósito: o ecrã inicial é um componente de cliente e as
 * páginas da sessão e da atividade são de servidor — os três usam este.
 */
export function ZoneBasisNote({ zonas }: { zonas: ZonasDaAtividade }) {
  if (zonas.base === "perfil") {
    return (
      <p className="text-[11px] text-[var(--text-faint)] mt-3 leading-relaxed">
        Medido pelas <Link href="/dashboard/zones" className="underline hover:text-[var(--text-muted)]">tuas zonas</Link>,
        as mesmas do plano.
      </p>
    );
  }

  return (
    <p className="text-[11px] text-amber-300/80 mt-3 leading-relaxed">
      {zonas.motivo === "sem-maxhr" ? (
        <>
          Estas zonas são as da <strong>Strava</strong>, não as tuas — falta a tua FC máxima no{" "}
          <Link href="/dashboard/profile" className="underline hover:text-amber-200">perfil</Link>.
        </>
      ) : (
        <>
          Estas zonas são as da <strong>Strava</strong>: esta atividade não trouxe os batimentos
          segundo a segundo, por isso não dá para as contar nas tuas.
        </>
      )}
    </p>
  );
}
