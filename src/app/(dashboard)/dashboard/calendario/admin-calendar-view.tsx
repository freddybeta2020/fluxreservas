import Link from "next/link";
import {
  buildMonthDays,
  countOccupiedNightsInMonth,
  resolveDayCellState,
  type ActiveOccupancyWindow,
  type CalendarMonthInfo,
  type DayHalfStatus,
} from "@/modules/availability";

export interface CalendarUnitSummary {
  id: string;
  name: string;
  status: "active" | "inactive" | "maintenance";
  capacity: number;
}

interface AdminCalendarViewProps {
  propertyName: string;
  timezone: string;
  todayIso: string;
  currentMonthKey: string;
  monthInfo: CalendarMonthInfo;
  units: readonly CalendarUnitSummary[];
  occupanciesByUnit: Record<string, ActiveOccupancyWindow[]>;
}

function getHalfColorClass(status: DayHalfStatus): string {
  switch (status) {
    case "reservation":
      return "bg-teal-600";
    case "manual_block":
      return "bg-amber-500";
    default:
      return "bg-white";
  }
}

function formatShortDateEs(isoDate: string): string {
  const [, monthStr, dayStr] = isoDate.split("-");
  const monthNames = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  const monthIdx = Number(monthStr) - 1;
  return `${Number(dayStr)} ${monthNames[monthIdx] ?? monthStr}`;
}

