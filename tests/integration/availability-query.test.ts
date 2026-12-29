import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkUnitAvailability,
  listUnitActiveOccupancies,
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
  "Integración Bloque 1: consulta de disponibilidad sobre UNIT_OCCUPANCY y RLS",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let actorUserId = "";
    let orgAId = "";
    let orgBId = "";
    let propAId = "";
    let unitAId = "";

    beforeAll(async () => {
      const db = getDb();

      const [user] = await db
        .insert(users)
        .values({
          authProviderId: `qa-avail-${suffix}`,
          name: "QA Avail Owner",
          email: `qa-avail-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA Avail Org A", slug: `qa-avail-a-${suffix}` })
        .returning({ id: organizations.id });

      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA Avail Org B", slug: `qa-avail-b-${suffix}` })
        .returning({ id: organizations.id });

      if (!user || !orgA || !orgB) {
        throw new Error("Failed to seed availability integration test data.");
      }

      actorUserId = user.id;
      orgAId = orgA.id;
      orgBId = orgB.id;

      const propRes = await upsertOrganizationProperty(orgAId, actorUserId, {
        name: "Finca Disponibilidad",
        city: "Guatape",
        whatsappNumber: "573001112233",
        timezone: "America/Bogota",
        allowSameDayBooking: false,
      });

      if (!propRes.ok) {
        throw new Error("Failed to create property for availability tests.");
      }
      propAId = propRes.property.id;

      const unitRes = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Cabaña Lago",
        capacity: 4,
        status: "active",
        basePrice: 220000,
      });

      if (!unitRes.ok) {
        throw new Error("Failed to create unit for availability tests.");
      }
      unitAId = unitRes.unit.id;

      // Sembrar una ocupación activa [2030-01-10, 2030-01-12) y una liberada [2030-02-10, 2030-02-12)
      await withTenantContext(orgAId, async (tx) => {
        await tx.insert(unitOccupancy).values([
          {
            organizationId: orgAId,
            unitId: unitAId,
            occupancyType: "manual_block",
            status: "active",
            startDate: "2030-01-10",
            endDate: "2030-01-12",
            reason: "Uso privado",
            createdByUserId: actorUserId,
          },
          {
            organizationId: orgAId,
            unitId: unitAId,
            occupancyType: "manual_block",
            status: "released",
            startDate: "2030-02-10",
            endDate: "2030-02-12",
            reason: "Liberado",
            createdByUserId: actorUserId,
          },
        ]);
      });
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

    it("permite fechas consecutivas [2030-01-12, 2030-01-14) y rechaza solapamiento [2030-01-11, 2030-01-13)", async () => {
      const consecutive = await checkUnitAvailability(orgAId, {
        unitId: unitAId,
        checkIn: "2030-01-12",
        checkOut: "2030-01-14",
      });
      expect(consecutive.ok).toBe(true);
      if (consecutive.ok) {
        expect(consecutive.available).toBe(true);
        expect(consecutive.nights).toBe(2);
        expect(consecutive.conflictingRanges).toEqual([]);
      }

      const overlapping = await checkUnitAvailability(orgAId, {
        unitId: unitAId,
        checkIn: "2030-01-11",
        checkOut: "2030-01-13",
      });
      expect(overlapping.ok).toBe(true);
      if (overlapping.ok) {
        expect(overlapping.available).toBe(false);
        expect(overlapping.conflictingRanges).toEqual([
          { startDate: "2030-01-10", endDate: "2030-01-12" },
        ]);
      }
    });

    it("ignora ocupaciones liberadas (status = 'released') en disponibilidad y listado", async () => {
      const releasedRange = await checkUnitAvailability(orgAId, {
        unitId: unitAId,
        checkIn: "2030-02-10",
        checkOut: "2030-02-12",
      });
      expect(releasedRange.ok).toBe(true);
      if (releasedRange.ok) {
        expect(releasedRange.available).toBe(true);
      }

      const activeList = await listUnitActiveOccupancies(orgAId, {
        unitId: unitAId,
        rangeStart: "2030-01-01",
        rangeEnd: "2030-03-01",
      });
      expect(activeList.ok).toBe(true);
      if (activeList.ok) {
        expect(activeList.occupancies).toHaveLength(1);
        expect(activeList.occupancies[0]?.startDate).toBe("2030-01-10");
      }
    });

    it("impide consultar disponibilidad de una unidad perteneciente a otra organización", async () => {
      const crossTenant = await checkUnitAvailability(orgBId, {
        unitId: unitAId,
        checkIn: "2030-01-12",
        checkOut: "2030-01-14",
      });
      expect(crossTenant.ok).toBe(false);
    });
  }
);
