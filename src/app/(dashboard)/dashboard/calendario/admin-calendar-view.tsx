"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createManualBlockAction,
  releaseManualBlockAction,
  type AvailabilityActionState,
} from "@/modules/availability/actions";
import {
  buildMondayFirstMonthGrid,
  buildMonthDays,
  countOccupiedNightsInMonth,
  resolveDayCellState,
  resolveDayOccupancySegments,
  type CalendarDayOccupancySegment,
  type CalendarMonthInfo,
} from "@/modules/availability/calendar";
import type {
  ActiveManualBlockListItem,
  ActiveOccupancyWindow,
} from "@/modules/availability/service";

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
  selectedUnitId: string | null;
  occupanciesByUnit: Record<string, ActiveOccupancyWindow[]>;
  manualBlocks?: readonly ActiveManualBlockListItem[];
  canEdit?: boolean;
}

function addOneIsoDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + 1));
  return next.toISOString().slice(0, 10);
}

const WEEKDAY_HEADERS = [
  { full: "Lunes", short: "Lun" },
  { full: "Martes", short: "Mar" },
  { full: "Miércoles", short: "Mié" },
  { full: "Jueves", short: "Jue" },
  { full: "Viernes", short: "Vie" },
  { full: "Sábado", short: "Sáb" },
  { full: "Domingo", short: "Dom" },
] as const;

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

function getSegmentClasses(seg: CalendarDayOccupancySegment): string {
  if (seg.occupancyType === "reservation") {
    if (seg.role === "checkout") {
      return "border border-dashed border-emerald-400 bg-emerald-50 text-emerald-900 rounded-l-md rounded-r-sm";
    }
    if (seg.role === "checkin") {
      return "bg-emerald-600 text-white rounded-l-md rounded-r-none";
    }
    return "bg-emerald-600 text-white rounded-none";
  }

  if (seg.role === "checkout") {
    return "border border-dashed border-orange-400 bg-orange-50 text-orange-900 rounded-l-md rounded-r-sm";
  }
  if (seg.role === "checkin") {
    return "bg-orange-500 text-white rounded-l-md rounded-r-none";
  }
  return "bg-orange-500 text-white rounded-none";
}

function getSegmentShortMobileLabel(seg: CalendarDayOccupancySegment): string {
  if (seg.role === "checkout") return "Sal";
  if (seg.role === "checkin") return "Ent";
  return seg.occupancyType === "reservation" ? "Res" : "Bloq";
}

