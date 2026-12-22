import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations } from "@/modules/organizations";
import {
  getOrganizationProperty,
  listPropertyMedia,
  MAX_MEDIA_PER_PROPERTY,
} from "@/modules/properties";
import { listPropertyUnits } from "@/modules/units";
import { DashboardHeader } from "../_components/dashboard-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel de control | FluxReservas",
  description: "Resumen de tu organización, alojamiento, unidades y galería en FluxReservas.",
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

  const property = await getOrganizationProperty(org.organizationId);
  const [units, mediaItems] = property
    ? await Promise.all([
        listPropertyUnits(org.organizationId, property.id),
        listPropertyMedia(org.organizationId, property.id),
      ])
    : [[], []];

  const roleLabel = formatRoleLabel(org.memberRole);
  const statusLabel = formatSubscriptionStatus(org.subscriptionStatus);
  const maxUnits = org.maxUnits ?? 1;
  const activeUnitsCount = units.filter((unit) => unit.status === "active").length;
  const totalUnitsCount = units.length;
  const totalMediaCount = mediaItems.length;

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
                Aquí tienes el resumen de tu organización, el estado de tu
                alojamiento y el avance de tu configuración.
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
                {org.planName ?? "Plan Emprendedor"}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Unidades activas / totales
              </dt>
              <dd className="mt-1.5 text-base font-semibold text-slate-900">
                {activeUnitsCount} activas · {totalUnitsCount} / {maxUnits}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Fotos en galería
              </dt>
              <dd className="mt-1.5 text-base font-semibold text-slate-900">
                {totalMediaCount} / {MAX_MEDIA_PER_PROPERTY} fotos
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-label="Gestión del alojamiento"
          className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Alojamiento
                </h2>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    property
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {property ? "Configurado" : "Pendiente"}
                </span>
              </div>
              {property ? (
                <p className="mt-2 text-sm text-slate-600">
                  <span className="font-medium text-slate-900">{property.name}</span>{" "}
                  en {property.city}. Zona horaria {property.timezone}.
                </p>
              ) : (
                <p className="mt-2 text-sm text-slate-600">
                  Completa el nombre, ciudad, WhatsApp de contacto y zona horaria
                  de tu alojamiento para habilitar unidades y galería.
                </p>
              )}
            </div>

            <div className="mt-5">
              <Link
                href="/dashboard/alojamiento"
                className="inline-flex w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                {property ? "Editar alojamiento" : "Configurar alojamiento"}
              </Link>
            </div>
          </article>

          <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Unidades
                </h2>
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {totalUnitsCount} / {maxUnits}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {property
                  ? `Tienes ${activeUnitsCount} unidad(es) activa(s) de ${totalUnitsCount} creada(s). Tu plan permite hasta ${maxUnits}.`
                  : "Configura primero tu alojamiento para crear cabañas, habitaciones o glampings."}
              </p>
            </div>

            <div className="mt-5">
              <Link
                href="/dashboard/unidades"
                className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Gestionar unidades
              </Link>
            </div>
          </article>

          <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Galería
                </h2>
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {totalMediaCount} / {MAX_MEDIA_PER_PROPERTY}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {property
                  ? `Has subido ${totalMediaCount} de ${MAX_MEDIA_PER_PROPERTY} fotografías permitidas para mostrar tu alojamiento.`
                  : "Configura primero tu alojamiento para subir fotografías de tus espacios."}
              </p>
            </div>

            <div className="mt-5">
              <Link
                href="/dashboard/galeria"
                className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Administrar galería
              </Link>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
}
