import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { EditProfileForm } from "@/components/dashboard/EditProfileForm";
import { getSessionUserId } from "@/lib/session";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";

export default async function EditProfilePage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/auth/login");

  const athlete = await prisma.athlete.findUnique({
    where: { userId },
    include: { user: true },
  });
  if (!athlete) redirect("/onboarding");

  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <DashboardHeader
        back={{ href: "/dashboard/profile", label: "Perfil" }}
      />

      <main className="max-w-2xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Editar perfil</h1>
          <p className="text-[var(--text-muted)] text-sm mt-1">Os dados de FC e pace melhoram a precisão dos planos gerados por IA</p>
        </div>

        <EditProfileForm
          initial={{
            name: athlete.user.name ?? "",
            dateOfBirth: athlete.dateOfBirth ? athlete.dateOfBirth.toISOString().split("T")[0] : "",
            gender: athlete.gender ?? "MALE",
            fitnessLevel: athlete.fitnessLevel ?? "INTERMEDIATE",
            weeklyHours: athlete.weeklyHours ?? 8,
            maxHR: athlete.maxHR ?? null,
            restingHR: athlete.restingHR ?? null,
            ltPace: athlete.ltPace ?? null,
            ftp: athlete.ftp ?? null,
            weightKg: athlete.weightKg ?? null,
            heightCm: athlete.heightCm ?? null,
            weightGoal: athlete.weightGoal ?? null,
            dietaryRestrictions: athlete.dietaryRestrictions ?? null,
          }}
        />
      </main>
    </div>
  );
}
