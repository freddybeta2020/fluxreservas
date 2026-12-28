export type ReservationFieldName =
  | "unitId"
  | "guestName"
  | "guestPhone"
  | "guestEmail"
  | "checkIn"
  | "checkOut"
  | "adults"
  | "children"
  | "agreedPrice";

export interface ReservationDraftValidationInput {
  unitId: string;
  unitCapacity?: number;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  checkIn: string;
  checkOut: string;
  originalCheckIn?: string;
  originalCheckOut?: string;
  todayIso: string;
  adults: number | string;
  children: number | string;
  agreedPrice: string;
}

export interface GuestCapacityEvaluation {
  adults: number | null;
  children: number | null;
  adultsValid: boolean;
  childrenValid: boolean;
  totalGuests: number;
  exceedsCapacity: boolean;
  capacityError: string | null;
}

/**
 * Parsea un campo entero no negativo sin reemplazar cadenas vacías por valores por defecto.
 */
export function parseNonNegativeIntegerInput(value: number | string): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Normaliza la entrada de conteo de huéspedes permitiendo vacío temporal y bloqueando negativos.
 */
export function sanitizeGuestCountInput(raw: string): string {
  if (raw === "") {
    return "";
  }
  if (/^\d+$/.test(raw)) {
    return raw;
  }
  return raw.replace(/\D+/g, "");
}

/**
 * Evalúa inmediatamente adultos, niños y capacidad máxima de la unidad seleccionada.
 */
export function evaluateGuestCapacity(
  adultsInput: number | string,
  childrenInput: number | string,
  unitCapacity?: number
): GuestCapacityEvaluation {
  const adults = parseNonNegativeIntegerInput(adultsInput);
  const children = parseNonNegativeIntegerInput(childrenInput);
  const adultsValid = adults !== null && adults >= 1;
  const childrenValid = children !== null && children >= 0;
  const totalGuests = (adults ?? 0) + (children ?? 0);
  const exceedsCapacity =
    unitCapacity !== undefined &&
    adults !== null &&
    children !== null &&
    totalGuests > unitCapacity;

  return {
    adults,
    children,
    adultsValid,
    childrenValid,
    totalGuests,
    exceedsCapacity,
    capacityError:
      exceedsCapacity && unitCapacity !== undefined
        ? `Esta unidad admite máximo ${unitCapacity} huéspedes.`
        : null,
  };
}

export interface ReservationDraftValidationResult {
  valid: boolean;
  error: string | null;
  invalidFields: ReservationFieldName[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_DIGITS_REGEX = /^[1-9][0-9]{6,14}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Valida en el cliente los datos del formulario `+ Nueva reserva` antes del envío.
 * El servidor (`createPendingReservationAction`) vuelve a validar todas las reglas.
 */
export function validateReservationFormDraft(
  input: ReservationDraftValidationInput
): ReservationDraftValidationResult {
  const invalidFields: ReservationFieldName[] = [];
  const errors: string[] = [];

  if (!input.unitId.trim()) {
    invalidFields.push("unitId");
    errors.push("Selecciona una unidad.");
  }

  if (input.guestName.trim().length < 2) {
    invalidFields.push("guestName");
    errors.push("El nombre del huésped debe tener al menos 2 caracteres.");
  }

  const cleanedPhone = input.guestPhone
    .trim()
    .replace(/[\s().-]+/g, "")
    .replace(/^\+/, "");
  if (!PHONE_DIGITS_REGEX.test(cleanedPhone)) {
    invalidFields.push("guestPhone");
    errors.push(
      "Ingresa un teléfono válido del huésped (entre 7 y 15 dígitos, sin ceros iniciales)."
    );
  }

  const trimmedEmail = input.guestEmail.trim().toLowerCase();
  if (trimmedEmail.length > 0 && !EMAIL_REGEX.test(trimmedEmail)) {
    invalidFields.push("guestEmail");
    errors.push("El correo electrónico del huésped no es válido.");
  }

  const checkIn = input.checkIn.trim();
  const checkOut = input.checkOut.trim();
  if (!ISO_DATE_REGEX.test(checkIn) || !ISO_DATE_REGEX.test(checkOut)) {
    if (!ISO_DATE_REGEX.test(checkIn)) invalidFields.push("checkIn");
    if (!ISO_DATE_REGEX.test(checkOut)) invalidFields.push("checkOut");
    errors.push("Debes seleccionar las fechas de entrada y salida.");
  } else {
    const datesUnchanged =
      input.originalCheckIn !== undefined &&
      input.originalCheckOut !== undefined &&
      checkIn === input.originalCheckIn &&
      checkOut === input.originalCheckOut;

    if (!datesUnchanged && checkIn < input.todayIso) {
      invalidFields.push("checkIn");
      errors.push("La fecha de entrada no puede ser anterior al día actual.");
    }
    if (checkOut <= checkIn) {
      if (!invalidFields.includes("checkIn")) invalidFields.push("checkIn");
      invalidFields.push("checkOut");
      errors.push("La fecha de salida debe ser posterior a la fecha de entrada.");
    }
  }

  const guestEval = evaluateGuestCapacity(
    input.adults,
    input.children,
    input.unitCapacity
  );

  if (!guestEval.adultsValid) {
    invalidFields.push("adults");
    errors.push("Debe haber al menos 1 adulto.");
  }
  if (!guestEval.childrenValid) {
    invalidFields.push("children");
    errors.push("La cantidad de niños no puede ser negativa.");
  }
  if (guestEval.exceedsCapacity && guestEval.capacityError) {
    if (!invalidFields.includes("adults")) invalidFields.push("adults");
    if (!invalidFields.includes("children")) invalidFields.push("children");
    errors.push(guestEval.capacityError);
  }

  const trimmedPrice = input.agreedPrice.trim();
  if (trimmedPrice.length > 0) {
    const numPrice = Number(trimmedPrice);
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      invalidFields.push("agreedPrice");
      errors.push("El precio acordado debe ser un valor mayor o igual a 0.");
    }
  }

  return {
    valid: errors.length === 0,
    error: errors[0] ?? null,
    invalidFields,
  };
}

/**
 * Valida las fechas de reprogramación antes de enviar al servidor.
 */
export function validateRescheduleDatesDraft(
  checkIn: string,
  checkOut: string,
  todayIso: string
): { valid: boolean; error: string | null } {
  const cIn = checkIn.trim();
  const cOut = checkOut.trim();
  if (!ISO_DATE_REGEX.test(cIn) || !ISO_DATE_REGEX.test(cOut)) {
    return {
      valid: false,
      error: "Debes seleccionar las nuevas fechas de entrada y salida.",
    };
  }
  if (cIn < todayIso) {
    return {
      valid: false,
      error: "La fecha de entrada no puede ser anterior al día actual.",
    };
  }
  if (cOut <= cIn) {
    return {
      valid: false,
      error: "La fecha de salida debe ser posterior a la fecha de entrada.",
    };
  }
  return { valid: true, error: null };
}
