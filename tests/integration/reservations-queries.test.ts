import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createManualBlock,
  listOrganizationActiveManualBlocks,
  releaseManualBlock,
} from "@/modules/availability";
import { upsertOrganizationProperty } from "@/modules/properties";
import {
  confirmReservation,
  createPendingReservation,
  listOrganizationReservations,
} from "@/modules/reservations";
import { createUnit } from "@/modules/units";
import { getDb, getSqlClient } from "@/shared/db/client";
import { withTenantContext } from "@/shared/db/context";
import {
  auditLogs,
  organizations,
  properties,
  reservations,
  unitOccupancy,
  units,
  users,
} from "@/shared/db/schema";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDatabaseUrl)(
  "Integración Bloque 5B: listado de reservas, bloqueos activos y aislamiento multi-tenant",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let actorUserId = "";
    let orgAId = "";
    let orgBId = "";
    let unitAId = "";

    beforeAll(async () => {
      const db = getDb();

      const [user] = await db
        .insert(users)
        .values({
          authProviderId: `qa-b5b-${suffix}`,
          name: "QA B5B Owner",
          email: `qa-b5b-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA B5B Org A", slug: `qa-b5b-a-${suffix}` })
        .returning({ id: organizations.id });

      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA B5B Org B", slug: `qa-b5b-b-${suffix}` })
        .returning({ id: organizations.id });

      if (!user || !orgA || !orgB) {
        throw new Error("Failed to seed Bloque 5B query tests.");
      }

      actorUserId = user.id;
      orgAId = orgA.id;
      orgBId = orgB.id;

      const propRes = await upsertOrganizationProperty(orgAId, actorUserId, {
        name: "Finca Consultas",
        city: "Salento",
        whatsappNumber: "573001112244",
        timezone: "America/Bogota",
        allowSameDayBooking: true,
      });
      if (!propRes.ok) {
        throw new Error("Failed to create property for Bloque 5B tests.");
      }

      const unitRes = await createUnit(
        orgAId,
        actorUserId,
        propRes.property.id,
        2,
        {
          name: "Cabaña Café",
          capacity: 4,
          status: "active",
          basePrice: 200000,
        }
      );
      if (!unitRes.ok) {
        throw new Error("Failed to create unit for Bloque 5B tests.");
      }
      unitAId = unitRes.unit.id;
    });

    afterAll(async () => {
      const db = getDb();
      try {
        for (const oid of [orgAId, orgBId].filter(Boolean)) {
          await withTenantContext(oid, async (tx) => {
            await tx
              .delete(unitOccupancy)
              .where(eq(unitOccupancy.organizationId, oid));
            await tx
              .delete(reservations)
              .where(eq(reservations.organizationId, oid));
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
        await getSqlClient().end();
      }
    });

    it("lista reservas con filtros por estado/fecha y mantiene aislamiento entre organizaciones", async () => {
      const pendingRes = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitAId,
        guestName: "Laura Pendiente",
        guestPhone: "3102223344",
        adults: 2,
        checkIn: "2032-01-10",
        checkOut: "2032-01-12",
      });
      const confirmedRes = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitAId,
        guestName: "Pedro Confirmado",
        guestPhone: "3105556677",
        adults: 2,
        checkIn: "2032-01-12",
        checkOut: "2032-01-14",
      });
      expect(pendingRes.ok && confirmedRes.ok).toBe(true);
      if (!pendingRes.ok || !confirmedRes.ok) return;

      const conf = await confirmReservation(orgAId, actorUserId, {
        reservationId: confirmedRes.reservation.id,
      });
      expect(conf.ok).toBe(true);

      const allOrgA = await listOrganizationReservations(orgAId);
      expect(allOrgA).toHaveLength(2);
      // Pending aparece primero en operación diaria
      expect(allOrgA[0]?.status).toBe("pending");
      expect(allOrgA[0]?.unitName).toBe("Cabaña Café");
      expect(allOrgA[0]?.nights).toBe(2);

      const onlyConfirmed = await listOrganizationReservations(orgAId, {
        status: "confirmed",
      });
      expect(onlyConfirmed).toHaveLength(1);
      expect(onlyConfirmed[0]?.guestName).toBe("Pedro Confirmado");

      const byDate = await listOrganizationReservations(orgAId, {
        date: "2032-01-13",
      });
      expect(byDate).toHaveLength(1);
      expect(byDate[0]?.guestName).toBe("Pedro Confirmado");

      // Org B no ve las reservas de Org A
      const orgBList = await listOrganizationReservations(orgBId);
      expect(orgBList).toEqual([]);
    });

    it("lista únicamente bloqueos manuales activos y respeta aislamiento multi-tenant", async () => {
      const b1 = await createManualBlock(orgAId, actorUserId, {
        unitId: unitAId,
        startDate: "2032-02-01",
        endDate: "2032-02-03",
        reason: "Pintura",
      });
      const b2 = await createManualBlock(orgAId, actorUserId, {
        unitId: unitAId,
        startDate: "2032-02-10",
        endDate: "2032-02-12",
        reason: "Plomería",
      });
      expect(b1.ok && b2.ok).toBe(true);
      if (!b1.ok || !b2.ok) return;

      await releaseManualBlock(orgAId, actorUserId, b1.block.id);

      const activeOrgA = await listOrganizationActiveManualBlocks(
        orgAId,
        unitAId
      );
      expect(activeOrgA).toHaveLength(1);
      expect(activeOrgA[0]?.reason).toBe("Plomería");

      const activeOrgB = await listOrganizationActiveManualBlocks(orgBId);
      expect(activeOrgB).toEqual([]);
    });
  }
);
