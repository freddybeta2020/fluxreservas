import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { upsertOrganizationProperty } from "@/modules/properties";
import { createPendingReservation } from "@/modules/reservations";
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
  "Integración Bloque 3A: creación de reservas manuales pendientes sin bloqueo de ocupación",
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
          authProviderId: `qa-res-pend-${suffix}`,
          name: "QA Pending Res Owner",
          email: `qa-res-pend-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA Res Org A", slug: `qa-res-a-${suffix}` })
        .returning({ id: organizations.id });

      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA Res Org B", slug: `qa-res-b-${suffix}` })
        .returning({ id: organizations.id });

      if (!user || !orgA || !orgB) {
        throw new Error("Failed to seed pending reservation test entities.");
      }

      actorUserId = user.id;
      orgAId = orgA.id;
      orgBId = orgB.id;

      const propRes = await upsertOrganizationProperty(orgAId, actorUserId, {
        name: "Finca Reservas",
        city: "Guatape",
        whatsappNumber: "573001112233",
        timezone: "America/Bogota",
        allowSameDayBooking: false,
      });
      if (!propRes.ok) {
        throw new Error("Failed to create property for pending reservation tests.");
      }
      propAId = propRes.property.id;

      const unit1 = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Cabaña Principal",
        capacity: 4,
        status: "active",
        basePrice: 180000,
      });
      const unit2 = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Cabaña Inactiva",
        capacity: 2,
        status: "inactive",
        basePrice: 0,
      });

      if (!unit1.ok || !unit2.ok) {
        throw new Error("Failed to create units for pending reservation tests.");
      }

      activeUnitId = unit1.unit.id;
      inactiveUnitId = unit2.unit.id;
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
        await getSqlClient().end({ timeout: 5 });
      }
    });

    it("crea reserva pendiente válida, calcula precio en servidor, audita sin PII y no crea UNIT_OCCUPANCY", async () => {
      const result = await createPendingReservation(orgAId, actorUserId, {
        unitId: activeUnitId,
        guestName: "María Gómez",
        guestPhone: "+57 310 555 0101",
        guestEmail: "maria@example.com",
        adults: 3,
        children: 1,
        checkIn: "2030-08-10",
        checkOut: "2030-08-13",
        agreedPrice: 500000,
        notes: "Consulta por WhatsApp",
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.nights).toBe(3);
      expect(result.reservation.status).toBe("pending");
      expect(result.reservation.estimatedPrice).toBe("540000.00");
      expect(result.reservation.agreedPrice).toBe("500000.00");
      expect(result.reservation.currency).toBe("COP");

      // Verificar que NO se insertó ninguna fila en unit_occupancy
      const occupancies = await withTenantContext(orgAId, async (tx) =>
        tx
          .select({ id: unitOccupancy.id })
          .from(unitOccupancy)
          .where(eq(unitOccupancy.unitId, activeUnitId))
      );
      expect(occupancies).toHaveLength(0);

      // Verificar auditoría sin PII en metadata
      const logs = await withTenantContext(orgAId, async (tx) =>
        tx
          .select({
            action: auditLogs.action,
            metadata: auditLogs.metadata,
          })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.organizationId, orgAId),
              eq(auditLogs.entityType, "reservation"),
              eq(auditLogs.entityId, result.reservation.id)
            )
          )
          .orderBy(desc(auditLogs.createdAt))
      );

      expect(logs).toHaveLength(1);
      expect(logs[0]?.action).toBe("reservation.created");
      const metadataStr = JSON.stringify(logs[0]?.metadata ?? {});
      expect(metadataStr).not.toContain("María Gómez");
      expect(metadataStr).not.toContain("maria@example.com");
      expect(metadataStr).not.toContain("3105550101");
    });

    it("rechaza unidad inactiva, unidad de otra organización y capacidad excedida", async () => {
      const inactiveAttempt = await createPendingReservation(orgAId, actorUserId, {
        unitId: inactiveUnitId,
        guestName: "Juan",
        guestPhone: "573001112233",
        adults: 1,
        children: 0,
        checkIn: "2030-09-01",
        checkOut: "2030-09-03",
      });
      expect(inactiveAttempt.ok).toBe(false);

      const crossOrgAttempt = await createPendingReservation(orgBId, actorUserId, {
        unitId: activeUnitId,
        guestName: "Juan",
        guestPhone: "573001112233",
        adults: 2,
        children: 0,
        checkIn: "2030-09-01",
        checkOut: "2030-09-03",
      });
      expect(crossOrgAttempt.ok).toBe(false);

      // Capacidad de activeUnitId = 4 -> 3 adultos + 2 niños = 5 rechazado
      const overCapacity = await createPendingReservation(orgAId, actorUserId, {
        unitId: activeUnitId,
        guestName: "Familia Grande",
        guestPhone: "573001112233",
        adults: 3,
        children: 2,
        checkIn: "2030-09-01",
        checkOut: "2030-09-03",
      });
      expect(overCapacity.ok).toBe(false);
      if (!overCapacity.ok) {
        expect(overCapacity.error).toContain("capacidad");
      }
    });

    it("permite crear múltiples reservas pendientes simultáneas para las mismas fechas sin bloquear disponibilidad", async () => {
      const [r1, r2] = await Promise.all([
        createPendingReservation(orgAId, actorUserId, {
          unitId: activeUnitId,
          guestName: "Huésped Uno",
          guestPhone: "573001110001",
          adults: 2,
          children: 0,
          checkIn: "2030-10-10",
          checkOut: "2030-10-12",
        }),
        createPendingReservation(orgAId, actorUserId, {
          unitId: activeUnitId,
          guestName: "Huésped Dos",
          guestPhone: "573001110002",
          adults: 2,
          children: 0,
          checkIn: "2030-10-10",
          checkOut: "2030-10-12",
        }),
      ]);

      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);

      const occupancies = await withTenantContext(orgAId, async (tx) =>
        tx
          .select({ id: unitOccupancy.id })
          .from(unitOccupancy)
          .where(eq(unitOccupancy.unitId, activeUnitId))
      );
      expect(occupancies).toHaveLength(0);
    });
  }
);
