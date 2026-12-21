import { and, eq, isNull } from "drizzle-orm";
import { recordAuditEvent } from "@/modules/audit";
import { assertValidUuid, properties, withTenantContext } from "@/shared/db";
import { validatePropertyInput, type PropertyInput } from "./validation";

export interface PropertyRecord {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  address: string | null;
  city: string;
  whatsappNumber: string;
  timezone: string;
  allowSameDayBooking: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type UpsertPropertyResult =
  | { ok: true; property: PropertyRecord; created: boolean }
  | { ok: false; error: string };

const propertySelection = {
  id: properties.id,
  organizationId: properties.organizationId,
  name: properties.name,
  description: properties.description,
  address: properties.address,
  city: properties.city,
  whatsappNumber: properties.whatsappNumber,
  timezone: properties.timezone,
  allowSameDayBooking: properties.allowSameDayBooking,
  createdAt: properties.createdAt,
  updatedAt: properties.updatedAt,
};

/**
 * Obtiene el alojamiento activo (`deletedAt IS NULL`) de la organización.
 */
export async function getOrganizationProperty(
  organizationId: string
): Promise<PropertyRecord | null> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");

  return withTenantContext(validOrgId, async (tx) => {
    const [property] = await tx
      .select(propertySelection)
      .from(properties)
      .where(
        and(eq(properties.organizationId, validOrgId), isNull(properties.deletedAt))
      )
      .limit(1);

    return property ?? null;
  });
}

/**
 * Crea o actualiza el alojamiento único de la organización (DEC-011)
 * dentro de `withTenantContext` y registra el evento en `audit_logs`.
 */
export async function upsertOrganizationProperty(
  organizationId: string,
  actorUserId: string,
  input: PropertyInput
): Promise<UpsertPropertyResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validActorId = assertValidUuid(actorUserId, "actorUserId");

  const validation = validatePropertyInput(input);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const data = validation.data;

  return withTenantContext(validOrgId, async (tx) => {
    const [existing] = await tx
      .select({ id: properties.id })
      .from(properties)
      .where(
        and(eq(properties.organizationId, validOrgId), isNull(properties.deletedAt))
      )
      .limit(1);

    if (existing) {
      const [updated] = await tx
        .update(properties)
        .set({
          name: data.name,
          city: data.city,
          whatsappNumber: data.whatsappNumber,
          timezone: data.timezone,
          description: data.description,
          address: data.address,
          allowSameDayBooking: data.allowSameDayBooking,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(properties.id, existing.id),
            eq(properties.organizationId, validOrgId),
            isNull(properties.deletedAt)
          )
        )
        .returning(propertySelection);

      if (!updated) {
        throw new Error("Failed to update property record.");
      }

      await recordAuditEvent(tx, {
        organizationId: validOrgId,
        actorUserId: validActorId,
        action: "property.updated",
        entityType: "property",
        entityId: updated.id,
        metadata: {
          name: updated.name,
          city: updated.city,
          timezone: updated.timezone,
          allowSameDayBooking: updated.allowSameDayBooking,
        },
      });

      return { ok: true, property: updated, created: false };
    }

    const [created] = await tx
      .insert(properties)
      .values({
        organizationId: validOrgId,
        name: data.name,
        city: data.city,
        whatsappNumber: data.whatsappNumber,
        timezone: data.timezone,
        description: data.description,
        address: data.address,
        allowSameDayBooking: data.allowSameDayBooking,
      })
      .returning(propertySelection);

    if (!created) {
      throw new Error("Failed to create property record.");
    }

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "property.created",
      entityType: "property",
      entityId: created.id,
      metadata: {
        name: created.name,
        city: created.city,
        timezone: created.timezone,
        allowSameDayBooking: created.allowSameDayBooking,
      },
    });

    return { ok: true, property: created, created: true };
  });
}
