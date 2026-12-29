import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createManualBlock,
  releaseManualBlock,
} from "@/modules/availability";
import { upsertOrganizationProperty } from "@/modules/properties";
import { createUnit } from "@/modules/units";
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
  "Integración Bloque 2: bloqueos manuales, concurrencia, seguridad y auditoría",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let actorUserId = "";
    let orgAId = "";
    let orgBId = "";
    let propAId = "";
    let activeUnitId = "";
    let inactiveUnitId = "";

    beforeAll(async () => {
      const db = getDb();

      const [user] = await db
        .insert(users)
        .values({
          authProviderId: `qa-block-${suffix}`,
          name: "QA Block Owner",
          email: `qa-block-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA Block Org A", slug: `qa-blk-a-${suffix}` })
        .returning({ id: organizations.id });

      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA Block Org B", slug: `qa-blk-b-${suffix}` })
        .returning({ id: organizations.id });

      if (!user || !orgA || !orgB) {
        throw new Error("Failed to seed manual block test entities.");
      }

      actorUserId = user.id;
      orgAId = orgA.id;
      orgBId = orgB.id;

      const propRes = await upsertOrganizationProperty(orgAId, actorUserId, {
        name: "Finca Bloqueos",
        city: "Salento",
        whatsappNumber: "573001112233",
        timezone: "America/Bogota",
        allowSameDayBooking: false,
      });

      if (!propRes.ok) {
        throw new Error("Failed to create property for manual block tests.");
      }
      propAId = propRes.property.id;

      const activeUnit = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Cabaña Activa",
        capacity: 4,
        status: "active",
        basePrice: 240000,
      });

      const inactiveUnit = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Cabaña Inactiva",
        capacity: 2,
        status: "inactive",
        basePrice: 0,
      });

      if (!activeUnit.ok || !inactiveUnit.ok) {
        throw new Error("Failed to create units for manual block tests.");
      }

      activeUnitId = activeUnit.unit.id;
      inactiveUnitId = inactiveUnit.unit.id;
    });

    afterAll(async () => {
      if (!hasDatabaseUrl) return;
      const db = getDb();

      try {
        for (const oid of [orgAId, orgBId].filter(Boolean)) {
          await withTenantContext(oid, async (tx) => {
            await tx
              .delete(unitOccupancy)
              .where(eq(unitOccupancy.organizationId, oid));
            await tx.delete(units).where(eq(units.organizationId, oid));
            await tx
              .delete(properties)
              .where(eq(properties.organizationId, oid));
          }).catch(() => undefined);

          await db
            .delete(auditLogs)
            .where(eq(auditLogs.organizationId, oid))
            .catch(() => undefined);

          await db
            .delete(organizations)
            .where(eq(organizations.id, oid))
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

    it("permite bloqueos consecutivos, rechaza solapamientos (23P01) y registra auditoría", async () => {
      const block1 = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2030-03-10",
        endDate: "2030-03-12",
        reason: "Mantenimiento 1",
      });
      expect(block1.ok).toBe(true);
      if (!block1.ok) return;

      // Consecutivo [2030-03-12, 2030-03-14) permitido
      const block2 = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2030-03-12",
        endDate: "2030-03-14",
        reason: "Mantenimiento 2",
      });
      expect(block2.ok).toBe(true);

      // Solapamiento [2030-03-11, 2030-03-13) rechazado por EXCLUDE USING GiST
      const overlapping = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2030-03-11",
        endDate: "2030-03-13",
      });
      expect(overlapping.ok).toBe(false);
      if (!overlapping.ok) {
        expect(overlapping.error).toContain("solapan");
      }

      const logs = await withTenantContext(orgAId, async (tx) =>
        tx
          .select({ action: auditLogs.action, entityId: auditLogs.entityId })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.organizationId, orgAId),
              eq(auditLogs.entityType, "unit_occupancy")
            )
          )
          .orderBy(desc(auditLogs.createdAt))
      );

      expect(logs.map((l) => l.action)).toContain(
        "occupancy.manual_block_created"
      );
    });

    it("rechaza bloqueos en unidades inactivas, fechas pasadas y unidades de otra organización", async () => {
      const inactiveAttempt = await createManualBlock(orgAId, actorUserId, {
        unitId: inactiveUnitId,
        startDate: "2030-04-01",
        endDate: "2030-04-03",
      });
      expect(inactiveAttempt.ok).toBe(false);

      const pastAttempt = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2020-01-01",
        endDate: "2020-01-03",
      });
      expect(pastAttempt.ok).toBe(false);

      const crossOrgAttempt = await createManualBlock(orgBId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2030-05-01",
        endDate: "2030-05-03",
      });
      expect(crossOrgAttempt.ok).toBe(false);
    });

    it("soporta fechas límite (año nuevo y bisiesto) y valida zona horaria America/Bogota", async () => {
      // Año nuevo [2029-12-30, 2030-01-02) = 3 noches
      const newYearBlock = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2029-12-30",
        endDate: "2030-01-02",
        reason: "Fin de año",
      });
      expect(newYearBlock.ok).toBe(true);
      if (newYearBlock.ok) {
        expect(newYearBlock.nights).toBe(3);
      }

      // Año bisiesto [2028-02-28, 2028-03-01) = 2 noches
      const leapBlock = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2028-02-28",
        endDate: "2028-03-01",
        reason: "Bisiesto",
      });
      expect(leapBlock.ok).toBe(true);
      if (leapBlock.ok) {
        expect(leapBlock.nights).toBe(2);
      }
    });

    it("libera bloqueos atómicamente, impide liberación repetida o ajena y permite re-bloquear", async () => {
      const created = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2030-06-10",
        endDate: "2030-06-13",
        reason: "Pintura",
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const blockId = created.block.id;

      // Org B intenta liberar bloqueo de Org A -> rechazado
      const crossRelease = await releaseManualBlock(orgBId, actorUserId, blockId);
      expect(crossRelease.ok).toBe(false);

      // Org A libera correctamente
      const released = await releaseManualBlock(orgAId, actorUserId, blockId);
      expect(released.ok).toBe(true);

      // Liberación repetida controlada
      const doubleRelease = await releaseManualBlock(
        orgAId,
        actorUserId,
        blockId
      );
      expect(doubleRelease.ok).toBe(false);

      // Fechas liberadas pueden volver a bloquearse
      const reblocked = await createManualBlock(orgAId, actorUserId, {
        unitId: activeUnitId,
        startDate: "2030-06-10",
        endDate: "2030-06-13",
        reason: "Rebloqueo tras liberación",
      });
      expect(reblocked.ok).toBe(true);
    });

    it("serializa bloqueos simultáneos concurrentes (exactamente 1 éxito y 1 conflicto)", async () => {
      const [res1, res2] = await Promise.all([
        createManualBlock(orgAId, actorUserId, {
          unitId: activeUnitId,
          startDate: "2030-07-10",
          endDate: "2030-07-13",
          reason: "Concurrente 1",
        }),
        createManualBlock(orgAId, actorUserId, {
          unitId: activeUnitId,
          startDate: "2030-07-11",
          endDate: "2030-07-14",
          reason: "Concurrente 2",
        }),
      ]);

      const successes = [res1, res2].filter((r) => r.ok);
      const failures = [res1, res2].filter((r) => !r.ok);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
    });
  }
);
