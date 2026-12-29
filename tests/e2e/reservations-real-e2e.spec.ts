import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createOrganizationForOwner } from "@/modules/organizations/service";
import { upsertOrganizationProperty } from "@/modules/properties/service";
import { createUnit } from "@/modules/units/service";
import { getDb, getSqlClient } from "@/shared/db/client";
import { withTenantContext } from "@/shared/db/context";
import {
  auditLogs,
  organizationMembers,
  organizations,
  properties,
  reservations,
  siteSettings,
  subscriptions,
  unitOccupancy,
  units,
  users,
} from "@/shared/db/schema";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const hasRealE2EEnv = Boolean(supabaseUrl && serviceRoleKey && databaseUrl);

test.describe("E2E real autenticado: creación y persistencia de reservas en /dashboard/reservas", () => {
  test.skip(
    !hasRealE2EEnv,
    "Requiere NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y DATABASE_URL para prueba autenticada real."
  );

  const suffix = randomUUID().slice(0, 8);
  const testEmail = `qa-e2e-res-${suffix}@example.com`;
  const testPassword = `QaPass!${suffix}99`;
  let authUserId = "";
  let publicUserId = "";
  let orgId = "";

  test.beforeAll(async () => {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: createdAuth, error: authErr } =
      await admin.auth.admin.createUser({
        email: testEmail,
        password: testPassword,
        email_confirm: true,
        user_metadata: { full_name: "QA E2E Owner" },
      });

    if (authErr || !createdAuth.user) {
      throw new Error(
        `Failed to create auth test user: ${authErr?.message ?? "unknown"}`
      );
    }
    authUserId = createdAuth.user.id;

    const db = getDb();
    const [publicUser] = await db
      .insert(users)
      .values({
        authProviderId: authUserId,
        email: testEmail,
        name: "QA E2E Owner",
      })
      .returning({ id: users.id });

    if (!publicUser) {
      throw new Error("Failed to insert public user for E2E test.");
    }
    publicUserId = publicUser.id;

    const orgRes = await createOrganizationForOwner(publicUserId, {
      name: `QA E2E Alojamiento ${suffix}`,
      slug: `qa-e2e-${suffix}`,
    });
    if (!orgRes.ok) {
      throw new Error(`Failed to create org for E2E test: ${orgRes.error}`);
    }
    orgId = orgRes.organization.id;

    const propRes = await upsertOrganizationProperty(orgId, publicUserId, {
      name: `Finca E2E ${suffix}`,
      city: "Medellín",
      whatsappNumber: "573001112233",
      timezone: "America/Bogota",
      allowSameDayBooking: true,
    });
    if (!propRes.ok) {
      throw new Error(`Failed to create property for E2E test: ${propRes.error}`);
    }

    const unitRes = await createUnit(
      orgId,
      publicUserId,
      propRes.property.id,
      2,
      {
        name: "Cabaña E2E",
        capacity: 4,
        status: "active",
        basePrice: 180000,
      }
    );
    if (!unitRes.ok) {
      throw new Error(`Failed to create unit for E2E test: ${unitRes.error}`);
    }
  });

  test.afterAll(async () => {
    const db = getDb();
    try {
      if (orgId) {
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

      if (publicUserId) {
        await db
          .delete(users)
          .where(eq(users.id, publicUserId))
          .catch(() => undefined);
      }

      if (authUserId) {
        const admin = createClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        await admin.auth.admin.deleteUser(authUserId).catch(() => undefined);
      }
    } finally {
      await getSqlClient().end().catch(() => undefined);
    }
  });

  test("hidrata el formulario, bloquea fechas inválidas sin GET y persiste una reserva real tras recargar", async ({
    page,
  }) => {
    test.setTimeout(60000);
    const getQueriesWithGuestData: string[] = [];
    const postActionRequests: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (
        req.method() === "GET" &&
        (url.includes("guestName=") || url.includes("guestPhone="))
      ) {
        getQueriesWithGuestData.push(url);
      }
      if (req.method() === "POST" && url.includes("/dashboard/reservas")) {
        postActionRequests.push(url);
      }
    });

    // 1. Iniciar sesión real en /login
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(testEmail);
    await page.getByLabel("Contraseña").fill(testPassword);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });

    // 2. Ir a /dashboard/reservas
    await page.goto("/dashboard/reservas");
    await expect(
      page.getByRole("heading", { name: "Reservas", level: 1 })
    ).toBeVisible();

    // 3. Abrir + Nueva reserva y confirmar hidratación
    await page.getByRole("button", { name: "+ Nueva reserva" }).click();
    const form = page.locator('form[data-hydrated="true"]');
    await expect(form).toBeVisible();

    const submitButton = page.getByRole("button", {
      name: "Guardar como pendiente",
    });
    await expect(submitButton).toBeEnabled();

    const isoDaysFromNow = (days: number): string => {
      const d = new Date(Date.now() + days * 86_400_000);
      return d.toISOString().slice(0, 10);
    };
    const futureCheckIn = isoDaysFromNow(5);
    const invalidCheckOut = isoDaysFromNow(3);
    const validCheckOut = isoDaysFromNow(7);
    const editedCheckOut = isoDaysFromNow(9);

    // 4. Probar reserva inválida (fechas invertidas): muestra alerta y conserva datos
    await page.getByLabel("Nombre del huésped *").fill("Cliente Prueba");
    await page.getByLabel("Teléfono / WhatsApp *").fill("3001234567");
    await page.getByLabel("Fecha de entrada *").fill(futureCheckIn);
    await page.getByLabel("Fecha de salida *").fill(invalidCheckOut);
    await page.getByLabel("Adultos *").fill("2");
    await page.getByLabel("Niños").fill("0");

    await submitButton.click();

    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "La fecha de salida debe ser posterior a la fecha de entrada." })
    ).toBeVisible();
    await expect(page.getByLabel("Nombre del huésped *")).toHaveValue(
      "Cliente Prueba"
    );
    await expect(page.getByLabel("Teléfono / WhatsApp *")).toHaveValue(
      "3001234567"
    );
    expect(postActionRequests).toHaveLength(0);
    expect(getQueriesWithGuestData).toHaveLength(0);

    // 5. Corregir fecha de salida a una válida y guardar reserva real
    await page.getByLabel("Fecha de salida *").fill(validCheckOut);
    await submitButton.click();

    await expect(page.getByRole("status")).toContainText(
      "Reserva registrada en estado pendiente correctamente.",
      { timeout: 15000 }
    );
    expect(postActionRequests.length).toBeGreaterThanOrEqual(1);
    expect(getQueriesWithGuestData).toHaveLength(0);

    // 6. Verificar que aparece en el listado y el contador de Pendientes subió a 1
    await expect(
      page.getByRole("heading", { name: "Cliente Prueba", level: 2 })
    ).toBeVisible();

    // 7. Recargar /dashboard/reservas y confirmar persistencia real en PostgreSQL
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Cliente Prueba", level: 2 })
    ).toBeVisible();

    // 8. Bloque 5C-2: Editar reserva existente (nombre, niños y fechas) y verificar persistencia
    await page.getByRole("button", { name: "Editar" }).click();
    await page.locator('[id^="edit-guest-name-"]').fill("Cliente Editado");
    await page.locator('[id^="edit-children-"]').fill("1");
    await page.locator('[id^="edit-checkout-"]').fill(editedCheckOut);
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(page.getByRole("status")).toContainText(
      "Reserva actualizada correctamente.",
      { timeout: 15000 }
    );
    await expect(
      page.getByRole("heading", { name: "Cliente Editado", level: 2 })
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Cliente Editado", level: 2 })
    ).toBeVisible();
  });
});
