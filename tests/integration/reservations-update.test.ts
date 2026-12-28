import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkUnitAvailability, createManualBlock } from "@/modules/availability";
import { upsertOrganizationProperty } from "@/modules/properties";
import {
  cancelReservation,
  confirmReservation,
  createPendingReservation,
  updateReservation,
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
  "Integración Bloque 5C-1: edición completa de reservas, concurrencia, rollback y auditoría",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let actorUserId = "";
    let orgAId = "";
    let orgBId = "";
    let unit1Id = "";
    let unit2Id = "";

    beforeAll(async () => {
      const db = getDb();

      const [user] = await db
        .insert(users)
        .values({
          authProviderId: `qa-upd-${suffix}`,
          name: "QA Update Owner",
          email: `qa-upd-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA Upd Org A", slug: `qa-upd-a-${suffix}` })
        .returning({ id: organizations.id });

      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA Upd Org B", slug: `qa-upd-b-${suffix}` })
        .returning({ id: organizations.id });

      if (!user || !orgA || !orgB) {
        throw new Error("Failed to seed Bloque 5C-1 update tests.");
      }

      actorUserId = user.id;
      orgAId = orgA.id;
      orgBId = orgB.id;

      const propRes = await upsertOrganizationProperty(orgAId, actorUserId, {
        name: "Hacienda Edición",
        city: "Jardín",
        whatsappNumber: "573001112255",
        timezone: "America/Bogota",
        allowSameDayBooking: true,
      });
      if (!propRes.ok) {
        throw new Error("Failed to create property for Bloque 5C-1 tests.");
      }

      const u1 = await createUnit(orgAId, actorUserId, propRes.property.id, 2, {
        name: "Cabaña Uno",
        capacity: 3,
        status: "active",
        basePrice: 150000,
      });
      const u2 = await createUnit(orgAId, actorUserId, propRes.property.id, 2, {
        name: "Cabaña Dos",
        capacity: 5,
        status: "active",
        basePrice: 250000,
      });

      if (!u1.ok || !u2.ok) {
        throw new Error("Failed to create units for Bloque 5C-1 tests.");
      }
      unit1Id = u1.unit.id;
      unit2Id = u2.unit.id;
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

    it("edita reserva pending sin crear ocupaciones y rechaza capacidad excedida", async () => {
      const created = await createPendingReservation(orgAId, actorUserId, {
        unitId: unit1Id,
        guestName: "Original Huésped",
        guestPhone: "3101112233",
        adults: 2,
        children: 0,
        checkIn: "2033-01-10",
        checkOut: "2033-01-12",
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      // Capacidad excedida en Cabaña Uno (cap 3): 2 adultos + 2 niños = 4
      const overCap = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit1Id,
        guestName: "Editado Huésped",
        guestPhone: "3109998877",
        adults: 2,
        children: 2,
        checkIn: "2033-01-10",
        checkOut: "2033-01-13",
      });
      expect(overCap.ok).toBe(false);

      // Edición válida cambiando adultos, niños, notas, fechas y unidad
      const updated = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit2Id,
        guestName: "Editado Huésped",
        guestPhone: "3109998877",
        guestEmail: "editado@ejemplo.com",
        adults: 3,
        children: 1,
        checkIn: "2033-01-11",
        checkOut: "2033-01-14",
        agreedPrice: "700000",
        notes: "Nota actualizada",
      });

      expect(updated.ok).toBe(true);
      if (!updated.ok) return;

      expect(updated.reservation.status).toBe("pending");
      expect(updated.reservation.unitId).toBe(unit2Id);
      expect(updated.reservation.adults).toBe(3);
      expect(updated.reservation.children).toBe(1);
      expect(updated.reservation.estimatedPrice).toBe("750000.00");
      expect(updated.reservation.agreedPrice).toBe("700000.00");

      // Sin ocupaciones para pending
      const avail = await checkUnitAvailability(orgAId, {
        unitId: unit2Id,
        checkIn: "2033-01-11",
        checkOut: "2033-01-14",
      });
      expect(avail.ok && avail.available).toBe(true);
    });

    it("edita reserva confirmed (huésped y cambio de unidad/fechas) con rollback ante conflicto y auditoría sin PII", async () => {
      // Bloqueo fijo en unit2 [2033-02-20, 2033-02-22)
      const blocker = await createManualBlock(orgAId, actorUserId, {
        unitId: unit2Id,
        startDate: "2033-02-20",
        endDate: "2033-02-22",
        reason: "Bloqueo prueba",
      });
      expect(blocker.ok).toBe(true);

      const created = await createPendingReservation(orgAId, actorUserId, {
        unitId: unit1Id,
        guestName: "Confirmada Inicial",
        guestPhone: "3112223344",
        adults: 2,
        checkIn: "2033-02-10",
        checkOut: "2033-02-12",
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const conf = await confirmReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
      });
      expect(conf.ok).toBe(true);

      // 1. Editar solo datos del huésped (misma unidad y fechas)
      const guestOnly = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit1Id,
        guestName: "Confirmada Editada",
        guestPhone: "3115556677",
        adults: 2,
        children: 1,
        checkIn: "2033-02-10",
        checkOut: "2033-02-12",
        notes: "Con niño",
      });
      expect(guestOnly.ok).toBe(true);

      // 2. Intentar mover a unit2 en fechas conflictivas -> debe hacer rollback y conservar unit1 [2033-02-10, 2033-02-12)
      const conflictMove = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit2Id,
        guestName: "No Debe Guardarse",
        guestPhone: "3115556677",
        adults: 2,
        children: 1,
        checkIn: "2033-02-19",
        checkOut: "2033-02-21",
      });
      expect(conflictMove.ok).toBe(false);

      const origStillOccupied = await checkUnitAvailability(orgAId, {
        unitId: unit1Id,
        checkIn: "2033-02-10",
        checkOut: "2033-02-12",
      });
      expect(origStillOccupied.ok && !origStillOccupied.available).toBe(true);

      // 3. Mover válidamente a unit2 [2033-02-14, 2033-02-16)
      const validMove = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit2Id,
        guestName: "Confirmada Movida",
        guestPhone: "3115556677",
        adults: 2,
        children: 1,
        checkIn: "2033-02-14",
        checkOut: "2033-02-16",
      });
      expect(validMove.ok).toBe(true);
      if (validMove.ok) {
        expect(validMove.reservation.unitId).toBe(unit2Id);
        expect(validMove.reservation.estimatedPrice).toBe("500000.00");
      }

      // unit1 queda libre y unit2 queda ocupada
      const u1Free = await checkUnitAvailability(orgAId, {
        unitId: unit1Id,
        checkIn: "2033-02-10",
        checkOut: "2033-02-12",
      });
      expect(u1Free.ok && u1Free.available).toBe(true);

      // Auditoría sin PII
      await withTenantContext(orgAId, async (tx) => {
        const [audit] = await tx
          .select({ action: auditLogs.action, metadata: auditLogs.metadata })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.organizationId, orgAId),
              eq(auditLogs.entityId, created.reservation.id),
              eq(auditLogs.action, "reservation.updated")
            )
          )
          .orderBy(desc(auditLogs.createdAt))
          .limit(1);

        expect(audit?.action).toBe("reservation.updated");
        const serialized = JSON.stringify(audit?.metadata ?? {});
        expect(serialized).not.toContain("Confirmada Movida");
        expect(serialized).not.toContain("3115556677");
      });
    });

    it("rechaza editar reservas canceladas y mantiene aislamiento multi-tenant", async () => {
      const created = await createPendingReservation(orgAId, actorUserId, {
        unitId: unit1Id,
        guestName: "Para Cancelar",
        guestPhone: "3120001122",
        adults: 1,
        checkIn: "2033-03-10",
        checkOut: "2033-03-12",
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      // Aislamiento Org B
      const crossOrg = await updateReservation(orgBId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit1Id,
        guestName: "Intruso",
        guestPhone: "3120001122",
        adults: 1,
        checkIn: "2033-03-10",
        checkOut: "2033-03-12",
      });
      expect(crossOrg.ok).toBe(false);

      await cancelReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
      });

      const editCancelled = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit1Id,
        guestName: "Editada Cancelada",
        guestPhone: "3120001122",
        adults: 1,
        checkIn: "2033-03-10",
        checkOut: "2033-03-12",
      });
      expect(editCancelled.ok).toBe(false);
    });

    it("serializa ediciones concurrentes con cambio de unidad cruzado (A->B y B->A) sin deadlock", async () => {
      const rA = await createPendingReservation(orgAId, actorUserId, {
        unitId: unit1Id,
        guestName: "Cruce A",
        guestPhone: "3150000001",
        adults: 2,
        checkIn: "2033-04-10",
        checkOut: "2033-04-12",
      });
      const rB = await createPendingReservation(orgAId, actorUserId, {
        unitId: unit2Id,
        guestName: "Cruce B",
        guestPhone: "3150000002",
        adults: 2,
        checkIn: "2033-04-10",
        checkOut: "2033-04-12",
      });
      expect(rA.ok && rB.ok).toBe(true);
      if (!rA.ok || !rB.ok) return;

      await confirmReservation(orgAId, actorUserId, {
        reservationId: rA.reservation.id,
      });
      await confirmReservation(orgAId, actorUserId, {
        reservationId: rB.reservation.id,
      });

      // Ambas intentan moverse simultáneamente a la unidad de la otra en las mismas fechas
      const [res1, res2] = await Promise.all([
        updateReservation(orgAId, actorUserId, {
          reservationId: rA.reservation.id,
          unitId: unit2Id,
          guestName: "Cruce A",
          guestPhone: "3150000001",
          adults: 2,
          checkIn: "2033-04-10",
          checkOut: "2033-04-12",
        }),
        updateReservation(orgAId, actorUserId, {
          reservationId: rB.reservation.id,
          unitId: unit1Id,
          guestName: "Cruce B",
          guestPhone: "3150000002",
          adults: 2,
          checkIn: "2033-04-10",
          checkOut: "2033-04-12",
        }),
      ]);

      // Ninguna debe lanzar deadlock; ambas deben fallar por ocupación o resolverse limpiamente
      expect(typeof res1.ok).toBe("boolean");
      expect(typeof res2.ok).toBe("boolean");
    });

    it("permite editar huésped/notas de una reserva confirmed con fechas pasadas si no cambia el intervalo, pero rechaza cambiar a otra fecha pasada", async () => {
      const created = await createPendingReservation(orgAId, actorUserId, {
        unitId: unit1Id,
        guestName: "Estadia Pasada",
        guestPhone: "3160001122",
        adults: 2,
        checkIn: "2024-05-10",
        checkOut: "2024-05-12",
        allowPastDates: true,
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const confirmed = await confirmReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        allowPastDates: true,
      });
      expect(confirmed.ok).toBe(true);

      // Edición de datos sin cambiar [2024-05-10, 2024-05-12) -> debe permitirse
      const editGuestOnly = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit1Id,
        guestName: "Estadia Pasada Editada",
        guestPhone: "3160001199",
        adults: 3,
        children: 0,
        checkIn: "2024-05-10",
        checkOut: "2024-05-12",
        notes: "Nota actualizada sin cambiar fechas",
      });
      expect(editGuestOnly.ok).toBe(true);
      if (editGuestOnly.ok) {
        expect(editGuestOnly.reservation.guestName).toBe("Estadia Pasada Editada");
        expect(editGuestOnly.reservation.adults).toBe(3);
      }

      // Cambio de fechas hacia otra fecha pasada -> debe rechazarse
      const movePast = await updateReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        unitId: unit1Id,
        guestName: "Estadia Pasada Editada",
        guestPhone: "3160001199",
        adults: 3,
        children: 0,
        checkIn: "2024-05-11",
        checkOut: "2024-05-13",
      });
      expect(movePast.ok).toBe(false);
      if (!movePast.ok) {
        expect(movePast.error).toContain("anterior al día actual");
      }
    });
  }
);
