import { and, asc, count, eq, gt, isNull, sql } from "drizzle-orm";
import { recordAuditEvent } from "@/modules/audit";
import {
  assertValidUuid,
  properties,
  unitOccupancy,
  units,
  withTenantContext,
} from "@/shared/db";
import {
  validateUnitInput,
  type UnitInput,
  type UnitStatus,
} from "./validation";

export interface UnitRecord {
  id: string;
  organizationId: string;
  propertyId: string;
  name: string;
  description: string | null;
  capacity: number;
  basePrice: string | null;
  currency: string;
  status: UnitStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type UnitMutationResult =
  | { ok: true; unit: UnitRecord }
  | { ok: false; error: string };

export type ArchiveUnitResult =
  | { ok: true }
  | { ok: false; error: string };

const unitSelection = {
  id: units.id,
  organizationId: units.organizationId,
  propertyId: units.propertyId,
  name: units.name,
  description: units.description,
  capacity: units.capacity,
  basePrice: units.basePrice,
  currency: units.currency,
  status: units.status,
  createdAt: units.createdAt,
  updatedAt: units.updatedAt,
};

function normalizeUnitRecord(
  row: Omit<UnitRecord, "status"> & { status: string }
): UnitRecord {
  const status: UnitStatus =
    row.status === "inactive" || row.status === "maintenance"
      ? row.status
      : "active";

  return {
    ...row,
    status,
  };
}

/**
 * Lista las unidades activas (`deletedAt IS NULL`) de un alojamiento.
 */
export async function listPropertyUnits(
  organizationId: string,
  propertyId: string
): Promise<UnitRecord[]> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validPropertyId = assertValidUuid(propertyId, "propertyId");

  return withTenantContext(validOrgId, async (tx) => {
    const rows = await tx
      .select(unitSelection)
      .from(units)
      .where(
        and(
          eq(units.organizationId, validOrgId),
          eq(units.propertyId, validPropertyId),
          isNull(units.deletedAt)
        )
      )
      .orderBy(asc(units.createdAt), asc(units.name));

    return rows.map(normalizeUnitRecord);
  });
}

/**
 * Crea una unidad verificando el límite del plan con bloqueo pesimista `FOR UPDATE`
 * sobre la organización para serializar concurrencia y registrando `unit.created` en `audit_logs`.
 */
export async function createUnit(
  organizationId: string,
  actorUserId: string,
  propertyId: string,
  maxUnits: number,
  input: UnitInput
): Promise<UnitMutationResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validActorId = assertValidUuid(actorUserId, "actorUserId");
  const validPropertyId = assertValidUuid(propertyId, "propertyId");

  if (!Number.isInteger(maxUnits) || maxUnits < 1) {
    return {
      ok: false,
      error: "El límite de unidades del plan no es válido.",
    };
  }

  const validation = validateUnitInput(input);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const data = validation.data;

  return withTenantContext(validOrgId, async (tx) => {
    await tx.execute(
      sql`SELECT id FROM organizations WHERE id = ${validOrgId}::uuid FOR UPDATE`
    );

    const [propertyRow] = await tx
      .select({ id: properties.id })
      .from(properties)
      .where(
        and(
          eq(properties.id, validPropertyId),
          eq(properties.organizationId, validOrgId),
          isNull(properties.deletedAt)
        )
      )
      .limit(1);

    if (!propertyRow) {
      return {
        ok: false,
        error: "El alojamiento no existe o no pertenece a tu organización.",
      };
    }

    const [countResult] = await tx
      .select({ activeCount: count() })
      .from(units)
      .where(
        and(eq(units.organizationId, validOrgId), isNull(units.deletedAt))
      );

    const activeCount = Number(countResult?.activeCount ?? 0);
    if (activeCount >= maxUnits) {
      return {
        ok: false,
        error: `Tu plan actual permite hasta ${maxUnits} unidades.`,
      };
    }

    const [created] = await tx
      .insert(units)
      .values({
        organizationId: validOrgId,
        propertyId: validPropertyId,
        name: data.name,
        description: data.description,
        capacity: data.capacity,
        basePrice: data.basePrice,
        currency: "COP",
        status: data.status,
      })
      .returning(unitSelection);

    if (!created) {
      throw new Error("Failed to insert unit record.");
    }

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "unit.created",
      entityType: "unit",
      entityId: created.id,
      metadata: {
        propertyId: validPropertyId,
        name: created.name,
        capacity: created.capacity,
        status: created.status,
        basePrice: created.basePrice,
      },
    });

    return { ok: true, unit: normalizeUnitRecord(created) };
  });
}

