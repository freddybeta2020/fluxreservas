import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, getSqlClient } from "@/shared/db/client";
import { withTenantContext } from "@/shared/db/context";
import {
  organizations,
  properties,
  reservations,
  siteSettings,
  unitOccupancy,
  units,
} from "@/shared/db/schema";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDatabaseUrl)(
  "PostgreSQL RLS, FKs compuestas, EXCLUDE USING GiST y acceso público sin PII",
  () => {
    const testSuffix = randomUUID().slice(0, 8);
    let orgAId = "";
    let orgBId = "";
    let propAId = "";
    let propBId = "";
    let unitAId = "";
    let unitBId = "";
    let reservationAId = "";
    const orgASlug = `qa-org-a-${testSuffix}`;
    const orgBSlug = `qa-org-b-${testSuffix}`;

    beforeAll(async () => {
      const db = getDb();

      const [orgA] = await db
        .insert(organizations)
        .values({ name: "QA Org A", slug: orgASlug })
        .returning({ id: organizations.id });
      const [orgB] = await db
        .insert(organizations)
        .values({ name: "QA Org B", slug: orgBSlug })
        .returning({ id: organizations.id });

      if (!orgA || !orgB) {
        throw new Error("Failed to seed test organizations.");
      }

      orgAId = orgA.id;
      orgBId = orgB.id;

      await withTenantContext(orgAId, async (tx) => {
        const [propA] = await tx
          .insert(properties)
          .values({
            organizationId: orgAId,
            name: "Finca QA A",
            address: "Calle Privada 123 (no debe exponerse)",
            city: "Medellin",
            whatsappNumber: "573001112233",
          })
          .returning({ id: properties.id });

        if (!propA) throw new Error("Failed to create propA");
        propAId = propA.id;

        const [unitA] = await tx
          .insert(units)
          .values({
            organizationId: orgAId,
            propertyId: propAId,
            name: "Cabana A1",
            capacity: 4,
            basePrice: "250000.00",
          })
          .returning({ id: units.id });

        if (!unitA) throw new Error("Failed to create unitA");
        unitAId = unitA.id;

        await tx.insert(siteSettings).values({
          organizationId: orgAId,
          published: true,
        });
      });

      await withTenantContext(orgBId, async (tx) => {
        const [propB] = await tx
          .insert(properties)
          .values({
            organizationId: orgBId,
            name: "Finca QA B",
            address: "Carrera Secreta 456",
            city: "Bogota",
            whatsappNumber: "573004445566",
          })
          .returning({ id: properties.id });

        if (!propB) throw new Error("Failed to create propB");
        propBId = propB.id;

        const [unitB] = await tx
          .insert(units)
          .values({
            organizationId: orgBId,
            propertyId: propBId,
            name: "Cabana B1",
            capacity: 2,
            basePrice: "180000.00",
          })
          .returning({ id: units.id });

        if (!unitB) throw new Error("Failed to create unitB");
        unitBId = unitB.id;
      });
    });

    afterAll(async () => {
      if (!hasDatabaseUrl) return;
      const db = getDb();

      if (orgAId) {
        await withTenantContext(orgAId, async (tx) => {
          await tx.delete(unitOccupancy).where(eq(unitOccupancy.organizationId, orgAId));
          await tx.delete(reservations).where(eq(reservations.organizationId, orgAId));
          await tx.delete(siteSettings).where(eq(siteSettings.organizationId, orgAId));
          await tx.delete(units).where(eq(units.organizationId, orgAId));
          await tx.delete(properties).where(eq(properties.organizationId, orgAId));
        });
        await db.delete(organizations).where(eq(organizations.id, orgAId));
      }

      if (orgBId) {
        await withTenantContext(orgBId, async (tx) => {
          await tx.delete(unitOccupancy).where(eq(unitOccupancy.organizationId, orgBId));
          await tx.delete(reservations).where(eq(reservations.organizationId, orgBId));
          await tx.delete(siteSettings).where(eq(siteSettings.organizationId, orgBId));
          await tx.delete(units).where(eq(units.organizationId, orgBId));
          await tx.delete(properties).where(eq(properties.organizationId, orgBId));
        });
        await db.delete(organizations).where(eq(organizations.id, orgBId));
      }

      await getSqlClient().end({ timeout: 5 });
    });

    it("aislamiento Org A vs Org B mediante RLS", async () => {
      const orgAUnits = await withTenantContext(orgAId, async (tx) =>
        tx.select().from(units)
      );
      const orgBUnits = await withTenantContext(orgBId, async (tx) =>
        tx.select().from(units)
      );

      expect(orgAUnits.every((u) => u.organizationId === orgAId)).toBe(true);
      expect(orgAUnits.some((u) => u.id === unitBId)).toBe(false);
      expect(orgBUnits.every((u) => u.organizationId === orgBId)).toBe(true);
      expect(orgBUnits.some((u) => u.id === unitAId)).toBe(false);
    });

    it("fail-closed sin contexto RLS (no retorna filas como flux_app)", async () => {
      const db = getDb();
      const rows = await db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL ROLE flux_app`);
        await tx.execute(
          sql`SELECT set_config('app.current_organization_id', '', true)`
        );
        return tx.select().from(units);
      });

      expect(rows).toEqual([]);
    });

    it("rechaza FK compuesta cruzada entre organizaciones", async () => {
      await expect(
        withTenantContext(orgAId, async (tx) =>
          tx.insert(units).values({
            organizationId: orgAId,
            propertyId: propBId, // pertenece a Org B
            name: "Unidad Cruzada",
            capacity: 2,
          })
        )
      ).rejects.toThrow();
    });

    it("permite rangos contiguos [10,12)+[12,14) y rechaza solapamiento [11,13) con EXCLUDE USING GiST", async () => {
      await withTenantContext(orgAId, async (tx) => {
        const [res1] = await tx
          .insert(reservations)
          .values({
            organizationId: orgAId,
            unitId: unitAId,
            guestName: "Huesped Secreto",
            guestEmail: "secreto@example.com",
            guestPhone: "573009998877",
            adults: 2,
            checkIn: "2026-05-10",
            checkOut: "2026-05-12",
            estimatedPrice: "500000.00",
            status: "confirmed",
          })
          .returning({ id: reservations.id });

        if (!res1) throw new Error("Failed to create res1");
        reservationAId = res1.id;

        await tx.insert(unitOccupancy).values({
          organizationId: orgAId,
          unitId: unitAId,
          reservationId: res1.id,
          occupancyType: "reservation",
          status: "active",
          startDate: "2026-05-10",
          endDate: "2026-05-12",
        });

        // Contiguo [12, 14) debe ser permitido
        const [res2] = await tx
          .insert(reservations)
          .values({
            organizationId: orgAId,
            unitId: unitAId,
            guestName: "Huesped Contiguo",
            guestPhone: "573009998878",
            adults: 2,
            checkIn: "2026-05-12",
            checkOut: "2026-05-14",
            estimatedPrice: "500000.00",
            status: "confirmed",
          })
          .returning({ id: reservations.id });

        if (!res2) throw new Error("Failed to create res2");

        await tx.insert(unitOccupancy).values({
          organizationId: orgAId,
          unitId: unitAId,
          reservationId: res2.id,
          occupancyType: "reservation",
          status: "active",
          startDate: "2026-05-12",
          endDate: "2026-05-14",
        });
      });

      // Solapamiento [11, 13) debe ser rechazado por excl_unit_occupancy_no_overlap
      await expect(
        withTenantContext(orgAId, async (tx) =>
          tx.insert(unitOccupancy).values({
            organizationId: orgAId,
            unitId: unitAId,
            occupancyType: "manual_block",
            status: "active",
            startDate: "2026-05-11",
            endDate: "2026-05-13",
            reason: "Bloqueo solapado",
          })
        )
      ).rejects.toThrow();
    });

    it("libera el rango en UNIT_OCCUPANCY al cancelar una reserva", async () => {
      await withTenantContext(orgAId, async (tx) => {
        await tx
          .update(reservations)
          .set({ status: "cancelled" })
          .where(eq(reservations.id, reservationAId));

        await tx
          .update(unitOccupancy)
          .set({ status: "released", releasedAt: new Date() })
          .where(eq(unitOccupancy.reservationId, reservationAId));

        // Ahora [2026-05-10, 2026-05-12) vuelve a estar disponible
        await tx.insert(unitOccupancy).values({
          organizationId: orgAId,
          unitId: unitAId,
          occupancyType: "manual_block",
          status: "active",
          startDate: "2026-05-10",
          endDate: "2026-05-12",
          reason: "Reutilización tras cancelación",
        });
      });
    });

    it("get_public_site_by_slug retorna datos públicos sin PII", async () => {
      const db = getDb();
      const result = await db.execute(
        sql`SELECT public.get_public_site_by_slug(${orgASlug}) AS payload`
      );
      const row = result[0] as { payload: Record<string, unknown> | null } | undefined;
      expect(row?.payload).toBeTruthy();

      const serialized = JSON.stringify(row?.payload);
      expect(serialized).toContain("Cabana A1");
      expect(serialized).not.toContain("Huesped Secreto");
      expect(serialized).not.toContain("secreto@example.com");
      expect(serialized).not.toContain("573009998877");
      expect(serialized).not.toContain("Calle Privada 123");
      expect(serialized).not.toContain("reservation_id");
    });
  }
);
