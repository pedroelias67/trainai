import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { EditPlanForm } from "@/components/dashboard/EditPlanForm";
import { getSessionUserId } from "@/lib/session";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";

export default async function EditPlanPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/auth/login");

  const athlete = await prisma.athlete.findUnique({
    where: { userId },
    include: {
      trainingPlans: {
        where: { status: "ACTIVE" },
        include: { event: true },
        take: 1,
      },
    },
  });

  if (!athlete) redirect("/onboarding");

  const activePlan = athlete.trainingPlans[0];

  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <DashboardHeader
        back={{ href: "/dashboard/plan", label: "Plano" }}
      />

      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Preferências de treino</h1>
          <p className="text-[var(--text-muted)] text-sm mt-1">
            Muda os dias no plano que tens, ou gera um plano novo com estas preferências
          </p>
        </div>

        <EditPlanForm
          initialDays={athlete.trainingDaysPerWeek ?? 5}
          initialLongRunDay={athlete.longRunDay ?? 7}
          initialWeeklyHours={athlete.weeklyHours ?? 8}
          initialFitnessLevel={athlete.fitnessLevel ?? "INTERMEDIATE"}
          initialPreferredDays={athlete.preferredDays ?? []}
          eventId={activePlan?.event.id ?? ""}
          eventName={activePlan?.event.name ?? ""}
          initialGoalType={activePlan?.event.goalType ?? "FINISH"}
          initialGoalTime={activePlan?.event.goalTime ?? ""}
          hasPlan={!!activePlan}
        />
      </main>
    </div>
  );
}
