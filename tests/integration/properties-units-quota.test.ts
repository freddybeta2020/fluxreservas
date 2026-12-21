import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { upsertOrganizationProperty } from "@/modules/properties";
import { archiveUnit, createUnit } from "@/modules/units";
import { getDb, getSqlClient } from "@/shared/db/client";
import { withTenantContext } from "@/shared/db/context";
import {
  auditLogs,
  organizations,
  properties,
  unitOccupancy,
  units,
  users,
} from "@/shared/db/schema";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDatabaseUrl)(
  "Integración: alojamiento único, cuota max_units, archiveUnit y audit_logs",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let orgId = "";
    let actorUserId = "";
    let propertyId = "";
    let unit1Id = "";
    let unit2Id = "";

    beforeAll(async () => {
      const db = getDb();

      const [user] = await db
        .insert(users)
        .values({
          authProviderId: `qa-auth-${suffix}`,
          name: "QA Owner",
          email: `qa-owner-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [org] = await db
        .insert(organizations)
        .values({
          name: "QA Alojamiento Org",
          slug: `qa-prop-${suffix}`,
        })
        .returning({ id: organizations.id });

      if (!user || !org) {
        throw new Error("Failed to seed QA user or organization.");
      }

      actorUserId = user.id;
      orgId = org.id;
    });

    afterAll(async () => {
      if (!hasDatabaseUrl) return;
      const db = getDb();

      try {
        if (orgId) {
          await withTenantContext(orgId, async (tx) => {
            await tx
              .delete(unitOccupancy)
              .where(eq(unitOccupancy.organizationId, orgId));
            await tx.delete(units).where(eq(units.organizationId, orgId));
            await tx
              .delete(properties)
              .where(eq(properties.organizationId, orgId));
          });

          // audit_logs tiene política RLS rls_audit_logs_no_delete; solo se limpia si el rol tiene BYPASSRLS
          await db
            .delete(auditLogs)
            .where(eq(auditLogs.organizationId, orgId))
            .catch(() => undefined);

          await db
            .delete(organizations)
            .where(eq(organizations.id, orgId))
            .catch(() => undefined);
        }

        if (actorUserId) {
          await db
            .delete(users)
            .where(eq(users.id, actorUserId))
            .catch(() => undefined);
        }
      } finally {
        await getSqlClient().end({ timeout: 5 });
      }
    });

    it("upsertOrganizationProperty crea y actualiza el alojamiento único y registra audit_logs", async () => {
      const createdResult = await upsertOrganizationProperty(orgId, actorUserId, {
        name: "Finca El Mirador",
        city: "Guatape",
        whatsappNumber: "+57 300 123 4567",
        timezone: "America/Bogota",
        description: "Vista al embalse",
        address: "Vereda El Roble",
        allowSameDayBooking: true,
      });

      expect(createdResult.ok).toBe(true);
      if (!createdResult.ok) return;

      expect(createdResult.created).toBe(true);
      expect(createdResult.property.name).toBe("Finca El Mirador");
      expect(createdResult.property.whatsappNumber).toBe("573001234567");
      propertyId = createdResult.property.id;

      const updatedResult = await upsertOrganizationProperty(orgId, actorUserId, {
        name: "Finca El Mirador Renovada",
        city: "Guatape",
        whatsappNumber: "573009876543",
        timezone: "America/Bogota",
        description: "Vista panorámica",
        address: "Vereda El Roble Km 2",
        allowSameDayBooking: false,
      });

      expect(updatedResult.ok).toBe(true);
      if (!updatedResult.ok) return;

      expect(updatedResult.created).toBe(false);
      expect(updatedResult.property.id).toBe(propertyId);
      expect(updatedResult.property.name).toBe("Finca El Mirador Renovada");
      expect(updatedResult.property.allowSameDayBooking).toBe(false);

      const logs = await withTenantContext(orgId, async (tx) =>
        tx
          .select({
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            entityId: auditLogs.entityId,
            actorUserId: auditLogs.actorUserId,
          })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.organizationId, orgId),
              eq(auditLogs.entityType, "property"),
              eq(auditLogs.entityId, propertyId)
            )
          )
          .orderBy(desc(auditLogs.createdAt))
      );

      expect(logs.map((l) => l.action)).toContain("property.created");
      expect(logs.map((l) => l.action)).toContain("property.updated");
      expect(logs.every((l) => l.actorUserId === actorUserId)).toBe(true);
    });

    it("createUnit permite hasta max_units = 2 y rechaza la 3.ª unidad", async () => {
      const first = await createUnit(orgId, actorUserId, propertyId, 2, {
        name: "Cabaña Roble",
        capacity: 4,
        status: "active",
        basePrice: 250000,
      });
      expect(first.ok).toBe(true);
      if (!first.ok) return;
      unit1Id = first.unit.id;

      const second = await createUnit(orgId, actorUserId, propertyId, 2, {
        name: "Cabaña Pino",
        capacity: 2,
        status: "active",
        basePrice: 180000,
      });
      expect(second.ok).toBe(true);
      if (!second.ok) return;
      unit2Id = second.unit.id;

      const third = await createUnit(orgId, actorUserId, propertyId, 2, {
        name: "Cabaña Cedro",
        capacity: 2,
        status: "active",
        basePrice: 190000,
      });
      expect(third.ok).toBe(false);
      if (!third.ok) {
        expect(third.error).toContain("2");
      }
    });

    it("archiveUnit rechaza archivar con ocupación activa futura y permite archivar sin ocupaciones activas", async () => {
      const futureStart = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const futureEnd = new Date(Date.now() + 12 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      await withTenantContext(orgId, async (tx) => {
        await tx.insert(unitOccupancy).values({
          organizationId: orgId,
          unitId: unit1Id,
          occupancyType: "manual_block",
          status: "active",
          startDate: futureStart,
          endDate: futureEnd,
          reason: "Mantenimiento programado",
          createdByUserId: actorUserId,
        });
      });

      const blockedArchive = await archiveUnit(orgId, actorUserId, unit1Id);
      expect(blockedArchive.ok).toBe(false);
      if (!blockedArchive.ok) {
        expect(blockedArchive.error).toContain("futuros");
      }

      const allowedArchive = await archiveUnit(orgId, actorUserId, unit2Id);
      expect(allowedArchive.ok).toBe(true);

      const archivedRows = await withTenantContext(orgId, async (tx) =>
        tx
          .select({ deletedAt: units.deletedAt, status: units.status })
          .from(units)
          .where(and(eq(units.id, unit2Id), eq(units.organizationId, orgId)))
      );

      expect(archivedRows[0]?.deletedAt).not.toBeNull();
      expect(archivedRows[0]?.status).toBe("inactive");
    });
  }
);