/**
 * Actualiza una unidad existente dentro de `withTenantContext` y registra `unit.updated` en `audit_logs`.
 */
export async function updateUnit(
  organizationId: string,
  actorUserId: string,
  unitId: string,
  input: UnitInput
): Promise<UnitMutationResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validActorId = assertValidUuid(actorUserId, "actorUserId");
  const validUnitId = assertValidUuid(unitId, "unitId");

  const validation = validateUnitInput(input);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const data = validation.data;

  return withTenantContext(validOrgId, async (tx) => {
    const [updated] = await tx
      .update(units)
      .set({
        name: data.name,
        description: data.description,
        capacity: data.capacity,
        basePrice: data.basePrice,
        status: data.status,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(units.id, validUnitId),
          eq(units.organizationId, validOrgId),
          isNull(units.deletedAt)
        )
      )
      .returning(unitSelection);

    if (!updated) {
      return {
        ok: false,
        error: "La unidad no existe o ya fue archivada.",
      };
    }

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "unit.updated",
      entityType: "unit",
      entityId: updated.id,
      metadata: {
        name: updated.name,
        capacity: updated.capacity,
        status: updated.status,
        basePrice: updated.basePrice,
      },
    });

    return { ok: true, unit: normalizeUnitRecord(updated) };
  });
}

/**
 * Archiva (soft-delete) una unidad si no tiene ocupaciones activas futuras en `unit_occupancy`,
 * y registra `unit.archived` en `audit_logs`.
 */
export async function archiveUnit(
  organizationId: string,
  actorUserId: string,
  unitId: string
): Promise<ArchiveUnitResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validActorId = assertValidUuid(actorUserId, "actorUserId");
  const validUnitId = assertValidUuid(unitId, "unitId");

  return withTenantContext(validOrgId, async (tx) => {
    const unitLockResult = await tx.execute(sql`
      SELECT id, name
      FROM units
      WHERE id = ${validUnitId}::uuid
        AND organization_id = ${validOrgId}::uuid
        AND deleted_at IS NULL
      FOR UPDATE
    `);

    const existingRows = unitLockResult as unknown as Array<{
      id: string;
      name: string;
    }>;
    const existing = existingRows[0];

    if (!existing) {
      return {
        ok: false,
        error: "La unidad no existe o ya fue archivada.",
      };
    }

    const [activeOccupancy] = await tx
      .select({ id: unitOccupancy.id })
      .from(unitOccupancy)
      .where(
        and(
          eq(unitOccupancy.organizationId, validOrgId),
          eq(unitOccupancy.unitId, validUnitId),
          eq(unitOccupancy.status, "active"),
          gt(unitOccupancy.endDate, sql`CURRENT_DATE`)
        )
      )
      .limit(1);

    if (activeOccupancy) {
      return {
        ok: false,
        error:
          "No se puede archivar la unidad porque tiene reservas o bloqueos activos futuros.",
      };
    }

    const now = new Date();
    await tx
      .update(units)
      .set({
        deletedAt: now,
        status: "inactive",
        updatedAt: now,
      })
      .where(
        and(
          eq(units.id, validUnitId),
          eq(units.organizationId, validOrgId),
          isNull(units.deletedAt)
        )
      );

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "unit.archived",
      entityType: "unit",
      entityId: validUnitId,
      metadata: {
        name: existing.name,
      },
    });

    return { ok: true };
  });
}
