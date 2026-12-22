const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export interface IsoDateParts {
  year: number;
  month: number;
  day: number;
}

export interface ValidateStayDateRangeInput {
  checkIn: string;
  checkOut: string;
  timezone?: string;
  allowSameDayBooking?: boolean;
  allowPastDates?: boolean;
  now?: Date;
}

export type ValidateStayDateRangeResult =
  | {
      valid: true;
      checkIn: string;
      checkOut: string;
      nights: number;
      today: string;
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Parsea y valida estrictamente una fecha calendario en formato `YYYY-MM-DD`,
 * rechazando fechas inexistentes (ej. 29 de febrero en año no bisiesto o 31 de abril).
 */
export function parseIsoDateParts(value: string): IsoDateParts | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!ISO_DATE_REGEX.test(trimmed)) {
    return null;
  }

  const [yearStr, monthStr, dayStr] = trimmed.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Indica si la cadena representa una fecha calendario válida en formato `YYYY-MM-DD`.
 */
export function isValidIsoDate(value: string): boolean {
  return parseIsoDateParts(value) !== null;
}

/**
 * Convierte una fecha `YYYY-MM-DD` válida a un entero de días desde época Unix
 * para aritmética exacta independiente de horario de verano (DST).
 */
export function toUtcDayNumber(isoDate: string): number {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return Math.floor(
    Date.UTC(parts.year, parts.month - 1, parts.day) / MS_PER_DAY
  );
}

/**
 * Calcula la cantidad de noches entre `checkIn` y `checkOut` bajo `[check_in, check_out)`.
 * Exige `checkOut > checkIn` (al menos 1 noche).
 */
export function calculateNights(checkIn: string, checkOut: string): number {
  const startDay = toUtcDayNumber(checkIn);
  const endDay = toUtcDayNumber(checkOut);
  const nights = endDay - startDay;

  if (nights < 1) {
    throw new Error("check_out must be strictly after check_in.");
  }

  return nights;
}

/**
 * Determina si dos intervalos semiabiertos `[aStart, aEnd)` y `[bStart, bEnd)` se solapan.
 * Dos reservas consecutivas (`[10, 12)` y `[12, 14)`) retornan `false`.
 */
export function doHalfOpenRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const a0 = toUtcDayNumber(aStart);
  const a1 = toUtcDayNumber(aEnd);
  const b0 = toUtcDayNumber(bStart);
  const b1 = toUtcDayNumber(bEnd);

  if (a1 <= a0 || b1 <= b0) {
    throw new Error("Invalid half-open range: end date must be after start date.");
  }

  return a0 < b1 && a1 > b0;
}

/**
 * Obtiene la fecha calendario actual (`YYYY-MM-DD`) en la zona horaria IANA indicada.
 */
export function getTodayInTimezone(
  timezone = "America/Bogota",
  now: Date = new Date()
): string {
  const tz = timezone.trim() || "America/Bogota";

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const formatted = formatter.format(now);
    if (isValidIsoDate(formatted)) {
      return formatted;
    }
  } catch {
    throw new Error(`Invalid IANA timezone: ${timezone}`);
  }

  throw new Error(`Could not resolve current date for timezone: ${timezone}`);
}

/**
 * Valida un rango de estancia `[checkIn, checkOut)` respecto a formato,
 * mínimo 1 noche, zona horaria del alojamiento, fechas pasadas y `allowSameDayBooking`.
 */
export function validateStayDateRange(
  input: ValidateStayDateRangeInput
): ValidateStayDateRangeResult {
  const checkIn = typeof input.checkIn === "string" ? input.checkIn.trim() : "";
  const checkOut =
    typeof input.checkOut === "string" ? input.checkOut.trim() : "";

  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
    return {
      valid: false,
      error: "Las fechas de entrada y salida deben tener formato válido YYYY-MM-DD.",
    };
  }

  const startDay = toUtcDayNumber(checkIn);
  const endDay = toUtcDayNumber(checkOut);

  if (endDay <= startDay) {
    return {
      valid: false,
      error: "La fecha de salida debe ser posterior a la fecha de entrada.",
    };
  }

  const timezone = input.timezone?.trim() || "America/Bogota";
  const today = getTodayInTimezone(timezone, input.now);

  if (!input.allowPastDates) {
    if (checkIn < today) {
      return {
        valid: false,
        error: "La fecha de entrada no puede ser anterior al día actual.",
      };
    }

    if (checkIn === today && input.allowSameDayBooking === false) {
      return {
        valid: false,
        error: "Este alojamiento no admite reservas para el mismo día.",
      };
    }
  }

  return {
    valid: true,
    checkIn,
    checkOut,
    nights: endDay - startDay,
    today,
  };
}
