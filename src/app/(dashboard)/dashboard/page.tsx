import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations } from "@/modules/organizations";
import { DashboardHeader } from "../_components/dashboard-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel de control | FluxReservas",
  description: "Resumen inicial de tu organización en FluxReservas.",
};

function formatRoleLabel(role: "owner" | "collaborator"): string {
  return role === "owner" ? "Propietario" : "Colaborador";
}

function formatSubscriptionStatus(status: string | null): string {
  switch (status) {
    case "active":
      return "Activa";
    case "trialing":
      return "En prueba";
    case "past_due":
      return "Pago pendiente";
    case "canceled":
      return "Cancelada";
    default:
      return "Sin estado";
  }
}

export default async function DashboardPage() {
  const user = await requireAuthenticatedUser();
  const organizations = await getUserOrganizations(user.id);

  const org = organizations[0];
  if (!org) {
    redirect("/onboarding");
  }
  const roleLabel = formatRoleLabel(org.memberRole);
  const statusLabel = formatSubscriptionStatus(org.subscriptionStatus);
  const unitsLimitLabel =
    org.maxUnits !== null ? `${org.maxUnits} unidades` : "Sin límite definido";

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader userName={user.name} userEmail={user.email} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Panel inicial
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                ¡Bienvenido, {user.name}!
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Tu espacio de trabajo está listo. Aquí tienes el resumen de tu
                organización y tu plan actual.
              </p>
            </div>

            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              Suscripción: {statusLabel}
            </span>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Organización
              </dt>
              <dd className="mt-1.5 break-words text-base font-semibold text-slate-900">
                {org.organizationName}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Subdominio
              </dt>
              <dd className="mt-1.5 break-all font-mono text-sm font-semibold text-teal-700">
                {org.organizationSlug}.fluxreservas.com
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Tu rol
              </dt>
              <dd className="mt-1.5 text-base font-semibold text-slate-900">
                {roleLabel}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Plan actual
              </dt>
              <dd className="mt-1.5 text-base font-semibold text-slate-900">
                {org.planName ?? "Plan inicial"}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Límite de unidades
              </dt>
              <dd className="mt-1.5 text-base font-semibold text-slate-900">
                {unitsLimitLabel}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Estado de la suscripción
              </dt>
              <dd className="mt-1.5 text-base font-semibold text-slate-900">
                {statusLabel}
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-label="Próximas funcionalidades"
          className="mt-6 rounded-2xl border border-teal-200 bg-teal-50/70 p-6"
        >
          <h2 className="text-base font-semibold text-teal-950">
            Próximos pasos en FluxReservas
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-teal-900">
            La gestión de alojamientos, unidades, disponibilidad, reservas y tu
            sitio público estarán disponibles en las siguientes entregas de la
            plataforma.
          </p>
        </section>
      </main>
    </div>
  );
}
