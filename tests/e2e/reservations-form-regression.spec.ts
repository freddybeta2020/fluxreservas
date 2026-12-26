import path from "node:path";
import { expect, test } from "@playwright/test";
import { build, type Plugin } from "esbuild";

async function buildReservationsManagerBrowserBundle(): Promise<string> {
  const repoRoot = process.cwd();

  const stubPlugin: Plugin = {
    name: "browser-test-stubs",
    setup(build) {
      build.onResolve({ filter: /^next\/navigation$/ }, () => ({
        path: "next/navigation",
        namespace: "stub-ns",
      }));
      build.onLoad({ filter: /^next\/navigation$/, namespace: "stub-ns" }, () => ({
        contents: `
          export function useRouter() {
            return { push() {}, refresh() {} };
          }
        `,
        loader: "js",
      }));

      build.onResolve({ filter: /^next\/link$/ }, () => ({
        path: "next/link",
        namespace: "stub-ns",
      }));
      build.onLoad({ filter: /^next\/link$/, namespace: "stub-ns" }, () => ({
        contents: `
          import { createElement } from "react";
          export default function Link({ href, children, ...props }) {
            return createElement("a", { href, ...props }, children);
          }
        `,
        loader: "js",
        resolveDir: repoRoot,
      }));

      build.onResolve(
        { filter: /^@\/modules\/reservations\/actions$/ },
        () => ({
          path: "reservations-actions-stub",
          namespace: "stub-ns",
        })
      );
      build.onLoad(
        { filter: /^reservations-actions-stub$/, namespace: "stub-ns" },
        () => ({
          contents: `
            export async function createPendingReservationAction(_prev, formData) {
              window.__actionCalls.create += 1;
              window.__lastFormData = Object.fromEntries(formData.entries());
              return window.__nextServerResult;
            }
            export async function confirmReservationAction() { return { success: "ok" }; }
            export async function cancelReservationAction() { return { success: "ok" }; }
            export async function rescheduleConfirmedReservationAction() { return { success: "ok" }; }
            export async function updateReservationAction(_prev, formData) {
              window.__actionCalls.update += 1;
              window.__lastUpdateFormData = Object.fromEntries(formData.entries());
              if (window.__updateDelayMs > 0) {
                await new Promise((r) => setTimeout(r, window.__updateDelayMs));
              }
              return window.__nextUpdateResult;
            }
          `,
          loader: "js",
        })
      );

      build.onResolve(
        { filter: /^@\/modules\/availability\/actions$/ },
        () => ({
          path: "availability-actions-stub",
          namespace: "stub-ns",
        })
      );
      build.onLoad(
        { filter: /^availability-actions-stub$/, namespace: "stub-ns" },
        () => ({
          contents: `
            export async function getUnitOccupanciesAction() {
              return { ok: true, occupancies: [] };
            }
          `,
          loader: "js",
        })
      );
    },
  };

  const entrySource = `
    import { createElement } from "react";
    import { createRoot } from "react-dom/client";
    import { ReservationsManager } from "@/app/(dashboard)/dashboard/reservas/reservations-manager";

    window.__actionCalls = { create: 0, update: 0 };
    window.__nextServerResult = { error: "Error simulado del servidor" };
    window.__nextUpdateResult = { success: "Reserva actualizada correctamente." };
    window.__updateDelayMs = 0;

    const container = document.getElementById("root");
    createRoot(container).render(
      createElement(ReservationsManager, {
        propertyName: "Villa Celina",
        timezone: "America/Bogota",
        todayIso: "2026-12-22",
        canEdit: true,
        subscriptionWarning: null,
        units: [
          {
            id: "unit-1",
            name: "Cabaña Roble",
            status: "active",
            capacity: 4,
            basePrice: "180000.00",
          },
        ],
        reservations: [
          {
            id: "res-edit-1",
            unitId: "unit-1",
            unitName: "Cabaña Roble",
            unitStatus: "active",
            unitCapacity: 4,
            guestName: "Huésped Inicial",
            guestPhone: "3005551234",
            guestEmail: "huesped@example.com",
            adults: 1,
            children: 0,
            checkIn: "2026-12-25",
            checkOut: "2026-12-27",
            nights: 2,
            estimatedPrice: "360000.00",
            agreedPrice: null,
            currency: "COP",
            status: "pending",
            notes: null,
            createdAtIso: "2026-12-22T10:00:00.000Z",
          },
        ],
      })
    );
  `;

  const result = await build({
    stdin: {
      contents: entrySource,
      resolveDir: repoRoot,
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    alias: {
      "@": path.join(repoRoot, "src"),
    },
    plugins: [stubPlugin],
  });

  return result.outputFiles[0]?.text ?? "";
}

test.describe("Regresión interacción real del formulario /dashboard/reservas", () => {
  let browserBundle = "";

  test.beforeAll(async () => {
    browserBundle = await buildReservationsManagerBrowserBundle();
  });
  test("muestra alerta accesible, resalta campos y conserva todos los datos ante fechas invertidas (2026-12-24 -> 2026-12-22)", async ({
    page,
  }) => {
    await page.setContent(`
      <!DOCTYPE html>
      <html lang="es">
        <head><meta charset="utf-8" /></head>
        <body><div id="root"></div></body>
      </html>
    `);
    await page.addScriptTag({ content: browserBundle });

    // Abrir formulario + Nueva reserva
    await page.getByRole("button", { name: "+ Nueva reserva" }).click();

    await page.getByLabel("Nombre del huésped *").fill("Cliente Prueba");
    await page.getByLabel("Teléfono / WhatsApp *").fill("3001234567");
    await page.getByLabel("Fecha de entrada *").fill("2026-12-24");
    await page.getByLabel("Fecha de salida *").fill("2026-12-22");
    await page.getByLabel("Adultos *").fill("2");
    await page.getByLabel("Niños").fill("0");

    await page.getByRole("button", { name: "Guardar como pendiente" }).click();

    // 1. Aparece notificación visible y accesible (role="alert")
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      "La fecha de salida debe ser posterior a la fecha de entrada."
    );

    // 2. Los campos conservan sus valores
    await expect(page.getByLabel("Nombre del huésped *")).toHaveValue(
      "Cliente Prueba"
    );
    await expect(page.getByLabel("Teléfono / WhatsApp *")).toHaveValue(
      "3001234567"
    );
    await expect(page.getByLabel("Fecha de entrada *")).toHaveValue(
      "2026-12-24"
    );
    await expect(page.getByLabel("Fecha de salida *")).toHaveValue(
      "2026-12-22"
    );
    await expect(page.getByLabel("Adultos *")).toHaveValue("2");
    await expect(page.getByLabel("Niños")).toHaveValue("0");

    // 3. Campos incorrectos resaltados con aria-invalid="true"
    await expect(page.getByLabel("Fecha de entrada *")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await expect(page.getByLabel("Fecha de salida *")).toHaveAttribute(
      "aria-invalid",
      "true"
    );

    // 4. No se ejecutó la Server Action
    const callsAfterInvalid = await page.evaluate(
      () => (window as unknown as { __actionCalls: { create: number } }).__actionCalls.create
    );
    expect(callsAfterInvalid).toBe(0);

    // 5. Corregir fecha de salida y simular error del servidor: debe conservar campos
    await page.getByLabel("Fecha de salida *").fill("2026-12-26");
    await page.getByRole("button", { name: "Guardar como pendiente" }).click();

    await expect(page.getByRole("alert").first()).toContainText(
      "Error simulado del servidor"
    );
    await expect(page.getByLabel("Nombre del huésped *")).toHaveValue(
      "Cliente Prueba"
    );
    await expect(page.getByLabel("Teléfono / WhatsApp *")).toHaveValue(
      "3001234567"
    );
    const callsAfterServerError = await page.evaluate(
      () => (window as unknown as { __actionCalls: { create: number } }).__actionCalls.create
    );
    expect(callsAfterServerError).toBe(1);

    // 6. Simular guardado exitoso del servidor: cierra y muestra confirmación
    await page.evaluate(() => {
      (
        window as unknown as { __nextServerResult: { success: string } }
      ).__nextServerResult = {
        success: "Reserva registrada en estado pendiente correctamente.",
      };
    });
    await page.getByRole("button", { name: "Guardar como pendiente" }).click();

    await expect(page.getByRole("status")).toContainText(
      "Reserva registrada en estado pendiente correctamente."
    );
  });

  test("edición de adultos/niños, validación inmediata de capacidad, bloqueo de acciones simultáneas, descarte y anti-doble envío", async ({
    page,
  }) => {
    await page.setContent(`
      <!DOCTYPE html>
      <html lang="es">
        <head><meta charset="utf-8" /></head>
        <body><div id="root"></div></body>
      </html>
    `);
    await page.addScriptTag({ content: browserBundle });

    // 11. Abrir Editar y 12. Bloquear acciones incompatibles
    const editBtn = page.getByRole("button", { name: "Editar" });
    const confirmBtn = page.getByRole("button", { name: "Confirmar" });
    const cancelBtn = page.getByRole("button", { name: "Cancelar" });

    await editBtn.click();
    await expect(confirmBtn).toBeDisabled();
    await expect(cancelBtn).toBeDisabled();

    const adultsInput = page.locator('[id^="edit-adults-"]');
    const childrenInput = page.locator('[id^="edit-children-"]');
    const saveBtn = page.getByRole("button", { name: "Guardar cambios" });

    // 1. Borrar el número 1 y 6. Dejar temporalmente vacío sin reemplazar por 1
    await expect(adultsInput).toHaveValue("1");
    await adultsInput.click();
    await adultsInput.press("Backspace");
    await expect(adultsInput).toHaveValue("");
    await expect(saveBtn).toBeDisabled();

    // 2. Escribir 2 y 3. Escribir 3 (reemplazando)
    await adultsInput.pressSequentially("2");
    await expect(adultsInput).toHaveValue("2");
    await adultsInput.selectText();
    await adultsInput.pressSequentially("3");
    await expect(adultsInput).toHaveValue("3");

    // 7. Introducir números negativos (se bloquea "-")
    await adultsInput.press("-");
    await expect(adultsInput).toHaveValue("3");

    // 5. Utilizar flechas (ArrowUp -> 4)
    await adultsInput.press("ArrowUp");
    await expect(adultsInput).toHaveValue("4");

    // 4. Pegar/ingresar un número en niños ("2") -> total 6 > capacidad 4
    await childrenInput.fill("2");

    // 8. Superar capacidad: alerta inmediata y campos resaltados
    await expect(
      page.getByRole("alert").filter({ hasText: "Esta unidad admite máximo 4 huéspedes." })
    ).toBeVisible();
    await expect(adultsInput).toHaveAttribute("aria-invalid", "true");
    await expect(childrenInput).toHaveAttribute("aria-invalid", "true");
    await expect(saveBtn).toBeDisabled();

    // 9. Corregir capacidad (3 adultos + 1 niño = 4)
    await adultsInput.fill("3");
    await childrenInput.fill("1");
    await expect(
      page.getByRole("alert").filter({ hasText: "Esta unidad admite máximo 4 huéspedes." })
    ).toHaveCount(0);
    await expect(saveBtn).toBeEnabled();

    // 13. Descartar cambios con confirmación de cambios sin guardar
    await page.getByRole("button", { name: "Descartar cambios" }).click();
    await expect(
      page.getByText("Tienes cambios sin guardar. ¿Deseas descartarlos?")
    ).toBeVisible();
    await page.getByRole("button", { name: "Seguir editando" }).click();
    await expect(adultsInput).toHaveValue("3");

    await page.getByRole("button", { name: "Descartar cambios" }).click();
    await page.getByRole("button", { name: "Sí, descartar" }).click();
    await expect(saveBtn).toHaveCount(0);

    // 12b. Bloqueo de acciones incompatibles al abrir Confirmar y Cancelar
    await confirmBtn.click();
    await expect(editBtn).toBeDisabled();
    await expect(cancelBtn).toBeDisabled();
    await page.getByRole("button", { name: "Cerrar" }).click();

    await cancelBtn.click();
    await expect(editBtn).toBeDisabled();
    await expect(confirmBtn).toBeDisabled();
    await page.getByRole("button", { name: "Mantener reserva" }).click();

    // 10. Conservar datos ante error del servidor + 14. Guardar + 15. Evitar doble envío
    await editBtn.click();
    await adultsInput.fill("2");
    await childrenInput.fill("1");
    await page.evaluate(() => {
      const w = window as unknown as {
        __nextUpdateResult: unknown;
        __updateDelayMs: number;
      };
      w.__nextUpdateResult = { error: "Error simulado al actualizar" };
      w.__updateDelayMs = 0;
    });
    await saveBtn.click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Error simulado al actualizar" })
        .first()
    ).toBeVisible();
    await expect(adultsInput).toHaveValue("2");
    await expect(childrenInput).toHaveValue("1");

    // Guardar correctamente evitando doble clic durante envío lento
    await page.evaluate(() => {
      const w = window as unknown as {
        __nextUpdateResult: unknown;
        __updateDelayMs: number;
        __actionCalls: { update: number };
      };
      w.__nextUpdateResult = { success: "Reserva actualizada correctamente." };
      w.__updateDelayMs = 250;
      w.__actionCalls.update = 0;
    });
    await saveBtn.click();
    const savingBtn = page.getByRole("button", { name: "Guardando cambios..." });
    await expect(savingBtn).toBeDisabled();
    await savingBtn.click({ force: true });

    await expect(page.getByRole("status")).toContainText(
      "Reserva actualizada correctamente."
    );
    const updateCalls = await page.evaluate(
      () => (window as unknown as { __actionCalls: { update: number } }).__actionCalls.update
    );
    expect(updateCalls).toBe(1);
    await expect(confirmBtn).toBeEnabled();
    await expect(cancelBtn).toBeEnabled();
  });
});
