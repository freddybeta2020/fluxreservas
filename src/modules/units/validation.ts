export const UNIT_STATUSES = ["active", "inactive", "maintenance"] as const;

export type UnitStatus = (typeof UNIT_STATUSES)[number];

export interface UnitInput {
  name: string;
  description?: string | null;
  capacity: number | string;
  status?: string;
  basePrice?: number | string | null;
}

export interface ValidatedUnitInput {
  name: string;
  description: string | null;
  capacity: number;
  status: UnitStatus;
  basePrice: string | null;
}

export type UnitValidationResult =
  | { valid: true; data: ValidatedUnitInput }
  | { valid: false; error: string };

/**
 * Valida y normaliza los campos de una unidad reservable.
 */
export function validateUnitInput(input: UnitInput): UnitValidationResult {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 2 || name.length > 150) {
    return {
      valid: false,
      error: "El nombre de la unidad debe tener entre 2 y 150 caracteres.",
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

  const parsedCapacity =
    typeof input.capacity === "number"
      ? input.capacity
      : typeof input.capacity === "string" && input.capacity.trim().length > 0
        ? Number(input.capacity.trim())
        : NaN;

  if (
    !Number.isInteger(parsedCapacity) ||
    parsedCapacity < 1 ||
    parsedCapacity > 50
  ) {
    return {
      valid: false,
      error: "La capacidad debe ser un número entero entre 1 y 50 huéspedes.",
    };
  }

  const rawStatus =
    typeof input.status === "string" && input.status.trim().length > 0
      ? input.status.trim()
      : "active";

  if (!(UNIT_STATUSES as readonly string[]).includes(rawStatus)) {
    return {
      valid: false,
      error: "El estado de la unidad no es válido.",
    };
  }

  const status = rawStatus as UnitStatus;

  const hasPrice =
    input.basePrice !== undefined &&
    input.basePrice !== null &&
    String(input.basePrice).trim().length > 0;

  let normalizedPrice: string | null = null;

  if (hasPrice) {
    const parsedPrice =
      typeof input.basePrice === "number"
        ? input.basePrice
        : Number(String(input.basePrice).trim());

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return {
        valid: false,
        error: "La tarifa base debe ser un número válido mayor o igual a 0.",
      };
    }

    if (status === "active" && parsedPrice <= 0) {
      return {
        valid: false,
        error:
          "Las unidades activas deben tener una tarifa base mayor a 0 COP.",
      };
    }

    normalizedPrice = parsedPrice.toFixed(2);
  } else if (status === "active") {
    return {
      valid: false,
      error: "Las unidades activas deben tener una tarifa base mayor a 0 COP.",
    };
  }

  return {
    valid: true,
    data: {
      name,
      description: rawDescription.length > 0 ? rawDescription : null,
      capacity: parsedCapacity,
      status,
      basePrice: normalizedPrice,
    },
  };
}
