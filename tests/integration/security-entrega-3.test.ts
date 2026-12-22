import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createOrganizationForOwner,
  requireActiveOwnerOrganization,
} from "@/modules/organizations";
import {
  deletePropertyMedia,
  upsertOrganizationProperty,
} from "@/modules/properties";
import { updateUnit } from "@/modules/units";
import { getDb, getSqlClient } from "@/shared/db/client";
import { withTenantContext } from "@/shared/db/context";
import {
  auditLogs,
  media,
  organizationMembers,
  organizations,
  properties,
  siteSettings,
  subscriptions,
  users,
} from "@/shared/db/schema";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDatabaseUrl)(
  "Seguridad Entrega 3: organización única, suscripción activa, acceso cruzado y media",
  () => {
    const suffix = randomUUID().slice(0, 8);
    let userAId = "";
    let userBId = "";
    let orgAId = "";
    let orgBId = "";
    let propAId = "";
    let mediaAId = "";

    beforeAll(async () => {
      const db = getDb();

      const [userA] = await db
        .insert(users)
        .values({
          authProviderId: `qa-sec-a-${suffix}`,
          name: "QA Sec Owner A",
          email: `qa-sec-a-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      const [userB] = await db
        .insert(users)
        .values({
          authProviderId: `qa-sec-b-${suffix}`,
          name: "QA Sec Owner B",
          email: `qa-sec-b-${suffix}@example.com`,
        })
        .returning({ id: users.id });

      if (!userA || !userB) {
        throw new Error("Failed to seed QA security users.");
      }

      userAId = userA.id;
      userBId = userB.id;
    });

    afterAll(async () => {
      if (!hasDatabaseUrl) return;
      const db = getDb();

      try {
        for (const orgId of [orgAId, orgBId].filter(Boolean)) {
          await withTenantContext(orgId, async (tx) => {
            await tx.delete(media).where(eq(media.organizationId, orgId));
            await tx
              .delete(properties)
              .where(eq(properties.organizationId, orgId));
            await tx
              .delete(siteSettings)
              .where(eq(siteSettings.organizationId, orgId));
            await tx
              .delete(subscriptions)
              .where(eq(subscriptions.organizationId, orgId));
            await tx
              .delete(organizationMembers)
              .where(eq(organizationMembers.organizationId, orgId));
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

        for (const uid of [userAId, userBId].filter(Boolean)) {
          await db.delete(users).where(eq(users.id, uid)).catch(() => undefined);
        }
      } finally {
        await getSqlClient().end({ timeout: 5 });
      }
    });

    it("impide crear segunda organización y serializa solicitudes simultáneas (ALTO-02)", async () => {
      const [res1, res2] = await Promise.all([
        createOrganizationForOwner(userAId, {
          name: "Finca Concurrente 1",
          slug: `qa-conc-1-${suffix}`,
        }),
        createOrganizationForOwner(userAId, {
          name: "Finca Concurrente 2",
          slug: `qa-conc-2-${suffix}`,
        }),
      ]);

      const successes = [res1, res2].filter((r) => r.ok);
      const failures = [res1, res2].filter((r) => !r.ok);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);

      if (successes[0]?.ok) {
        orgAId = successes[0].organization.id;
      }

      // Intentar crear una segunda organización secuencialmente también falla
      const sequentialSecond = await createOrganizationForOwner(userAId, {
        name: "Finca Secuencial 2",
        slug: `qa-seq-2-${suffix}`,
      });
      expect(sequentialSecond.ok).toBe(false);
    });

    it("bloquea operaciones cuando la organización o la suscripción están suspendidas (ALTO-03)", async () => {
      const db = getDb();

      const activeGuard = await requireActiveOwnerOrganization(userAId);
      expect(activeGuard.ok).toBe(true);

      // Suspender suscripción
      await withTenantContext(orgAId, async (tx) => {
        await tx
          .update(subscriptions)
          .set({ status: "suspended" })
          .where(eq(subscriptions.organizationId, orgAId));
      });

      const suspendedSubGuard = await requireActiveOwnerOrganization(userAId);
      expect(suspendedSubGuard.ok).toBe(false);
      if (!suspendedSubGuard.ok) {
        expect(suspendedSubGuard.error).toContain("suscripción");
      }

      // Restaurar suscripción y suspender organización
      await withTenantContext(orgAId, async (tx) => {
        await tx
          .update(subscriptions)
          .set({ status: "active" })
          .where(eq(subscriptions.organizationId, orgAId));
      });

      await db
        .update(organizations)
        .set({ status: "suspended" })
        .where(eq(organizations.id, orgAId));

      const suspendedOrgGuard = await requireActiveOwnerOrganization(userAId);
      expect(suspendedOrgGuard.ok).toBe(false);
      if (!suspendedOrgGuard.ok) {
        expect(suspendedOrgGuard.error).toContain("suspendida");
      }

      // Restaurar organización a active
      await db
        .update(organizations)
        .set({ status: "active" })
        .where(eq(organizations.id, orgAId));
    });

    it("impide acceso y eliminación cruzada de media y unidades entre organizaciones", async () => {
      const orgBResult = await createOrganizationForOwner(userBId, {
        name: "Finca B",
        slug: `qa-orgb-${suffix}`,
      });
      expect(orgBResult.ok).toBe(true);
      if (!orgBResult.ok) return;
      orgBId = orgBResult.organization.id;

      const propAResult = await upsertOrganizationProperty(orgAId, userAId, {
        name: "Finca A",
        city: "Medellin",
        whatsappNumber: "573001112233",
      });
      expect(propAResult.ok).toBe(true);
      if (!propAResult.ok) return;
      propAId = propAResult.property.id;

      await withTenantContext(orgAId, async (tx) => {
        const [insertedMedia] = await tx
          .insert(media)
          .values({
            organizationId: orgAId,
            propertyId: propAId,
            storagePath: `${orgAId}/${propAId}/qa-test.jpg`,
            mimeType: "image/jpeg",
            sizeBytes: 1024,
            sortOrder: 0,
            visibility: "public",
          })
          .returning({ id: media.id });

        if (insertedMedia) {
          mediaAId = insertedMedia.id;
        }
      });

      // Org B intenta eliminar media de Org A -> rechazado
      const crossDelete = await deletePropertyMedia(orgBId, userBId, mediaAId);
      expect(crossDelete.ok).toBe(false);

      // Org B intenta actualizar unidad inexistente / de otro tenant -> rechazado
      const crossUnitUpdate = await updateUnit(orgBId, userBId, randomUUID(), {
        name: "Hack",
        capacity: 2,
        status: "active",
        basePrice: 100000,
      });
      expect(crossUnitUpdate.ok).toBe(false);

      // Org A sí puede eliminar su propia media (soft-delete)
      const ownDelete = await deletePropertyMedia(orgAId, userAId, mediaAId);
      expect(ownDelete.ok).toBe(true);
    });
  }
);
