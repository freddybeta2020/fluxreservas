import { validateStayDateRange } from "@/shared/dates";
import { isValidUuid } from "@/shared/db";

export const MAX_MANUAL_BLOCK_REASON_LENGTH = 500;

export interface ManualBlockInput {
  unitId: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  allowPastDates?: boolean;
  now?: Date;
}

export type ManualBlockValidationResult =
  | {
      valid: true;
      data: {
        unitId: string;
        startDate: string;
        endDate: string;
        reason: string | null;
        nights: number;
      };
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Valida la entrada de un bloqueo manual administrativo sobre [startDate, endDate).
 */
export function validateManualBlockInput(
  input: ManualBlockInput,
  timezone = "America/Bogota"
): ManualBlockValidationResult {
  const unitId = typeof input.unitId === "string" ? input.unitId.trim() : "";
  if (!isValidUuid(unitId)) {
    return {
      valid: false,
      error: "Identificador de unidad inválido.",
    };
  }

  const dateResult = validateStayDateRange({
    checkIn: input.startDate,
    checkOut: input.endDate,
    timezone,
    allowSameDayBooking: true,
    allowPastDates: input.allowPastDates,
    now: input.now,
  });

  if (!dateResult.valid) {
    return {
      valid: false,
      error: dateResult.error,
    };
  }

  const rawReason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (rawReason.length > MAX_MANUAL_BLOCK_REASON_LENGTH) {
    return {
      valid: false,
      error: `El motivo del bloqueo no puede superar ${MAX_MANUAL_BLOCK_REASON_LENGTH} caracteres.`,
    };
  }

  return {
    valid: true,
    data: {
      unitId,
      startDate: dateResult.checkIn,
      endDate: dateResult.checkOut,
      reason: rawReason.length > 0 ? rawReason : null,
      nights: dateResult.nights,
    },
  };
}

/**
 * Detecta si un error proviene de una violación de restricción EXCLUDE en PostgreSQL (23P01).
 */
export function isPostgresExclusionViolation(error: unknown): boolean {
  let current: unknown = error;
  let depth = 0;

  while (current && typeof current === "object" && depth < 5) {
    const record = current as { code?: unknown; cause?: unknown };
    if (record.code === "23P01") {
      return true;
    }
    current = record.cause;
    depth += 1;
  }

  return false;
}
