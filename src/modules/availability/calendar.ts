import { isValidIsoDate, parseIsoDateParts } from "@/shared/dates";
import type { ActiveOccupancyWindow } from "./service";

const MONTH_PARAM_REGEX = /^(\d{4})-(\d{2})$/;

const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const WEEKDAY_MONDAY_FIRST_ES = [
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
  "Dom",
] as const;

export type CalendarEventRole = "checkin" | "stay" | "checkout";

export interface CalendarDayOccupancySegment {
  occupancyId: string;
  occupancyType: "reservation" | "manual_block";
  role: CalendarEventRole;
  startDate: string;
  endDate: string;
  label: string;
}

export interface CalendarGridSlot {
  day: CalendarDayInfo | null;
}

export type DayHalfStatus = "available" | "reservation" | "manual_block";

export interface CalendarMonthInfo {
  year: number;
  month: number;
  monthKey: string;
  monthLabel: string;
  rangeStart: string;
  rangeEnd: string;
  prevMonthKey: string;
  nextMonthKey: string;
  daysInMonth: number;
}

export interface CalendarDayInfo {
  date: string;
  dayNumber: number;
  weekdayShort: string;
  isWeekend: boolean;
  isToday: boolean;
}

export interface CalendarDayCellState {
  date: string;
  morning: DayHalfStatus;
  night: DayHalfStatus;
  isCheckIn: boolean;
  isCheckOut: boolean;
  isTurnover: boolean;
  ariaLabel: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function formatMonthKey(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

function shiftYearMonth(
  year: number,
  month: number,
  deltaMonths: number
): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
  };
}

/**
 * Parsea un parámetro `YYYY-MM` o usa el mes de `fallbackToday` si no es válido.
 * Calcula `[rangeStart, rangeEnd)` para consultar `listUnitActiveOccupancies`.
 */
export function parseCalendarMonthParam(
  monthParam: string | null | undefined,
  fallbackToday: string
): CalendarMonthInfo {
  let year: number;
  let month: number;

  const trimmed = typeof monthParam === "string" ? monthParam.trim() : "";
  const match = MONTH_PARAM_REGEX.exec(trimmed);

  if (match) {
    const parsedYear = Number(match[1]);
    const parsedMonth = Number(match[2]);
    if (
      Number.isInteger(parsedYear) &&
      parsedYear >= 2000 &&
      parsedYear <= 2100 &&
      Number.isInteger(parsedMonth) &&
      parsedMonth >= 1 &&
      parsedMonth <= 12
    ) {
      year = parsedYear;
      month = parsedMonth;
    } else {
      const parts = parseIsoDateParts(fallbackToday);
      year = parts?.year ?? 2026;
      month = parts?.month ?? 1;
    }
  } else {
    const parts = parseIsoDateParts(fallbackToday);
    year = parts?.year ?? 2026;
    month = parts?.month ?? 1;
  }

  const next = shiftYearMonth(year, month, 1);
  const prev = shiftYearMonth(year, month, -1);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return {
    year,
    month,
    monthKey: formatMonthKey(year, month),
    monthLabel: `${MONTH_NAMES_ES[month - 1]} ${year}`,
    rangeStart: `${year}-${pad2(month)}-01`,
    rangeEnd: `${next.year}-${pad2(next.month)}-01`,
    prevMonthKey: formatMonthKey(prev.year, prev.month),
    nextMonthKey: formatMonthKey(next.year, next.month),
    daysInMonth,
  };
}

/**
 * Construye la lista ordenada de días del mes calendario.
 */
