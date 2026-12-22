import { validateStayDateRange } from "@/shared/dates";
import { isValidUuid } from "@/shared/db";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_DIGITS_REGEX = /^[1-9][0-9]{6,14}$/;
export const MAX_RESERVATION_NOTES_LENGTH = 2000;

export interface CreatePendingReservationInput {
  unitId: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string | null;
  adults: number | string;
  children?: number | string | null;
  checkIn: string;
  checkOut: string;
  agreedPrice?: number | string | null;
  notes?: string | null;
  allowPastDates?: boolean;
  now?: Date;
}

export interface ValidatedPendingReservationInput {
  unitId: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string | null;
  adults: number;
  children: number;
  totalGuests: number;
  checkIn: string;
  checkOut: string;
  nights: number;
  agreedPrice: string | null;
  notes: string | null;
}

export type PendingReservationValidationResult =
  | { valid: true; data: ValidatedPendingReservationInput }
  | { valid: false; error: string };

/**
 * Normaliza y valida un número telefónico de huésped (7 a 15 dígitos sin '+').
 */
export function normalizeGuestPhone(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const cleaned = raw.trim().replace(/[\s().-]+/g, "").replace(/^\+/, "");
  if (!PHONE_DIGITS_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function parseStrictNonNegativeInt(
  raw: number | string | null | undefined,
  defaultValue?: number
): number | null {
  if (raw === null || raw === undefined || raw === "") {
    return defaultValue ?? null;
  }
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    return null;
  }
  return num;
}

function parseOptionalPrice(
  raw: number | string | null | undefined
): { valid: true; value: string | null } | { valid: false } {
  if (raw === null || raw === undefined || raw === "") {
    return { valid: true, value: null };
  }
  const trimmed = typeof raw === "string" ? raw.trim() : String(raw);
  if (trimmed.length === 0) {
    return { valid: true, value: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return { valid: false };
  }
  return { valid: true, value: num.toFixed(2) };
}

/**
 * Calcula `nights * basePrice` en el servidor usando aritmética entera en centavos
 * para evitar imprecisiones de punto flotante.
 */
export function calculateEstimatedPrice(
  nights: number,
  basePriceRaw: string | number | null
): string {
  if (!Number.isInteger(nights) || nights < 1 || basePriceRaw === null) {
    return "0.00";
  }

  const baseNumeric =
    typeof basePriceRaw === "number"
      ? basePriceRaw
      : Number(String(basePriceRaw).trim());

  if (!Number.isFinite(baseNumeric) || baseNumeric < 0) {
    return "0.00";
  }

  const unitCents = Math.round(baseNumeric * 100);
  const totalCents = unitCents * nights;
  return (totalCents / 100).toFixed(2);
}

/**
 * Valida la entrada de creación de una reserva manual pendiente (`status = 'pending'`).
 */
export function validatePendingReservationInput(
  input: CreatePendingReservationInput,
  timezone = "America/Bogota"
): PendingReservationValidationResult {
  const unitId = typeof input.unitId === "string" ? input.unitId.trim() : "";
  if (!isValidUuid(unitId)) {
    return { valid: false, error: "Identificador de unidad inválido." };
  }

  const guestName =
    typeof input.guestName === "string" ? input.guestName.trim() : "";
  if (guestName.length < 2 || guestName.length > 150) {
    return {
      valid: false,
      error: "El nombre del huésped debe tener entre 2 y 150 caracteres.",
    };
  }

  const guestPhone = normalizeGuestPhone(input.guestPhone);
  if (!guestPhone) {
    return {
      valid: false,
      error:
        "Ingresa un teléfono válido del huésped (entre 7 y 15 dígitos, sin ceros iniciales).",
    };
  }

  const rawEmail =
    typeof input.guestEmail === "string" ? input.guestEmail.trim().toLowerCase() : "";
  let guestEmail: string | null = null;
  if (rawEmail.length > 0) {
    if (rawEmail.length > 255 || !EMAIL_REGEX.test(rawEmail)) {
      return {
        valid: false,
        error: "El correo electrónico del huésped no es válido.",
      };
    }
    guestEmail = rawEmail;
  }

  const adults = parseStrictNonNegativeInt(input.adults);
  if (adults === null || adults < 1) {
    return {
      valid: false,
      error: "Debe haber al menos 1 adulto (número entero positivo).",
    };
  }

  const children = parseStrictNonNegativeInt(input.children, 0);
  if (children === null || children < 0) {
    return {
      valid: false,
      error: "La cantidad de niños debe ser un número entero mayor o igual a 0.",
    };
  }

  const dateValidation = validateStayDateRange({
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    timezone,
    allowSameDayBooking: true,
    allowPastDates: input.allowPastDates,
    now: input.now,
  });

  if (!dateValidation.valid) {
    return { valid: false, error: dateValidation.error };
  }

  const agreedResult = parseOptionalPrice(input.agreedPrice);
  if (!agreedResult.valid) {
    return {
      valid: false,
      error: "El precio acordado debe ser un valor numérico mayor o igual a 0.",
    };
  }

  const rawNotes = typeof input.notes === "string" ? input.notes.trim() : "";
  if (rawNotes.length > MAX_RESERVATION_NOTES_LENGTH) {
    return {
      valid: false,
      error: `Las notas no pueden superar ${MAX_RESERVATION_NOTES_LENGTH} caracteres.`,
    };
  }

  return {
    valid: true,
    data: {
      unitId,
      guestName,
      guestPhone,
      guestEmail,
      adults,
      children,
      totalGuests: adults + children,
      checkIn: dateValidation.checkIn,
      checkOut: dateValidation.checkOut,
      nights: dateValidation.nights,
      agreedPrice: agreedResult.value,
      notes: rawNotes.length > 0 ? rawNotes : null,
    },
  };
}
