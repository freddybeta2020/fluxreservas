import { and, asc, eq, gt, isNull, lt } from "drizzle-orm";
import {
  isValidIsoDate,
  toUtcDayNumber,
  validateStayDateRange,
} from "@/shared/dates";
import {
  assertValidUuid,
  properties,
  unitOccupancy,
  units,
  withTenantContext,
} from "@/shared/db";

export interface OccupiedDateRange {
  startDate: string;
  endDate: string;
}

export interface ActiveOccupancyWindow {
  id: string;
  unitId: string;
  occupancyType: "reservation" | "manual_block";
  startDate: string;
  endDate: string;
}

export interface CheckUnitAvailabilityInput {
  unitId: string;
  checkIn: string;
  checkOut: string;
  allowPastDates?: boolean;
  now?: Date;
}

export type CheckUnitAvailabilityResult =
  | {
      ok: true;
      available: boolean;
      nights: number;
      unitStatus: string;
      timezone: string;
      allowSameDayBooking: boolean;
      conflictingRanges: OccupiedDateRange[];
    }
  | {
      ok: false;
      error: string;
    };

export interface ListUnitOccupanciesInput {
  unitId: string;
  rangeStart: string;
  rangeEnd: string;
}

export type ListUnitOccupanciesResult =
  | {
      ok: true;
      occupancies: ActiveOccupancyWindow[];
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Consulta la disponibilidad de una unidad para el intervalo semiabierto `[checkIn, checkOut)`
 * usando exclusivamente `unit_occupancy` con `status = 'active'` dentro de `withTenantContext`.
 * No expone datos personales ni motivos internos de ocupación.
 */
export async function checkUnitAvailability(
  organizationId: string,
  input: CheckUnitAvailabilityInput
): Promise<CheckUnitAvailabilityResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validUnitId = assertValidUuid(input.unitId, "unitId");

  return withTenantContext(validOrgId, async (tx) => {
    const [unitRow] = await tx
      .select({
        unitId: units.id,
        unitStatus: units.status,
        timezone: properties.timezone,
        allowSameDayBooking: properties.allowSameDayBooking,
      })
      .from(units)
      .innerJoin(
        properties,
        and(
          eq(properties.id, units.propertyId),
          eq(properties.organizationId, units.organizationId)
        )
      )
      .where(
        and(
          eq(units.id, validUnitId),
          eq(units.organizationId, validOrgId),
          isNull(units.deletedAt),
          isNull(properties.deletedAt)
        )
      )
      .limit(1);

    if (!unitRow) {
      return {
        ok: false,
        error: "La unidad no existe o no pertenece a tu organización.",
      };
    }

    const dateValidation = validateStayDateRange({
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      timezone: unitRow.timezone,
      allowSameDayBooking: unitRow.allowSameDayBooking,
      allowPastDates: input.allowPastDates,
      now: input.now,
    });

    if (!dateValidation.valid) {
      return {
        ok: false,
        error: dateValidation.error,
      };
    }

    const conflicts = await tx
      .select({
        startDate: unitOccupancy.startDate,
        endDate: unitOccupancy.endDate,
      })
      .from(unitOccupancy)
      .where(
        and(
          eq(unitOccupancy.organizationId, validOrgId),
          eq(unitOccupancy.unitId, validUnitId),
          eq(unitOccupancy.status, "active"),
          lt(unitOccupancy.startDate, dateValidation.checkOut),
          gt(unitOccupancy.endDate, dateValidation.checkIn)
        )
      )
      .orderBy(asc(unitOccupancy.startDate));

    return {
      ok: true,
      available: unitRow.unitStatus === "active" && conflicts.length === 0,
      nights: dateValidation.nights,
      unitStatus: unitRow.unitStatus,
      timezone: unitRow.timezone,
      allowSameDayBooking: unitRow.allowSameDayBooking,
      conflictingRanges: conflicts,
    };
  });
}

/**
 * Lista las ocupaciones activas (`status = 'active'`) de una unidad que intersectan `[rangeStart, rangeEnd)`
 * dentro de `withTenantContext`. No expone `reservationId`, `reason` ni PII.
 */
export async function listUnitActiveOccupancies(
  organizationId: string,
  input: ListUnitOccupanciesInput
): Promise<ListUnitOccupanciesResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validUnitId = assertValidUuid(input.unitId, "unitId");

  const rangeStart = input.rangeStart.trim();
  const rangeEnd = input.rangeEnd.trim();

  if (
    !isValidIsoDate(rangeStart) ||
    !isValidIsoDate(rangeEnd) ||
    toUtcDayNumber(rangeEnd) <= toUtcDayNumber(rangeStart)
  ) {
    return {
      ok: false,
      error: "El rango de fechas a consultar no es válido.",
    };
  }

  return withTenantContext(validOrgId, async (tx) => {
    const [unitRow] = await tx
      .select({ id: units.id })
      .from(units)
      .where(
        and(
          eq(units.id, validUnitId),
          eq(units.organizationId, validOrgId),
          isNull(units.deletedAt)
        )
      )
      .limit(1);

    if (!unitRow) {
      return {
        ok: false,
        error: "La unidad no existe o no pertenece a tu organización.",
      };
    }

    const rows = await tx
      .select({
        id: unitOccupancy.id,
        unitId: unitOccupancy.unitId,
        occupancyType: unitOccupancy.occupancyType,
        startDate: unitOccupancy.startDate,
        endDate: unitOccupancy.endDate,
      })
      .from(unitOccupancy)
      .where(
        and(
          eq(unitOccupancy.organizationId, validOrgId),
          eq(unitOccupancy.unitId, validUnitId),
          eq(unitOccupancy.status, "active"),
          lt(unitOccupancy.startDate, rangeEnd),
          gt(unitOccupancy.endDate, rangeStart)
        )
      )
      .orderBy(asc(unitOccupancy.startDate));

    return {
      ok: true,
      occupancies: rows.map((row) => ({
        ...row,
        occupancyType:
          row.occupancyType === "manual_block" ? "manual_block" : "reservation",
      })),
    };
  });
}
