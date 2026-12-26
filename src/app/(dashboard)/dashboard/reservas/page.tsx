import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import {
  listUnitActiveOccupancies,
  type ActiveOccupancyWindow,
} from "@/modules/availability";
import { getUserOrganizations } from "@/modules/organizations";
import { getOrganizationProperty } from "@/modules/properties";
import { listOrganizationReservations } from "@/modules/reservations";
import { listPropertyUnits } from "@/modules/units";
import { getTodayInTimezone, isValidIsoDate } from "@/shared/dates";
import { DashboardHeader } from "../../_components/dashboard-header";
import { ReservationsManager } from "./reservations-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reservas | FluxReservas",
  description:
    "Consulta, registra, confirma, reprograma y cancela las reservas de tu alojamiento.",
};

interface ReservationsPageProps {
  searchParams: Promise<{
    new?: string;
    unitId?: string;
    checkIn?: string;
    checkOut?: string;
  }>;
}

export default async function ReservationsPage({
  searchParams,
}: ReservationsPageProps) {
  const user = await requireAuthenticatedUser();
  const organizations = await getUserOrganizations(user.id);

  const org = organizations[0];
  if (!org) {
    redirect("/onboarding");
  }

  const property = await getOrganizationProperty(org.organizationId);
  const resolvedParams = await searchParams;
  const timezone = property?.timezone ?? "America/Bogota";
  const todayIso = getTodayInTimezone(timezone);

  const [units, reservations] = property
    ? await Promise.all([
        listPropertyUnits(org.organizationId, property.id),
        listOrganizationReservations(org.organizationId),
      ])
    : [[], []];

  const [y, m, d] = todayIso.split("-").map(Number);
  const oneYearLaterIso = new Date(
    Date.UTC((y ?? 2026) + 1, (m ?? 1) - 1, d ?? 1)
  )
    .toISOString()
    .slice(0, 10);

  const initialOccupanciesByUnit: Record<string, ActiveOccupancyWindow[]> = {};
  if (property && units.length > 0) {
    const occEntries = await Promise.all(
      units
        .filter((u) => u.status === "active")
        .map(async (u) => {
          const res = await listUnitActiveOccupancies(org.organizationId, {
            unitId: u.id,
            rangeStart: todayIso,
            rangeEnd: oneYearLaterIso,
          });
          return {
            unitId: u.id,
            occupancies: res.ok ? res.occupancies : [],
          };
        })
    );
    for (const entry of occEntries) {
      initialOccupanciesByUnit[entry.unitId] = entry.occupancies;
    }
  }

  const isActiveSubscription =
    org.subscriptionStatus === "active" || org.subscriptionStatus === "trial";
  const canEdit =
    org.organizationStatus === "active" &&
    org.memberRole === "owner" &&
    isActiveSubscription;

  const subscriptionWarning = !isActiveSubscription
    ? "Tu suscripción no está activa. Solo puedes consultar reservas en modo lectura."
    : org.memberRole !== "owner"
      ? "Solo el propietario puede registrar o modificar reservas."
      : null;

  const initialCreateDraft =
    resolvedParams.new === "1"
      ? {
          open: true,
          unitId: resolvedParams.unitId,
          checkIn:
            resolvedParams.checkIn && isValidIsoDate(resolvedParams.checkIn)
              ? resolvedParams.checkIn
              : todayIso,
          checkOut:
            resolvedParams.checkOut && isValidIsoDate(resolvedParams.checkOut)
              ? resolvedParams.checkOut
              : "",
        }
      : undefined;

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader userName={user.name} userEmail={user.email} />

      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8">
        {!property ? (
          <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Paso previo requerido
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Configura primero tu alojamiento
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Antes de gestionar reservas, configura los datos básicos de tu
              alojamiento.
            </p>
            <div className="mt-6">
              <Link
                href="/dashboard/alojamiento"
                className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
              >
                Ir a configurar alojamiento
              </Link>
            </div>
          </section>
        ) : (
          <ReservationsManager
            propertyName={property.name}
            timezone={timezone}
            todayIso={todayIso}
            canEdit={canEdit}
            subscriptionWarning={subscriptionWarning}
            units={units.map((u) => ({
              id: u.id,
              name: u.name,
              status: u.status,
              capacity: u.capacity,
              basePrice: u.basePrice,
            }))}
            reservations={reservations}
            initialOccupanciesByUnit={initialOccupanciesByUnit}
            initialCreateDraft={initialCreateDraft}
          />
        )}
      </main>
    </div>
  );
}
