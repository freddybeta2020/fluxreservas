import { and, asc, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import { recordAuditEvent } from "@/modules/audit";
import {
  isValidIsoDate,
  toUtcDayNumber,
  validateStayDateRange,
} from "@/shared/dates";
import {
  assertValidUuid,
  isValidUuid,
  properties,
  unitOccupancy,
  units,
  withTenantContext,
} from "@/shared/db";
import {
  isPostgresExclusionViolation,
  validateManualBlockInput,
  type ManualBlockInput,
} from "./validation";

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

export interface ManualBlockRecord {
  id: string;
  organizationId: string;
  unitId: string;
  occupancyType: "manual_block";
  status: "active" | "released";
  startDate: string;
  endDate: string;
  reason: string | null;
  createdAt: Date;
  releasedAt: Date | null;
}

export type CreateManualBlockResult =
  | {
      ok: true;
      block: ManualBlockRecord;
      nights: number;
    }
  | {
      ok: false;
      error: string;
    };

export type ReleaseManualBlockResult =
  | {
      ok: true;
      occupancyId: string;
    }
  | {
      ok: false;
      error: string;
    };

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
  excludeReservationId?: string;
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

    const excludeResId =
      input.excludeReservationId && isValidUuid(input.excludeReservationId)
        ? input.excludeReservationId.trim()
        : undefined;

    const conditions = [
      eq(unitOccupancy.organizationId, validOrgId),
      eq(unitOccupancy.unitId, validUnitId),
      eq(unitOccupancy.status, "active"),
      lt(unitOccupancy.startDate, rangeEnd),
      gt(unitOccupancy.endDate, rangeStart),
    ];

    if (excludeResId) {
      const exclusion = or(
        isNull(unitOccupancy.reservationId),
        ne(unitOccupancy.reservationId, excludeResId)
      );
      if (exclusion) {
        conditions.push(exclusion);
      }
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
      .where(and(...conditions))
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

/**
 * Crea un bloqueo manual administrativo en `unit_occupancy` sobre `[startDate, endDate)`
 * con bloqueo de fila `FOR UPDATE` sobre `units`, prevención atómica `EXCLUDE USING GiST` (23P01)
 * y registro de auditoría en `audit_logs`.
 */
export async function createManualBlock(
  organizationId: string,
  actorUserId: string,
  input: ManualBlockInput
): Promise<CreateManualBlockResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }
  if (typeof input.unitId !== "string" || !isValidUuid(input.unitId)) {
    return { ok: false, error: "Identificador de unidad inválido." };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validUnitId = input.unitId.trim();

  try {
    return await withTenantContext(validOrgId, async (tx) => {
      const unitLockResult = await tx.execute(sql`
        SELECT u.id, u.status, p.timezone
        FROM units u
        INNER JOIN properties p
          ON p.id = u.property_id
         AND p.organization_id = u.organization_id
        WHERE u.id = ${validUnitId}::uuid
          AND u.organization_id = ${validOrgId}::uuid
          AND u.deleted_at IS NULL
          AND p.deleted_at IS NULL
        FOR UPDATE OF u
      `);

      const unitRows = unitLockResult as unknown as Array<{
        id: string;
        status: string;
        timezone: string;
      }>;
      const unitRow = unitRows[0];

      if (!unitRow) {
        return {
          ok: false,
          error: "La unidad no existe o no pertenece a tu organización.",
        };
      }

      if (unitRow.status !== "active") {
        return {
          ok: false,
          error: "Solo se pueden crear bloqueos en unidades activas.",
        };
      }

      const validation = validateManualBlockInput(input, unitRow.timezone);
      if (!validation.valid) {
        return {
          ok: false,
          error: validation.error,
        };
      }

      const data = validation.data;

      const [inserted] = await tx
        .insert(unitOccupancy)
        .values({
          organizationId: validOrgId,
          unitId: data.unitId,
          reservationId: null,
          occupancyType: "manual_block",
          status: "active",
          startDate: data.startDate,
          endDate: data.endDate,
          reason: data.reason,
          createdByUserId: validActorId,
        })
        .returning({
          id: unitOccupancy.id,
          organizationId: unitOccupancy.organizationId,
          unitId: unitOccupancy.unitId,
          startDate: unitOccupancy.startDate,
          endDate: unitOccupancy.endDate,
          reason: unitOccupancy.reason,
          createdAt: unitOccupancy.createdAt,
          releasedAt: unitOccupancy.releasedAt,
        });

      if (!inserted) {
        throw new Error("Failed to insert manual block.");
      }

      await recordAuditEvent(tx, {
        organizationId: validOrgId,
        actorUserId: validActorId,
        action: "occupancy.manual_block_created",
        entityType: "unit_occupancy",
        entityId: inserted.id,
        metadata: {
          unitId: data.unitId,
          startDate: data.startDate,
          endDate: data.endDate,
          nights: data.nights,
        },
      });

      return {
        ok: true,
        nights: data.nights,
        block: {
          ...inserted,
          occupancyType: "manual_block",
          status: "active",
        },
      };
    });
  } catch (error) {
    if (isPostgresExclusionViolation(error)) {
      return {
        ok: false,
        error:
          "Las fechas seleccionadas se solapan con una reserva confirmada o un bloqueo existente.",
      };
    }
    throw error;
  }
}

/**
 * Libera atómicamente un bloqueo manual activo (`status = 'released'`) dentro de `withTenantContext`
 * y registra `occupancy.manual_block_released` en `audit_logs`.
 */
export async function releaseManualBlock(
  organizationId: string,
  actorUserId: string,
  occupancyId: string
): Promise<ReleaseManualBlockResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }
  if (!isValidUuid(occupancyId)) {
    return { ok: false, error: "Identificador de bloqueo inválido." };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validOccupancyId = occupancyId.trim();

  return withTenantContext(validOrgId, async (tx) => {
    const lockResult = await tx.execute(sql`
      SELECT id, unit_id, occupancy_type, status, start_date, end_date
      FROM unit_occupancy
      WHERE id = ${validOccupancyId}::uuid
        AND organization_id = ${validOrgId}::uuid
      FOR UPDATE
    `);

    const rows = lockResult as unknown as Array<{
      id: string;
      unit_id: string;
      occupancy_type: string;
      status: string;
      start_date: string;
      end_date: string;
    }>;
    const row = rows[0];

    if (!row) {
      return {
        ok: false,
        error: "El bloqueo no existe o no pertenece a tu organización.",
      };
    }

    if (row.occupancy_type !== "manual_block") {
      return {
        ok: false,
        error:
          "No se puede liberar una ocupación de reserva desde esta operación.",
      };
    }

    if (row.status !== "active") {
      return {
        ok: false,
        error: "Este bloqueo ya fue liberado anteriormente.",
      };
    }

    const now = new Date();
    await tx
      .update(unitOccupancy)
      .set({
        status: "released",
        releasedAt: now,
      })
      .where(
        and(
          eq(unitOccupancy.id, validOccupancyId),
          eq(unitOccupancy.organizationId, validOrgId),
          eq(unitOccupancy.status, "active")
        )
      );

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "occupancy.manual_block_released",
      entityType: "unit_occupancy",
      entityId: validOccupancyId,
      metadata: {
        unitId: row.unit_id,
        startDate: row.start_date,
        endDate: row.end_date,
      },
    });

    return {
      ok: true,
      occupancyId: validOccupancyId,
    };
  });
}

