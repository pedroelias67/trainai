import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { WatchCompatibility } from "@/components/dashboard/WatchCompatibility";
import { IntervalsConnect } from "@/components/dashboard/IntervalsConnect";
import { GarminConnect } from "@/components/dashboard/GarminConnect";
import { StravaConnection } from "@/components/dashboard/StravaConnection";

/**
 * Everything that talks to something outside the app, in one place.
 *
 * These three sat in the middle of the profile page, between the athlete's
 * height and the button that deletes their account — four cards answering one
 * question ("is my watch connected?") that only gets asked when something has
 * already gone wrong, and that was the hardest moment to go looking.
 */
export default async function LigacoesPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/auth/login");

  const athlete = await prisma.athlete.findUnique({
    where: { userId },
    select: {
      stravaConnected: true, stravaAthleteName: true, stravaAthleteId: true,
      intervalsIcuApiKey: true, garminApiKey: true,
      garminLastSyncAt: true, garminSyncError: true,
    },
  });
  if (!athlete) redirect("/onboarding");

  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <DashboardHeader back={{ href: "/dashboard/profile", label: "Perfil" }} />

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Ligações</h1>
          <p className="text-[var(--text-muted)] text-sm mt-1 leading-relaxed">
            De onde vêm os teus treinos e para onde vão. O Strava traz o que correste; o
            Intervals.icu leva o plano até ao relógio; o Garmin traz o sono, a variabilidade
            cardíaca e a frequência em repouso.
          </p>
        </div>

        <div className="card">
          <h2 className="font-semibold text-[var(--text-primary)] mb-1">Strava</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Traz cada treino que registas, com ritmo, frequência cardíaca e desnível.
          </p>
          <StravaConnection
            connected={athlete.stravaConnected}
            athleteName={athlete.stravaAthleteName}
            athleteId={athlete.stravaAthleteId}
          />
        </div>

        <div className="card">
          <h2 className="font-semibold text-[var(--text-primary)] mb-1">Intervals.icu</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Põe os treinos da semana no calendário do relógio, com os passos e as zonas.
          </p>
          <IntervalsConnect connected={!!athlete.intervalsIcuApiKey} />
          <div className="mt-4">
            <WatchCompatibility />
          </div>
        </div>

        <div className="card">
          <h2 className="font-semibold text-[var(--text-primary)] mb-1">Garmin</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Sono, variabilidade cardíaca e frequência em repouso — é daqui que saem as tuas
            zonas de treino.
          </p>
          <GarminConnect
            connected={!!athlete.garminApiKey}
            lastSyncAt={athlete.garminLastSyncAt?.toISOString() ?? null}
            syncError={athlete.garminSyncError}
          />
        </div>
      </main>
    </div>
  );
}