export function AdminCalendarView({
  propertyName,
  timezone,
  todayIso,
  currentMonthKey,
  monthInfo,
  units,
  selectedUnitId,
  occupanciesByUnit,
  manualBlocks = [],
  canEdit = false,
}: AdminCalendarViewProps) {
  const router = useRouter();

  const selectedUnit =
    units.find((u) => u.id === selectedUnitId) ?? units[0] ?? null;
  const activeOccupancies = selectedUnit
    ? (occupanciesByUnit[selectedUnit.id] ?? [])
    : [];

  // Selección de fecha / rango en el calendario y formulario de bloqueo manual
  const [selectionStart, setSelectionStart] = useState<string | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<string | null>(null);
  const [showBlockForm, setShowBlockForm] = useState<boolean>(false);
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);

  const [blockState, blockAction, isBlocking] = useActionState<
    AvailabilityActionState,
    FormData
  >(async (prevState, formData) => {
    const next = await createManualBlockAction(prevState, formData);
    if (next?.success) {
      setShowBlockForm(false);
      setSelectionStart(null);
      setSelectionEnd(null);
      router.refresh();
    }
    return next;
  }, null);

  const [releaseState, releaseAction, isReleasing] = useActionState<
    AvailabilityActionState,
    FormData
  >(async (prevState, formData) => {
    const next = await releaseManualBlockAction(prevState, formData);
    if (next?.success) {
      setConfirmReleaseId(null);
      router.refresh();
    }
    return next;
  }, null);

  const handleDaySelect = (dayIso: string) => {
    if (!selectionStart || !selectionEnd || dayIso <= selectionStart) {
      setSelectionStart(dayIso);
      setSelectionEnd(addOneIsoDay(dayIso));
      return;
    }
    setSelectionEnd(dayIso);
  };

  const days = buildMonthDays(monthInfo.year, monthInfo.month, todayIso);
  const gridSlots = buildMondayFirstMonthGrid(
    monthInfo.year,
    monthInfo.month,
    todayIso
  );

  const { reservedNights, blockedNights } = selectedUnit
    ? countOccupiedNightsInMonth(days, activeOccupancies)
    : { reservedNights: 0, blockedNights: 0 };

  const availableNights = Math.max(
    days.length - reservedNights - blockedNights,
    0
  );
  const occupancyRate =
    days.length > 0
      ? Math.round(((reservedNights + blockedNights) / days.length) * 100)
      : 0;

  const buildCalendarHref = (monthKey: string, unitId?: string | null) => {
    const params = new URLSearchParams();
    params.set("month", monthKey);
    if (unitId) {
      params.set("unit", unitId);
    }
    return `/dashboard/calendario?${params.toString()}`;
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Barra superior compacta Mobile-First */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:rounded-2xl sm:p-5 sm:shadow-sm">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="hidden text-xs font-semibold uppercase tracking-wider text-teal-700 sm:block">
              Calendario mensual por unidad
            </p>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:mt-0.5 sm:text-2xl">
              {monthInfo.monthLabel}
            </h1>
            <p className="truncate text-xs text-slate-600 sm:mt-0.5 sm:text-sm">
              {propertyName} · {timezone} · Hoy{" "}
              <span className="font-medium text-slate-800">
                {formatShortDateEs(todayIso)}
              </span>
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {/* Selector de unidad 100% ancho en móvil */}
            {units.length > 0 && selectedUnit ? (
              <div className="flex min-w-0 w-full flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
                <label
                  htmlFor="calendar-unit-select"
                  className="sr-only sm:not-sr-only sm:text-xs sm:font-semibold sm:uppercase sm:tracking-wide sm:text-slate-600"
                >
                  Unidad:
                </label>
                <select
                  id="calendar-unit-select"
                  aria-label="Seleccionar unidad"
                  value={selectedUnit.id}
                  onChange={(event) => {
                    router.push(
                      buildCalendarHref(monthInfo.monthKey, event.target.value)
                    );
                  }}
                  className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:w-auto sm:max-w-xs sm:px-3 sm:py-2 sm:text-sm"
                >
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} (Cap. {unit.capacity}
                      {unit.status !== "active"
                        ? ` · ${unit.status === "maintenance" ? "Mantenimiento" : "Inactiva"}`
                        : ""}
                      )
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {/* Navegación por meses compacta */}
            <nav
              aria-label="Navegación de meses del calendario"
              className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2"
            >
              <Link
                href={buildCalendarHref(
                  monthInfo.prevMonthKey,
                  selectedUnit?.id
                )}
                aria-label="Mes anterior"
                className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:px-3 sm:py-2 sm:text-sm"
              >
                ← Ant.
              </Link>
              <Link
                href={buildCalendarHref(currentMonthKey, selectedUnit?.id)}
                className={`inline-flex min-h-[34px] items-center justify-center rounded-lg px-2 py-1.5 text-center text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:px-3 sm:py-2 sm:text-sm ${
                  monthInfo.monthKey === currentMonthKey
                    ? "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200"
                    : "bg-teal-700 text-white hover:bg-teal-800"
                }`}
              >
                Hoy
              </Link>
              <Link
                href={buildCalendarHref(
                  monthInfo.nextMonthKey,
                  selectedUnit?.id
                )}
                aria-label="Mes siguiente"
                className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:px-3 sm:py-2 sm:text-sm"
              >
                Sig. →
              </Link>
            </nav>

            {canEdit && selectedUnit ? (
              <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
                <Link
                  href={`/dashboard/reservas?new=1&unitId=${selectedUnit.id}${
                    selectionStart
                      ? `&checkIn=${selectionStart}&checkOut=${selectionEnd ?? addOneIsoDay(selectionStart)}`
                      : ""
                  }`}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-lg bg-teal-700 px-2.5 py-1.5 text-center text-xs font-semibold text-white transition hover:bg-teal-800 sm:px-3 sm:py-2"
                >
                  + Nueva reserva
                </Link>
                <button
                  type="button"
                  onClick={() => setShowBlockForm((prev) => !prev)}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-orange-400 bg-orange-50 px-2.5 py-1.5 text-center text-xs font-semibold text-orange-900 transition hover:bg-orange-100 sm:px-3 sm:py-2"
                >
                  {showBlockForm ? "Cerrar bloqueo" : "+ Bloquear fechas"}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Pestañas rápidas de unidades solo desde tablet/escritorio para ahorrar altura en móvil */}
        {units.length > 1 && units.length <= 6 && selectedUnit ? (
          <div
            aria-label="Acceso rápido por unidad"
            className="mt-3 hidden flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 sm:flex"
          >
            {units.map((unit) => {
              const isSelected = unit.id === selectedUnit.id;
              return (
                <Link
                  key={unit.id}
                  href={buildCalendarHref(monthInfo.monthKey, unit.id)}
                  aria-current={isSelected ? "true" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isSelected
                      ? "bg-teal-700 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <span>{unit.name}</span>
                  {unit.status !== "active" ? (
                    <span className="opacity-80">
                      ({unit.status === "maintenance" ? "Mant." : "Inact."})
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ) : null}

        {/* Métricas ultra-compactas en móvil (4 columnas) */}
        {selectedUnit ? (
          <dl className="mt-2.5 grid grid-cols-4 gap-1.5 sm:mt-3.5 sm:gap-2.5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:rounded-xl sm:px-3 sm:py-2 sm:text-left">
              <dt className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-500 sm:text-[11px]">
                <span className="sm:hidden">Disp.</span>
                <span className="hidden sm:inline">Noches disponibles</span>
              </dt>
              <dd className="mt-0.5 text-xs font-bold text-slate-900 sm:text-base">
                {availableNights}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:rounded-xl sm:px-3 sm:py-2 sm:text-left">
              <dt className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-500 sm:text-[11px]">
                <span className="sm:hidden">Res.</span>
                <span className="hidden sm:inline">Reservas confirmadas</span>
              </dt>
              <dd className="mt-0.5 text-xs font-bold text-emerald-700 sm:text-base">
                {reservedNights}
                <span className="hidden sm:inline"> noches</span>
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:rounded-xl sm:px-3 sm:py-2 sm:text-left">
              <dt className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-500 sm:text-[11px]">
                <span className="sm:hidden">Bloq.</span>
                <span className="hidden sm:inline">Bloqueos manuales</span>
              </dt>
              <dd className="mt-0.5 text-xs font-bold text-orange-600 sm:text-base">
                {blockedNights}
                <span className="hidden sm:inline"> noches</span>
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:rounded-xl sm:px-3 sm:py-2 sm:text-left">
              <dt className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-500 sm:text-[11px]">
                <span className="sm:hidden">Ocup.</span>
                <span className="hidden sm:inline">Ocupación del mes</span>
              </dt>
              <dd className="mt-0.5 text-xs font-bold text-slate-900 sm:text-base">
                {occupancyRate}%
              </dd>
            </div>
          </dl>
        ) : null}

        {/* Leyenda compacta y adaptable */}
        <div
          aria-label="Leyenda del calendario"
          className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-[11px] text-slate-700 sm:mt-3.5 sm:gap-x-4 sm:rounded-xl sm:px-3 sm:py-2 sm:text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-4 rounded bg-emerald-600 sm:h-3 sm:w-5" />
            <span className="sm:hidden">Reserva</span>
            <span className="hidden sm:inline">Reserva confirmada</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-4 rounded border border-dashed border-emerald-400 bg-emerald-50 sm:h-3 sm:w-5" />
            <span className="sm:hidden">Salida</span>
            <span className="hidden sm:inline">
              Salida (disponible para entrada)
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-4 rounded bg-orange-500 sm:h-3 sm:w-5" />
            <span className="sm:hidden">Bloqueo</span>
            <span className="hidden sm:inline">Bloqueo manual</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-teal-700 text-[9px] font-bold text-white sm:h-4 sm:w-4 sm:text-[10px]">
              H
            </span>
            Hoy
          </span>
        </div>

        {blockState?.success || releaseState?.success ? (
          <p
            role="status"
            className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
          >
            {blockState?.success ?? releaseState?.success}
          </p>
        ) : null}
        {blockState?.error || releaseState?.error ? (
          <p
            role="alert"
            className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
          >
            {blockState?.error ?? releaseState?.error}
          </p>
        ) : null}

        {/* Barra contextual de rango seleccionado */}
        {canEdit && selectedUnit && selectionStart && selectionEnd ? (
          <div className="mt-2.5 flex flex-col gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-950 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Rango seleccionado:{" "}
              <strong>
                {formatShortDateEs(selectionStart)} →{" "}
                {formatShortDateEs(selectionEnd)}
              </strong>{" "}
              <span className="text-teal-800">
                (elige otra fecha posterior para ampliar)
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/dashboard/reservas?new=1&unitId=${selectedUnit.id}&checkIn=${selectionStart}&checkOut=${selectionEnd}`}
                className="rounded-md bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Reservar estas fechas
              </Link>
              <button
                type="button"
                onClick={() => setShowBlockForm(true)}
                className="rounded-md border border-orange-400 bg-white px-2.5 py-1 text-xs font-semibold text-orange-800 hover:bg-orange-50"
              >
                Bloquear estas fechas
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectionStart(null);
                  setSelectionEnd(null);
                }}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Limpiar
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Formulario de bloqueo manual (+ Bloquear fechas) */}
      {canEdit && showBlockForm && selectedUnit ? (
        <section
          aria-label="Formulario de bloqueo manual de fechas"
          className="rounded-xl border border-orange-200 bg-white p-4 shadow-xs sm:rounded-2xl sm:p-5"
        >
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">
            Bloquear fechas manualmente
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Impide nuevas reservas confirmadas en el intervalo [fecha inicial,
            fecha final).
          </p>
          <form action={blockAction} className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="block-unit"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Unidad *
                </label>
                <select
                  id="block-unit"
                  name="unitId"
                  defaultValue={selectedUnit.id}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 sm:text-sm"
                >
                  {units
                    .filter((u) => u.status === "active")
                    .map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="block-start"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Fecha inicial *
                </label>
                <input
                  id="block-start"
                  name="startDate"
                  type="date"
                  required
                  min={todayIso}
                  defaultValue={selectionStart ?? todayIso}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="block-end"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Fecha final *
                </label>
                <input
                  id="block-end"
                  name="endDate"
                  type="date"
                  required
                  min={selectionStart ?? todayIso}
                  defaultValue={selectionEnd ?? addOneIsoDay(todayIso)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="block-reason"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Motivo (opcional)
                </label>
                <input
                  id="block-reason"
                  name="reason"
                  type="text"
                  maxLength={200}
                  placeholder="Ej. Mantenimiento"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 sm:text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBlockForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isBlocking}
                className="rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {isBlocking ? "Bloqueando..." : "Crear bloqueo manual"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {!selectedUnit ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
          <h2 className="text-lg font-semibold text-slate-900">
            Aún no tienes unidades creadas
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Crea al menos una unidad reservable para visualizar su calendario
            mensual de disponibilidad.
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
          {/* Calendario mensual tradicional (7 columnas: Lunes a Domingo) */}
          <section
            aria-label={`Calendario mensual de ${selectedUnit.name}`}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs sm:rounded-2xl sm:shadow-sm"
          >
            {/* Cabecera Lunes a Domingo */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
              {WEEKDAY_HEADERS.map((dayHeader) => (
                <div
                  key={dayHeader.full}
                  className="border-r border-slate-200 px-0.5 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-600 last:border-r-0 sm:px-2.5 sm:py-2 sm:text-xs"
                >
                  <span className="hidden sm:inline">{dayHeader.full}</span>
                  <span className="sm:hidden">{dayHeader.short}</span>
                </div>
              ))}
            </div>

            {/* Celdas compactas del mes */}
            <div className="grid grid-cols-7">
              {gridSlots.map((slot, index) => {
                if (!slot.day) {
                  return (
                    <div
                      key={`empty-${index}`}
                      aria-hidden="true"
                      className="min-h-[54px] border-b border-r border-slate-200 bg-slate-50/60 last:border-r-0 sm:min-h-[72px] lg:min-h-[80px]"
                    />
                  );
                }

                const day = slot.day;
                const segments = resolveDayOccupancySegments(
                  day.date,
                  activeOccupancies
                );
                const cellState = resolveDayCellState(
                  day.date,
                  activeOccupancies
                );

                const isSelectedDay = Boolean(
                  selectionStart &&
                    selectionEnd &&
                    day.date >= selectionStart &&
                    day.date < selectionEnd
                );

                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => handleDaySelect(day.date)}
                    aria-pressed={isSelectedDay}
                    aria-label={`${selectedUnit.name} · ${cellState.ariaLabel}`}
                    className={`relative flex min-h-[54px] min-w-0 flex-col justify-between border-b border-r border-slate-200 p-0.5 text-left transition hover:bg-teal-50/30 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:min-h-[72px] sm:p-1.5 lg:min-h-[80px] ${
                      isSelectedDay
                        ? "bg-teal-50/80 ring-2 ring-inset ring-teal-700"
                        : day.isToday
                          ? "bg-teal-50/40 ring-2 ring-inset ring-teal-600"
                          : day.isWeekend
                            ? "bg-slate-50/40"
                            : "bg-white"
                    }`}
                  >
                    <span className="flex w-full items-center justify-between gap-0.5">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold sm:h-6 sm:w-6 sm:text-xs ${
                          day.isToday
                            ? "bg-teal-700 text-white"
                            : "text-slate-800"
                        }`}
                      >
                        {day.dayNumber}
                      </span>
                      {day.isToday ? (
                        <span className="hidden rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-800 sm:inline-block">
                          Hoy
                        </span>
                      ) : null}
                    </span>

                    {/* Barras de reservas confirmadas (verdes) y bloqueos manuales (naranjas) */}
                    <span className="mt-0.5 flex w-full min-w-0 flex-col gap-0.5 sm:mt-1">
                      {segments.map((seg) => (
                        <span
                          key={`${day.date}-${seg.occupancyId}-${seg.role}`}
                          title={`${seg.label}: ${formatShortDateEs(seg.startDate)} → ${formatShortDateEs(seg.endDate)}`}
                          className={`block truncate px-0.5 py-0.5 text-[9px] font-semibold leading-tight sm:px-1.5 sm:text-[11px] ${getSegmentClasses(seg)}`}
                        >
                          <span className="hidden sm:inline">{seg.label}</span>
                          <span className="sm:hidden">
                            {getSegmentShortMobileLabel(seg)}
                          </span>
                        </span>
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bloqueos manuales activos de la unidad con opción de liberar */}
          {manualBlocks.length > 0 ? (
            <section
              aria-label={`Bloqueos manuales activos de ${selectedUnit.name}`}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:rounded-2xl sm:p-5"
            >
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Bloqueos manuales activos · {selectedUnit.name}
              </h2>
              <ul className="mt-3 space-y-2 text-xs sm:text-sm">
                {manualBlocks.map((block) => (
                  <li
                    key={block.id}
                    className="flex flex-col gap-2 rounded-lg border border-orange-200 bg-orange-50/50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {formatShortDateEs(block.startDate)} →{" "}
                        {formatShortDateEs(block.endDate)}
                      </span>
                      {block.reason ? (
                        <span className="ml-2 text-xs text-slate-600">
                          · {block.reason}
                        </span>
                      ) : null}
                    </div>
                    {canEdit ? (
                      confirmReleaseId === block.id ? (
                        <form
                          action={releaseAction}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <input
                            type="hidden"
                            name="occupancyId"
                            value={block.id}
                          />
                          <button
                            type="button"
                            onClick={() => setConfirmReleaseId(null)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={isReleasing}
                            className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {isReleasing ? "Liberando..." : "Confirmar liberación"}
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReleaseId(block.id)}
                          className="self-start rounded-md border border-orange-300 bg-white px-2.5 py-1 text-xs font-semibold text-orange-800 hover:bg-orange-100 sm:self-auto"
                        >
                          Liberar bloqueo
                        </button>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Resumen cronológico en móvil para lectura rápida sin ambigüedad */}
          <section
            aria-label={`Detalle de ocupaciones de ${selectedUnit.name}`}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:hidden"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Ocupaciones del mes · {selectedUnit.name}
            </h2>
            {activeOccupancies.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">
                Sin ocupaciones registradas en este mes. Todas las noches
                están disponibles.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {activeOccupancies.map((occ) => (
                  <li
                    key={occ.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <span className="font-medium text-slate-800">
                      {formatShortDateEs(occ.startDate)} →{" "}
                      {formatShortDateEs(occ.endDate)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        occ.occupancyType === "reservation"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-orange-100 text-orange-800"
                      }`}
                    >
                      {occ.occupancyType === "reservation"
                        ? "Reserva confirmada"
                        : "Bloqueo manual"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