export function buildMonthDays(
  year: number,
  month: number,
  todayIso: string
): CalendarDayInfo[] {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days: CalendarDayInfo[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${year}-${pad2(month)}-${pad2(day)}`;
    const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const mondayFirstIndex = (utcDay + 6) % 7;
    days.push({
      date,
      dayNumber: day,
      weekdayShort: WEEKDAY_MONDAY_FIRST_ES[mondayFirstIndex] ?? "",
      isWeekend: utcDay === 0 || utcDay === 6,
      isToday: isValidIsoDate(todayIso) && date === todayIso,
    });
  }

  return days;
}

/**
 * Construye una grilla mensual tradicional de 7 columnas (Lunes a Domingo),
 * rellenando con celdas vacías al inicio y final para completar semanas.
 */
export function buildMondayFirstMonthGrid(
  year: number,
  month: number,
  todayIso: string
): CalendarGridSlot[] {
  const days = buildMonthDays(year, month, todayIso);
  const firstUtcDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingEmptyCount = (firstUtcDay + 6) % 7;

  const slots: CalendarGridSlot[] = [];
  for (let i = 0; i < leadingEmptyCount; i += 1) {
    slots.push({ day: null });
  }
  for (const day of days) {
    slots.push({ day });
  }
  while (slots.length % 7 !== 0) {
    slots.push({ day: null });
  }

  return slots;
}

/**
 * Resuelve los segmentos visuales que tocan un día específico bajo `[startDate, endDate)`.
 * Ordena salidas (`checkout`) primero y entradas/estadías (`checkin`/`stay`) después,
 * permitiendo visualizar entrada y salida el mismo día sin ambigüedad.
 */
export function resolveDayOccupancySegments(
  dayIso: string,
  occupancies: readonly ActiveOccupancyWindow[]
): CalendarDayOccupancySegment[] {
  const segments: CalendarDayOccupancySegment[] = [];

  for (const occ of occupancies) {
    if (occ.endDate === dayIso) {
      segments.push({
        occupancyId: occ.id,
        occupancyType: occ.occupancyType,
        role: "checkout",
        startDate: occ.startDate,
        endDate: occ.endDate,
        label:
          occ.occupancyType === "reservation"
            ? "Salida · Reserva"
            : "Fin bloqueo",
      });
    } else if (occ.startDate === dayIso) {
      segments.push({
        occupancyId: occ.id,
        occupancyType: occ.occupancyType,
        role: "checkin",
        startDate: occ.startDate,
        endDate: occ.endDate,
        label:
          occ.occupancyType === "reservation"
            ? "Entrada · Reserva"
            : "Inicio bloqueo",
      });
    } else if (occ.startDate < dayIso && occ.endDate > dayIso) {
      segments.push({
        occupancyId: occ.id,
        occupancyType: occ.occupancyType,
        role: "stay",
        startDate: occ.startDate,
        endDate: occ.endDate,
        label:
          occ.occupancyType === "reservation"
            ? "Reserva confirmada"
            : "Bloqueo manual",
      });
    }
  }

  const order: Record<CalendarEventRole, number> = {
    checkout: 0,
    stay: 1,
    checkin: 2,
  };

  return segments.sort((a, b) => order[a.role] - order[b.role]);
}

function halfLabel(status: DayHalfStatus): string {
  if (status === "reservation") return "reservado";
  if (status === "manual_block") return "bloqueado";
  return "disponible";
}

/**
 * Resuelve el estado visual de un día bajo intervalos semiabiertos `[startDate, endDate)`.
 * - La mitad izquierda (`morning`) representa la noche previa / salida en `endDate`.
 * - La mitad derecha (`night`) representa la noche que inicia en `startDate`.
 * Esto permite visualizar reservas consecutivas (`[10, 12)` y `[12, 14)`) sin solapamiento ambiguo.
 */
export function resolveDayCellState(
  dayIso: string,
  occupancies: readonly ActiveOccupancyWindow[]
): CalendarDayCellState {
  let morningOccupancy: ActiveOccupancyWindow | undefined;
  let nightOccupancy: ActiveOccupancyWindow | undefined;

  for (const occ of occupancies) {
    if (occ.startDate < dayIso && occ.endDate >= dayIso) {
      morningOccupancy = occ;
    }
    if (occ.startDate <= dayIso && occ.endDate > dayIso) {
      nightOccupancy = occ;
    }
  }

  const morning: DayHalfStatus = morningOccupancy
    ? morningOccupancy.occupancyType
    : "available";
  const night: DayHalfStatus = nightOccupancy
    ? nightOccupancy.occupancyType
    : "available";

  const isCheckIn = Boolean(nightOccupancy && nightOccupancy.startDate === dayIso);
  const isCheckOut = Boolean(morningOccupancy && morningOccupancy.endDate === dayIso);
  const isTurnover = Boolean(
    morningOccupancy &&
      nightOccupancy &&
      morningOccupancy.id !== nightOccupancy.id
  );

  let ariaLabel: string;
  if (morning === "available" && night === "available") {
    ariaLabel = `${dayIso}: Disponible`;
  } else if (isTurnover) {
    ariaLabel = `${dayIso}: Salida (${halfLabel(morning)}) y nueva entrada (${halfLabel(night)})`;
  } else if (isCheckIn && morning === "available") {
    ariaLabel = `${dayIso}: Entrada (${halfLabel(night)})`;
  } else if (isCheckOut && night === "available") {
    ariaLabel = `${dayIso}: Salida (${halfLabel(morning)}); disponible para nueva entrada`;
  } else {
    ariaLabel = `${dayIso}: Noche ${halfLabel(night)}`;
  }

  return {
    date: dayIso,
    morning,
    night,
    isCheckIn,
    isCheckOut,
    isTurnover,
    ariaLabel,
  };
}

/**
 * Cuenta cuántas noches dentro de `[rangeStart, rangeEnd)` están ocupadas
 * por reservas confirmadas o bloqueos manuales para una unidad.
 */
export function countOccupiedNightsInMonth(
  days: readonly CalendarDayInfo[],
  occupancies: readonly ActiveOccupancyWindow[]
): { reservedNights: number; blockedNights: number } {
  let reservedNights = 0;
  let blockedNights = 0;

  for (const day of days) {
    const state = resolveDayCellState(day.date, occupancies);
    if (state.night === "reservation") {
      reservedNights += 1;
    } else if (state.night === "manual_block") {
      blockedNights += 1;
    }
  }

  return { reservedNights, blockedNights };
}

/**
 * Indica si un día `dayIso` tiene la noche ocupada (no puede elegirse como `checkIn` en modo estricto).
 * Un día que solo es `endDate` de otra reserva retorna `false` (permite entrada el mismo día de salida).
 */
export function isDateOccupiedForCheckIn(
  dayIso: string,
  occupancies: readonly ActiveOccupancyWindow[]
): boolean {
  return occupancies.some(
    (occ) => occ.startDate <= dayIso && occ.endDate > dayIso
  );
}

/**
 * Retorna la fecha más cercana `occ.startDate > checkInIso` que limita la fecha máxima de `checkOut`
 * para evitar cruzar ocupaciones existentes.
 */
export function getFirstOccupiedDateAfterCheckIn(
  checkInIso: string,
  occupancies: readonly ActiveOccupancyWindow[]
): string | null {
  let earliest: string | null = null;
  for (const occ of occupancies) {
    if (occ.startDate > checkInIso) {
      if (earliest === null || occ.startDate < earliest) {
        earliest = occ.startDate;
      }
    }
  }
  return earliest;
}

/**
 * Indica si el intervalo semiabierto `[checkIn, checkOut)` se solapa con alguna ocupación activa.
 */
export function hasRangeOccupancyConflict(
  checkIn: string,
  checkOut: string,
  occupancies: readonly ActiveOccupancyWindow[]
): boolean {
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut) || checkOut <= checkIn) {
    return false;
  }
  return occupancies.some(
    (occ) => occ.startDate < checkOut && occ.endDate > checkIn
  );
}

/**
 * Determina si un día debe deshabilitarse en `SmartDateRangePicker` según fase de selección y modo estricto.
 */
export function isDayDisabledForPicker(params: {
  dayIso: string;
  todayIso: string;
  occupancies: readonly ActiveOccupancyWindow[];
  selectedCheckIn: string;
  selectingPhase: "checkIn" | "checkOut";
  strictAvailability: boolean;
}): boolean {
  if (params.dayIso < params.todayIso) {
    return true;
  }

  if (params.selectingPhase === "checkIn") {
    if (params.strictAvailability) {
      return isDateOccupiedForCheckIn(params.dayIso, params.occupancies);
    }
    return false;
  }

  // Fase checkOut
  if (!params.selectedCheckIn || params.dayIso <= params.selectedCheckIn) {
    return true;
  }

  if (params.strictAvailability) {
    const maxCheckOut = getFirstOccupiedDateAfterCheckIn(
      params.selectedCheckIn,
      params.occupancies
    );
    if (maxCheckOut !== null && params.dayIso > maxCheckOut) {
      return true;
    }
  }

  return false;
}
