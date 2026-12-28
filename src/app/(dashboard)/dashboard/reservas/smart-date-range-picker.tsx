"use client";

import { useState } from "react";
import {
  buildMondayFirstMonthGrid,
  hasRangeOccupancyConflict,
  isDayDisabledForPicker,
  parseCalendarMonthParam,
  resolveDayCellState,
} from "@/modules/availability/calendar";
import type { ActiveOccupancyWindow } from "@/modules/availability/service";

interface SmartDateRangePickerProps {
  todayIso: string;
  checkIn: string;
  checkOut: string;
  occupancies: readonly ActiveOccupancyWindow[];
  strictAvailability?: boolean;
  loading?: boolean;
  onChangeDates: (nextCheckIn: string, nextCheckOut: string) => void;
}

const WEEKDAY_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

export function SmartDateRangePicker({
  todayIso,
  checkIn,
  checkOut,
  occupancies,
  strictAvailability = true,
  loading = false,
  onChangeDates,
}: SmartDateRangePickerProps) {
  const initialMonthKey =
    /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && checkIn >= todayIso
      ? checkIn.slice(0, 7)
      : todayIso.slice(0, 7);

  const [viewMonthKey, setViewMonthKey] = useState<string>(initialMonthKey);
  const [prevCheckIn, setPrevCheckIn] = useState<string>(checkIn);
  const [selectingPhase, setSelectingPhase] = useState<"checkIn" | "checkOut">(
    "checkIn"
  );

  if (checkIn !== prevCheckIn) {
    setPrevCheckIn(checkIn);
    if (/^\d{4}-\d{2}-\d{2}$/.test(checkIn) && checkIn >= todayIso) {
      setViewMonthKey(checkIn.slice(0, 7));
    }
    if (checkIn && (!checkOut || checkOut <= checkIn)) {
      setSelectingPhase("checkOut");
    }
  }

  const monthInfo = parseCalendarMonthParam(viewMonthKey, todayIso);
  const gridSlots = buildMondayFirstMonthGrid(
    monthInfo.year,
    monthInfo.month,
    todayIso
  );

  const hasConflict = hasRangeOccupancyConflict(checkIn, checkOut, occupancies);

  const handleDayClick = (dayIso: string) => {
    if (selectingPhase === "checkIn") {
      // Al elegir nueva entrada, limpiamos salida anterior si quedó inválida
      const nextOut = checkOut && checkOut > dayIso ? checkOut : "";
      onChangeDates(dayIso, nextOut);
      setSelectingPhase("checkOut");
      return;
    }

    if (!checkIn || dayIso <= checkIn) {
      onChangeDates(dayIso, "");
      setSelectingPhase("checkOut");
      return;
    }

    onChangeDates(checkIn, dayIso);
    setSelectingPhase("checkIn");
  };

  return (
    <div
      aria-label="Selector visual inteligente de fechas"
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:p-3.5"
    >
      {/* Cabecera de navegación y fase */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 sm:text-sm">
            {monthInfo.monthLabel}
          </p>
          <p className="text-[11px] text-slate-600">
            {selectingPhase === "checkIn"
              ? "1. Selecciona la fecha de entrada"
              : "2. Ahora selecciona la fecha de salida"}
            {loading ? " · Actualizando disponibilidad..." : ""}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {selectingPhase === "checkOut" ? (
            <button
              type="button"
              onClick={() => setSelectingPhase("checkIn")}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              Cambiar entrada
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Mes anterior en selector"
            onClick={() => setViewMonthKey(monthInfo.prevMonthKey)}
            className="min-h-[32px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            ← Ant.
          </button>
          <button
            type="button"
            aria-label="Mes siguiente en selector"
            onClick={() => setViewMonthKey(monthInfo.nextMonthKey)}
            className="min-h-[32px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Sig. →
          </button>
        </div>
      </div>

      {/* Grilla 7 columnas Lun-Dom */}
      <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {WEEKDAY_SHORT.map((wd) => (
            <div
              key={wd}
              className="py-1.5 text-center text-[10px] font-semibold uppercase text-slate-500"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {gridSlots.map((slot, idx) => {
            if (!slot.day) {
              return (
                <div
                  key={`picker-empty-${idx}`}
                  aria-hidden="true"
                  className="min-h-[36px] border-b border-r border-slate-100 bg-slate-50/40"
                />
              );
            }

            const day = slot.day;
            const disabled = isDayDisabledForPicker({
              dayIso: day.date,
              todayIso,
              occupancies,
              selectedCheckIn: checkIn,
              selectingPhase,
              strictAvailability,
            });
            const cellState = resolveDayCellState(day.date, occupancies);

            const isCheckIn = day.date === checkIn;
            const isCheckOut = day.date === checkOut;
            const isInRange = Boolean(
              checkIn && checkOut && day.date > checkIn && day.date < checkOut
            );

            let cellStyle =
              "bg-white text-slate-800 hover:bg-teal-50 hover:text-teal-900";

            if (isCheckIn || isCheckOut) {
              cellStyle = "bg-teal-700 text-white font-bold";
            } else if (isInRange) {
              cellStyle = "bg-teal-100 text-teal-900 font-semibold";
            } else if (cellState.night === "reservation") {
              cellStyle =
                "bg-emerald-50 text-emerald-900 border-emerald-200";
            } else if (cellState.night === "manual_block") {
              cellStyle = "bg-orange-50 text-orange-900 border-orange-200";
            }

            const hasPrevCheckoutAvailable =
              cellState.isCheckOut && cellState.night === "available";

            return (
              <button
                key={day.date}
                type="button"
                disabled={disabled}
                onClick={() => handleDayClick(day.date)}
                aria-pressed={isCheckIn || isCheckOut || isInRange}
                aria-label={`${cellState.ariaLabel}${isCheckIn ? " (Entrada seleccionada)" : ""}${isCheckOut ? " (Salida seleccionada)" : ""}`}
                title={`${cellState.ariaLabel}${hasPrevCheckoutAvailable ? " · Disponible para nueva entrada" : ""}`}
                className={`relative flex min-h-[36px] min-w-0 flex-col items-center justify-center border-b border-r border-slate-100 p-0.5 text-[11px] transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[40px] sm:text-xs ${cellStyle} ${
                  day.isToday && !isCheckIn && !isCheckOut
                    ? "ring-1 ring-inset ring-teal-600"
                    : ""
                }`}
              >
                <span>{day.dayNumber}</span>
                {hasPrevCheckoutAvailable && !isCheckIn && !isCheckOut ? (
                  <span
                    aria-hidden="true"
                    className="h-1 w-3 rounded-full border border-dashed border-emerald-600 bg-emerald-200"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Leyenda compacta */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600 sm:text-[11px]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-teal-700" />
          Selección
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded border border-emerald-300 bg-emerald-100" />
          Reservado
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded border border-orange-300 bg-orange-100" />
          Bloqueo manual
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-3 rounded-full border border-dashed border-emerald-600 bg-emerald-200" />
          Salida previa (libre para entrada)
        </span>
      </div>

      {/* Advertencia inmediata si el rango tiene ocupación */}
      {hasConflict ? (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900"
        >
          {strictAvailability
            ? "Las fechas seleccionadas se solapan con una reserva confirmada o bloqueo activo."
            : "Estas fechas ya tienen ocupaciones activas: puedes guardar como pendiente, pero no confirmar mientras exista el conflicto."}
        </p>
      ) : null}
    </div>
  );
}