export interface ActiveManualBlockListItem {
  id: string;
  unitId: string;
  unitName: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  createdAt: Date;
}

/**
 * Lista los bloqueos manuales activos de la organización dentro de `withTenantContext`.
 */
export async function listOrganizationActiveManualBlocks(
  organizationId: string,
  unitId?: string
): Promise<ActiveManualBlockListItem[]> {
  if (!isValidUuid(organizationId)) {
    return [];
  }

  const validOrgId = organizationId.trim();
  const unitFilter =
    unitId && isValidUuid(unitId) ? unitId.trim() : undefined;

  return withTenantContext(validOrgId, async (tx) => {
    const conditions = [
      eq(unitOccupancy.organizationId, validOrgId),
      eq(unitOccupancy.occupancyType, "manual_block"),
      eq(unitOccupancy.status, "active"),
    ];

    if (unitFilter) {
      conditions.push(eq(unitOccupancy.unitId, unitFilter));
    }

    return tx
      .select({
        id: unitOccupancy.id,
        unitId: unitOccupancy.unitId,
        unitName: units.name,
        startDate: unitOccupancy.startDate,
        endDate: unitOccupancy.endDate,
        reason: unitOccupancy.reason,
        createdAt: unitOccupancy.createdAt,
      })
      .from(unitOccupancy)
      .innerJoin(
        units,
        and(
          eq(units.id, unitOccupancy.unitId),
          eq(units.organizationId, unitOccupancy.organizationId)
        )
      )
      .where(and(...conditions))
      .orderBy(asc(unitOccupancy.startDate));
  });
}
