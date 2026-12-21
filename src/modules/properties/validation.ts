const WHATSAPP_E164_REGEX = /^[1-9][0-9]{7,14}$/;

export const DEFAULT_PROPERTY_TIMEZONE = "America/Bogota";

export interface PropertyInput {
  name: string;
  city: string;
  whatsappNumber: string;
  timezone?: string | null;
  description?: string | null;
  address?: string | null;
  allowSameDayBooking?: boolean;
}

export interface ValidatedPropertyInput {
  name: string;
  city: string;
  whatsappNumber: string;
  timezone: string;
  description: string | null;
  address: string | null;
  allowSameDayBooking: boolean;
}

export type PropertyValidationResult =
  | { valid: true; data: ValidatedPropertyInput }
  | { valid: false; error: string };

/**
 * Elimina espacios, guiones, paréntesis y `+`, validando formato E.164 sin `+` (`^[1-9][0-9]{7,14}$`).
 */
export function normalizeWhatsappNumber(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const normalized = raw.trim().replace(/[\s+\-()]/g, "");
  return WHATSAPP_E164_REGEX.test(normalized) ? normalized : null;
}

/**
 * Valida una zona horaria IANA usando `Intl.supportedValuesOf` con fallback seguro a `Intl.DateTimeFormat`.
 */
export function isValidTimezone(tz: string): boolean {
  if (typeof tz !== "string") {
    return false;
  }

  const trimmed = tz.trim();
  if (!trimmed || trimmed.length > 64) {
    return false;
  }

  try {
    if (
      typeof Intl !== "undefined" &&
      typeof Intl.supportedValuesOf === "function"
    ) {
      const supported = Intl.supportedValuesOf("timeZone");
      if (supported.includes(trimmed) || trimmed === "UTC") {
        return true;
      }
      // Fallback por si un alias IANA válido no está listado directamente
      new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
      return true;
    }

    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

/**
 * Valida y normaliza los campos de un alojamiento (DEC-011).
 */
export function validatePropertyInput(
  input: PropertyInput
): PropertyValidationResult {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 2 || name.length > 200) {
    return {
      valid: false,
      error: "El nombre del alojamiento debe tener entre 2 y 200 caracteres.",
    };
  }

  const city = typeof input.city === "string" ? input.city.trim() : "";
  if (city.length < 2 || city.length > 100) {
    return {
      valid: false,
      error: "La ciudad debe tener entre 2 y 100 caracteres.",
    };
  }

  const whatsappNumber = normalizeWhatsappNumber(input.whatsappNumber);
  if (!whatsappNumber) {
    return {
      valid: false,
      error:
        "Ingresa un número de WhatsApp válido en formato internacional (ej. 573001234567).",
    };
  }

  const rawTimezone =
    typeof input.timezone === "string" && input.timezone.trim().length > 0
      ? input.timezone.trim()
      : DEFAULT_PROPERTY_TIMEZONE;

  if (!isValidTimezone(rawTimezone)) {
    return {
      valid: false,
      error: "La zona horaria seleccionada no es válida.",
    };
  }

  const rawDescription =
    typeof input.description === "string" ? input.description.trim() : "";
  if (rawDescription.length > 5000) {
    return {
      valid: false,
      error: "La descripción no puede superar los 5000 caracteres.",
    };
  }

  const rawAddress =
    typeof input.address === "string" ? input.address.trim() : "";
  if (rawAddress.length > 500) {
    return {
      valid: false,
      error: "La dirección no puede superar los 500 caracteres.",
    };
  }

  return {
    valid: true,
    data: {
      name,
      city,
      whatsappNumber,
      timezone: rawTimezone,
      description: rawDescription.length > 0 ? rawDescription : null,
      address: rawAddress.length > 0 ? rawAddress : null,
      allowSameDayBooking: input.allowSameDayBooking ?? true,
    },
  };
}
