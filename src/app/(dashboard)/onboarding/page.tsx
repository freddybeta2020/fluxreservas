import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations } from "@/modules/organizations";
import { DashboardHeader } from "../_components/dashboard-header";
import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Configura tu alojamiento | FluxReservas",
  description:
    "Crea tu organización inicial para comenzar a usar FluxReservas.",
};

export default async function OnboardingPage() {
  const user = await requireAuthenticatedUser();
  const organizations = await getUserOrganizations(user.id);

  if (organizations.length > 0) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader userName={user.name} userEmail={user.email} />

      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <span className="inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
            Paso inicial
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            Configura tu organización
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Hola, <span className="font-medium text-slate-900">{user.name}</span>
            . Crea el espacio de trabajo para tu alojamiento y elige el
            subdominio con el que tus huéspedes te encontrarán.
          </p>

          <OnboardingForm />
        </div>
      </main>
    </div>
  );
}
