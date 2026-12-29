import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkUnitAvailability,
  createManualBlock,
  releaseManualBlock,
} from "@/modules/availability";
import { upsertOrganizationProperty } from "@/modules/properties";
import {
  cancelReservation,
  confirmReservation,
  createPendingReservation,
  rescheduleConfirmedReservation,
} from "@/modules/reservations";
import { archiveUnit, createUnit } from "@/modules/units";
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
  "Integración Bloque 3B: confirmación, cancelación, reprogramación, concurrencia y archivado",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let actorUserId = "";
    let orgAId = "";
    let orgBId = "";
    let propAId = "";
    let unitMainId = "";
    let unitArchiveRaceId = "";

    beforeAll(async () => {
      const db = getDb();

      const [user] = await db
        .insert(users)
        .values({
          authProviderId: `qa-res-life-${suffix}`,
          name: "QA Lifecycle Owner",
          email: `qa-res-life-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA Life Org A", slug: `qa-life-a-${suffix}` })
        .returning({ id: organizations.id });

      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA Life Org B", slug: `qa-life-b-${suffix}` })
        .returning({ id: organizations.id });

      if (!user || !orgA || !orgB) {
        throw new Error("Failed to seed lifecycle test entities.");
      }

      actorUserId = user.id;
      orgAId = orgA.id;
      orgBId = orgB.id;

      const propRes = await upsertOrganizationProperty(orgAId, actorUserId, {
        name: "Hacienda Vida",
        city: "Villa de Leyva",
        whatsappNumber: "573009998877",
        timezone: "America/Bogota",
        allowSameDayBooking: true,
      });
      if (!propRes.ok) {
        throw new Error("Failed to create property for lifecycle tests.");
      }
      propAId = propRes.property.id;

      const u1 = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Suite 1",
        capacity: 4,
        status: "active",
        basePrice: 200000,
      });
      const u2 = await createUnit(orgAId, actorUserId, propAId, 2, {
        name: "Suite Archivo",
        capacity: 4,
        status: "active",
        basePrice: 150000,
      });

      if (!u1.ok || !u2.ok) {
        throw new Error("Failed to create units for lifecycle tests.");
      }

      unitMainId = u1.unit.id;
      unitArchiveRaceId = u2.unit.id;
    });

    afterAll(async () => {
      const db = getDb();
      try {
        for (const orgId of [orgAId, orgBId]) {
          if (!orgId) continue;
          await withTenantContext(orgId, async (tx) => {
            await tx
              .delete(unitOccupancy)
              .where(eq(unitOccupancy.organizationId, orgId));
            await tx
              .delete(reservations)
              .where(eq(reservations.organizationId, orgId));
            await tx.delete(units).where(eq(units.organizationId, orgId));
            await tx
              .delete(properties)
              .where(eq(properties.organizationId, orgId));
          }).catch(() => undefined);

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
        await getSqlClient().end();
      }
    });

    it("confirma reserva pendiente, rechaza confirmación duplicada, audita sin PII y crea ocupación", async () => {
      const created = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Laura Gómez",
        guestPhone: "3101234567",
        adults: 2,
        children: 1,
        checkIn: "2031-03-10",
        checkOut: "2031-03-12",
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const confirmed = await confirmReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
        agreedPrice: "380000",
      });

      expect(confirmed.ok).toBe(true);
      if (!confirmed.ok) return;

      expect(confirmed.reservation.status).toBe("confirmed");
      expect(confirmed.reservation.estimatedPrice).toBe("400000.00");
      expect(confirmed.reservation.agreedPrice).toBe("380000.00");
      expect(confirmed.occupancyId).toBeTruthy();

      // Confirmación duplicada rechazada
      const dup = await confirmReservation(orgAId, actorUserId, {
        reservationId: created.reservation.id,
      });
      expect(dup.ok).toBe(false);

      // Auditoría sin PII
      await withTenantContext(orgAId, async (tx) => {
        const [audit] = await tx
          .select({ action: auditLogs.action, metadata: auditLogs.metadata })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.organizationId, orgAId),
              eq(auditLogs.entityId, created.reservation.id),
              eq(auditLogs.action, "reservation.confirmed")
            )
          )
          .orderBy(desc(auditLogs.createdAt))
          .limit(1);

        expect(audit?.action).toBe("reservation.confirmed");
        const serialized = JSON.stringify(audit?.metadata ?? {});
        expect(serialized).not.toContain("Laura Gómez");
        expect(serialized).not.toContain("3101234567");
      });
    });

    it("rechaza confirmar contra bloqueo manual o solapamiento, pero permite fechas consecutivas [12, 14)", async () => {
      const block = await createManualBlock(orgAId, actorUserId, {
        unitId: unitMainId,
        startDate: "2031-04-10",
        endDate: "2031-04-12",
        reason: "Mantenimiento",
      });
      expect(block.ok).toBe(true);
      if (!block.ok) return;

      // Reserva solapada contra bloqueo manual
      const overlapRes = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Andrés Ruiz",
        guestPhone: "3125556677",
        adults: 2,
        checkIn: "2031-04-11",
        checkOut: "2031-04-13",
      });
      expect(overlapRes.ok).toBe(true);
      if (!overlapRes.ok) return;

      const confirmOverlap = await confirmReservation(orgAId, actorUserId, {
        reservationId: overlapRes.reservation.id,
      });
      expect(confirmOverlap.ok).toBe(false);

      // Reserva consecutiva [2031-04-12, 2031-04-14) sí debe confirmarse
      const consecutiveRes = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Sofía Díaz",
        guestPhone: "3157778899",
        adults: 2,
        checkIn: "2031-04-12",
        checkOut: "2031-04-14",
      });
      expect(consecutiveRes.ok).toBe(true);
      if (!consecutiveRes.ok) return;

      const confirmConsecutive = await confirmReservation(orgAId, actorUserId, {
        reservationId: consecutiveRes.reservation.id,
      });
      expect(confirmConsecutive.ok).toBe(true);

      await releaseManualBlock(orgAId, actorUserId, block.block.id);
    });

    it("serializa confirmaciones simultáneas para las mismas fechas (exactamente 1 éxito y 1 conflicto)", async () => {
      const r1 = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Concurrente Uno",
        guestPhone: "3101110001",
        adults: 2,
        checkIn: "2031-05-10",
        checkOut: "2031-05-13",
      });
      const r2 = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Concurrente Dos",
        guestPhone: "3101110002",
        adults: 2,
        checkIn: "2031-05-11",
        checkOut: "2031-05-14",
      });
      expect(r1.ok && r2.ok).toBe(true);
      if (!r1.ok || !r2.ok) return;

      const [resA, resB] = await Promise.all([
        confirmReservation(orgAId, actorUserId, {
          reservationId: r1.reservation.id,
        }),
        confirmReservation(orgAId, actorUserId, {
          reservationId: r2.reservation.id,
        }),
      ]);

      const successes = [resA, resB].filter((r) => r.ok);
      const failures = [resA, resB].filter((r) => !r.ok);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
    });

    it("cancela reservas pending y confirmed, libera fechas y rechaza cancelación repetida", async () => {
      const pend = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Pendiente Cancelar",
        guestPhone: "3131112233",
        adults: 1,
        checkIn: "2031-06-01",
        checkOut: "2031-06-03",
      });
      expect(pend.ok).toBe(true);
      if (!pend.ok) return;

      const cancelPend = await cancelReservation(orgAId, actorUserId, {
        reservationId: pend.reservation.id,
        reason: "Cliente desistió",
      });
      expect(cancelPend.ok).toBe(true);
      if (cancelPend.ok) {
        expect(cancelPend.reservation.status).toBe("cancelled");
        expect(cancelPend.releasedOccupancy).toBe(false);
      }

      // Reserva confirmada -> cancelar libera fechas para otra reserva
      const toConfirm = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Confirmada Cancelar",
        guestPhone: "3142223344",
        adults: 2,
        checkIn: "2031-06-10",
        checkOut: "2031-06-12",
      });
      expect(toConfirm.ok).toBe(true);
      if (!toConfirm.ok) return;

      const confirmed = await confirmReservation(orgAId, actorUserId, {
        reservationId: toConfirm.reservation.id,
      });
      expect(confirmed.ok).toBe(true);

      const cancelled = await cancelReservation(orgAId, actorUserId, {
        reservationId: toConfirm.reservation.id,
      });
      expect(cancelled.ok).toBe(true);
      if (cancelled.ok) {
        expect(cancelled.reservation.status).toBe("cancelled");
        expect(cancelled.releasedOccupancy).toBe(true);
      }

      // Cancelación repetida rechazada
      const repeatCancel = await cancelReservation(orgAId, actorUserId, {
        reservationId: toConfirm.reservation.id,
      });
      expect(repeatCancel.ok).toBe(false);

      // Las fechas vuelven a estar disponibles
      const avail = await checkUnitAvailability(orgAId, {
        unitId: unitMainId,
        checkIn: "2031-06-10",
        checkOut: "2031-06-12",
      });
      expect(avail.ok && avail.available).toBe(true);
    });

    it("reprograma una reserva confirmada válidamente y revierte todo si hay conflicto (rollback)", async () => {
      // Ocupación fija en [2031-07-20, 2031-07-22)
      const blocker = await createManualBlock(orgAId, actorUserId, {
        unitId: unitMainId,
        startDate: "2031-07-20",
        endDate: "2031-07-22",
      });
      expect(blocker.ok).toBe(true);

      const res = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Reprogramar Huésped",
        guestPhone: "3164445566",
        adults: 2,
        checkIn: "2031-07-10",
        checkOut: "2031-07-12",
      });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      const conf = await confirmReservation(orgAId, actorUserId, {
        reservationId: res.reservation.id,
      });
      expect(conf.ok).toBe(true);

      // Reprogramación conflictiva -> debe fallar y conservar [2031-07-10, 2031-07-12)
      const conflictResched = await rescheduleConfirmedReservation(
        orgAId,
        actorUserId,
        {
          reservationId: res.reservation.id,
          checkIn: "2031-07-19",
          checkOut: "2031-07-21",
        }
      );
      expect(conflictResched.ok).toBe(false);

      // Verificar rollback: la reserva y su ocupación original permanecen activas en [2031-07-10, 2031-07-12)
      const origAvail = await checkUnitAvailability(orgAId, {
        unitId: unitMainId,
        checkIn: "2031-07-10",
        checkOut: "2031-07-12",
      });
      expect(origAvail.ok && !origAvail.available).toBe(true);

      // Reprogramación válida a [2031-07-14, 2031-07-17) (3 noches = 600000.00)
      const validResched = await rescheduleConfirmedReservation(
        orgAId,
        actorUserId,
        {
          reservationId: res.reservation.id,
          checkIn: "2031-07-14",
          checkOut: "2031-07-17",
        }
      );
      expect(validResched.ok).toBe(true);
      if (validResched.ok) {
        expect(validResched.reservation.checkIn).toBe("2031-07-14");
        expect(validResched.reservation.checkOut).toBe("2031-07-17");
        expect(validResched.reservation.estimatedPrice).toBe("600000.00");
        expect(validResched.nights).toBe(3);
      }

      // Las fechas anteriores quedan libres
      const freedAvail = await checkUnitAvailability(orgAId, {
        unitId: unitMainId,
        checkIn: "2031-07-10",
        checkOut: "2031-07-12",
      });
      expect(freedAvail.ok && freedAvail.available).toBe(true);
    });

    it("mantiene aislamiento multi-tenant entre organizaciones", async () => {
      const res = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitMainId,
        guestName: "Huésped Aislado",
        guestPhone: "3178889900",
        adults: 2,
        checkIn: "2031-08-10",
        checkOut: "2031-08-12",
      });
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      const crossConfirm = await confirmReservation(orgBId, actorUserId, {
        reservationId: res.reservation.id,
      });
      const crossCancel = await cancelReservation(orgBId, actorUserId, {
        reservationId: res.reservation.id,
      });
      const crossResched = await rescheduleConfirmedReservation(
        orgBId,
        actorUserId,
        {
          reservationId: res.reservation.id,
          checkIn: "2031-08-12",
          checkOut: "2031-08-14",
        }
      );

      expect(crossConfirm.ok).toBe(false);
      expect(crossCancel.ok).toBe(false);
      expect(crossResched.ok).toBe(false);
    });

    it("serializa archivado concurrente de unidad y confirmación de reserva (FOR UPDATE)", async () => {
      const pendingForRace = await createPendingReservation(orgAId, actorUserId, {
        unitId: unitArchiveRaceId,
        guestName: "Carrera Archivo",
        guestPhone: "3189990011",
        adults: 2,
        checkIn: "2031-09-10",
        checkOut: "2031-09-12",
      });
      expect(pendingForRace.ok).toBe(true);
      if (!pendingForRace.ok) return;

      const [archiveResult, confirmResult] = await Promise.all([
        archiveUnit(orgAId, actorUserId, unitArchiveRaceId),
        confirmReservation(orgAId, actorUserId, {
          reservationId: pendingForRace.reservation.id,
        }),
      ]);

      // Exactamente una operación puede ganar: nunca unidad archivada + reserva confirmada a la vez
      expect(archiveResult.ok !== confirmResult.ok).toBe(true);
    });
  }
);
