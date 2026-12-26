import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import {
  listOrganizationActiveManualBlocks,
  listUnitActiveOccupancies,
  parseCalendarMonthParam,
  type ActiveOccupancyWindow,
} from "@/modules/availability";
import { getUserOrganizations } from "@/modules/organizations";
import { getOrganizationProperty } from "@/modules/properties";
import { listPropertyUnits } from "@/modules/units";
import { getTodayInTimezone } from "@/shared/dates";
import { DashboardHeader } from "../../_components/dashboard-header";
import { AdminCalendarView } from "./admin-calendar-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendario | FluxReservas",
  description:
    "Visualiza la disponibilidad mensual, reservas confirmadas y bloqueos manuales por unidad.",
};

interface CalendarPageProps {
  searchParams: Promise<{ month?: string; unit?: string }>;
}

export default async function CalendarPage({ searchParams }: CalendarPageProps) {
  const user = await requireAuthenticatedUser();
  const organizations = await getUserOrganizations(user.id);

  const org = organizations[0];
  if (!org) {
    redirect("/onboarding");
  }

  const property = await getOrganizationProperty(org.organizationId);
  const resolvedSearchParams = await searchParams;

  const timezone = property?.timezone ?? "America/Bogota";
  const todayIso = getTodayInTimezone(timezone);
  const currentMonthKey = todayIso.slice(0, 7);
  const monthInfo = parseCalendarMonthParam(resolvedSearchParams.month, todayIso);

  const units = property
    ? await listPropertyUnits(org.organizationId, property.id)
    : [];

  const requestedUnitId =
    typeof resolvedSearchParams.unit === "string"
      ? resolvedSearchParams.unit.trim()
      : "";
  const matchedUnit = units.find((u) => u.id === requestedUnitId);
  const defaultUnit = units.find((u) => u.status === "active") ?? units[0];
  const selectedUnitId = matchedUnit?.id ?? defaultUnit?.id ?? null;

  const [occupanciesByUnit, manualBlocks] = await Promise.all([
    (async () => {
      const map: Record<string, ActiveOccupancyWindow[]> = {};
      if (property && units.length > 0) {
        const occupancyResults = await Promise.all(
          units.map(async (unit) => {
            const res = await listUnitActiveOccupancies(org.organizationId, {
              unitId: unit.id,
              rangeStart: monthInfo.rangeStart,
              rangeEnd: monthInfo.rangeEnd,
            });
            return {
              unitId: unit.id,
              occupancies: res.ok ? res.occupancies : [],
            };
          })
        );
        for (const entry of occupancyResults) {
          map[entry.unitId] = entry.occupancies;
        }
      }
      return map;
    })(),
    property && selectedUnitId
      ? listOrganizationActiveManualBlocks(org.organizationId, selectedUnitId)
      : Promise.resolve([]),
  ]);

  const canEdit =
    org.organizationStatus === "active" &&
    org.memberRole === "owner" &&
    (org.subscriptionStatus === "active" ||
      org.subscriptionStatus === "trial");

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader userName={user.name} userEmail={user.email} />

      <main className="mx-auto max-w-6xl px-2.5 py-3 sm:px-6 sm:py-6">
        {!property ? (
          <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Paso previo requerido
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Configura primero tu alojamiento
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Antes de consultar el calendario de disponibilidad, configura los
              datos básicos y la zona horaria de tu alojamiento.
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
          <AdminCalendarView
            propertyName={property.name}
            timezone={timezone}
            todayIso={todayIso}
            currentMonthKey={currentMonthKey}
            monthInfo={monthInfo}
            units={units.map((u) => ({
              id: u.id,
              name: u.name,
              status: u.status,
              capacity: u.capacity,
            }))}
            selectedUnitId={selectedUnitId}
            occupanciesByUnit={occupanciesByUnit}
            manualBlocks={manualBlocks}
            canEdit={canEdit}
          />
        )}
      </main>
    </div>
  );
}
