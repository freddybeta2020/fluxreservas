import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations } from "@/modules/organizations";
import { getOrganizationProperty } from "@/modules/properties";
import { listPropertyUnits } from "@/modules/units";
import { DashboardHeader } from "../../_components/dashboard-header";
import { UnitsManager } from "./units-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Unidades | FluxReservas",
  description: "Administra las unidades reservables, capacidad y tarifas base de tu alojamiento.",
};

export default async function UnitsPage() {
  const user = await requireAuthenticatedUser();
  const organizations = await getUserOrganizations(user.id);

  const org = organizations[0];
  if (!org) {
    redirect("/onboarding");
  }

  const property = await getOrganizationProperty(org.organizationId);
  const units = property
    ? await listPropertyUnits(org.organizationId, property.id)
    : [];

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader userName={user.name} userEmail={user.email} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {!property ? (
          <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Paso previo requerido
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Configura primero tu alojamiento
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Antes de crear unidades reservables, necesitamos los datos básicos
              de tu alojamiento (nombre, ciudad y WhatsApp de contacto).
            </p>
            <div className="mt-6">
              <Link
                href="/dashboard/alojamiento"
                className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Ir a configurar alojamiento
              </Link>
            </div>
          </section>
        ) : (
          <UnitsManager
            propertyId={property.id}
            units={units}
            maxUnits={org.maxUnits ?? 1}
            planName={org.planName ?? "Plan Emprendedor"}
            canEdit={org.memberRole === "owner"}
          />
        )}
      </main>
    </div>
  );
}