function DaySplitCell({
  morning,
  night,
  isTurnover,
  isToday,
  dayNumber,
  ariaLabel,
  compact = false,
}: {
  morning: DayHalfStatus;
  night: DayHalfStatus;
  isTurnover: boolean;
  isToday: boolean;
  dayNumber: number;
  ariaLabel: string;
  compact?: boolean;
}) {
  const hasAnyOccupancy = morning !== "available" || night !== "available";
  const textColor =
    morning !== "available" && night !== "available"
      ? "text-white"
      : "text-slate-800";

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`relative flex items-center justify-center overflow-hidden rounded-md border ${
        compact ? "h-9 text-xs" : "h-9 w-full min-w-[28px] text-[11px]"
      } font-semibold transition ${
        isToday
          ? "border-indigo-600 ring-2 ring-indigo-500/40"
          : hasAnyOccupancy
            ? "border-slate-300"
            : "border-slate-200"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1/2 ${getHalfColorClass(morning)}`}
      />
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 right-0 w-1/2 ${getHalfColorClass(night)}`}
      />
      {isTurnover ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-white/95"
        />
      ) : null}
      <span
        className={`relative z-10 rounded px-1 ${
          morning !== night && hasAnyOccupancy
            ? "bg-white/85 text-slate-900 shadow-xs"
            : textColor
        }`}
      >
        {dayNumber}
      </span>
    </div>
  );
}

export function AdminCalendarView({
  propertyName,
  timezone,
  todayIso,
  currentMonthKey,
  monthInfo,
  units,
  occupanciesByUnit,
}: AdminCalendarViewProps) {
  const days = buildMonthDays(monthInfo.year, monthInfo.month, todayIso);
  const firstDayOffset = new Date(
    Date.UTC(monthInfo.year, monthInfo.month - 1, 1)
  ).getUTCDay();

  const unitStats = units.map((unit) => {
    const unitOccupancies = occupanciesByUnit[unit.id] ?? [];
    const counts = countOccupiedNightsInMonth(days, unitOccupancies);
    return {
      unit,
      occupancies: unitOccupancies,
      ...counts,
    };
  });

  const totalReservedNights = unitStats.reduce(
    (sum, item) => sum + item.reservedNights,
    0
  );
  const totalBlockedNights = unitStats.reduce(
    (sum, item) => sum + item.blockedNights,
    0
  );

  const activeUnitsCount = units.filter((u) => u.status === "active").length;
  const totalPossibleNights = Math.max(activeUnitsCount * days.length, 0);
  const occupancyRate =
    totalPossibleNights > 0
      ? Math.round(
          ((totalReservedNights + totalBlockedNights) / totalPossibleNights) * 100
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Encabezado y navegación por meses */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Disponibilidad por unidades
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Calendario de disponibilidad
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {propertyName} · Zona horaria{" "}
              <span className="font-medium text-slate-800">{timezone}</span> · Hoy{" "}
              <span className="font-medium text-slate-800">
                {formatShortDateEs(todayIso)}
              </span>
            </p>
          </div>

          <nav
            aria-label="Navegación de meses del calendario"
            className="flex flex-wrap items-center gap-2"
          >
            <Link
              href={`/dashboard/calendario?month=${monthInfo.prevMonthKey}`}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              ← Mes anterior
            </Link>
            <span className="rounded-lg bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-900">
              {monthInfo.monthLabel}
            </span>
            <Link
              href={`/dashboard/calendario?month=${monthInfo.nextMonthKey}`}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              Mes siguiente →
            </Link>
            {monthInfo.monthKey !== currentMonthKey ? (
              <Link
                href={`/dashboard/calendario?month=${currentMonthKey}`}
                className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Ir a hoy
              </Link>
            ) : null}
          </nav>
        </div>

        {/* Resumen del mes */}
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Unidades activas
            </dt>
            <dd className="mt-1 text-lg font-bold text-slate-900">
              {activeUnitsCount} / {units.length}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Noches reservadas
            </dt>
            <dd className="mt-1 text-lg font-bold text-teal-700">
              {totalReservedNights}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Bloqueos manuales
            </dt>
            <dd className="mt-1 text-lg font-bold text-amber-600">
              {totalBlockedNights}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Ocupación del mes
            </dt>
            <dd className="mt-1 text-lg font-bold text-slate-900">
              {occupancyRate}%
            </dd>
          </div>
        </dl>

        {/* Leyenda de colores y regla [check_in, check_out) */}
        <div
          aria-label="Leyenda del calendario"
          className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-700"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3.5 w-3.5 rounded border border-slate-300 bg-white" />
            Disponible
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3.5 w-3.5 rounded bg-teal-600" />
            Reservado (confirmada)
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3.5 w-3.5 rounded bg-amber-500" />
            Bloqueo manual
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="relative h-3.5 w-5 overflow-hidden rounded border border-slate-300 bg-white">
              <span className="absolute inset-y-0 left-0 w-1/2 bg-teal-600" />
              <span className="absolute inset-y-0 right-0 w-1/2 bg-teal-600/35" />
              <span className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-white" />
            </span>
            Salida (izq.) / Entrada (der.) en el mismo día
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3.5 w-3.5 rounded border-2 border-indigo-600 bg-white" />
            Fecha actual
          </span>
        </div>
      </section>

      {units.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
          <h2 className="text-lg font-semibold text-slate-900">
            Aún no tienes unidades creadas
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Crea al menos una unidad reservable para visualizar su disponibilidad
            en el calendario.
          </p>
          <div className="mt-5">
            <Link
              href="/dashboard/unidades"
              className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
            >
              Ir a gestionar unidades
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Vista escritorio / tablet: matriz por unidades y días */}
          <section
            aria-label="Matriz de disponibilidad por unidad"
            className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th
                      scope="col"
                      className="sticky left-0 z-20 min-w-[200px] border-r border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Unidad
                    </th>
                    {days.map((day) => (
                      <th
                        key={day.date}
                        scope="col"
                        className={`min-w-[34px] px-1 py-2 text-center text-[11px] font-medium ${
                          day.isToday
                            ? "bg-indigo-50 text-indigo-700"
                            : day.isWeekend
                              ? "bg-slate-100/80 text-slate-600"
                              : "text-slate-500"
                        }`}
                      >
                        <div className="leading-none">{day.weekdayShort}</div>
                        <div className="mt-1 text-xs font-bold">
                          {day.dayNumber}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {unitStats.map(({ unit, occupancies, reservedNights, blockedNights }) => (
                    <tr key={unit.id} className="hover:bg-slate-50/50">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-3 align-middle"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {unit.name}
                          </span>
                          {unit.status !== "active" ? (
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              {unit.status === "maintenance" ? "Mantenimiento" : "Inactiva"}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs font-normal text-slate-500">
                          Cap. {unit.capacity} ·{" "}
                          {reservedNights + blockedNights === 0
                            ? "Sin ocupaciones"
                            : `${reservedNights} res. / ${blockedNights} bloq.`}
                        </p>
                      </th>
                      {days.map((day) => {
                        const cell = resolveDayCellState(day.date, occupancies);
                        return (
                          <td
                            key={day.date}
                            className={`px-0.5 py-2 ${
                              day.isToday
                                ? "bg-indigo-50/40"
                                : day.isWeekend
                                  ? "bg-slate-50/60"
                                  : ""
                            }`}
                          >
                            <DaySplitCell
                              morning={cell.morning}
                              night={cell.night}
                              isTurnover={cell.isTurnover}
                              isToday={day.isToday}
                              dayNumber={day.dayNumber}
                              ariaLabel={`${unit.name} · ${cell.ariaLabel}`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Vista móvil: tarjetas por unidad con grilla mensual de 7 columnas */}
          <section
            aria-label="Calendario por unidad para móvil"
            className="space-y-4 md:hidden"
          >
            {unitStats.map(({ unit, occupancies, reservedNights, blockedNights }) => (
              <article
                key={unit.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {unit.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Capacidad {unit.capacity} ·{" "}
                      {reservedNights + blockedNights === 0
                        ? "Sin ocupaciones este mes"
                        : `${reservedNights} noches reservadas · ${blockedNights} bloqueadas`}
                    </p>
                  </div>
                  {unit.status !== "active" ? (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      {unit.status === "maintenance" ? "Mantenimiento" : "Inactiva"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      Activa
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
                  <span>Dom</span>
                  <span>Lun</span>
                  <span>Mar</span>
                  <span>Mié</span>
                  <span>Jue</span>
                  <span>Vie</span>
                  <span>Sáb</span>
                </div>

                <div className="mt-1.5 grid grid-cols-7 gap-1">
                  {Array.from({ length: firstDayOffset }).map((_, idx) => (
                    <div key={`empty-${unit.id}-${idx}`} aria-hidden="true" />
                  ))}
                  {days.map((day) => {
                    const cell = resolveDayCellState(day.date, occupancies);
                    return (
                      <DaySplitCell
                        key={day.date}
                        morning={cell.morning}
                        night={cell.night}
                        isTurnover={cell.isTurnover}
                        isToday={day.isToday}
                        dayNumber={day.dayNumber}
                        ariaLabel={`${unit.name} · ${cell.ariaLabel}`}
                        compact
                      />
                    );
                  })}
                </div>

                {occupancies.length > 0 ? (
                  <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    {occupancies.map((occ) => (
                      <li
                        key={occ.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>
                          {formatShortDateEs(occ.startDate)} →{" "}
                          {formatShortDateEs(occ.endDate)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            occ.occupancyType === "reservation"
                              ? "bg-teal-50 text-teal-800"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {occ.occupancyType === "reservation"
                            ? "Reserva"
                            : "Bloqueo"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
