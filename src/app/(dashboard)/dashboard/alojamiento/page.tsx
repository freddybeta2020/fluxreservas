import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations } from "@/modules/organizations";
import { getOrganizationProperty } from "@/modules/properties";
import { DashboardHeader } from "../../_components/dashboard-header";
import { PropertyForm } from "./property-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Alojamiento | FluxReservas",
  description: "Configura los datos generales y WhatsApp de tu alojamiento en FluxReservas.",
};

export default async function PropertyPage() {
  const user = await requireAuthenticatedUser();
  const organizations = await getUserOrganizations(user.id);

  const org = organizations[0];
  if (!org) {
    redirect("/onboarding");
  }

  const property = await getOrganizationProperty(org.organizationId);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader userName={user.name} userEmail={user.email} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Configuración principal
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Tu alojamiento
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Define la información básica de{" "}
                <span className="font-medium text-slate-900">
                  {org.organizationName}
                </span>{" "}
                para que tus huéspedes puedan conocerlo y contactarte por WhatsApp.
              </p>
            </div>

            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
                property
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {property ? "Alojamiento configurado" : "Pendiente de configurar"}
            </span>
          </div>

          <PropertyForm
            initialProperty={property}
            canEdit={org.memberRole === "owner"}
          />
        </section>
      </main>
    </div>
  );
}
